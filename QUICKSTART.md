# Quick Start Guide - Email Task Manager

## Hızlı Başlangıç (Windows)

### 1. Python Kurulumu Kontrolü
```powershell
python --version
```
Python 3.8 veya üzeri gereklidir. Yoksa [python.org](https://www.python.org/downloads/) adresinden indirin.

### 2. Sanal Ortam ve Kurulum
```powershell
# Sanal ortam oluştur
python -m venv venv

# Aktif et
.\venv\Scripts\activate

# Bağımlılıkları yükle
pip install -r requirements.txt
```

### 3. Gmail API Kurulumu

**Adım 1: Google Cloud Console**
1. https://console.cloud.google.com/ 'a gidin
2. Yeni proje oluşturun: "Email Task Manager"

**Adım 2: Gmail API Etkinleştirme**
1. Sol menüden "API'ler ve Hizmetler" > "Kütüphane"
2. "Gmail API" arayın ve "Etkinleştir"

**Adım 3: OAuth İzinleri**
1. "API'ler ve Hizmetler" > "OAuth onay ekranı"
2. "Harici" seçin ve "Oluştur"
3. Uygulama adı: "Email Task Manager"
4. E-posta adresi: kendi e-postanız
5. "Kaydet ve Devam Et"

**Adım 4: Kimlik Bilgileri**
1. "Kimlik Bilgileri" > "Kimlik Bilgisi Oluştur" > "OAuth İstemci Kimliği"
2. Uygulama türü: "Masaüstü Uygulaması"
3. Ad: "Email Task Manager Client"
4. "Oluştur"
5. JSON dosyasını indirin
6. Dosyayı `credentials.json` olarak proje dizinine kaydedin

### 4. AI Provider Kurulumu

**Seçenek 1: OpenAI (GPT-4)**
1. https://platform.openai.com/api-keys adresine gidin
2. API anahtarı oluşturun
3. `.env` dosyasına ekleyin: `OPENAI_API_KEY=sk-...`

**Seçenek 2: Google Gemini (Önerilen - Ücretsiz Tier)**
1. https://makersuite.google.com/app/apikey adresine gidin
2. API anahtarı oluşturun
3. `.env` dosyasına ekleyin: `GEMINI_API_KEY=your-key-here`

```powershell
# .env dosyası oluştur
copy .env.example .env
```

**.env içeriği:**
```env
# AI Provider seçimi: openai veya gemini
AI_PROVIDER=gemini

# Google Gemini API Key (Önerilen - ücretsiz tier mevcut)
GEMINI_API_KEY=your-gemini-key-here

# OpenAI API Key (Alternatif - daha güçlü ama ücretli)
OPENAI_API_KEY=sk-your-key-here

# Database
DATABASE_URL=sqlite:///data/tasks.db
```

**Not:** API anahtarı olmadan da çalışır, ancak AI destekli analiz yapılmaz (kural tabanlı analiz kullanılır).

### 5. Uygulamayı Başlat

```powershell
streamlit run app.py
```

Tarayıcıda otomatik olarak açılacak: http://localhost:8501

### 6. İlk Kullanım

1. Sol menüden **"Gmail Bağlantısı Kur"** butonuna tıklayın
2. Tarayıcıda Google hesabınızla giriş yapın
3. İzinleri onaylayın
4. **"E-postaları Senkronize Et"** ile e-postalarınızı analiz edin
5. Dashboard'dan görevlerinizi görüntüleyin

## Sık Sorulan Sorular

### OpenAI API anahtarı olmadan çalışır mı?
✅ Evet! AI analizi yerine kural tabanlı görev çıkarma kullanılır.

### Hangi e-postalar analiz edilir?
📧 Son 7 günün e-postaları (promosyon ve sosyal medya hariç)

### Verilerim güvende mi?
🔒 Evet! Tüm veriler yerel SQLite veritabanında saklanır.

### Gmail şifremi girmem gerekir mi?
❌ Hayır! OAuth 2.0 ile güvenli giriş yapılır.

## Kısayollar

| Komut | Açıklama |
|-------|----------|
| `streamlit run app.py` | Uygulamayı başlat |
| `Ctrl+C` | Uygulamayı durdur |
| `deactivate` | Sanal ortamdan çık |

## Yardım

Sorun yaşıyorsanız:
1. README.md'deki "Sorun Giderme" bölümüne bakın
2. GitHub'da issue açın
3. Logları kontrol edin

## İleri Seviye

### PostgreSQL Kullanımı
```env
DATABASE_URL=postgresql://user:pass@localhost:5432/email_tasks
```

### Docker ile Çalıştırma
```dockerfile
# Dockerfile oluşturup
docker build -t email-task-manager .
docker run -p 8501:8501 email-task-manager
```

---

Başarılar! 🚀
