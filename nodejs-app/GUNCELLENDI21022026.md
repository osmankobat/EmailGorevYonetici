# GUNCELLENDI21022026.md - 21.02.2026 Güncelleme Raporu

## Proje: Siber2019 - Römork EX/IM Eksik Sefer Düzeltme
**Tarih:** 21.02.2026
**Güncellenen Ana Dosya:** `C:\Users\Osman KOBAT\Desktop\Python\Karışık\siberwizard6.py`

---

## Yapılan Değişiklikler

### 1. `IMEksikSeferDialog._fix_single_record()` - Tamamen Yeniden Yazıldı
**Dosya:** `siberwizard6.py` | **Satır:** ~6326
**Değişiklik Tipi:** Fonksiyon güncelleme (mevcut kodun üzerine yazıldı)

#### Eski Davranış (HATALI):
- Departman → TR veya EX'ten alınıyordu (tutarsız)
- Başlangıçşehir → SP'nin otomatik atadığı değer kalıyordu
- Bitişşehir → EX'in başlangıçşehri atanıyordu (YANLIŞ)
- Kayıtgiren → değiştirilmiyordu
- Çekici/sürücü hareket yerleri → EX bitişşehrinden alınıyordu

#### Yeni Davranış (DOĞRU):
- **Başlangıçşehir** = TR seferinin bitişşehri (TR yoksa EX bitişşehri)
- **Bitişşehir** = KAYSERİ (`90bf4a84-8dab-4727-aba8-bc19c08efb5f`)
- **Yüklemeşehir** = TR seferinin bitişşehri (başlangıçla aynı)
- **Departman** = ERP DEPARTMANI (`fee78d0d-f3a4-44b7-becb-845bcf1b3e17`)
- **Kayıtgiren** = OSMANKBT
- **Boşdönüş** = True (korundu)
- **Çekici/Sürücü** = EX'ten kopyalanır (gerçek veriye uygun - DOLU kalır)
- **Çekici hareket yerleri** = TR bitişşehri (yuklemeyer + bosaltmayer)
- **Sürücü hareket yerleri** = TR bitişşehri (baglandigiyerid + cozulduguyerid)

#### Eklenen Sabit Değerler:
```python
ERP_DEPARTMANID = "fee78d0d-f3a4-44b7-becb-845bcf1b3e17"
KAYSERI_SEHIRID = "90bf4a84-8dab-4727-aba8-bc19c08efb5f"
KAYIT_GIREN = "OSMANKBT"
```

### 2. Test Kaydı Düzeltmesi (SIBERTEST)
**Kayıt:** `25OZ1914IM` | **Plaka:** `38 GF 941`

| Alan | Eski | Yeni |
|------|------|------|
| baslangicsehirid | COMO | TİFLİS (TR bitiş) |
| bitissehirid | değişmedi | KAYSERİ |
| yuklemesehirid | COMO | TİFLİS |
| departmanid | İTHALAT DEPARTMANI | ERP DEPARTMANI |
| kayitgiren | ABC01CL099 | OSMANKBT |
| cekicihareket.yuklemeyer | COMO | TİFLİS |
| cekicihareket.bosaltmayer | COMO | TİFLİS |
| surucuhareket.baglandigiyerid | COMO | TİFLİS |
| surucuhareket.cozulduguyerid | COMO | TİFLİS |

---

## Doğrulama Yapılan Gerçek Kayıtlar
5 adet gerçek boş dönüş IM kaydı incelendi:
- `25OZ8173IM` (38 AER 033)
- `25OZ8059IM` (38 ANG 651)
- `25OZ8405IM` (38 ANY 914)
- `25OZ7146IM` (38 AKM 139)
- `25OZ8321IM` (38 AOA 957)

Tümünde: çekici/sürücü DOLU, boşdönüş=True, IM.başlangıçşehir == TR.bitişşehir

---

## Oluşturulan Yardımcı Dosyalar
| Dosya | Konum | Açıklama |
|-------|-------|----------|
| diagnose_im.py | nodejs-app/ | İlk teşhis scripti |
| diagnose_im2.py | nodejs-app/ | View analizi + fark tespiti |
| diagnose_im3.py | nodejs-app/ | Detaylı alan karşılaştırma |
| diagnose_im4.py | nodejs-app/ | Gerçek boş dönüş IM analizi |
| diagnose_im5.py | nodejs-app/ | ERP departman + OSMANKBT tespiti |
| fix_test_plan.py | nodejs-app/ | Test kaydı düzeltme planı |
| fix_test_record.py | nodejs-app/ | Test kaydı düzeltme çalıştırma |
| TASKS.md | nodejs-app/ | Görev takip dosyası |
