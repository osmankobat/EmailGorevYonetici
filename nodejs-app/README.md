# Email Task Manager - Node.js Version

Modern, tam özellikli görev yönetim uygulaması.

## Tech Stack

- **Frontend:** React 18 + Vite + TailwindCSS + Zustand
- **Backend:** Express.js + Prisma ORM
- **Database:** SQLite (PostgreSQL'e geçilebilir)
- **AI:** OpenAI GPT-4 / Google Gemini
- **Charts:** Recharts

## Kurulum

```bash
# Tüm bağımlılıkları yükle
npm run install:all

# Server .env dosyasını oluştur
cd server
copy .env.example .env
# .env dosyasını düzenle

# Veritabanını oluştur
npm run db:push
npm run db:generate

# Geliştirme sunucularını başlat
cd ..
npm run dev
```

## Özellikler

### Görev Yönetimi
- ✅ Görev CRUD işlemleri
- ✅ Alt görevler (subtasks)
- ✅ Notlar ve yorumlar
- ✅ İlerleme takibi
- ✅ Versiyon geçmişi
- ✅ Dosya ekleri (attachments)
- ✅ Etiketler (tags)
- ✅ Toplu işlemler (bulk actions)
- ✅ Görev şablonları
- ✅ Tekrarlayan görevler

### Görünümler
- ✅ Dashboard (istatistikler, grafikler, aktivite akışı)
- ✅ Liste görünümü (filtreleme, arama)
- ✅ Kanban Board (drag & drop)
- ✅ Takvim görünümü
- ✅ Raporlar sayfası

### Zaman Yönetimi
- ✅ Zaman takibi (timer)
- ✅ Manuel zaman girişi
- ✅ Floating timer widget
- ✅ Pomodoro timer
- ✅ Zaman raporları

### Hatırlatıcılar & Bildirimler
- ✅ Görev hatırlatıcıları
- ✅ Browser notifications
- ✅ Real-time bildirimler (SSE)
- ✅ Bildirim merkezi

### Entegrasyonlar
- ✅ Gmail entegrasyonu (OAuth 2.0)
- ✅ AI ile e-postadan görev çıkarma
- ✅ Google Chat webhook

### Kullanıcı Deneyimi
- ✅ Klavye kısayolları
- ✅ Dark/Light tema
- ✅ Responsive tasarım
- ✅ Aktivite akışı

### Diğer
- ✅ JWT authentication
- ✅ Profil düzenleme
- ✅ Şifre değiştirme
- ✅ Export/Import (JSON, CSV)

## Klavye Kısayolları

| Kısayol | Açıklama |
|---------|----------|
| `Ctrl+K` | Arama |
| `Ctrl+N` | Yeni görev |
| `G D` | Dashboard'a git |
| `G T` | Görevlere git |
| `G K` | Kanban'a git |
| `G C` | Takvime git |
| `G R` | Raporlara git |
| `G S` | Ayarlara git |
| `?` | Kısayolları göster |

## API Endpoints

### Auth
- `POST /api/auth/register` - Kayıt
- `POST /api/auth/login` - Giriş
- `GET /api/auth/me` - Kullanıcı bilgisi
- `PUT /api/auth/profile` - Profil güncelle
- `PUT /api/auth/password` - Şifre değiştir

### Tasks
- `GET /api/tasks` - Görevleri listele
- `GET /api/tasks/:id` - Görev detayı
- `POST /api/tasks` - Görev oluştur
- `PUT /api/tasks/:id` - Görev güncelle
- `DELETE /api/tasks/:id` - Görev sil
- `POST /api/tasks/bulk/status` - Toplu durum güncelle
- `POST /api/tasks/bulk/priority` - Toplu öncelik güncelle
- `POST /api/tasks/bulk/delete` - Toplu sil

### Templates
- `GET /api/templates` - Şablonları listele
- `POST /api/templates` - Şablon oluştur
- `POST /api/templates/:id/create-task` - Şablondan görev oluştur
- `DELETE /api/templates/:id` - Şablon sil

### Recurring Tasks
- `GET /api/recurring` - Tekrarlayan görevler
- `POST /api/recurring` - Tekrarlayan görev oluştur
- `PATCH /api/recurring/:id/toggle` - Aktif/pasif yap
- `DELETE /api/recurring/:id` - Sil

### Time Tracking
- `GET /api/time-entries/task/:taskId` - Zaman kayıtları
- `GET /api/time-entries/running` - Çalışan timer
- `POST /api/time-entries/start` - Timer başlat
- `POST /api/time-entries/stop/:id` - Timer durdur

### Tags
- `GET /api/tags` - Tüm etiketler
- `POST /api/tags` - Etiket oluştur
- `POST /api/tags/task/:taskId` - Göreve etiket ekle
- `DELETE /api/tags/task/:taskId/:tagId` - Etiketi kaldır

### Activity
- `GET /api/activity` - Son aktiviteler

### Export/Import
- `GET /api/export/tasks/json` - JSON olarak dışa aktar
- `GET /api/export/tasks/csv` - CSV olarak dışa aktar
- `POST /api/export/tasks/json` - JSON'dan içe aktar

### Notifications
- `GET /api/notifications/stream` - SSE stream
- `GET /api/notifications/upcoming` - Yaklaşan hatırlatmalar

### Stats & Reports
- `GET /api/stats` - Dashboard istatistikleri
- `GET /api/stats/reports` - Detaylı raporlar

## Proje Yapısı

```
nodejs-app/
├── client/                 # React frontend
│   ├── src/
│   │   ├── components/     # UI bileşenleri
│   │   │   ├── ActivityFeed.jsx
│   │   │   ├── FileAttachments.jsx
│   │   │   ├── FloatingTimer.jsx
│   │   │   ├── KeyboardShortcutsHelp.jsx
│   │   │   ├── Layout.jsx
│   │   │   ├── NotificationCenter.jsx
│   │   │   ├── PomodoroTimer.jsx
│   │   │   ├── TagManager.jsx
│   │   │   ├── TaskModal.jsx
│   │   │   ├── TaskReminders.jsx
│   │   │   └── TimeTracker.jsx
│   │   ├── pages/          # Sayfa bileşenleri
│   │   │   ├── Calendar.jsx
│   │   │   ├── Dashboard.jsx
│   │   │   ├── KanbanBoard.jsx
│   │   │   ├── Login.jsx
│   │   │   ├── Recurring.jsx
│   │   │   ├── Reports.jsx
│   │   │   ├── Settings.jsx
│   │   │   ├── TaskDetail.jsx
│   │   │   ├── Tasks.jsx
│   │   │   └── Templates.jsx
│   │   ├── hooks/          # Custom hooks
│   │   ├── services/       # API servisleri
│   │   └── store/          # Zustand store
│   └── ...
├── server/                 # Express backend
│   ├── src/
│   │   ├── routes/         # API route'ları
│   │   ├── services/       # İş mantığı
│   │   ├── middleware/     # Auth middleware
│   │   └── lib/            # Prisma client
│   └── prisma/             # Database schema
└── ...
```

## Lisans

MIT
