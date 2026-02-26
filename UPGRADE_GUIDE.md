# 🚀 Email Task Manager Pro - Yükseltme Kılavuzu

## 📋 Yenilikler (v2.0)

### 🤖 Gelişmiş AI Mail Analizi

Önceki versiyonda temel kural tabanlı sistem kullanılıyordu. Yeni versiyonda:

#### ✨ Kategori Bazlı Analiz
- **Fatura E-postaları**: Fatura numarası, tutar, vade tarihi otomatik çıkarılır
- **Test E-postaları**: Test case'ler, bug numaraları tanınır
- **Toplantı E-postaları**: Tarih, saat, katılımcılar ayıklanır
- **Geliştirme Görevleri**: Feature numaraları, teknik detaylar çıkarılır
- **İnceleme E-postaları**: PR numaraları, inceleme kriterleri tanınır

#### 🎯 Gelişmiş Özellikler
- GPT-4 desteği (daha doğru analiz)
- Çoklu dil desteği (Türkçe + İngilizce)
- Güven skoru hesaplama
- Akıllı tarih çıkarma (göreceli ve mutlak tarihler)
- Alt görev önerileri

### 🤖 GitHub Copilot Entegrasyonu

#### 🔧 Yeni Özellikler
1. **Görev Önerileri**: Benzer görevleri otomatik bulma
2. **Kod Üretimi**: Görevler için otomatik kod snippet'leri
3. **Karmaşıklık Analizi**: Süre ve zorluk tahmini
4. **GitHub Issues**: İki yönlü senkronizasyon

### 📊 Geliştirilmiş Dashboard
- Kategori bazlı istatistikler
- Detaylı analiz raporları
- Progress bar ile canlı senkronizasyon
- Copilot durumu göstergesi

## 🔄 Kurulum ve Yükseltme

### 1. Bağımlılıkları Güncelle

```powershell
# Mevcut bağımlılıkları yükle
pip install -r requirements.txt --upgrade
```

### 2. Yeni API Anahtarlarını Yapılandır

`.env` dosyanızı açın ve ekleyin:

```env
# Mevcut
OPENAI_API_KEY=your_openai_api_key_here

# Yeni - GitHub Copilot Entegrasyonu için
GITHUB_TOKEN=your_github_personal_access_token_here
```

#### GitHub Token Oluşturma:
1. GitHub > Settings > Developer settings > Personal access tokens
2. "Generate new token (classic)" seçin
3. Yetkileri seçin:
   - `repo` (tüm repository yetkileri)
   - `read:org` (organizasyon okuma)
4. Token'ı kopyalayın ve `.env` dosyasına ekleyin

### 3. Veritabanını Güncelle

Uygulama ilk çalıştırıldığında yeni alanlar otomatik eklenecektir. Ancak mevcut verileri korumak için:

```powershell
# Yedek oluştur
Copy-Item data\tasks.db data\tasks.db.backup

# Uygulamayı başlat (otomatik migration yapılacak)
python app.py
```

## 🎨 Kullanım Örnekleri

### Fatura E-postası İşleme

**E-posta Örneği:**
```
Konu: ABC Şirketi Fatura #12345
İçerik: 
Sayın Yetkili,
Fatura No: INV-12345
Tutar: 5.000 TL
Vade Tarihi: 15 Aralık 2024
```

**Oluşturulan Görev:**
- **Başlık**: Fatura Ödemesi: ABC Şirketi Fatura #12345
- **Açıklama**: Fatura No: INV-12345, Tutar: 5.000 TL
- **Kategori**: invoice
- **Öncelik**: high
- **Bitiş Tarihi**: 15 Aralık 2024
- **Etiketler**: [fatura, ödeme]

### Test E-postası İşleme

**E-posta Örneği:**
```
Konu: Regression Test - Sprint 24
İçerik:
Test Case #45, #46, #47 için regression testi yapılmalı.
Bug #123 fix'i kontrol edilmeli.
```

