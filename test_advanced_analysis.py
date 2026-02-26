"""
Gelişmiş Mail Analizi Test Senaryoları
Bu script, yeni AI analiz sistemini test eder.
"""

from utils.ai_analyzer import AITaskAnalyzer
from datetime import datetime
import json

# Test e-postaları
test_emails = [
    {
        "id": "test_001",
        "subject": "ABC Şirketi Fatura #12345 - Ödeme",
        "from": "muhasebe@abc.com",
        "snippet": "Fatura ödeme hatırlatması",
        "body": """
Sayın Yetkili,

ABC Şirketi olarak size gönderdiğimiz fatura bilgileri:

Fatura No: INV-12345
Tutar: 5.000 TL
Vade Tarihi: 15 Aralık 2024

Lütfen ödemeyi zamanında yapınız.

Saygılarımızla,
ABC Şirketi
        """
    },
    {
        "id": "test_002",
        "subject": "Regression Test - Sprint 24",
        "from": "qa@company.com",
        "snippet": "Test senaryoları",
        "body": """
Merhaba,

Sprint 24 için regression testleri:

Test Case #45: Login fonksiyonu
Test Case #46: Kullanıcı profili
Test Case #47: Ödeme sistemi

Bug #123 fix'i de kontrol edilmeli.

Lütfen yarına kadar tamamlayın.
        """
    },
    {
        "id": "test_003",
        "subject": "Proje Toplantısı - 28 Ekim 14:00",
        "from": "manager@company.com",
        "snippet": "Toplantı daveti",
        "body": """
Merhaba,

Proje durum toplantısı:

Tarih: 28 Ekim 2024
Saat: 14:00
Katılımcılar: Geliştirme Ekibi, QA, Proje Yöneticisi

Gündem:
- Sprint 24 değerlendirmesi
- Sprint 25 planlama
- Sorun ve çözümler

Zoom linki: https://zoom.us/j/123456789
        """
    },
    {
        "id": "test_004",
        "subject": "Feature #56 Geliştirme Talebi",
        "from": "product@company.com",
        "snippet": "Yeni özellik talebi",
        "body": """
Merhaba Ekip,

Feature #56 için geliştirme talebi:

Özellik: Kullanıcı export fonksiyonu
Gereksinimler:
- CSV export
- Excel export
- PDF export

Tahmini süre: 3 gün
Öncelik: Orta

Lütfen önümüzdeki hafta içinde tamamlayın.
        """
    },
    {
        "id": "test_005",
        "subject": "URGENT: Production Bug - Ödeme Sistemi",
        "from": "support@company.com",
        "snippet": "Acil hata",
        "body": """
ACİL!

Production'da kritik bug:

Bug #789: Ödeme sistemi çalışmıyor
Etki: Tüm kullanıcılar
Başlangıç: Bugün 10:00

Hemen fix gerekiyor!
        """
    },
    {
        "id": "test_006",
        "subject": "PR #234 Code Review",
        "from": "developer@company.com",
        "snippet": "Code review talebi",
        "body": """
Merhaba,

PR #234 için code review talebi:

Değişiklikler:
- User authentication iyileştirmesi
- Token refresh mekanizması
- Unit test'ler eklendi

Lütfen 2 gün içinde inceleyin.

PR Link: https://github.com/company/project/pull/234
        """
    }
]

