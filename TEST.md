# Email Task Manager - Test & Demo

## Kurulum Başarılı! 🎉

Tüm bağımlılıklar yüklendi. Şimdi uygulamayı çalıştırabilirsiniz.

## Çalıştırma

```bash
streamlit run app.py
```

## İlk Kullanım İçin Adımlar

### 1. Gmail API Kurulumu (Zorunlu)

Uygulamanın Gmail'e bağlanabilmesi için Google Cloud Console'dan credentials almanız gerekiyor:

**Hızlı Adımlar:**
1. https://console.cloud.google.com/ adresine gidin
2. Yeni proje oluşturun: "Email Task Manager"
3. Gmail API'yi etkinleştirin
4. OAuth Client ID oluşturun (Desktop App)
5. `credentials.json` dosyasını indirin
6. Bu dosyayı proje dizinine koyun

**Detaylı Anlatım:** QUICKSTART.md dosyasına bakın

### 2. OpenAI API (Opsiyonel)

AI destekli görev çıkarma için:

1. `.env.example` dosyasını `.env` olarak kopyalayın
2. OpenAI API anahtarınızı ekleyin:
```
OPENAI_API_KEY=sk-your-key-here
```

**Not:** OpenAI API yoksa kural tabanlı analiz otomatik devreye girer.

### 3. Test Modu

API kurulumu yapmadan önce uygulamayı test modunda çalıştırabilirsiniz:

```python
# Test için örnek görev ekleme
python test_app.py
```

## Özellik Testleri

### ✅ Kurulmuş Olanlar
- [x] Python ortamı
- [x] Tüm paketler
- [x] Veritabanı yapısı
- [x] Streamlit arayüz
- [x] AI analiz modülü
- [x] Gmail istemcisi

### ⏳ Yapılması Gerekenler
- [ ] Gmail API credentials
- [ ] OpenAI API key (opsiyonel)
- [ ] İlk Gmail bağlantı testi

## Hızlı Test

Hemen test etmek için:

```bash
# Uygulamayı başlat
streamlit run app.py

# Tarayıcıda açılacak
# Manuel görev ekleyerek test edebilirsiniz
```

## Sorun Giderme

### Import Hataları
```bash
# Tüm paketler yüklü mü kontrol et
pip list
```

### Port Zaten Kullanımda
```bash
# Farklı port kullan
streamlit run app.py --server.port 8502
```

### Veritabanı Hatası
```bash
# data klasörünü manuel oluştur
mkdir data
```

## Demo Modu

Gmail bağlantısı olmadan demo verileriyle test:

```python
# demo.py çalıştır
python demo.py
```

## Sonraki Adımlar

1. ✅ Paketler yüklendi
2. 📝 Gmail API credentials alın
3. 🔑 (Opsiyonel) OpenAI API key ekleyin
4. 🚀 Uygulamayı başlatın
5. 📧 Gmail'i bağlayın
6. ✉️ E-postaları senkronize edin
7. 📋 Görevleri yönetin

## Destek

Sorun yaşıyorsanız:
- README.md'ye bakın
- QUICKSTART.md'ye bakın
- GitHub issue açın

---

**Hazır mısınız?**
```bash
streamlit run app.py
```
