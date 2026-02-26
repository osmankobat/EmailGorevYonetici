"""
Otomatik Email Yanıtlama - AI ile email yanıtı oluşturma ve gönderme
"""
import base64
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart


class EmailResponder:
    def __init__(self, gmail_client, ai_analyzer):
        """
        Args:
            gmail_client: GmailClient instance
            ai_analyzer: AITaskAnalyzer instance
        """
        self.gmail_client = gmail_client
        self.ai_analyzer = ai_analyzer
        
        # Yanıt şablonları
        self.templates = {
            'kabul': {
                'name': '✅ Kabul / Onay',
                'prompt_template': 'Nazikçe kabul eden ve onaylayan bir yanıt yaz.'
            },
            'ret': {
                'name': '❌ Red / İptal',
                'prompt_template': 'Kibarca red eden ve açıklama yapan bir yanıt yaz.'
            },
            'bilgi': {
                'name': 'ℹ️ Bilgi Verme',
                'prompt_template': 'Detaylı bilgi veren profesyonel bir yanıt yaz.'
            },
            'soru': {
                'name': '❓ Soru Sorma',
                'prompt_template': 'Ek bilgi talep eden bir yanıt yaz.'
            },
            'tesekkur': {
                'name': '🙏 Teşekkür',
                'prompt_template': 'Teşekkür eden ve takdir ifade eden bir yanıt yaz.'
            },
            'hatirlatma': {
                'name': '⏰ Hatırlatma',
                'prompt_template': 'Nazikçe hatırlatan bir yanıt yaz.'
            },
            'ozel': {
                'name': '✍️ Özel Mesaj',
                'prompt_template': None  # Kullanıcı kendi prompt'unu yazacak
            }
        }
    
    def generate_reply(self, email_data, template_key='bilgi', custom_prompt=None, tone='professional'):
        """
        AI ile email yanıtı oluştur
        
        Args:
            email_data: Email verisi (subject, from, body)
            template_key: Şablon anahtarı
            custom_prompt: Özel prompt (template_key='ozel' ise)
            tone: Ton (professional, friendly, formal)
            
        Returns:
            str: Oluşturulan yanıt metni
        """
        if not self.ai_analyzer.api_key:
            return None
        
        # Ton açıklamaları
        tone_descriptions = {
            'professional': 'profesyonel ve resmi bir dille',
            'friendly': 'samimi ve arkadaşça bir dille',
            'formal': 'çok resmi ve kurumsal bir dille'
        }
        
        # Prompt oluştur
        if template_key == 'ozel' and custom_prompt:
            base_prompt = custom_prompt
        else:
            template = self.templates.get(template_key, self.templates['bilgi'])
            base_prompt = template['prompt_template']
        
        tone_desc = tone_descriptions.get(tone, 'profesyonel bir dille')
        
        prompt = f"""
Aşağıdaki email'e {tone_desc} bir yanıt yaz:

Konu: {email_data.get('subject', 'No Subject')}
Gönderen: {email_data.get('from', 'Unknown')}
İçerik: {email_data.get('body', '')[:500]}...

Yanıt talebi: {base_prompt}

Şu kurallara uy:
1. Doğrudan yanıt metnini ver, başka açıklama yapma
2. İmza ekleme (gönderen kendisi ekleyecek)
3. Maksimum 200 kelime
4. {tone_desc} yaz
5. Türkçe yaz (email dili ne olursa olsun)

Yanıt:
"""
        
        try:
            if self.ai_analyzer.provider == 'openai':
                import openai
                response = openai.ChatCompletion.create(
                    model="gpt-4-turbo-preview",
                    messages=[
                        {"role": "system", "content": "Sen profesyonel email yanıtları yazan bir asistansın."},
                        {"role": "user", "content": prompt}
                    ],
                    temperature=0.7,
                    max_tokens=500
                )
                reply_text = response.choices[0].message.content.strip()
                
            elif self.ai_analyzer.provider == 'gemini' and self.ai_analyzer.gemini_model:
                response = self.ai_analyzer.gemini_model.generate_content(prompt)
                reply_text = response.text.strip()
            else:
                return None
            
            return reply_text
            
        except Exception as e:
            print(f"Yanıt oluşturma hatası: {str(e)}")
            return None
    
    def send_reply(self, to_email, subject, body, original_message_id=None, signature=None):
        """
        Email yanıtını gönder
        
        Args:
            to_email: Alıcı email adresi
            subject: Konu (genelde "Re: " ile başlar)
            body: Yanıt metni
            original_message_id: Orijinal mesaj ID (thread için)
            signature: İmza (opsiyonel)
            
        Returns:
            bool: Başarılı ise True
        """
        try:
            # Gmail servisi olmalı
            if not self.gmail_client.service:
                self.gmail_client.authenticate()
            
            # Email mesajı oluştur
            message = MIMEMultipart()
            message['to'] = to_email
            message['subject'] = subject if subject.startswith('Re:') else f'Re: {subject}'
            
            # Thread için header'lar
            if original_message_id:
                message['In-Reply-To'] = original_message_id
                message['References'] = original_message_id
            
            # Body ekle
            full_body = body
            if signature:
                full_body += f"\n\n---\n{signature}"
            
            message.attach(MIMEText(full_body, 'plain'))
            
            # Base64 encode
            raw_message = base64.urlsafe_b64encode(message.as_bytes()).decode()
            
            # Gönder
            sent_message = self.gmail_client.service.users().messages().send(
                userId='me',
                body={'raw': raw_message}
            ).execute()
            
            return True
            
        except Exception as e:
            print(f"Email gönderme hatası: {str(e)}")
            return False
    
    def create_draft(self, to_email, subject, body, signature=None):
        """
        Email taslağı oluştur (göndermeden önce düzenlenebilir)
        
        Args:
            to_email: Alıcı email adresi
            subject: Konu
            body: Yanıt metni
            signature: İmza (opsiyonel)
            
        Returns:
            bool: Başarılı ise True
        """
        try:
            if not self.gmail_client.service:
                self.gmail_client.authenticate()
            
            # Email mesajı oluştur
            message = MIMEMultipart()
            message['to'] = to_email
            message['subject'] = subject if subject.startswith('Re:') else f'Re: {subject}'
            
            # Body ekle
            full_body = body
            if signature:
                full_body += f"\n\n---\n{signature}"
            
            message.attach(MIMEText(full_body, 'plain'))
            
            # Base64 encode
            raw_message = base64.urlsafe_b64encode(message.as_bytes()).decode()
            
            # Draft oluştur
            draft = self.gmail_client.service.users().drafts().create(
                userId='me',
                body={'message': {'raw': raw_message}}
            ).execute()
            
            return True
            
        except Exception as e:
            print(f"Taslak oluşturma hatası: {str(e)}")
            return False
    
    def get_email_thread(self, message_id):
        """
        Email thread'ini getir
        
        Args:
            message_id: Mesaj ID
            
        Returns:
            list: Thread'deki tüm mesajlar
        """
        try:
            if not self.gmail_client.service:
                self.gmail_client.authenticate()
            
            # Mesajı al
            message = self.gmail_client.service.users().messages().get(
                userId='me',
                id=message_id,
                format='full'
            ).execute()
            
            # Thread ID'yi al
            thread_id = message.get('threadId')
            
            if not thread_id:
                return [message]
            
            # Thread'i al
            thread = self.gmail_client.service.users().threads().get(
                userId='me',
                id=thread_id
            ).execute()
            
            return thread.get('messages', [])
            
        except Exception as e:
            print(f"Thread getirme hatası: {str(e)}")
            return []