def test_email_analysis():
    """Test e-posta analizini"""
    print("=" * 80)
    print("GELİŞMİŞ MAİL ANALİZİ TEST SENARYOLARI")
    print("=" * 80)
    print()
    
    # AI Analyzer oluştur
    analyzer = AITaskAnalyzer()
    
    results = {
        'total': len(test_emails),
        'success': 0,
        'failed': 0,
        'by_category': {}
    }
    
    for email in test_emails:
        print(f"\n{'='*80}")
        print(f"TEST: {email['subject']}")
        print(f"{'='*80}")
        
        try:
            # E-postayı analiz et
            tasks = analyzer.analyze_email_for_tasks(email)
            
            if tasks:
                results['success'] += 1
                print(f"✅ {len(tasks)} görev oluşturuldu\n")
                
                for idx, task in enumerate(tasks, 1):
                    print(f"Görev {idx}:")
                    print(f"  Başlık: {task['title']}")
                    print(f"  Kategori: {task.get('category', 'N/A')}")
                    print(f"  Öncelik: {task.get('priority', 'N/A')}")
                    print(f"  Güven Skoru: {task.get('confidence', 0):.2f}")
                    print(f"  Bitiş Tarihi: {task.get('due_date', 'N/A')}")
                    
                    if task.get('tags'):
                        print(f"  Etiketler: {', '.join(task['tags'])}")
                    
                    print(f"  Açıklama: {task['description'][:100]}...")
                    
                    # Kategori istatistik
                    category = task.get('category', 'unknown')
                    results['by_category'][category] = results['by_category'].get(category, 0) + 1
                    print()
            else:
                results['failed'] += 1
                print("❌ Görev oluşturulamadı")
        
        except Exception as e:
            results['failed'] += 1
            print(f"❌ HATA: {str(e)}")
    
    # Özet rapor
    print(f"\n{'='*80}")
    print("TEST SONUÇLARI")
    print(f"{'='*80}")
    print(f"Toplam Test: {results['total']}")
    print(f"Başarılı: {results['success']}")
    print(f"Başarısız: {results['failed']}")
    print(f"Başarı Oranı: {(results['success']/results['total']*100):.1f}%")
    
    if results['by_category']:
        print(f"\nKategori Dağılımı:")
        for category, count in sorted(results['by_category'].items()):
            print(f"  {category}: {count} görev")
    
    print(f"\n{'='*80}\n")

def test_category_detection():
    """Kategori tespitini test et"""
    print("=" * 80)
    print("KATEGORİ TESPİT TESTİ")
    print("=" * 80)
    print()
    
    analyzer = AITaskAnalyzer()
    
    for email in test_emails:
        category, confidence = analyzer._detect_category(email)
        
        print(f"E-posta: {email['subject'][:50]}...")
        print(f"  Kategori: {category}")
        print(f"  Güven: {confidence:.2f}")
        
        # Beklenen kategoriyi kontrol et
        expected_categories = {
            "test_001": "invoice",
            "test_002": "test",
            "test_003": "meeting",
            "test_004": "development",
            "test_005": "urgent",
            "test_006": "review"
        }
        
        expected = expected_categories.get(email['id'])
        if expected and category == expected:
            print("  ✅ Doğru tespit")
        elif expected:
            print(f"  ⚠️  Beklenen: {expected}, Bulunan: {category}")
        
        print()

def test_date_extraction():
    """Tarih çıkarma testi"""
    print("=" * 80)
    print("TARİH ÇIKARMA TESTİ")
    print("=" * 80)
    print()
    
    analyzer = AITaskAnalyzer()
    
    test_texts = [
        ("Vade tarihi: 15 Aralık 2024", "2024-12-15"),
        ("Lütfen yarına kadar tamamlayın", "yarın"),
        ("Önümüzdeki hafta içinde", "7 gün"),
        ("Acil! Hemen gerekli", "2 gün"),
        ("2 gün içinde inceleyin", "2 gün"),
        ("28 Ekim 2024 tarihinde", "2024-10-28"),
    ]
    
    for text, expected in test_texts:
        date = analyzer._extract_date_from_text(text)
        print(f"Metin: {text}")
        print(f"  Çıkarılan: {date.strftime('%Y-%m-%d')}")
        print(f"  Beklenen: {expected}")
        print()

if __name__ == "__main__":
    print("\n🚀 GELİŞMİŞ MAİL ANALİZİ TEST PAKETİ\n")
    
    # Test senaryolarını çalıştır
    test_category_detection()
    print("\n")
    test_date_extraction()
    print("\n")
    test_email_analysis()
    
    print("✅ Tüm testler tamamlandı!\n")
