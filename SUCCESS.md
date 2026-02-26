# 🎉 Email Task Manager - Kurulum Tamamlandı!

## ✅ Başarıyla Kuruldu

Uygulama şu anda çalışıyor ve erişilebilir durumda:
- 🌐 **Yerel URL:** http://localhost:8502
- 📱 **Ağ URL:** http://172.20.100.99:8502

## 📊 Demo Verileri

8 adet demo görev başarıyla oluşturuldu ve hazır:
- ✅ Sprint Retrospektifi Yap (Tamamlandı)
- 🔄 Yeni Özellik Demo Hazırla (Devam Ediyor)
- 🔄 Ekip Eğitimi Organize Et (Devam Ediyor)
- ⏳ Proje Raporunu Hazırla (Bekliyor - Yüksek Öncelik)
- ⏳ Kod İncelemesi Yap (Bekliyor)
- ⏳ Müşteri Toplantısı Planla (Bekliyor)
- ⏳ Dokümentasyon Güncelle (Bekliyor)
- ⏳ Sunucu Performans Analizi (Bekliyor)

## 🎯 Şimdi Ne Yapabilirsiniz?

### 1. Dashboard'u İnceleyin
- Sol menüden "📊 Dashboard" seçin
- Görev istatistiklerini görün
- Grafikler ve dağılımları inceleyin

### 2. Görevleri Yönetin
- "📋 Görevler" sayfasına gidin
- Görevleri filtreleyin (durum, öncelik)
- Görev durumlarını güncelleyin
- Görevleri silin

### 3. Yeni Görev Ekleyin
- "➕ Yeni Görev" sayfasından
- Manuel görev oluşturun
- Öncelik ve bitiş tarihi belirleyin

### 4. Gmail Entegrasyonu (Opsiyonel)

#### Adım 1: Google Cloud Console Kurulumu
1. https://console.cloud.google.com/ adresine gidin
2. Yeni proje oluşturun: "Email Task Manager"
3. Gmail API'yi etkinleştirin
4. OAuth Client ID oluşturun (Desktop App)
5. `credentials.json` dosyasını indirin
6. Dosyayı proje dizinine koyun: `C:\Users\Osman KOBAT\email-task-manager\`

#### Adım 2: Gmail Bağlantısı
- Sol menüden "🔐 Gmail Bağlantısı Kur" butonuna tıklayın
- Tarayıcıda Google hesabınızla giriş yapın
- İzinleri onaylayın

#### Adım 3: E-postaları Senkronize Et
- "🔄 E-postaları Senkronize Et" butonuna tıklayın
- Son 7 günün e-postaları analiz edilecek
- Otomatik görevler oluşturulacak

## 🤖 AI Analizi (Opsiyonel)

Daha akıllı görev çıkarma için OpenAI API kullanabilirsiniz:

1. `.env` dosyası oluşturun (proje dizininde)
```env
OPENAI_API_KEY=sk-your-api-key-here
```

2. OpenAI API anahtarı almak için:
   - https://platform.openai.com/ adresine gidin
   - API Keys bölümünden yeni anahtar oluşturun

**Not:** API anahtarı olmadan da çalışır! Kural tabanlı analiz kullanılır.

## 🚀 Hızlı Komutlar

### Uygulamayı Başlatma
```bash
cd "C:\Users\Osman KOBAT\email-task-manager"
streamlit run app.py
```

veya

```bash
cd "C:\Users\Osman KOBAT\email-task-manager"
.\run.bat
```

### Demo Görevler
```bash
# Yeni demo görevler oluştur
python demo.py create

# Görevleri listele
python demo.py show

# Tüm görevleri sil
python demo.py clear
```

## 📁 Proje Yapısı

```
email-task-manager/
├── app.py              # Ana uygulama ⭐
├── demo.py             # Demo görev oluşturucu
├── run.bat             # Başlatma scripti
├── setup.bat           # Kurulum scripti
├── models/
│   └── database.py     # Veritabanı yönetimi
├── utils/
│   ├── gmail_client.py # Gmail API
│   └── ai_analyzer.py  # AI analiz
└── data/
    └── tasks.db        # SQLite veritabanı ✅
```

## 🎨 Özellikler

- ✅ **Dashboard**: Görsel istatistikler ve grafikler
- ✅ **Görev Yönetimi**: Oluştur, düzenle, sil
- ✅ **Filtreleme**: Durum ve önceliğe göre
- ✅ **Öncelik Sistemi**: Yüksek (🔴), Orta (🟡), Düşük (🟢)
- ✅ **Durum Takibi**: Bekliyor, Devam Ediyor, Tamamlandı
- ⏳ **Gmail Entegrasyonu**: Credentials gerekli
- ⏳ **AI Analizi**: OpenAI API key gerekli (opsiyonel)

## 🔧 Sorun Giderme

### Port Değiştirme
Eğer port 8502 meşgulse:
```bash
streamlit run app.py --server.port 8503
```

### Veritabanını Sıfırlama
```bash
del data\tasks.db
python demo.py create
```

### Paket Eksikliği
```bash
pip install -r requirements.txt
```

## 📖 Dokümantasyon

- **README.md**: Detaylı kurulum ve kullanım
- **QUICKSTART.md**: Hızlı başlangıç kılavuzu
- **TEST.md**: Test ve demo bilgileri

## 🎓 Nasıl Kullanılır?

### Görev Ekleme
1. Sol menüden "➕ Yeni Görev"
2. Başlık ve açıklama girin
3. Öncelik seçin
4. Bitiş tarihi belirleyin
5. "📌 Görevi Ekle" butonuna tıklayın

### Görev Güncelleme
1. "📋 Görevler" sayfasına gidin
2. Görev kartındaki dropdown'dan yeni durum seçin
3. Otomatik güncellenir

### Gmail Kullanımı
1. `credentials.json` alın (Google Cloud Console)
2. Sol menüden bağlantı kurun
3. E-postaları senkronize edin
4. Otomatik görevler oluşsun

## 🌟 İpuçları

- 📧 Gmail senkronizasyonu son 7 günün e-postalarını analiz eder
- 🤖 AI kullanmadan da görev çıkarma çalışır
- 📊 Dashboard her değişiklikte güncellenir
- 🔄 Senkronizasyon her çalıştırıldığında yeni görevler ekler
- ✅ Demo görevlerle hemen test edebilirsiniz

## 🎉 Başarılar!

Artık e-postalarınızı görevlere dönüştürebilir ve verimli bir şekilde yönetebilirsiniz!

---

**Destek için:**
- README.md'ye bakın
- GitHub issue açın
- Demo modunu deneyin

**Uygulama Çalışıyor:** http://localhost:8502