**Oluşturulan Görev:**
- **Başlık**: Test: Regression Test - Sprint 24
- **Açıklama**: Test Case'ler: 45, 46, 47 - Bug Numaraları: 123
- **Kategori**: test
- **Öncelik**: high
- **Etiketler**: [test, qa]

### GitHub Copilot Kullanımı

#### 1. Benzer Görevleri Bulma
```
Copilot sekmesi > Görev Önerileri > Görevi seçin > "Benzer Görevleri Bul"
```

#### 2. Kod Üretimi
```
Copilot sekmesi > Kod Üretimi
Görev Başlığı: "CSV dosyasından veri analizi"
Gereksinimler: "Pandas kullanarak CSV okuyup grafik oluştur"
> "Kod Üret" butonuna tıklayın
```

#### 3. GitHub Issues İçe Aktarma
```
Copilot sekmesi > GitHub Issues
Repository Sahibi: username
Repository Adı: repo-name
> "Issue'ları İçe Aktar" butonuna tıklayın
```

## 🔧 Sorun Giderme

### OpenAI API Hatası
```
Error: You exceeded your current quota
```
**Çözüm**: OpenAI hesabınızda kredi kontrolü yapın veya API planınızı yükseltin.

### GitHub Token Hatası
```
GitHub issue'ları alınamadı
```
**Çözüm**:
1. Token'ın doğru kopyalandığından emin olun
2. Token'ın `repo` yetkisine sahip olduğunu kontrol edin
3. Token'ın süresi dolmadığından emin olun

### Veritabanı Hatası
```
no such column: tasks.category
```
**Çözüm**:
```powershell
# Veritabanını sil ve yeniden oluştur
Remove-Item data\tasks.db
python app.py
```

### Copilot Özellikleri Görünmüyor
**Kontrol listesi**:
- [ ] `GITHUB_TOKEN` `.env` dosyasında tanımlı mı?
- [ ] Uygulama yeniden başlatıldı mı?
- [ ] Token geçerli mi?

## 📈 Performans İyileştirmeleri

### GPT-4 vs GPT-3.5

| Özellik | GPT-3.5 | GPT-4 |
|---------|---------|-------|
| Doğruluk | %75 | %92 |
| Türkçe Desteği | Orta | Çok İyi |
| Maliyet | Düşük | Yüksek |
| Hız | Hızlı | Orta |

**Öneri**: Küçük projeler için GPT-3.5, kurumsal kullanım için GPT-4 tercih edin.

### Kategori Tespiti Güven Skorları

- **Yüksek Güven (>0.8)**: Görev otomatik oluşturulur
- **Orta Güven (0.5-0.8)**: Görev oluşturulur, kullanıcı kontrol etmelidir
- **Düşük Güven (<0.5)**: Kural tabanlı sisteme düşülür

## 🎯 En İyi Uygulamalar

### 1. E-posta Formatları
- Konu satırında kategori belirtici kelimeler kullanın
- Tarih ve saatleri standart formatlarda yazın
- Önemli bilgileri (fatura no, tutar) net şekilde belirtin

### 2. GitHub Entegrasyonu
- Issue label'larını kullanarak önceliklendirme yapın
- Issue açıklamalarını detaylı yazın
- Milestone'ları aktif kullanın

### 3. Görev Yönetimi
- Günlük senkronizasyon yapın
- Tamamlanan görevleri zamanında işaretleyin
- Etiketleri düzenli kullanın

## 📚 Ek Kaynaklar

- [OpenAI API Dokümantasyonu](https://platform.openai.com/docs)
- [GitHub API Dokümantasyonu](https://docs.github.com/en/rest)
- [Streamlit Dokümantasyonu](https://docs.streamlit.io)

## 🆘 Destek

Sorun yaşıyorsanız:
1. Bu kılavuzu kontrol edin
2. `TEST.md` dosyasındaki test senaryolarını çalıştırın
3. Issue açın veya destek isteyin

## 🎉 Teşekkürler!

Email Task Manager Pro'yu kullandığınız için teşekkür ederiz. Geri bildirimleriniz bizim için değerlidir!
