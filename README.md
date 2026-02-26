# 📧 Email Task Manager Pro

Gmail entegrasyonlu, AI destekli görev yönetimi ve hatırlatıcı uygulaması. E-postalarınızı otomatik olarak analiz eder ve eylem gerektiren görevleri çıkarır.

## 🌟 Özellikler

- ✉️ **Gmail Entegrasyonu**: Gmail hesabınızdan e-postaları otomatik çeker
- 🤖 **Çift AI Desteği**: OpenAI GPT-4 veya Google Gemini ile e-postalardan görev çıkarma
- 📋 **Gelişmiş Görev Yönetimi**: Notlar, dosya ekleme, versiyon takibi
- 🎯 **Akıllı Kategorizasyon**: Fatura, test, toplantı, geliştirme otomatik tespiti
- ⏰ **Hatırlatıcılar**: Tarih bazlı görev takibi
- 📊 **Dashboard**: Görsel istatistikler ve grafikler
- 💬 **Görev Notları**: Her göreve not ve yorum ekleme
- 📎 **Dosya Ekleme**: Görevlere dosya yükleme ve yönetme
- 📜 **Versiyon Geçmişi**: Tüm değişiklikleri takip etme
- 🤖 **GitHub Copilot**: Kod üretimi ve görev önerileri
- 🎨 **Modern Arayüz**: Streamlit ile kullanıcı dostu arayüz

## 📋 Gereksinimler

- Python 3.8+
- Gmail hesabı
- Google Cloud Console projesi (Gmail API için)
- OpenAI API anahtarı VEYA Google Gemini API anahtarı (AI analizi için)

## 🚀 Kurulum

### 1. Projeyi İndirin

```bash
git clone <repo-url>
cd email-task-manager
```

### 2. Sanal Ortam Oluşturun

```bash
python -m venv venv
```

**Windows:**
```bash
venv\Scripts\activate
```

**Linux/Mac:**
```bash
source venv/bin/activate
```

### 3. Bağımlılıkları Yükleyin

```bash
pip install -r requirements.txt
```

### 4. Gmail API Kurulumu

1. [Google Cloud Console](https://console.cloud.google.com/) 'a gidin
2. Yeni bir proje oluşturun veya mevcut projeyi seçin
3. **API'ler ve Hizmetler** > **Kütüphane** bölümüne gidin
4. "Gmail API"yi arayın ve etkinleştirin
5. **Kimlik Bilgileri** > **Kimlik Bilgisi Oluştur** > **OAuth İstemci Kimliği**
6. Uygulama türü olarak **Masaüstü Uygulaması** seçin
7. `credentials.json` dosyasını indirin
8. İndirilen dosyayı proje ana dizinine koyun

### 5. Ortam Değişkenlerini Ayarlayın

```bash
# .env.example dosyasını .env olarak kopyalayın
copy .env.example .env

# .env dosyasını düzenleyin ve API anahtarlarınızı girin
```

**.env dosyası:**
```env
OPENAI_API_KEY=sk-your-openai-api-key-here
DATABASE_URL=sqlite:///data/tasks.db
```

> **Not:** OpenAI API anahtarı opsiyoneldir. Yoksa kural tabanlı görev çıkarma kullanılır.

## 🎮 Kullanım

### Uygulamayı Başlatın

```bash
streamlit run app.py
```

Tarayıcınızda otomatik olarak `http://localhost:8501` açılacaktır.

### İlk Kullanım

1. **Gmail Bağlantısı Kurun**
   - Sol menüden "Gmail Bağlantısı Kur" butonuna tıklayın
   - Google hesabınızla giriş yapın
   - İzinleri onaylayın

2. **E-postaları Senkronize Edin**
   - "E-postaları Senkronize Et" butonuna tıklayın
   - Son 7 günün e-postaları analiz edilecek
   - Görevler otomatik oluşturulacak

3. **Görevleri Yönetin**
   - Dashboard'da genel durumu görün
   - Görevler sayfasında detaylı liste
   - Durum ve öncelik filtrelemeleri yapın
   - Görev durumlarını güncelleyin

## 📁 Proje Yapısı

```
email-task-manager/
├── app.py                  # Ana Streamlit uygulaması
├── requirements.txt        # Python bağımlılıkları
├── .env.example           # Örnek ortam değişkenleri
├── .gitignore             # Git ignore dosyası
├── models/
│   └── database.py        # Veritabanı modelleri ve yönetimi
├── utils/
│   ├── gmail_client.py    # Gmail API istemcisi
│   └── ai_analyzer.py     # AI görev analizi
└── data/
    └── tasks.db           # SQLite veritabanı (otomatik oluşturulur)
```

## 🔧 Özelleştirme

### AI Analiz Ayarları

`utils/ai_analyzer.py` dosyasında:
- Model seçimi (gpt-3.5-turbo, gpt-4, vb.)
- Prompt özelleştirme
- Kural tabanlı filtreleme

### E-posta Filtreleri

`utils/gmail_client.py` dosyasında:
- Tarih aralığı değiştirme
- Kategori filtreleme
- Maksimum e-posta sayısı

### Veritabanı

SQLite yerine PostgreSQL kullanmak için:
```python
DATABASE_URL=postgresql://user:pass@localhost/dbname
```

## 📊 Özellikler Detayı

### Dashboard
- Toplam görev sayısı
- Durum bazlı görev dağılımı
- Öncelik dağılımı
- Pasta ve bar grafikleri

### Görev Yönetimi
- Filtreleme (durum, öncelik)
- Sıralama (tarih, öncelik, bitiş tarihi)
- Durum güncelleme
- Görev silme

### AI Analizi
- Görev başlığı çıkarma
- Açıklama oluşturma
- Öncelik belirleme
- Bitiş tarihi tahmini

## 🔒 Güvenlik

- Gmail API OAuth 2.0 ile güvenli kimlik doğrulama
- Token'lar `token.json` dosyasında saklanır
- API anahtarları `.env` dosyasında (git'e eklenmez)
- Hassas veriler `.gitignore`'da

## 🐛 Sorun Giderme

### Gmail API Hatası
```
FileNotFoundError: credentials.json not found
```
**Çözüm:** Google Cloud Console'dan credentials.json indirin ve proje dizinine koyun.

### OpenAI API Hatası
```
AuthenticationError: Invalid API key
```
**Çözüm:** `.env` dosyasında geçerli bir OpenAI API anahtarı belirtin veya kural tabanlı analiz kullanın.

### Import Hatası
```
ModuleNotFoundError: No module named 'streamlit'
```
**Çözüm:** `pip install -r requirements.txt` komutunu çalıştırın.

## 📝 Lisans

MIT License

## 🤝 Katkıda Bulunma

1. Fork yapın
2. Feature branch oluşturun (`git checkout -b feature/amazing-feature`)
3. Değişikliklerinizi commit edin (`git commit -m 'Add amazing feature'`)
4. Branch'inizi push edin (`git push origin feature/amazing-feature`)
5. Pull Request açın

## 📧 İletişim

Sorularınız için issue açabilirsiniz.

## 🙏 Teşekkürler

- Streamlit - Web framework
- Google Gmail API - E-posta entegrasyonu
- OpenAI - AI analizi
- SQLAlchemy - ORM

---

**Not:** Bu uygulama Gmail e-postalarınıza erişim izni gerektirir. Yalnızca güvendiğiniz cihazlarda kullanın.
