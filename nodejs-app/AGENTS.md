# AGENTS.md

This file provides guidance to agents when working with code in this repository.

- Monorepo-ish yapı: root yalnızca orkestrasyon scriptleri içerir; uygulama kodu [client/package.json](client/package.json) ve [server/package.json](server/package.json) altında yönetilir.
- Backend ESM zorunlu (`"type": "module"`); server importlarında `.js` uzantısı beklenir (bkz. [server/src/index.js](server/src/index.js)).
- Frontend API çağrılarında ham axios yerine [client/src/services/api.js](client/src/services/api.js) kullanılmalı: `withCredentials`, token refresh queue ve 401 yönlendirme burada merkezileştirilmiş.
- Frontend route geçişleri [client/src/App.jsx](client/src/App.jsx) içinde `React.lazy + Suspense + nprogress` ile kurgulu; yeni sayfa eklerken aynı desene uy.
- `BrowserRouter` geleceğe dönük flaglerle başlatılıyor (bkz. [client/src/main.jsx](client/src/main.jsx)); router davranışlarını test ederken bunu dikkate al.
- Vite proxy sadece `/api` ve `/uploads` için aktif (bkz. [client/vite.config.js](client/vite.config.js)); dosya URL’leri backend’den servis edilir.
- Server global UTF-8 JSON header override yapıyor (bkz. [server/src/index.js](server/src/index.js)); karakter bozulması debug’ında ilk kontrol noktası burası.
- Login/OTP tarafında birden fazla rate-limit katmanı var: route-level ve global limiter (bkz. [server/src/index.js](server/src/index.js), [server/src/middleware/rateLimit.js](server/src/middleware/rateLimit.js)).
- Auth cookie-first çalışır; header/query yalnızca fallback/SSE için (bkz. [server/src/middleware/auth.js](server/src/middleware/auth.js)).
- Jest server testleri `NODE_OPTIONS=--experimental-vm-modules` ile koşmalı; tek test için mevcut script örneği: [run-critical-path-test-from-root.bat](run-critical-path-test-from-root.bat).
- Server test ortamı env’i [server/jest.setup.js](server/jest.setup.js) içinde zorlanır (`DATABASE_URL=file:./test.db`, `NODE_ENV=test`).
- Vitest jsdom setup mock’ları [client/src/test/setup.js](client/src/test/setup.js) içinde; DOM API hatalarında önce bu dosyayı güncelle.
- Bu repoda lint scripti/konfigürasyonu tanımlı değil (`package.json` dosyalarında `lint` yok); kalite kontrol pratikte test komutlarıyla sağlanıyor.
- Hızlı komut özeti:
  - Tüm dev: `npm run dev` (root)
  - Server test: `npm run test:server` (root)
  - Server tek test: `cd server && npx cross-env NODE_OPTIONS=--experimental-vm-modules jest <test-dosyası>`
  - Client tek test: `cd client && npm test -- --run <dosya>` (örn. [client/run-test.bat](client/run-test.bat)).
