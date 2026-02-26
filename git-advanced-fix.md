# Git Bash İleri Düzey Çözümler

## Sorun
Git'i yeniden yükledikten sonra bile aynı hata devam ediyor:
```
add_item ("\??\C:\Program Files\Git", "/", ...) failed, errno 10
```

## Çözüm 1: Antivirüs/Güvenlik Yazılımını Kontrol Edin

Antivirüs yazılımınız Git'in dosyalarına erişimi engelliyor olabilir:

1. **Windows Defender'ı Geçici Olarak Devre Dışı Bırakın:**
   - Windows Güvenliği > Virüs ve tehdit koruması
   - Ayarları yönet
   - Gerçek zamanlı korumayı KAPATIN (geçici olarak)
   - Git Bash'i test edin
   - Korumayı tekrar AÇIN

2. **Git Klasörünü İstisnalara Ekleyin:**
   - Windows Güvenliği > Virüs ve tehdit koruması
   - Ayarları yönet
   - İstisnalar > İstisna ekle
   - Klasör seçin: `C:\Program Files\Git`

## Çözüm 2: Kullanıcı Adınızdaki Boşluk Sorunu

Kullanıcı adınızda boşluk var: "Osman KOBAT"

Bu Git Bash'te sorun yaratabilir. Çözüm:

### A) Git'i Farklı Konuma Yükleyin

1. Git'i kaldırın
2. Yeniden yüklerken kurulum konumunu değiştirin:
   - Varsayılan: `C:\Program Files\Git`
   - Yeni konum: `C:\Git` (boşluksuz yol)

### B) MSYS2 Ortam Değişkenini Ayarlayın

CMD'de (Yönetici olarak):

```cmd
setx MSYS "winsymlinks:nativestrict" /M
setx MSYSTEM "MINGW64" /M
```

Bilgisayarı yeniden başlatın.

## Çözüm 3: PATH Sırasını Düzeltin

1. **Sistem Ortam Değişkenlerini Açın:**
   - Windows + R > `sysdm.cpl` > Enter
   - "Gelişmiş" sekmesi > "Ortam Değişkenleri"

2. **PATH'i Düzenleyin:**
   - Sistem değişkenleri > Path > Düzenle
   - Git yollarını EN ÜSTE taşıyın:
     - `C:\Program Files\Git\cmd`
     - `C:\Program Files\Git\mingw64\bin`
     - `C:\Program Files\Git\usr\bin`

3. **Çakışan Yolları Kaldırın:**
   - MSYS2, Cygwin, MinGW gibi başka Unix araçları varsa PATH'ten çıkarın

## Çözüm 4: Git Portable Kullanın

Normal Git yerine Portable sürümü deneyin:

1. https://git-scm.com/download/win
2. "Portable" sürümü indirin
3. `C:\GitPortable` gibi basit bir yola çıkarın
4. PATH'e ekleyin: `C:\GitPortable\bin`

## Çözüm 5: Windows Kullanıcı Profili Sorunu

Kullanıcı profilinizde bozukluk olabilir:

### A) HOME Değişkenini Ayarlayın

CMD'de (Yönetici olarak):

```cmd
setx HOME "C:\Users\OsmanKOBAT" /M
```

(Boşluksuz bir yol kullanın veya kısa yol adı kullanın)

### B) Kısa Yol Adını Kullanın

CMD'de:

```cmd
dir /x "C:\Users"
```

Çıktıda "Osman KOBAT" için kısa ad görünecek (örn: "OSMANK~1")

Sonra:

```cmd
setx HOME "C:\Users\OSMANK~1" /M
```

## Çözüm 6: Git Bash Yerine Git CMD Kullanın

Git Bash yerine Git CMD kullanın:

1. Git CMD'yi açın (Git Bash değil)
2. Veya normal CMD'de Git komutlarını kullanın
3. Kiro zaten CMD kullanıyor, bu yüzden sorun yok

## Çözüm 7: Tam Temizlik ve Yeniden Yükleme

1. **Git'i Kaldırın**

2. **Tüm Git Kalıntılarını Silin:**
   ```cmd
   rmdir /s /q "C:\Program Files\Git"
   rmdir /s /q "C:\Program Files (x86)\Git"
   del /f /q "%USERPROFILE%\.gitconfig"
   ```

3. **Registry Temizliği (DİKKATLİ!):**
   - Windows + R > `regedit`
   - Ara: "Git"
   - Git ile ilgili tüm kayıtları silin
   - **YEDEK ALIN!**

4. **Bilgisayarı Yeniden Başlatın**

5. **Git'i Yeniden Yükleyin:**
   - Kurulum konumu: `C:\Git` (boşluksuz)
   - "Use Git from Git Bash only" seçin

## Çözüm 8: WSL (Windows Subsystem for Linux) Kullanın

Git Bash yerine WSL kullanın:

1. WSL'i yükleyin:
   ```cmd
   wsl --install
   ```

2. Ubuntu'yu başlatın

3. Git'i Ubuntu'da yükleyin:
   ```bash
   sudo apt update
   sudo apt install git
   ```

4. WSL'den Git kullanın

## ÖNERİLEN ÇÖZÜM SIRASI

1. **Önce deneyin:** Çözüm 1 (Antivirüs)
2. **Sonra:** Çözüm 2A (Git'i C:\Git'e yükleyin)
3. **Sonra:** Çözüm 5B (Kısa yol adı)
4. **Son çare:** Çözüm 7 (Tam temizlik)

## KIRO İÇİN GEÇİCİ ÇÖZÜM

**Kiro CMD kullanıyor, Git Bash kullanmıyor.** Bu yüzden:

- Kiro'nun çalışması etkilenmiyor
- Spec görevlerini çalıştırabilirsiniz
- Git komutlarını CMD'den kullanabilirsiniz

**Git Bash'i kullanmanıza gerek yok!**

---

## Test Komutu

Her çözümden sonra test edin:

```cmd
git --version
git status
```

Eğer bunlar çalışıyorsa, Git düzgün çalışıyor demektir.
