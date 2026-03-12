# Codex Proje Araştırma Raporu

Tarih: 4 Mart 2026  
Konum: `C:\Users\Osman KOBAT\email-task-manager\nodejs-app`

## 1) Kapsam ve Yöntem

- Monorepo yapısı (`client` + `server`) ve kritik middleware/route/service/test dosyaları incelendi.
- Doğrulama komutları çalıştırıldı:
  - Backend tam test: `cd server && npx cross-env NODE_OPTIONS=--experimental-vm-modules jest --runInBand`
  - Frontend tam test: `cd client && npm test -- --run` (JSON raporla sayısal doğrulama alındı)
  - Build: `npm run build`
- Not: Bu terminal ortamında worker spawn kısıtı var. Bu yüzden bazı varsayılan paralel komutlar (`npm run test:server`, Vite/Vitest ilk denemeler) `spawn EPERM` verebiliyor.

## 2) Yönetici Özeti (Güncel)

Proje mimarisi güçlü ve backend test sağlığı şu an iyi seviyede. Ana kalite riski frontend test katmanında.

- Backend: **yeşil** (`20/20` suite, `439/439` test geçti).
- Frontend: **kırmızı** (`14` dosyanın `10`u başarısız, `69 failed / 404 passed / 473 total`).
- Build: **başarılı**, fakat büyük chunk uyarısı var (`GoogleChat` ~`527.58 kB`).

## 3) Artılar (Güçlü Yönler)

1. Mimari ayrışma iyi:
   - Backend route/service ayrımı net (`server/src/routes`, `server/src/services`).
   - Frontend domain bazlı bileşen/sayfa/store ayrımı güçlü.
2. Backend ESM ve test altyapısı olgun:
   - ESM import düzeni ve testlerde modern mock yaklaşımı (`unstable_mockModule`) kullanılabiliyor.
3. API istemcisi merkezileştirilmiş:
   - Frontend’de token/refresh/401 akışı `client/src/services/api.js` üzerinden tek noktada.
4. Router ve yükleme deneyimi iyi:
   - `React.lazy + Suspense + nprogress` ile route geçişleri optimize.
5. Güvenlik temeli var:
   - Auth, rate limit, güvenlik middleware katmanları mevcut.
6. Fonksiyonel kapsam geniş:
   - Görev yönetimi yanında board, chat/mail, filtreleme, bağımlılık/critical path gibi ileri özellikler var.

## 4) Eksikler (Önceliklendirilmiş)

### P0 - Frontend Test/Kod Drift

Başarısız testlerin önemli kısmı gerçek bug yerine kontrat/metin drift’i:

1. Metin karşılaştırmalarında aksan farkı:
   - `Geçerli` vs `Gecerli`, `Yükleniyor` vs `Yukleniyor` gibi.
2. Auth store kontrat drift’i:
   - `rememberMe` alanı login payload’ına eklendi, test eski payload bekliyor.
3. taskStore davranış drift’i:
   - Hata fırlatma yerine state güncelleme davranışı testlerle uyumsuz.
4. FilterBuilder / SavedFilters erişilebilirlik ve seçim senaryoları:
   - Label-control eşleşmesi ve DOM beklentilerinde test kırıkları.
5. Gantt property testleri:
   - Üretilen örneklerde component çıktısı ile property beklentisi uyuşmuyor.

### P1 - Kalite Kapısı Eksikleri

1. Lint script’i yok:
   - root/client/server `package.json` içinde `lint` komutu tanımlı değil.
2. CI workflow dizini yok:
   - `.github/workflows` mevcut değil.
3. Konsol çağrıları yüksek:
   - `server/src`: `72`
   - `client/src`: `95`

### P1 - Güvenlik/Operasyonel Riskler

1. CSRF middleware tanımlı ama app seviyesinde bağlı görünmüyor:
   - `server/src/middleware/security.js` içinde mevcut, `server/src/index.js` üzerinde kullanım izi yok.
2. Rate limit store bellek içi:
   - `new Map()` + `req.ip` yaklaşımı tek instance için uygun, yatay ölçeklemede zayıf.
3. Runtime `.env` yazımı:
   - `server/src/routes/auth.js` içinde `.env` dosyasına yazma akışı var (`fs.writeFileSync`).

### P2 - Ölçeklenebilirlik ve Bakım

1. Node sürüm standardı yok:
   - `engines` alanı package dosyalarında tanımlı değil.
2. Migration geçmişi minimal:
   - `server/prisma/migrations` altında tek migration klasörü görünüyor.
3. Bundle optimizasyon ihtiyacı:
   - `GoogleChat` chunk’ı `500kB+` uyarısı üretiyor.

## 5) Test ve Build Sonuçları (Güncel)

### Backend (Jest)

- Komut (başarılı):  
  `cd server && npx cross-env NODE_OPTIONS=--experimental-vm-modules jest --runInBand`
- Sonuç: `20 passed`, `20 total` suite
- Test: `439 passed`, `439 total`

Not: Root script `npm run test:server` bu ortamda worker spawn (`EPERM`) nedeniyle paralel modda başarısız olabiliyor; `--runInBand` ile gerçek test sağlığı yeşil.

### Frontend (Vitest)

- Komut: `cd client && npm test -- --run`
- Sonuç:
  - Dosya: `10 failed | 4 passed (14)`
  - Test: `69 failed | 404 passed (473)`
- Öne çıkan kırık dosyalar:
  - `src/components/GanttChart.test.jsx`
  - `src/components/GanttChart.property.test.jsx`
  - `src/components/FilterBuilder.test.jsx`
  - `src/components/SavedFilters.test.jsx`
  - `src/hooks/__tests__/useFormValidation.test.js`
  - `src/store/__tests__/authStore.test.js`
  - `src/store/__tests__/taskStore.test.js`

### Build

- Komut: `npm run build`
- Sonuç: başarılı
- Uyarı: bazı chunk’lar >500 kB (`GoogleChat` chunk ~`527.58 kB`)

## 6) Önerilen Aksiyon Planı

1. Frontend testleri iki dalgada düzelt:
   - Dalga 1: metin/kontrat drift (hızlı kazanım, düşük risk)
   - Dalga 2: Gantt + FilterBuilder gibi davranışsal kırıklar
2. Kalite kapısı ekle:
   - En az `server test --runInBand`, `client test`, `client build` CI’da zorunlu olsun.
3. Lint standardı getir:
   - `eslint + prettier` + pre-commit hook.
4. Güvenlik sertleştirme:
   - CSRF korumasını gerçekten route zincirine bağla.
   - Rate limit store’u Redis gibi merkezi store’a taşı.
5. Operasyonel risk azalt:
   - Runtime `.env` yazımını kaldır, secret yönetimini deploy/env seviyesine çek.
6. Bundle azaltma:
   - `GoogleChat` ve büyük sayfalar için manual chunk + ek lazy split.

---

Genel değerlendirme: Mimari ve backend test güvenilirliği güçlü bir seviyeye geldi. Projedeki ana kırmızı alan frontend test katmanı; bunu stabilize ettikten sonra değişiklik güvenliği belirgin şekilde artar.
