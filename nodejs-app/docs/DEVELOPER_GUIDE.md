# Email Task Manager - Geliştirici Dokümantasyonu

## Proje Yapısı

```
nodejs-app/
├── client/                 # React Frontend
│   ├── public/            # Statik dosyalar
│   │   ├── manifest.json  # PWA manifest
│   │   ├── sw.js          # Service Worker
│   │   └── offline.html   # Çevrimdışı sayfa
│   └── src/
│       ├── components/    # React bileşenleri
│       ├── pages/         # Sayfa bileşenleri
│       ├── hooks/         # Custom hooks
│       ├── store/         # Zustand store'lar
│       └── services/      # API ve servisler
│
├── server/                # Express Backend
│   ├── prisma/           # Prisma schema ve migrations
│   ├── src/
│   │   ├── routes/       # API endpoint'leri
│   │   ├── services/     # İş mantığı servisleri
│   │   ├── middleware/   # Express middleware'leri
│   │   └── lib/          # Yardımcı kütüphaneler
│   └── uploads/          # Yüklenen dosyalar
│
└── docs/                  # Dokümantasyon
```

## Kurulum

### Gereksinimler
- Node.js 18+
- npm veya yarn

### Adımlar

```bash
# Bağımlılıkları yükle
npm run install:all

# Veritabanını oluştur
cd server
npx prisma migrate dev

# Geliştirme sunucusunu başlat
cd ..
npm run dev
```

## Mimari

### Backend (Express + Prisma)

#### Route Yapısı
```javascript
// routes/tasks.js
router.get('/', authenticate, async (req, res) => {
  // GET /api/tasks
});

router.post('/', authenticate, validate(schemas.createTask), async (req, res) => {
  // POST /api/tasks
});
```

#### Middleware Zinciri
1. `cors` - CORS yapılandırması
2. `express.json` - JSON body parsing
3. `rateLimit` - Rate limiting
4. `authenticate` - JWT doğrulama
5. `validate` - Input validation
6. `authorize` - Yetkilendirme

#### Servisler
- `NotificationService` - Bildirim yönetimi
- `ActivityService` - Aktivite loglama
- `ReportService` - Rapor oluşturma
- `DependencyService` - Görev bağımlılıkları
- `FilterService` - Gelişmiş filtreleme

### Frontend (React + Vite)

#### State Yönetimi (Zustand)
```javascript
// store/taskStore.js
import { create } from 'zustand';

export const useTaskStore = create((set) => ({
  tasks: [],
  loading: false,
  fetchTasks: async () => {
    set({ loading: true });
    const tasks = await api.get('/tasks');
    set({ tasks, loading: false });
  }
}));
```

#### Custom Hooks
- `useSwipeGesture` - Mobil swipe hareketleri
- `useInfiniteScroll` - Sonsuz kaydırma
- `useFormValidation` - Form doğrulama
- `useToast` - Toast bildirimleri
- `useKeyboardShortcuts` - Klavye kısayolları

## Veritabanı Şeması

### Ana Modeller
- `User` - Kullanıcılar
- `Task` - Görevler
- `Comment` - Yorumlar
- `Notification` - Bildirimler
- `Activity` - Aktivite logları
- `TaskDependency` - Görev bağımlılıkları
- `FilterSet` - Kayıtlı filtreler
- `ReportTemplate` - Rapor şablonları

### Migration Oluşturma
```bash
cd server
npx prisma migrate dev --name migration_name
```

## Test

### Backend Testleri
```bash
cd server
npm test
npm run test:property  # Property-based tests
```

### Frontend Testleri
```bash
cd client
npm test
```

## Güvenlik

### Uygulanan Önlemler
- JWT tabanlı kimlik doğrulama
- Rate limiting
- Input validation
- XSS koruması
- CSRF koruması
- SQL injection koruması (Prisma ORM)
- Security headers

### Middleware Kullanımı
```javascript
import { authenticate } from './middleware/auth.js';
import { rateLimit } from './middleware/rateLimit.js';
import { validate, schemas } from './middleware/validation.js';
import { requireRole, requireOwnership } from './middleware/authorization.js';

router.post('/admin/users',
  authenticate,
  requireRole('admin'),
  validate(schemas.createUser),
  createUser
);
```

## PWA

### Service Worker
- Offline cache stratejileri
- Background sync
- Push notifications

### Offline Desteği
- IndexedDB ile veri cache'leme
- Offline queue ile işlem sıralama
- Online olunca otomatik senkronizasyon

## Deployment

### Environment Variables
```env
DATABASE_URL="file:./dev.db"
JWT_SECRET="your-secret-key"
PORT=3001
NODE_ENV=production
```

### Production Build
```bash
# Frontend build
cd client
npm run build

# Backend başlat
cd ../server
npm start
```

## API Referansı
Detaylı API dokümantasyonu için `API_DOCS.md` dosyasına bakın.

## Katkıda Bulunma
1. Fork yapın
2. Feature branch oluşturun
3. Değişikliklerinizi commit edin
4. Pull request açın
