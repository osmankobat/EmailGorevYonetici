# 🚀 Google Gemini - Hızlı Başlangıç

## 3 Adımda Gemini Kurulumu

### 1️⃣ API Anahtarı Al (2 dakika)

1. [Google AI Studio](https://makersuite.google.com/app/apikey) adresine git
2. Google hesabınla giriş yap
3. **"Get API Key"** butonuna tıkla
4. **"Create API key in new project"** seç
5. API anahtarını kopyala (örn: `AIzaSy...`)

### 2️⃣ Uygulamada Yapılandır (1 dakika)

**Yöntem A: Uygulama İçinden (En Kolay)**

1. Uygulamayı başlat: `run.bat`
2. Sol menüden **"⚙️ Ayarlar"** sayfasına git
3. **"Google Gemini"** seçeneğini işaretle
4. API anahtarını yapıştır
5. **"💾 Ayarları Kaydet ve Uygula"** butonuna tıkla
6. ✅ Hazırsın!

**Yöntem B: .env Dosyası**

```env
AI_PROVIDER=gemini
GEMINI_API_KEY=AIzaSy...
```

### 3️⃣ Test Et (30 saniye)

1. Sol menüden **"E-postaları Senkronize Et"** butonuna tıkla
2. Gemini e-postalarını analiz edecek
3. Dashboard'da görevleri gör
4. 🎉 Başarılı!

## ⚡ Neden Gemini?

✅ **Ücretsiz Tier**: Ayda 60 istek/dakika ücretsiz
✅ **Hızlı**: GPT-4'den 2-3x daha hızlı
✅ **Türkçe**: Mükemmel Türkçe desteği
✅ **Kolay**: Kredi kartı gerektirmez

## 🔄 OpenAI'den Gemini'ye Geçiş

Mevcut OpenAI kullanıyorsanız:

1. Ayarlar sayfasında **"Google Gemini"** seç
2. Gemini API anahtarı gir
3. Kaydet
4. Hepsi bu! 🚀

## 🆘 Sorun mu Yaşıyorsun?

### "API Key Geçersiz" Hatası

- API anahtarını doğru kopyaladığından emin ol
- Google AI Studio'da anahtarın aktif olduğunu kontrol et
- Yeni bir anahtar oluştur

### "Import google.generativeai" Hatası

```powershell
pip install google-generativeai
```

### Yavaş Çalışıyor

- İnternet bağlantını kontrol et
- API limitlerine takılmış olabilirsin (60 req/min)
- Birkaç dakika bekle ve tekrar dene

## 📚 Daha Fazla Bilgi

- Detaylı setup: `GEMINI_SETUP.md`
- Karşılaştırma: OpenAI vs Gemini
- API limitleri ve pricing
- Sorun giderme ipuçları

## 💡 İpuçları

1. **Test için mükemmel**: Ücretsiz tier çoğu kullanım için yeterli
2. **Batch işlemler**: Çok sayıda email için Gemini daha ekonomik
3. **Türkçe emailler**: Gemini Türkçe'de çok iyi
4. **Hibrit kullanım**: Basit emailler için Gemini, karmaşık olanlar için GPT-4

---

**⏱️ Toplam Süre**: ~3 dakika | **💰 Maliyet**: Ücretsiz | **🎯 Sonuç**: Çalışan AI destekli email analizi
