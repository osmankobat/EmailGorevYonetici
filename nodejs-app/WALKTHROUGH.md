# WALKTHROUGH.md - IM Eksik Sefer Düzeltme Rehberi

## Ana Dosya
**`C:\Users\Osman KOBAT\Desktop\Python\Karışık\siberwizard6.py`**

Bu dosya SiberWizard uygulamasıdır. PySide6 (Qt) tabanlı bir GUI wizard'ı olup Siber2019 veritabanı üzerinde sefer yönetimi işlemleri yapar.

---

## IM Eksik Sefer Düzeltme Modülü

### Giriş Noktası
```
siberwizard6.py → SiberWizard (ana wizard) → PageIslemSecim
    → "IM Eksik Sefer Düzeltme" butonu (satır 1474)
    → IMEksikSeferDialog açılır (satır 5977)
```

### Sınıf: `IMEksikSeferDialog` (satır 5977-6462)

#### Akış:
```
1. Kullanıcı filtreleri seçer (plaka, yıl, şube)
2. "Eksik IM'leri Ara" → on_search()
3. Tablo dolar → seçim yapılır
4. "Seçilenleri Düzelt" → on_fix_selected()
5. Her kayıt için → _fix_single_record()
```

### `_fix_single_record()` Detaylı Akış (satır ~6326)

```
┌─────────────────────────────────────────────────────┐
│ 1. EXEC skn_imtrseferac_sp @pozisyonid, 1, 'sa'    │
│    → IM pozisyonu oluştur (SP otomatik yapar)       │
└──────────────────────┬──────────────────────────────┘
                       ▼
┌─────────────────────────────────────────────────────┐
│ 2. IM pozisyonid'yi bul                             │
│    SELECT pozisyonid FROM skn_pozisyon               │
│    WHERE seferid=? AND isturu=1                      │
└──────────────────────┬──────────────────────────────┘
                       ▼
┌─────────────────────────────────────────────────────┐
│ 3. TR seferinin bitişşehrini bul                     │
│    SELECT bitissehirid FROM skn_pozisyon              │
│    WHERE seferid=? AND isturu=2                      │
│    (TR yoksa → EX bitişşehri fallback)               │
└──────────────────────┬──────────────────────────────┘
                       ▼
┌─────────────────────────────────────────────────────┐
│ 4. UPDATE skn_pozisyon SET                           │
│    baslangicsehirid = TR.bitissehirid                │
│    bitissehirid = KAYSERI                            │
│    yuklemesehirid = TR.bitissehirid                  │
│    departmanid = ERP DEPARTMANI                      │
│    kayitgiren = OSMANKBT                             │
│    cekiciid = EX.cekiciid                            │
│    surucuid = EX.surucuid                            │
│    durumid = 14 (BOSALTILDI)                         │
│    bosgidis = 1                                      │
│    donustarih = cikistarih                           │
│    hafta/haftayil/haftaay hesaplanır                 │
└──────────────────────┬──────────────────────────────┘
                       ▼
┌─────────────────────────────────────────────────────┐
│ 5. INSERT skn_pozisyoncekicihareket                  │
│    yuklemeyer = TR.bitissehirid                      │
│    bosaltmayer = TR.bitissehirid                     │
│    yuklemetarih = EX.donustarih                      │
│    bosaltmatarih = EX.donustarih                     │
│    asilcekici = 1                                    │
└──────────────────────┬──────────────────────────────┘
                       ▼
┌─────────────────────────────────────────────────────┐
│ 6. INSERT skn_pozisyonsurucuhareket                  │
│    baglandigiyerid = TR.bitissehirid                 │
│    cozulduguyerid = TR.bitissehirid                  │
│    baglandigitarih = EX.donustarih                   │
│    cozuldugutarih = EX.donustarih                    │
└─────────────────────────────────────────────────────┘
```

### Sabit Değerler
```python
ERP_DEPARTMANID = "fee78d0d-f3a4-44b7-becb-845bcf1b3e17"  # ERP DEPARTMANI
KAYSERI_SEHIRID = "90bf4a84-8dab-4727-aba8-bc19c08efb5f"   # KAYSERİ
KAYIT_GIREN     = "OSMANKBT"                                # Kayıt giren kullanıcı
```

### Ring Yapısı (Hatırlatma)
```
Ring: 25OZ1914
  ├── EX (isturu=0): 25OZ1914EX  → İhracat bacağı
  ├── TR (isturu=2): 25OZ1914TR1 → Transit bacağı
  └── IM (isturu=1): 25OZ1914IM  → İthalat bacağı (BOŞ DÖNÜŞ)
```

### İlgili Tablolar
| Tablo | Açıklama |
|-------|----------|
| `skn_sefer` | Ring master tablosu |
| `skn_pozisyon` | EX/IM/TR bacakları (isturu: 0=EX, 1=IM, 2=TR) |
| `skn_pozisyoncekicihareket` | Çekici hareket kayıtları |
| `skn_pozisyonsurucuhareket` | Sürücü hareket kayıtları |
| `skn_rbsefer` | Ring bilgi (yüklemetarihi, ringsüresi) |
| `sbr_departman` | Departman tanımları |
| `sbr_sehir` | Şehir tanımları |

### Stored Procedures
| SP | Açıklama |
|----|----------|
| `skn_imtrseferac_sp` | IM/TR sefer açar (params: @pozisyonid, @isturu, @kullanicikod) |
| `skn_hafta_don` | Tarihten hafta numarası döner |

---

## Veritabanı Bağlantıları
| Ortam | Server | Database | User |
|-------|--------|----------|------|
| **Test** | ABC01CL099 | SIBERTEST | sa |
| **Canlı** | 172.20.16.13 | Siber2019 | siber |

---

## Çalıştırma Adımları

### siberwizard6.py Üzerinden (Önerilen)
```
1. siberwizard6.py'yi çalıştır
2. Veritabanı bağlantısını seç (SIBERTEST veya Siber2019)
3. "IM Eksik Sefer Düzeltme" butonuna tıkla
4. Filtre seç (plaka/yıl/şube) → "Eksik IM'leri Ara"
5. Kayıtları seç → "Seçilenleri Düzelt"
```

### Doğrulama
Her düzeltme sonrası kontrol edilecekler:
- [ ] `skn_pozisyon` → IM kaydı var mı, alanlar doğru mu
- [ ] `skn_pozisyoncekicihareket` → 1 kayıt var mı
- [ ] `skn_pozisyonsurucuhareket` → 1 kayıt var mı
- [ ] GUI'de görünüyor mu
- [ ] başlangıçşehir = TR bitişşehri
- [ ] bitişşehir = KAYSERİ
- [ ] departman = ERP DEPARTMANI
- [ ] kayıtgiren = OSMANKBT
