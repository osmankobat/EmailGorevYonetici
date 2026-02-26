# Git Komutları Rehberi

## İçindekiler
1. [Temel Kavramlar](#temel-kavramlar)
2. [Kurulum ve Yapılandırma](#kurulum-ve-yapılandırma)
3. [Temel Komutlar](#temel-komutlar)
4. [Branch (Dal) İşlemleri](#branch-dal-işlemleri)
5. [Uzak Sunucu İşlemleri](#uzak-sunucu-işlemleri)
6. [İleri Düzey Komutlar](#ileri-düzey-komutlar)
7. [Pratik Senaryolar](#pratik-senaryolar)

---

## Temel Kavramlar

### Git Nedir?
Git, yazılım projelerindeki değişiklikleri takip eden bir **versiyon kontrol sistemi**dir.

### Temel Terimler

- **Repository (Repo)**: Projenizin tüm dosyalarının ve geçmişinin saklandığı yer
- **Commit**: Projenizin belirli bir andaki anlık görüntüsü
- **Branch**: Projenin bağımsız bir geliştirme hattı
- **Remote**: Uzak sunucudaki repository (örn: GitHub, GitLab)
- **Clone**: Uzak bir repository'nin yerel kopyasını oluşturma
- **Push**: Yerel değişiklikleri uzak sunucuya gönderme
- **Pull**: Uzak sunucudaki değişiklikleri yerel kopyaya alma
- **Merge**: İki branch'i birleştirme
- **Staging Area**: Commit'e hazırlanan dosyaların bekletildiği alan

### Git'in Üç Alanı

```
Working Directory  →  Staging Area  →  Repository
(Çalışma Dizini)      (Hazırlık)       (Depo)
```

---

## Kurulum ve Yapılandırma

### İlk Kurulum

```bash
# Kullanıcı adı ayarlama
git config --global user.name "Adınız Soyadınız"

# E-posta ayarlama
git config --global user.email "email@example.com"

# Varsayılan editör ayarlama
git config --global core.editor "code"  # VS Code için

# Ayarları görüntüleme
git config --list

# Belirli bir ayarı görüntüleme
git config user.name
```


---

## Temel Komutlar

### 1. git init
**Ne İşe Yarar:** Yeni bir Git repository'si oluşturur.

```bash
# Mevcut klasörde yeni repo oluştur
git init

# Yeni klasör oluşturup repo başlat
git init proje-adi
```

**Ne Zaman Kullanılır:**
- Yeni bir proje başlatırken
- Mevcut bir projeyi Git ile takip etmeye başlarken

**Örnek:**
```bash
mkdir yeni-proje
cd yeni-proje
git init
# Çıktı: Initialized empty Git repository in /yeni-proje/.git/
```

---

### 2. git clone
**Ne İşe Yarar:** Uzak bir repository'nin kopyasını yerel bilgisayarınıza indirir.

```bash
# HTTPS ile klonlama
git clone https://github.com/kullanici/repo.git

# SSH ile klonlama
git clone git@github.com:kullanici/repo.git

# Farklı klasör adıyla klonlama
git clone https://github.com/kullanici/repo.git yeni-klasor-adi

# Sadece belirli bir branch'i klonlama
git clone -b branch-adi https://github.com/kullanici/repo.git
```

**Ne Zaman Kullanılır:**
- GitHub/GitLab'dan bir projeyi indirmek istediğinizde
- Başkasının projesine katkıda bulunmak istediğinizde
- Kendi projenizi başka bir bilgisayara indirmek istediğinizde

---

### 3. git status
**Ne İşe Yarar:** Çalışma dizininin durumunu gösterir.

```bash
git status

# Kısa format
git status -s
```

**Gösterdiği Bilgiler:**
- Hangi branch'tesiniz
- Değiştirilmiş dosyalar
- Staging area'daki dosyalar
- Commit edilmemiş değişiklikler
- Takip edilmeyen (untracked) dosyalar

**Örnek Çıktı:**
```
On branch main
Changes not staged for commit:
  modified:   index.html

Untracked files:
  yeni-dosya.txt
```

---

### 4. git add
**Ne İşe Yarar:** Dosyaları staging area'ya ekler (commit'e hazırlar).

```bash
# Tek dosya ekleme
git add dosya.txt

# Birden fazla dosya ekleme
git add dosya1.txt dosya2.txt

# Tüm değişiklikleri ekleme
git add .
git add -A
git add --all

# Belirli uzantıdaki dosyaları ekleme
git add *.js

# İnteraktif ekleme
git add -i

# Dosyanın bir kısmını ekleme
git add -p dosya.txt
```

**Ne Zaman Kullanılır:**
- Değişiklikleri commit etmeden önce
- Hangi dosyaların commit'e dahil olacağını seçerken


---

### 5. git commit
**Ne İşe Yarar:** Staging area'daki değişiklikleri kalıcı olarak kaydeder.

```bash
# Mesajla commit
git commit -m "Commit mesajı"

# Detaylı mesajla commit (editör açılır)
git commit

# Add ve commit'i birlikte yapma
git commit -am "Mesaj"

# Son commit'i değiştirme
git commit --amend

# Son commit mesajını değiştirme
git commit --amend -m "Yeni mesaj"

# Boş commit (dosya değişikliği olmadan)
git commit --allow-empty -m "Boş commit"
```

**İyi Commit Mesajı Yazma:**
```bash
# Kötü örnek
git commit -m "değişiklikler"

# İyi örnek
git commit -m "feat: Kullanıcı giriş sayfası eklendi"
git commit -m "fix: Şifre doğrulama hatası düzeltildi"
git commit -m "docs: README dosyası güncellendi"
```

**Commit Mesajı Formatı:**
```
<tip>: <kısa açıklama>

<detaylı açıklama (opsiyonel)>

<footer (opsiyonel)>
```

**Tipler:**
- `feat`: Yeni özellik
- `fix`: Hata düzeltme
- `docs`: Dokümantasyon
- `style`: Kod formatı
- `refactor`: Kod yeniden yapılandırma
- `test`: Test ekleme
- `chore`: Bakım işleri

---

### 6. git pull
**Ne İşe Yarar:** Uzak sunucudaki değişiklikleri yerel kopyaya indirir ve birleştirir.

```bash
# Mevcut branch'i güncelle
git pull

# Belirli remote ve branch'ten çek
git pull origin main

# Rebase ile pull
git pull --rebase

# Tüm branch'leri güncelle
git pull --all

# Pull yapmadan önce değişiklikleri göster
git fetch
git diff origin/main
git pull
```

**Ne Zaman Kullanılır:**
- Takım arkadaşlarınızın değişikliklerini almak istediğinizde
- Uzak sunucudaki güncellemeleri yerel kopyanıza getirmek istediğinizde
- Çalışmaya başlamadan önce (güncel kalmak için)

**Pull vs Fetch:**
```bash
# Fetch: Sadece indirir, birleştirmez
git fetch origin

# Pull: İndirir VE birleştirir
git pull origin main
# Eşdeğeri:
git fetch origin
git merge origin/main
```

---

### 7. git push
**Ne İşe Yarar:** Yerel commit'leri uzak sunucuya gönderir.

```bash
# Mevcut branch'i push et
git push

# İlk kez push ederken
git push -u origin main
git push --set-upstream origin main

# Belirli branch'i push et
git push origin branch-adi

# Tüm branch'leri push et
git push --all

# Tag'leri push et
git push --tags

# Zorla push (DİKKATLİ!)
git push --force
git push -f

# Güvenli zorla push
git push --force-with-lease
```

**Ne Zaman Kullanılır:**
- Yerel değişikliklerinizi paylaşmak istediğinizde
- Yedekleme yapmak istediğinizde
- Takım arkadaşlarınızın kodunuzu görmesini istediğinizde

**Dikkat:**
```bash
# ❌ YANLIŞ: Başkalarının çalıştığı branch'e force push
git push --force origin main

# ✅ DOĞRU: Kendi branch'inize push
git push origin feature/yeni-ozellik
```


---

### 8. git log
**Ne İşe Yarar:** Commit geçmişini gösterir.

```bash
# Standart log
git log

# Tek satırda göster
git log --oneline

# Grafik olarak göster
git log --graph --oneline --all

# Son 5 commit
git log -5

# Belirli bir tarihten sonraki commit'ler
git log --since="2024-01-01"
git log --after="2 weeks ago"

# Belirli bir yazara ait commit'ler
git log --author="Osman"

# Belirli bir dosyanın geçmişi
git log dosya.txt

# Değişiklikleri de göster
git log -p

# İstatistiklerle göster
git log --stat

# Güzel format
git log --pretty=format:"%h - %an, %ar : %s"
```

**Örnek Çıktı:**
```
commit a1b2c3d (HEAD -> main, origin/main)
Author: Osman KOBAT <email@example.com>
Date:   Fri Jan 30 2026

    feat: Yeni özellik eklendi
```

---

### 9. git diff
**Ne İşe Yarar:** Dosyalar arasındaki farkları gösterir.

```bash
# Çalışma dizini ile staging area arasındaki fark
git diff

# Staging area ile son commit arasındaki fark
git diff --staged
git diff --cached

# İki commit arasındaki fark
git diff commit1 commit2

# İki branch arasındaki fark
git diff main feature-branch

# Belirli bir dosyanın farkı
git diff dosya.txt

# Sadece dosya isimlerini göster
git diff --name-only

# İstatistik göster
git diff --stat
```

---

### 10. git reset
**Ne İşe Yarar:** Commit'leri geri alır veya staging area'yı temizler.

```bash
# Staging area'dan dosya çıkarma (unstage)
git reset dosya.txt
git reset HEAD dosya.txt

# Son commit'i geri al (değişiklikler kalır)
git reset --soft HEAD~1

# Son commit'i geri al (staging area'ya al)
git reset --mixed HEAD~1
git reset HEAD~1

# Son commit'i geri al (değişiklikleri sil) - DİKKATLİ!
git reset --hard HEAD~1

# Belirli bir commit'e geri dön
git reset --hard a1b2c3d

# Son 3 commit'i geri al
git reset --hard HEAD~3
```

**Reset Modları:**
- `--soft`: Commit'i geri alır, değişiklikler staging area'da kalır
- `--mixed` (varsayılan): Commit'i geri alır, değişiklikler working directory'de kalır
- `--hard`: Commit'i geri alır, değişiklikleri tamamen siler

**Dikkat:** `--hard` kullanırken çok dikkatli olun, değişiklikler geri getirilemez!


---

## Branch (Dal) İşlemleri

### 11. git branch
**Ne İşe Yarar:** Branch'leri listeler, oluşturur veya siler.

```bash
# Tüm branch'leri listele
git branch

# Uzak branch'leri de göster
git branch -a

# Yeni branch oluştur
git branch yeni-branch

# Branch sil
git branch -d branch-adi

# Branch'i zorla sil
git branch -D branch-adi

# Branch'i yeniden adlandır
git branch -m eski-ad yeni-ad

# Mevcut branch'i yeniden adlandır
git branch -m yeni-ad

# Merge edilmiş branch'leri göster
git branch --merged

# Merge edilmemiş branch'leri göster
git branch --no-merged
```

**Branch İsimlendirme Kuralları:**
```bash
# İyi örnekler
git branch feature/kullanici-girisi
git branch bugfix/sifre-hatasi
git branch hotfix/kritik-hata
git branch release/v1.2.0

# Kötü örnekler
git branch yeni
git branch test
git branch deneme123
```

---

### 12. git checkout
**Ne İşe Yarar:** Branch'ler arası geçiş yapar veya dosyaları geri yükler.

```bash
# Branch'e geç
git checkout branch-adi

# Yeni branch oluştur ve geç
git checkout -b yeni-branch

# Uzak branch'ten yeni branch oluştur
git checkout -b local-branch origin/remote-branch

# Dosyayı son commit haline getir
git checkout -- dosya.txt

# Tüm dosyaları geri yükle
git checkout -- .

# Belirli commit'teki dosyayı getir
git checkout a1b2c3d -- dosya.txt

# Önceki branch'e dön
git checkout -
```

**Modern Alternatif (Git 2.23+):**
```bash
# Branch değiştirme için
git switch branch-adi
git switch -c yeni-branch

# Dosya geri yükleme için
git restore dosya.txt
git restore --staged dosya.txt
```

---

### 13. git merge
**Ne İşe Yarar:** İki branch'i birleştirir.

```bash
# Branch'i mevcut branch'e birleştir
git merge branch-adi

# Merge commit oluşturmadan birleştir (fast-forward)
git merge --ff-only branch-adi

# Her zaman merge commit oluştur
git merge --no-ff branch-adi

# Merge'i iptal et
git merge --abort

# Çakışmaları otomatik çöz (dikkatli!)
git merge -X theirs branch-adi  # Onların değişikliklerini al
git merge -X ours branch-adi    # Bizim değişikliklerimizi tut
```

**Merge Çakışması Çözme:**
```bash
# 1. Çakışan dosyaları düzenle
# 2. Düzeltilmiş dosyaları ekle
git add cakisan-dosya.txt

# 3. Merge'i tamamla
git commit
```

**Çakışma İşaretleri:**
```
<<<<<<< HEAD
Mevcut branch'teki kod
=======
Merge edilen branch'teki kod
>>>>>>> branch-adi
```


---

### 14. git rebase
**Ne İşe Yarar:** Commit'leri başka bir branch'in üzerine yeniden uygular.

```bash
# Mevcut branch'i main üzerine rebase et
git rebase main

# İnteraktif rebase (son 3 commit)
git rebase -i HEAD~3

# Rebase'i devam ettir
git rebase --continue

# Rebase'i atla
git rebase --skip

# Rebase'i iptal et
git rebase --abort
```

**Merge vs Rebase:**
```bash
# Merge: Geçmişi korur, merge commit oluşturur
git merge feature-branch

# Rebase: Geçmişi yeniden yazar, temiz bir çizgi oluşturur
git rebase main
```

**İnteraktif Rebase Komutları:**
- `pick`: Commit'i kullan
- `reword`: Commit mesajını değiştir
- `edit`: Commit'i düzenle
- `squash`: Commit'i öncekiyle birleştir
- `drop`: Commit'i sil

**Dikkat:** Public branch'lerde rebase yapmayın!

---

## Uzak Sunucu İşlemleri

### 15. git remote
**Ne İşe Yarar:** Uzak sunucu bağlantılarını yönetir.

```bash
# Uzak sunucuları listele
git remote
git remote -v

# Yeni uzak sunucu ekle
git remote add origin https://github.com/kullanici/repo.git

# Uzak sunucu URL'ini değiştir
git remote set-url origin yeni-url

# Uzak sunucu sil
git remote remove origin

# Uzak sunucu detaylarını göster
git remote show origin

# Uzak sunucuyu yeniden adlandır
git remote rename eski-ad yeni-ad
```

**Örnek:**
```bash
# GitHub'dan klonlama
git clone https://github.com/kullanici/repo.git
cd repo

# Uzak sunucuları kontrol et
git remote -v
# Çıktı:
# origin  https://github.com/kullanici/repo.git (fetch)
# origin  https://github.com/kullanici/repo.git (push)
```

---

### 16. git fetch
**Ne İşe Yarar:** Uzak sunucudaki değişiklikleri indirir ama birleştirmez.

```bash
# Tüm uzak branch'leri indir
git fetch

# Belirli remote'tan indir
git fetch origin

# Belirli branch'i indir
git fetch origin main

# Tüm remote'ları indir
git fetch --all

# Silinmiş branch'leri temizle
git fetch --prune
git fetch -p
```

**Fetch vs Pull:**
```bash
# Fetch: Sadece indir
git fetch origin
git log origin/main  # İnceleme yap
git merge origin/main  # Manuel birleştir

# Pull: İndir ve birleştir
git pull origin main
```

---

### 17. git stash
**Ne İşe Yarar:** Değişiklikleri geçici olarak saklar.

```bash
# Değişiklikleri sakla
git stash
git stash save "Mesaj"

# Saklanan değişiklikleri listele
git stash list

# Son saklanan değişikliği uygula
git stash apply

# Son saklanan değişikliği uygula ve sil
git stash pop

# Belirli stash'i uygula
git stash apply stash@{2}

# Stash'i sil
git stash drop stash@{0}

# Tüm stash'leri sil
git stash clear

# Stash içeriğini göster
git stash show
git stash show -p
```

**Ne Zaman Kullanılır:**
- Branch değiştirmeden önce değişiklikleri saklamak
- Acil bir hata düzeltmesi yapmak için mevcut işi kenara koymak
- Değişiklikleri commit etmeden test etmek


---

## İleri Düzey Komutlar

### 18. git cherry-pick
**Ne İşe Yarar:** Belirli bir commit'i mevcut branch'e kopyalar.

```bash
# Tek commit'i al
git cherry-pick a1b2c3d

# Birden fazla commit al
git cherry-pick a1b2c3d e4f5g6h

# Commit range'i al
git cherry-pick a1b2c3d..e4f5g6h

# Cherry-pick'i devam ettir
git cherry-pick --continue

# Cherry-pick'i iptal et
git cherry-pick --abort
```

---

### 19. git revert
**Ne İşe Yarar:** Bir commit'in etkisini geri alır (yeni commit oluşturarak).

```bash
# Son commit'i geri al
git revert HEAD

# Belirli commit'i geri al
git revert a1b2c3d

# Birden fazla commit'i geri al
git revert a1b2c3d e4f5g6h

# Merge commit'i geri al
git revert -m 1 merge-commit-hash
```

**Reset vs Revert:**
- `reset`: Geçmişi siler (tehlikeli)
- `revert`: Yeni commit oluşturur (güvenli)

---

### 20. git tag
**Ne İşe Yarar:** Belirli commit'lere etiket ekler (genellikle versiyon için).

```bash
# Lightweight tag oluştur
git tag v1.0.0

# Annotated tag oluştur (önerilen)
git tag -a v1.0.0 -m "Versiyon 1.0.0"

# Tag'leri listele
git tag
git tag -l "v1.*"

# Tag detaylarını göster
git show v1.0.0

# Tag'i push et
git push origin v1.0.0

# Tüm tag'leri push et
git push origin --tags

# Tag sil (yerel)
git tag -d v1.0.0

# Tag sil (uzak)
git push origin --delete v1.0.0

# Eski commit'e tag ekle
git tag -a v0.9.0 a1b2c3d -m "Eski versiyon"
```

---

### 21. git clean
**Ne İşe Yarar:** Takip edilmeyen dosyaları siler.

```bash
# Silinecek dosyaları göster (güvenli)
git clean -n
git clean --dry-run

# Dosyaları sil
git clean -f

# Klasörleri de sil
git clean -fd

# .gitignore'daki dosyaları da sil
git clean -fx

# İnteraktif temizlik
git clean -i
```

**Dikkat:** Bu komut geri alınamaz!

---

### 22. git blame
**Ne İşe Yarar:** Dosyanın her satırını kimin değiştirdiğini gösterir.

```bash
# Dosyanın tamamını göster
git blame dosya.txt

# Belirli satırları göster
git blame -L 10,20 dosya.txt

# E-posta göster
git blame -e dosya.txt

# Kısa format
git blame -s dosya.txt
```

---

### 23. git bisect
**Ne İşe Yarar:** Binary search ile hata yaratan commit'i bulur.

```bash
# Bisect başlat
git bisect start

# Mevcut commit'in kötü olduğunu işaretle
git bisect bad

# İyi bir commit işaretle
git bisect good a1b2c3d

# Test et, sonra işaretle
git bisect good  # veya
git bisect bad

# Bisect'i bitir
git bisect reset
```

---

### 24. git reflog
**Ne İşe Yarar:** Tüm HEAD hareketlerini gösterir (kayıp commit'leri bulmak için).

```bash
# Reflog'u göster
git reflog

# Son 10 girişi göster
git reflog -10

# Belirli branch'in reflog'u
git reflog show branch-adi

# Kayıp commit'i geri getir
git checkout a1b2c3d
git branch kurtarilan-branch
```


---

## Pratik Senaryolar

### Senaryo 1: Yeni Proje Başlatma

```bash
# 1. Proje klasörü oluştur
mkdir yeni-proje
cd yeni-proje

# 2. Git başlat
git init

# 3. İlk dosyaları oluştur
echo "# Yeni Proje" > README.md

# 4. .gitignore oluştur
echo "node_modules/" > .gitignore
echo ".env" >> .gitignore

# 5. İlk commit
git add .
git commit -m "Initial commit"

# 6. GitHub'a bağlan
git remote add origin https://github.com/kullanici/yeni-proje.git

# 7. Push et
git push -u origin main
```

---

### Senaryo 2: Mevcut Projeyi GitHub'a Yükleme

```bash
# 1. Proje klasörüne git
cd mevcut-proje

# 2. Git başlat
git init

# 3. Dosyaları ekle
git add .
git commit -m "Initial commit"

# 4. GitHub'da repo oluştur (web'den)

# 5. Remote ekle
git remote add origin https://github.com/kullanici/mevcut-proje.git

# 6. Push et
git branch -M main
git push -u origin main
```

---

### Senaryo 3: Yeni Özellik Geliştirme (Feature Branch)

```bash
# 1. Ana branch'i güncelle
git checkout main
git pull origin main

# 2. Yeni feature branch oluştur
git checkout -b feature/kullanici-girisi

# 3. Kod yaz ve commit et
git add .
git commit -m "feat: Kullanıcı giriş sayfası eklendi"

# 4. Daha fazla değişiklik
git add .
git commit -m "feat: Şifre doğrulama eklendi"

# 5. Branch'i push et
git push -u origin feature/kullanici-girisi

# 6. GitHub'da Pull Request oluştur

# 7. Merge edildikten sonra branch'i sil
git checkout main
git pull origin main
git branch -d feature/kullanici-girisi
```

---

### Senaryo 4: Hata Düzeltme (Hotfix)

```bash
# 1. Ana branch'ten hotfix branch oluştur
git checkout main
git checkout -b hotfix/kritik-hata

# 2. Hatayı düzelt
git add .
git commit -m "fix: Kritik güvenlik hatası düzeltildi"

# 3. Push et
git push -u origin hotfix/kritik-hata

# 4. Main'e merge et
git checkout main
git merge hotfix/kritik-hata
git push origin main

# 5. Hotfix branch'i sil
git branch -d hotfix/kritik-hata
git push origin --delete hotfix/kritik-hata
```

---

### Senaryo 5: Yanlış Commit'i Geri Alma

```bash
# Durum 1: Henüz push etmediyseniz
git reset --soft HEAD~1  # Değişiklikler kalır
# veya
git reset --hard HEAD~1  # Değişiklikler silinir

# Durum 2: Push ettiyseniz
git revert HEAD  # Yeni commit oluşturur
git push origin main
```

---

### Senaryo 6: Merge Çakışması Çözme

```bash
# 1. Branch'i merge et
git checkout main
git merge feature-branch
# Çakışma oluştu!

# 2. Çakışan dosyaları kontrol et
git status

# 3. Dosyaları düzenle (<<<, ===, >>> işaretlerini temizle)

# 4. Düzeltilmiş dosyaları ekle
git add cakisan-dosya.txt

# 5. Merge'i tamamla
git commit

# 6. Push et
git push origin main
```

---

### Senaryo 7: Başkasının Projesine Katkıda Bulunma

```bash
# 1. Projeyi fork et (GitHub'da)

# 2. Fork'u klonla
git clone https://github.com/sizin-kullanici/proje.git
cd proje

# 3. Upstream ekle
git remote add upstream https://github.com/orjinal-kullanici/proje.git

# 4. Feature branch oluştur
git checkout -b feature/yeni-ozellik

# 5. Değişiklikleri yap
git add .
git commit -m "feat: Yeni özellik eklendi"

# 6. Fork'a push et
git push origin feature/yeni-ozellik

# 7. GitHub'da Pull Request oluştur

# 8. Upstream'i güncelle
git checkout main
git fetch upstream
git merge upstream/main
git push origin main
```

---

### Senaryo 8: Geçici Değişiklikleri Saklama

```bash
# 1. Çalışırken acil bir hata bildirimi geldi
git status  # Değişiklikler var

# 2. Değişiklikleri sakla
git stash save "Yarım kalan özellik"

# 3. Hotfix branch'e geç
git checkout hotfix/acil-hata

# 4. Hatayı düzelt ve commit et
git add .
git commit -m "fix: Acil hata düzeltildi"

# 5. Ana branch'e dön
git checkout feature/yeni-ozellik

# 6. Saklanan değişiklikleri geri getir
git stash pop
```


---

## Faydalı Git Kısayolları (Aliases)

```bash
# Kısayolları ayarlama
git config --global alias.co checkout
git config --global alias.br branch
git config --global alias.ci commit
git config --global alias.st status
git config --global alias.unstage 'reset HEAD --'
git config --global alias.last 'log -1 HEAD'
git config --global alias.visual 'log --graph --oneline --all'
git config --global alias.amend 'commit --amend --no-edit'

# Kullanım
git co main        # git checkout main
git br             # git branch
git ci -m "mesaj"  # git commit -m "mesaj"
git st             # git status
git visual         # Güzel log görünümü
```

---

## .gitignore Dosyası

**.gitignore** dosyası, Git'in takip etmemesi gereken dosyaları belirtir.

```bash
# Node.js projesi için örnek .gitignore
node_modules/
npm-debug.log
.env
.env.local
dist/
build/
*.log

# Python projesi için
__pycache__/
*.py[cod]
venv/
.env

# IDE dosyaları
.vscode/
.idea/
*.swp
*.swo

# İşletim sistemi dosyaları
.DS_Store
Thumbs.db

# Geçici dosyalar
*.tmp
*.bak
~*
```

**Özel Durumlar:**
```bash
# Tüm .log dosyalarını yoksay
*.log

# Ama important.log'u takip et
!important.log

# Sadece root'taki TODO dosyasını yoksay
/TODO

# build/ klasöründeki her şeyi yoksay
build/

# doc/notes.txt'yi yoksay ama doc/server/arch.txt'yi yoksayma
doc/*.txt
```

---

## Git İş Akışları

### 1. Centralized Workflow (Merkezi İş Akışı)
```bash
# Herkes main branch'te çalışır
git pull origin main
# Değişiklik yap
git add .
git commit -m "Değişiklik"
git push origin main
```

### 2. Feature Branch Workflow
```bash
# Her özellik için ayrı branch
git checkout -b feature/yeni-ozellik
# Geliştir
git push origin feature/yeni-ozellik
# Pull Request oluştur
# Merge et
```

### 3. Gitflow Workflow
```bash
# Ana branch'ler: main, develop
# Destek branch'leri: feature/, release/, hotfix/

# Feature geliştirme
git checkout develop
git checkout -b feature/yeni-ozellik
# Geliştir
git checkout develop
git merge feature/yeni-ozellik

# Release hazırlama
git checkout -b release/1.0.0 develop
# Test et, düzelt
git checkout main
git merge release/1.0.0
git tag -a v1.0.0

# Hotfix
git checkout -b hotfix/kritik-hata main
# Düzelt
git checkout main
git merge hotfix/kritik-hata
git checkout develop
git merge hotfix/kritik-hata
```

### 4. Forking Workflow
```bash
# Açık kaynak projeler için
# 1. Fork et
# 2. Klonla
# 3. Feature branch oluştur
# 4. Push et (kendi fork'una)
# 5. Pull Request oluştur
```

---

## Sık Karşılaşılan Sorunlar ve Çözümleri

### Sorun 1: "Your branch is ahead of 'origin/main'"
```bash
# Çözüm: Push et
git push origin main
```

### Sorun 2: "Your branch is behind 'origin/main'"
```bash
# Çözüm: Pull et
git pull origin main
```

### Sorun 3: "Merge conflict"
```bash
# Çözüm:
# 1. Çakışan dosyaları düzenle
# 2. git add cakisan-dosya.txt
# 3. git commit
```

### Sorun 4: "Detached HEAD state"
```bash
# Çözüm: Branch oluştur
git checkout -b yeni-branch
# veya ana branch'e dön
git checkout main
```

### Sorun 5: Yanlışlıkla büyük dosya commit ettim
```bash
# Çözüm: Son commit'ten kaldır
git rm --cached buyuk-dosya.zip
git commit --amend --no-edit

# Geçmişten tamamen sil (ileri düzey)
git filter-branch --tree-filter 'rm -f buyuk-dosya.zip' HEAD
```

### Sorun 6: Commit mesajını değiştirmek istiyorum
```bash
# Son commit için
git commit --amend -m "Yeni mesaj"

# Eski commit için (interaktif rebase)
git rebase -i HEAD~3
# "pick" yerine "reword" yaz
```

### Sorun 7: Yanlış branch'te commit yaptım
```bash
# Çözüm: Commit'i doğru branch'e taşı
git log  # Commit hash'ini al
git checkout dogru-branch
git cherry-pick a1b2c3d
git checkout yanlis-branch
git reset --hard HEAD~1
```

---

## Git En İyi Pratikleri

### ✅ Yapılması Gerekenler

1. **Sık sık commit yapın**
   ```bash
   # Her mantıklı değişiklikten sonra commit
   git commit -m "feat: Kullanıcı doğrulama eklendi"
   ```

2. **Anlamlı commit mesajları yazın**
   ```bash
   # İyi
   git commit -m "fix: Şifre sıfırlama e-postası hatası düzeltildi"
   
   # Kötü
   git commit -m "düzeltme"
   ```

3. **Push etmeden önce pull yapın**
   ```bash
   git pull origin main
   git push origin main
   ```

4. **Feature branch kullanın**
   ```bash
   git checkout -b feature/yeni-ozellik
   ```

5. **.gitignore kullanın**
   ```bash
   # Hassas bilgileri ve gereksiz dosyaları yoksayın
   ```

### ❌ Yapılmaması Gerekenler

1. **Main branch'te doğrudan çalışmayın**
2. **Büyük dosyaları commit etmeyin**
3. **Hassas bilgileri (şifreler, API anahtarları) commit etmeyin**
4. **Public branch'lerde force push yapmayın**
5. **Anlaşılmaz commit mesajları yazmayın**

---

## Hızlı Referans Tablosu

| Komut | Açıklama |
|-------|----------|
| `git init` | Yeni repo oluştur |
| `git clone <url>` | Repo'yu klonla |
| `git status` | Durum kontrolü |
| `git add <dosya>` | Dosyayı staging'e ekle |
| `git commit -m "mesaj"` | Commit oluştur |
| `git push` | Uzak sunucuya gönder |
| `git pull` | Uzak sunucudan çek |
| `git branch` | Branch listele |
| `git checkout <branch>` | Branch'e geç |
| `git merge <branch>` | Branch'i birleştir |
| `git log` | Commit geçmişi |
| `git diff` | Farkları göster |
| `git stash` | Değişiklikleri sakla |
| `git reset` | Commit'i geri al |
| `git revert` | Commit'i tersine çevir |

---

## Kaynaklar

- **Resmi Dokümantasyon:** https://git-scm.com/doc
- **Git Cheat Sheet:** https://education.github.com/git-cheat-sheet-education.pdf
- **Interactive Git Tutorial:** https://learngitbranching.js.org/
- **Pro Git Kitabı (Türkçe):** https://git-scm.com/book/tr/v2

---

**Son Güncelleme:** 30 Ocak 2026
**Hazırlayan:** Kiro AI Assistant
