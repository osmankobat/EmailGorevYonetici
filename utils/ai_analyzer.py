import openai
import os
from datetime import datetime, timedelta
import json
import re
from typing import List, Dict, Optional

try:
    import google.generativeai as genai
    GEMINI_AVAILABLE = True
except ImportError:
    GEMINI_AVAILABLE = False

class AITaskAnalyzer:
    def __init__(self, api_key=None, provider='openai', gemini_api_key=None):
        """
        AI Task Analyzer - Hem OpenAI hem de Google Gemini desteği
        
        Args:
            api_key: OpenAI API key
            provider: 'openai' veya 'gemini'
            gemini_api_key: Google Gemini API key
        """
        self.provider = provider.lower()
        
        # OpenAI setup
        self.openai_api_key = api_key or os.getenv('OPENAI_API_KEY')
        if self.openai_api_key:
            openai.api_key = self.openai_api_key
        
        # Gemini setup
        self.gemini_api_key = gemini_api_key or os.getenv('GEMINI_API_KEY')
        if self.gemini_api_key and GEMINI_AVAILABLE:
            genai.configure(api_key=self.gemini_api_key)
            self.gemini_model = genai.GenerativeModel('gemini-pro')
        else:
            self.gemini_model = None
        
        # API key kontrolü
        self.api_key = self.openai_api_key if self.provider == 'openai' else self.gemini_api_key
        
        # Gelişmiş kategori ve anahtar kelime tanımları
        self.categories = {
            'invoice': {
                'keywords': ['fatura', 'invoice', 'payment', 'ödeme', 'tahsilat', 'ödenecek', 'faturaları'],
                'priority': 'high',
                'patterns': [r'fatura\s*no', r'invoice\s*#', r'tutar', r'amount', r'vade', r'due']
            },
            'test': {
                'keywords': ['test', 'testing', 'qa', 'bug', 'hata', 'deneme', 'kontrol'],
                'priority': 'high',
                'patterns': [r'test\s*case', r'bug\s*#', r'hata\s*rapor', r'regression']
            },
            'meeting': {
                'keywords': ['toplantı', 'meeting', 'görüşme', 'call', 'zoom', 'teams', 'randevu'],
                'priority': 'medium',
                'patterns': [r'\d{1,2}:\d{2}', r'saat', r'time', r'tarih', r'date']
            },
            'development': {
                'keywords': ['geliştirme', 'development', 'feature', 'özellik', 'kod', 'code', 'implement'],
                'priority': 'medium',
                'patterns': [r'feature\s*#', r'sprint', r'story', r'task\s*#']
            },
            'review': {
                'keywords': ['inceleme', 'review', 'approve', 'onay', 'kontrol', 'check'],
                'priority': 'medium',
                'patterns': [r'pr\s*#', r'pull\s*request', r'code\s*review']
            },
            'urgent': {
                'keywords': ['acil', 'urgent', 'asap', 'kritik', 'critical', 'emergency', 'hemen'],
                'priority': 'high',
                'patterns': [r'acil!', r'urgent!', r'asap!']
            }
        }
    
    def analyze_email_for_tasks(self, email_data):
        """
        Gelişmiş e-posta analizi - AI ve kural tabanlı hibrit yaklaşım
        OpenAI veya Google Gemini kullanır
        """
        # Önce kategori tespiti yap
        category, confidence = self._detect_category(email_data)
        
        if not self.api_key:
            # API key yoksa gelişmiş kural tabanlı
            return self._advanced_rule_based_extraction(email_data, category)
        
        try:
            # AI ile daha detaylı analiz
            prompt = self._create_enhanced_analysis_prompt(email_data, category)
            
            # Provider'a göre AI çağrısı yap
            if self.provider == 'gemini' and self.gemini_model:
                result = self._call_gemini_api(prompt)
            else:
                result = self._call_openai_api(prompt)
            
            tasks = self._parse_ai_response(result)
            
            # Görevleri kategori bilgisiyle zenginleştir
            for task in tasks:
                task['email_id'] = email_data.get('id')
                task['email_subject'] = email_data.get('subject', '')
                task['email_from'] = email_data.get('from', '')
                task['category'] = category
                task['confidence'] = confidence
                
                # Kategori bazlı öncelik ayarı
                if category in self.categories:
                    if task.get('priority') == 'medium':
                        task['priority'] = self.categories[category]['priority']
            
            return tasks
        
        except Exception as e:
            print(f"AI analysis error: {str(e)}")
            # Hata durumunda gelişmiş kural tabanlı sisteme düş
            return self._advanced_rule_based_extraction(email_data, category)
    
    def _get_system_prompt(self):
        """Gelişmiş sistem prompt'u"""
        return """Sen profesyonel bir e-posta analiz asistanısın. E-postalardan yapılabilir görevleri çıkartıyorsun.

ÖNEMLİ KURALLAR:
1. Fatura e-postaları: Ödeme tarihi, tutar, fatura numarası gibi detayları görev açıklamasına ekle
2. Test e-postaları: Test senaryosu, beklenen sonuç, test ortamı gibi bilgileri içer
3. Toplantı e-postaları: Tarih, saat, katılımcılar, gündem maddelerini belirt
4. Geliştirme görevleri: Teknik detayları, gereksinimlerini, bağımlılıkları not et
5. Acil e-postalar: Önceliği 'high' olarak işaretle

Türkçe ve İngilizce e-postaları anlayabiliyorsun. JSON formatında döndür."""
    
    def _detect_category(self, email_data) -> tuple:
        """E-posta kategorisini ve güven skorunu tespit et"""
        subject = email_data.get('subject', '').lower()
        body = email_data['body'].lower()
        combined_text = f"{subject} {body}"
        
        category_scores = {}
        
        for cat_name, cat_info in self.categories.items():
            score = 0
            
            # Anahtar kelime kontrolü
            for keyword in cat_info['keywords']:
                count = combined_text.count(keyword.lower())
                score += count * 2
            
            # Pattern kontrolü
            for pattern in cat_info['patterns']:
                matches = re.findall(pattern, combined_text, re.IGNORECASE)
                score += len(matches) * 3
            
            category_scores[cat_name] = score
        
        if not category_scores or max(category_scores.values()) == 0:
            return 'general', 0.5
        
        best_category = max(category_scores, key=category_scores.get)
        max_score = category_scores[best_category]

        # Güven skoru hesapla (0-1 arası)
        confidence = min(max_score / 10, 1.0)

        return best_category, confidence
        
    
    def _create_enhanced_analysis_prompt(self, email_data, category):
        """Gelişmiş ve kategoriye özel analiz prompt'u oluştur"""
        category_instructions = {
            'invoice': """
Bu bir FATURA e-postası. Şunları çıkar:
- Fatura numarası, tutarı, vade tarihi
- Ödeme yapılacak banka bilgileri
- Görev başlığı: "Fatura Ödemesi: [Firma Adı] - [Tutar]"
""",
            'test': """
Bu bir TEST e-postası. Şunları çıkar:
- Test edilecek özellik/modül
- Test senaryoları veya test case'ler
- Öncelik ve kritiklik bilgisi
- Görev başlığı: "Test: [Özellik Adı]"
""",
            'meeting': """
Bu bir TOPLANTI e-postası. Şunları çıkar:
- Toplantı tarihi ve saati
- Katılımcılar
- Toplantı konusu ve gündemi
- Hazırlık gerektiren maddeler
- Görev başlığı: "Toplantı: [Konu] - [Tarih]"
""",
            'development': """
Bu bir GELİŞTİRME e-postası. Şunları çıkar:
- Geliştirilecek özellik
- Teknik gereksinimler
- Bağımlılıklar
- Tahmini süre
- Görev başlığı: "Geliştirme: [Özellik Adı]"
""",
            'review': """
Bu bir İNCELEME e-postası. Şunları çıkar:
- İncelenecek doküman/kod
- İnceleme kriterleri
- Son inceleme tarihi
- Görev başlığı: "İnceleme: [Konu]"
"""
        }
        
        category_prompt = category_instructions.get(category, "")
        
        # If attachments_text present, include it in the prompt so AI can analyze images/docs
        attachments_info = ""
        if email_data.get('attachments'):
            try:
                att_lines = []
                for a in email_data.get('attachments'):
                    fn = a.get('filename')
                    mt = a.get('mimeType')
                    att_lines.append(f"- {fn} ({mt})")
                attachments_info = "\nEkli dosyalar:\n" + "\n".join(att_lines) + "\n"
            except Exception:
                attachments_info = "\nEkli dosyalar mevcut.\n"

        # Also include any attachment-extracted text if present in the body (already appended by gmail client)
        return f"""
E-posta kategorisi: {category.upper()}
{category_prompt}

E-posta Bilgileri:
Konu: {email_data.get('subject', '')}
Gönderen: {email_data.get('from', '')}
İçerik: {email_data['body'][:2000]}
{attachments_info}

GÖREV ÇIKARMA TALİMATLARI:
1. E-postayı dikkatlice analiz et
2. Yapılabilir tüm görevleri belirle
3. Her görev için şunları çıkar:
   - title: Kısa, net, aksiyon odaklı başlık
   - description: Detaylı açıklama (sayılar, tarihler, önemli bilgiler dahil)
   - priority: high/medium/low
   - due_date: YYYY-MM-DD formatında (bahsedilmişse) veya null
   - action_items: Alt görevler listesi (varsa)
   - tags: İlgili etiketler (varsa)

4. Özel durumlar:
   - Fatura: Tutar ve vade tarihini mutlaka belirt
   - Test: Test türünü ve kapsamını belirt
   - Toplantı: Tarih/saat bilgisini due_date olarak ayarla
   - Acil: Priority'yi 'high' yap

JSON formatında döndür:
[
  {{
    "title": "...",
    "description": "...",
    "priority": "...",
    "due_date": "...",
    "action_items": ["...", "..."],
    "tags": ["...", "..."]
  }}
]

Eğer görev yoksa boş array döndür: []
"""
    
    def _parse_ai_response(self, response):
        """AI yanıtını parse et - gelişmiş hata yönetimi"""
        try:
            # JSON çıkar
            json_match = re.search(r'\[.*\]', response, re.DOTALL)
            if json_match:
                tasks_data = json.loads(json_match.group())
                
                tasks = []
                for task_data in tasks_data:
                    task = {
                        'title': task_data.get('title', 'Başlıksız Görev')[:200],
                        'description': task_data.get('description', '')[:1000],
                        'priority': task_data.get('priority', 'medium').lower(),
                        'due_date': self._parse_due_date(task_data.get('due_date')),
                        'status': 'pending',
                        'action_items': task_data.get('action_items', []),
                        'tags': task_data.get('tags', []),
                        'email_id': task_data.get('email_id'),  # Email ID ekle
                        'email_subject': task_data.get('email_subject', ''),
                        'email_from': task_data.get('email_from', '')
                    }
                    
                    # Öncelik validasyonu
                    if task['priority'] not in ['high', 'medium', 'low']:
                        task['priority'] = 'medium'
                    
                    tasks.append(task)
                
                return tasks
            else:
                print("AI yanıtında JSON bulunamadı")
                return []
        
        except json.JSONDecodeError as e:
            print(f"JSON parse hatası: {str(e)}")
            return []
        except Exception as e:
            print(f"Parse hatası: {str(e)}")
            return []
    
    def _advanced_rule_based_extraction(self, email_data, category):
        """
        Gelişmiş kural tabanlı görev çıkarma
        """
        tasks = []
        subject = email_data.get('subject', '')
        body = email_data['body']
        subject_lower = subject.lower()
        body_lower = body.lower()
        
        # Kategori bazlı özel işlemler
        if category == 'invoice':
            tasks.extend(self._extract_invoice_tasks(email_data, subject, body))
        elif category == 'test':
            tasks.extend(self._extract_test_tasks(email_data, subject, body))
        elif category == 'meeting':
            tasks.extend(self._extract_meeting_tasks(email_data, subject, body))
        elif category == 'development':
            tasks.extend(self._extract_development_tasks(email_data, subject, body))
        elif category == 'review':
            tasks.extend(self._extract_review_tasks(email_data, subject, body))
        
        # Genel görev kontrolü
        if not tasks:
            tasks = self._rule_based_extraction(email_data)
        
        # Kategori bilgisini ekle
        for task in tasks:
            task['category'] = category
        
        return tasks
    
    def _extract_invoice_tasks(self, email_data, subject, body):
        """Fatura e-postalarından görev çıkar"""
        tasks = []
        
        # Fatura numarası ara
        invoice_num = re.search(r'fatura\s*(?:no|numarası|#)?\s*:?\s*([A-Z0-9-]+)', body, re.IGNORECASE)
        
        # Tutar ara
        amount = re.search(r'(?:tutar|toplam|amount)?\s*:?\s*([0-9,.]+)\s*(?:TL|₺|USD|\$|EUR|€)', body, re.IGNORECASE)
        
        # Vade tarihi ara
        due_date = self._extract_date_from_text(body)
        
        invoice_info = []
        if invoice_num:
            invoice_info.append(f"Fatura No: {invoice_num.group(1)}")
        if amount:
            invoice_info.append(f"Tutar: {amount.group(0)}")
        
        description = f"{email_data['snippet']}\n\n"
        if invoice_info:
            description += "\n".join(invoice_info)
        
        task = {
            'title': f"Fatura Ödemesi: {subject[:100]}",
            'description': description,
            'email_id': email_data.get('id'),
            'email_subject': subject,
            'email_from': email_data.get('from', ''),
            'priority': 'high',
            'due_date': due_date,
            'status': 'pending',
            'tags': ['fatura', 'ödeme']
        }
        
        tasks.append(task)
        return tasks
    
    def _extract_test_tasks(self, email_data, subject, body):
        """Test e-postalarından görev çıkar"""
        tasks = []
        
        # Test senaryoları ara
        test_cases = re.findall(r'(?:test case|test|senaryo)\s*#?(\d+)', body, re.IGNORECASE)
        
        # Bug numarası ara
        bugs = re.findall(r'(?:bug|hata)\s*#?(\d+)', body, re.IGNORECASE)
        
        description = f"{email_data['snippet']}\n\n"
        if test_cases:
            description += f"Test Case'ler: {', '.join(test_cases)}\n"
        if bugs:
            description += f"Bug Numaraları: {', '.join(bugs)}\n"
        
        task = {
            'title': f"Test: {subject[:100]}",
            'description': description,
            'email_id': email_data.get('id'),
            'email_subject': subject,
            'email_from': email_data.get('from', ''),
            'priority': 'high',
            'due_date': self._extract_date_from_text(body),
            'status': 'pending',
            'tags': ['test', 'qa']
        }
        
        tasks.append(task)
        return tasks
    
    def _extract_meeting_tasks(self, email_data, subject, body):
        """Toplantı e-postalarından görev çıkar"""
        tasks = []
        
        # Tarih ve saat ara
        date_time = self._extract_datetime_from_text(body)
        
        # Katılımcıları ara (basit)
        participants = re.findall(r'[\w\.-]+@[\w\.-]+', body)
        
        description = f"{email_data['snippet']}\n\n"
        if date_time:
            description += f"Toplantı Zamanı: {date_time}\n"
        if participants:
            description += f"Katılımcılar: {len(participants)} kişi\n"
        
        task = {
            'title': f"Toplantı: {subject[:100]}",
            'description': description,
            'email_id': email_data.get('id'),
            'email_subject': subject,
            'email_from': email_data.get('from', ''),
            'priority': 'medium',
            'due_date': self._parse_meeting_datetime(body),
            'status': 'pending',
            'tags': ['toplantı', 'meeting']
        }
        
        tasks.append(task)
        return tasks
    
    def _extract_development_tasks(self, email_data, subject, body):
        """Geliştirme e-postalarından görev çıkar"""
        tasks = []
        
        # Feature numarası ara
        features = re.findall(r'(?:feature|özellik)\s*#?(\d+)', body, re.IGNORECASE)
        
        description = f"{email_data['snippet']}\n\n"
        if features:
            description += f"Feature: {', '.join(features)}\n"
        
        task = {
            'title': f"Geliştirme: {subject[:100]}",
            'description': description,
            'email_id': email_data.get('id'),
            'email_subject': subject,
            'email_from': email_data.get('from', ''),
            'priority': 'medium',
            'due_date': self._extract_date_from_text(body),
            'status': 'pending',
            'tags': ['development', 'code']
        }
        
        tasks.append(task)
        return tasks
    
    def _extract_review_tasks(self, email_data, subject, body):
        """İnceleme e-postalarından görev çıkar"""
        tasks = []
        
        # PR numarası ara
        pr_nums = re.findall(r'(?:PR|pull request)\s*#?(\d+)', body, re.IGNORECASE)
        
        description = f"{email_data['snippet']}\n\n"
        if pr_nums:
            description += f"PR: {', '.join(pr_nums)}\n"
        
        task = {
            'title': f"İnceleme: {subject[:100]}",
            'description': description,
            'email_id': email_data.get('id'),
            'email_subject': subject,
            'email_from': email_data.get('from', ''),
            'priority': 'medium',
            'due_date': self._extract_date_from_text(body),
            'status': 'pending',
            'tags': ['review', 'inceleme']
        }
        
        tasks.append(task)
        return tasks
    
    def _rule_based_extraction(self, email_data):
        """
        Temel kural tabanlı görev çıkarma (fallback)
        """
        tasks = []
        subject = email_data.get('subject', '').lower()
        body = email_data['body'].lower()
        
        # Aksiyon anahtar kelimeleri
        action_keywords = [
            'lütfen', 'please', 'need', 'required', 'urgent', 'acil', 'asap', 
            'deadline', 'son tarih', 'action required', 'yapılması gereken',
            'todo', 'to do', 'task', 'görev', 'complete', 'tamamla',
            'finish', 'bitir', 'submit', 'gönder', 'send', 'review', 'incele', 
            'approve', 'onayla', 'check', 'kontrol'
        ]
        
        # E-postada aksiyon kelimesi var mı?
        has_action = any(keyword in subject or keyword in body for keyword in action_keywords)
        
        if has_action:
            # Öncelik belirle
            priority = 'medium'
            if any(word in subject or word in body for word in ['urgent', 'acil', 'asap', 'critical', 'kritik', 'important', 'önemli']):
                priority = 'high'
            elif any(word in subject or word in body for word in ['when possible', 'mümkünse', 'low priority', 'düşük öncelik', 'fyi']):
                priority = 'low'
            
            # Bitiş tarihi çıkar
            due_date = self._extract_date_from_text(body)
            
            # Görev oluştur
            task = {
                'title': email_data.get('subject', '')[:200],
                'description': email_data['snippet'][:500],
                'email_id': email_data.get('id'),
                'email_subject': email_data.get('subject', ''),
                'email_from': email_data.get('from', ''),
                'priority': priority,
                'due_date': due_date,
                'status': 'pending',
                'tags': []
            }
            
            tasks.append(task)
        
        return tasks
    
    def _extract_date_from_text(self, text):
        """Metinden tarih çıkar - geliştirilmiş"""
        if not text:
            return datetime.now() + timedelta(days=7)
        
        text_lower = text.lower()
        
        # Tarih pattern'leri (Türkçe ve İngilizce)
        patterns = [
            # 01/12/2024, 01-12-2024
            (r'(\d{1,2})[/-](\d{1,2})[/-](\d{4})', lambda m: datetime(int(m.group(3)), int(m.group(2)), int(m.group(1)))),
            # 2024-12-01
            (r'(\d{4})[/-](\d{1,2})[/-](\d{1,2})', lambda m: datetime(int(m.group(1)), int(m.group(2)), int(m.group(3)))),
            # 1 Aralık 2024, 1 December 2024
            (r'(\d{1,2})\s+(ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık|january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{4})', 
             self._parse_month_date),
        ]
        
        for pattern, parser in patterns:
            match = re.search(pattern, text_lower)
            if match:
                try:
                    return parser(match)
                except:
                    pass
        
        # Göreceli tarihler
        if 'yarın' in text_lower or 'tomorrow' in text_lower:
            return datetime.now() + timedelta(days=1)
        elif 'bugün' in text_lower or 'today' in text_lower:
            return datetime.now()
        elif 'önümüzdeki hafta' in text_lower or 'next week' in text_lower:
            return datetime.now() + timedelta(days=7)
        elif any(word in text_lower for word in ['urgent', 'acil', 'asap']):
            return datetime.now() + timedelta(days=2)
        elif any(word in text_lower for word in ['week', 'hafta']):
            return datetime.now() + timedelta(days=7)
        elif any(word in text_lower for word in ['month', 'ay']):
            return datetime.now() + timedelta(days=30)
        
        # Varsayılan: 7 gün
        return datetime.now() + timedelta(days=7)
    
    def _parse_month_date(self, match):
        """Ay isimli tarihleri parse et"""
        months_tr = {
            'ocak': 1, 'şubat': 2, 'mart': 3, 'nisan': 4, 'mayıs': 5, 'haziran': 6,
            'temmuz': 7, 'ağustos': 8, 'eylül': 9, 'ekim': 10, 'kasım': 11, 'aralık': 12
        }
        months_en = {
            'january': 1, 'february': 2, 'march': 3, 'april': 4, 'may': 5, 'june': 6,
            'july': 7, 'august': 8, 'september': 9, 'october': 10, 'november': 11, 'december': 12
        }
        
        day = int(match.group(1))
        month_str = match.group(2).lower()
        year = int(match.group(3))
        
        month = months_tr.get(month_str) or months_en.get(month_str)
        
        if month:
            return datetime(year, month, day)
        
        return datetime.now() + timedelta(days=7)
    
    def _extract_datetime_from_text(self, text):
        """Tarih ve saat bilgisini çıkar"""
        # Saat pattern'i: 14:30, 14.30, 2:30 PM
        time_patterns = [
            r'(\d{1,2}):(\d{2})',
            r'(\d{1,2})\.(\d{2})',
        ]
        
        for pattern in time_patterns:
            match = re.search(pattern, text)
            if match:
                return match.group(0)
        
        return None
    
    def _parse_meeting_datetime(self, text):
        """Toplantı tarih ve saatini parse et"""
        # Önce tarih bul
        date = self._extract_date_from_text(text)
        
        # Sonra saat bul
        time_match = re.search(r'(\d{1,2}):(\d{2})', text)
        if time_match:
            hour = int(time_match.group(1))
            minute = int(time_match.group(2))
            
            try:
                date = date.replace(hour=hour, minute=minute)
            except:
                pass
        
        return date
    
    def _parse_due_date(self, date_str):
        """Bitiş tarihi string'ini parse et"""
        if not date_str or date_str == 'null' or date_str == 'None':
            return datetime.now() + timedelta(days=7)
        
        try:
            return datetime.strptime(date_str, '%Y-%m-%d')
        except:
            try:
                return datetime.strptime(date_str, '%d/%m/%Y')
            except:
                return datetime.now() + timedelta(days=7)
    
    def _call_openai_api(self, prompt):
        """OpenAI API çağrısı"""
        response = openai.chat.completions.create(
            model="gpt-4-turbo-preview",
            messages=[
                {"role": "system", "content": self._get_system_prompt()},
                {"role": "user", "content": prompt}
            ],
            temperature=0.3,
            max_tokens=1000
        )
        return response.choices[0].message.content
    
    def _call_gemini_api(self, prompt):
        """Google Gemini API çağrısı"""
        if not self.gemini_model:
            raise Exception("Gemini model yapılandırılmamış")
        
        # System prompt'u prompt'a ekle
        full_prompt = f"{self._get_system_prompt()}\n\n{prompt}"
        
        # Gemini API'ye istek gönder
        response = self.gemini_model.generate_content(full_prompt)
        return response.text
    
    def get_provider_info(self):
        """Kullanılan AI provider bilgisini döndür"""
        info = {
            'provider': self.provider,
            'available': self.api_key is not None
        }
        
        if self.provider == 'openai':
            info['model'] = 'gpt-4-turbo-preview'
        elif self.provider == 'gemini':
            info['model'] = 'gemini-pro'
        
        return info
    
    def parse_free_text_task(self, free_text: str) -> Optional[Dict]:
        """
        Serbest metinden görev oluştur - AI ile parse et
        
        Args:
            free_text: Kullanıcının girdiği serbest metin
            
        Returns:
            Dict: Parse edilmiş görev verisi veya None
        """
        if not self.api_key:
            return None
        
        prompt = f"""
Aşağıdaki metni analiz et ve bir görev (task) oluşturmak için gerekli bilgileri çıkar.

Metin: "{free_text}"

Çıkarılacak bilgiler:
1. title (başlık): Görevin kısa özeti (max 100 karakter)
2. description (açıklama): Detaylı açıklama
3. priority (öncelik): low, medium veya high
4. category (kategori): general, invoice, test, meeting, development, review veya urgent
5. due_date (son tarih): Eğer tarih/gün belirtilmişse (YYYY-MM-DD formatında), yoksa 7 gün sonrası
6. project_name (proje): Eğer belirtilmişse
7. assignee (atanan kişi): Eğer isim belirtilmişse

JSON formatında döndür:
{{
    "title": "...",
    "description": "...",
    "priority": "medium",
    "category": "general",
    "due_date": "YYYY-MM-DD",
    "project_name": null,
    "assignee": null,
    "status": "pending",
    "progress": 0,
    "confidence": 0.9
}}

SADECE JSON döndür, başka hiçbir şey yazma!
"""
        
        try:
            if self.provider == 'openai':
                response = openai.ChatCompletion.create(
                    model="gpt-4-turbo-preview",
                    messages=[
                        {"role": "system", "content": "Sen bir görev (task) analizi yapan asistansın. Sadece JSON formatında yanıt ver."},
                        {"role": "user", "content": prompt}
                    ],
                    temperature=0.3,
                    max_tokens=500
                )
                
                content = response.choices[0].message.content.strip()
                
            elif self.provider == 'gemini' and self.gemini_model:
                response = self.gemini_model.generate_content(prompt)
                content = response.text.strip()
            
            else:
                return None
            
            # JSON parse et
            # JSON formatını temizle (markdown code block varsa kaldır)
            if '```json' in content:
                content = content.split('```json')[1].split('```')[0].strip()
            elif '```' in content:
                content = content.split('```')[1].split('```')[0].strip()
            
            task_data = json.loads(content)
            
            # Due date'i datetime'a çevir
            if task_data.get('due_date'):
                try:
                    task_data['due_date'] = datetime.strptime(task_data['due_date'], '%Y-%m-%d')
                except:
                    task_data['due_date'] = datetime.now() + timedelta(days=7)
            else:
                task_data['due_date'] = datetime.now() + timedelta(days=7)
            
            # Varsayılanları ekle
            task_data.setdefault('status', 'pending')
            task_data.setdefault('progress', 0)
            task_data.setdefault('confidence', 0.9)
            
            return task_data
            
        except Exception as e:
            print(f"Serbest metin parse hatası: {str(e)}")
            return None



