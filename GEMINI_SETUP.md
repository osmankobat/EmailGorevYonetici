# 🤖 Google Gemini API Entegrasyonu

Email Task Manager artık **Google Gemini AI** desteğiyle geliyor! OpenAI'ye alternatif olarak Google'ın güçlü Gemini Pro modelini kullanabilirsiniz.

## 🌟 Özellikler

### Gemini Pro Avantajları
- ⚡ **Hızlı yanıt süreleri**
- 💰 **Ekonomik maliyetler**
- 🌍 **Geniş dil desteği**
- 📊 **Güçlü analiz yetenekleri**
- 🔄 **Güncel bilgi**

### OpenAI GPT-4 Turbo Avantajları
- 🎯 **Daha detaylı analiz**
- 📝 **Karmaşık görev çıkarma**
- 🧠 **Daha iyi mantıksal çıkarım**
- 🔍 **Hassas kategorizasyon**

## 🚀 Kurulum

### 1. Gemini API Key Alma

1. [Google AI Studio](https://makersuite.google.com/app/apikey) adresine gidin
2. Google hesabınızla giriş yapın
3. "Get API Key" butonuna tıklayın
4. "Create API key in new project" seçin
5. API anahtarınızı kopyalayın

### 2. API Anahtarını Yapılandırma

#### Yöntem 1: .env Dosyası (Önerilen)
```bash
# .env dosyasını düzenleyin
GEMINI_API_KEY=your-gemini-api-key-here
AI_PROVIDER=gemini
```

#### Yöntem 2: Uygulama İçinden
1. Uygulamayı başlatın
2. "⚙️ Ayarlar" sayfasına gidin
3. "🔑 API Anahtarları" bölümünde "Google Gemini" seçin
4. API anahtarınızı girin
5. "💾 Ayarları Kaydet ve Uygula" butonuna tıklayın

### 3. Paketi Yükleme

```powershell
pip install google-generativeai
```

veya

```powershell
pip install -r requirements.txt
```

## 📖 Kullanım

### Provider Değiştirme

Uygulama içinden kolayca AI provider değiştirebilirsiniz:

1. **Ayarlar** sayfasına gidin
2. **AI Provider Seçimi** bölümünde tercihinizi seçin:
   - 🤖 **OpenAI (GPT-4)** - Daha güçlü analiz
   - 🔷 **Google Gemini** - Daha hızlı ve ekonomik
3. İlgili API anahtarını girin
4. **Kaydet ve Uygula** butonuna tıklayın

### Kod İçinde Kullanım

```python
from utils.ai_analyzer import AITaskAnalyzer

# OpenAI kullanımı
analyzer_openai = AITaskAnalyzer(
    api_key="sk-...",
    provider='openai'
)

# Gemini kullanımı
analyzer_gemini = AITaskAnalyzer(
    provider='gemini',
    gemini_api_key="your-gemini-key"
)

# Email analizi
tasks = analyzer_gemini.analyze_email_for_tasks(email_data)
```

## 🔄 Karşılaştırma

| Özellik | OpenAI GPT-4 | Google Gemini Pro |
|---------|--------------|-------------------|
| Hız | Orta | ⚡ Hızlı |
| Maliyet | Yüksek | 💰 Ekonomik |
| Analiz Kalitesi | 🎯 Çok İyi | İyi |
| Türkçe Desteği | İyi | ✅ Çok İyi |
| Kategori Tespiti | Çok İyi | İyi |
| Tarih Çıkarma | Çok İyi | İyi |
| Fatura Analizi | Çok İyi | İyi |
| API Limitleri | Sınırlı | 🔄 Geniş |

## 🎯 Hangi Senaryoda Hangisi?

### OpenAI GPT-4 kullanın eğer:
- ✅ Çok karmaşık email yapılarınız var
- ✅ Maksimum doğruluk gerekiyor
- ✅ Detaylı görev açıklamaları istiyorsanız
- ✅ İngilizce email'ler analiz ediyorsanız

### Google Gemini kullanın eğer:
- ✅ Hızlı yanıt gerekiyor
- ✅ Maliyeti minimize etmek istiyorsanız
- ✅ Türkçe email'ler analiz ediyorsanız
- ✅ Çok sayıda email işlenecekse
- ✅ Basit-orta karmaşıklıkta görevleriniz var

## 🔧 Sorun Giderme

### "Import google.generativeai could not be resolved"
```powershell
pip install --upgrade google-generativeai
```

### "Gemini model yapılandırılmamış"
- API anahtarının doğru girildiğinden emin olun
- .env dosyasında `GEMINI_API_KEY` değişkenini kontrol edin
- Uygulamayı yeniden başlatın

### "API Key geçersiz"
- API anahtarınızın doğru kopyalandığından emin olun
- Google AI Studio'da anahtarın aktif olduğunu kontrol edin
- Yeni bir anahtar oluşturmayı deneyin

## 📊 API Maliyetleri (Tahmini)

### Google Gemini Pro
- **Ücretsiz tier**: Ayda 60 istek/dakika
- **Ücretli**: $0.00025 / 1K karakter (input)
- **Örnek**: 1000 email analizi ≈ $2-5

### OpenAI GPT-4 Turbo
- **Input**: $0.01 / 1K token
- **Output**: $0.03 / 1K token
- **Örnek**: 1000 email analizi ≈ $15-30

## 🔐 Güvenlik

- API anahtarlarınızı asla GitHub'a commit etmeyin
- `.env` dosyasını `.gitignore`'a ekleyin
- Üretim ortamında environment variables kullanın
- API anahtarlarını düzenli olarak rotate edin

## 📚 Kaynaklar

- [Google AI Studio](https://makersuite.google.com/)
- [Gemini API Documentation](https://ai.google.dev/docs)
- [OpenAI Platform](https://platform.openai.com/)
- [API Pricing Comparison](https://openai.com/pricing)

## 💡 İpuçları

1. **Test Ortamı**: Önce Gemini'yi test edin, maliyeti düşük
2. **Hibrit Yaklaşım**: Basit emailler için Gemini, karmaşıklar için GPT-4
3. **Monitoring**: Her iki provider'ı da deneyin ve sonuçları karşılaştırın
4. **Batch Processing**: Çok sayıda email için Gemini tercih edin

## 🆘 Destek

Sorun yaşarsanız:
1. Bu dokümantasyonu kontrol edin
2. `QUICKSTART.md` dosyasına bakın
3. GitHub Issues'da sorun açın
4. API provider'ın dokümantasyonunu inceleyin

---

**Not**: Her iki AI provider da aynı görev çıkarma kalitesini hedefler, ancak sonuçlar farklılık gösterebilir. Kullanım senaryonuza göre en uygununu seçin!
