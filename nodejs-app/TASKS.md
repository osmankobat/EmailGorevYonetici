# TASKS.md - IM Eksik Sefer Düzeltme Görev Listesi

## Proje: Siber2019 - Römork EX/IM Eksik Sefer Düzeltme
**Tarih:** 21.02.2026
**Toplam Eksik IM:** 19.335 adet

---

## Tamamlanan Görevler

### [x] 1. Problem Analizi
- EX pozisyonu olup IM pozisyonu olmayan ringler tespit edildi
- Toplam: 19.335 kayıt (2018-2026 yılları arası)
- `skn_pozisyon_cekicikontrol` kontrolünden geçememesine neden olduğu doğrulandı

### [x] 2. Çözüm Planı Oluşturma
- 4 adımlı çözüm planı belirlendi:
  1. `skn_imtrseferac_sp` ile IM pozisyonu oluştur
  2. IM güncelle (şehir, departman, boşdönüş, çekici/sürücü)
  3. `skn_pozisyoncekicihareket` kaydı ekle
  4. `skn_pozisyonsurucuhareket` kaydı ekle

### [x] 3. Test Kaydı Oluşturma (SIBERTEST)
- Ring: `25OZ1914` | Plaka: `38 GF 941`
- 3 tablo eksiksiz oluşturuldu
- GUI'de görünürlük doğrulandı

### [x] 4. Gerçek Veri Analizi
- 5 adet gerçek boş dönüş IM kaydı incelendi (25OZ8173IM, 25OZ8059IM, 25OZ8405IM, 25OZ7146IM, 25OZ8321IM)
- Doğru davranış belirlendi:
  - **başlangıçşehir** = TR seferinin bitişşehri
  - **bitişşehir** = KAYSERİ
  - **departman** = ERP DEPARTMANI
  - **kayıtgiren** = OSMANKBT
  - **bosgidis** = True
  - **çekici/sürücü** = EX'ten kopyalanır (DOLU kalır)

### [x] 5. Test Kaydı Düzeltme
- `25OZ1914IM` kaydı gerçek veriye uygun şekilde güncellendi:
  - başlangıçşehir: COMO → TİFLİS (TR bitişşehri)
  - bitişşehir: KAYSERİ (korundu)
  - departman: İTHALAT → ERP DEPARTMANI
  - kayıtgiren: ABC01CL099 → OSMANKBT
  - çekici/sürücü korundu (gerçek veriye uygun)
  - Çekici hareket ve sürücü hareket yer bilgileri güncellendi

### [x] 6. siberwizard6.py Güncelleme
- `IMEksikSeferDialog._fix_single_record()` metodu tamamen yeniden yazıldı
- TR seferinin bitişşehrini bulup IM başlangıçşehri olarak atar
- bitişşehir = KAYSERİ (sabit)
- departman = ERP DEPARTMANI (sabit)
- kayıtgiren = OSMANKBT (sabit)
- çekici/sürücü EX'ten kopyalanır
- Çekici/sürücü hareket kayıtları doğru yer bilgileriyle oluşturulur

---

## Bekleyen Görevler

### [ ] 7. GUI Doğrulaması (25OZ1914IM)
- Düzeltilmiş test kaydını GUI'de kontrol et
- başlangıçşehir = TİFLİS, bitişşehir = KAYSERİ, departman = ERP doğrulanmalı

### [ ] 8. SIBERTEST Toplu İşlem
- siberwizard6.py üzerinden tüm 19.335 kaydı SIBERTEST'te çalıştır
- Yıl bazlı veya şube bazlı parçalar halinde yapılabilir
- Her batch sonrası doğrulama yapılmalı

### [ ] 9. Canlı Sistem (Siber2019) Geçişi
- SIBERTEST başarılıysa `172.20.16.13` / `Siber2019` üzerinde çalıştır
- Önce küçük bir batch ile pilot test önerilir

---

## Önemli Bilgiler

| Bilgi | Değer |
|-------|-------|
| Test DB | `ABC01CL099` / `SIBERTEST` |
| Canlı DB | `172.20.16.13` / `Siber2019` |
| ERP Departman ID | `fee78d0d-f3a4-44b7-becb-845bcf1b3e17` |
| Kayseri Şehir ID | `90bf4a84-8dab-4727-aba8-bc19c08efb5f` |
| Kayıt Giren | `OSMANKBT` |
| Şirket ID | `BA4888B1-A2B0-4142-B273-92481D932EAD` |
| Şube ID | `69588E44-731B-46E5-83A4-A338816E2300` |
