# Gorev Takip - Sorunlar ve Yapilan Duzeltmeler

## 1. Dosya Yukleme Hatasi (Cozuldu)

### Sorun
- Gorev detay sayfasinda dosya eki yuklenmeye calisildiginda "Yukleme hatasi" mesaji goruluyordu.
- Birden fazla server sureci ayni anda port 3001'i kullanmaya calisiyordu (EADDRINUSE hatasi).
- CORS yapilandirmasi sadece `localhost:5173`'e izin veriyordu, ancak client `localhost:5174`'te calisiyordu.
- `uploads` dizini yolu goreli (relative) olarak tanimlanmisti, sunucu CWD'sine bagli olarak yanlis dizine bakiliyordu.

### Yapilan Duzeltmeler
- **CORS**: `server/src/index.js` dosyasinda CORS origin ayari `5173`, `5174`, `5175` portlarini kapsayacak sekilde guncellendi.
- **Upload Dizin Yolu**: `server/src/routes/attachments.js` dosyasinda `./uploads` yerine `path.resolve(__dirname, '../../uploads')` ile mutlak yol kullanildi.
- **Static Dosya Servisi**: `server/src/index.js` dosyasinda `/uploads` static yolu mutlak path ile guncellendi.

## 2. Gorev Olustururken Dosya Ekleme (Eklendi)

### Sorun
- Yeni gorev olusturma modalinda dosya eki ekleme secenegi yoktu.
- Kullanici sadece gorev olusturduktan sonra detay sayfasindan dosya yukleyebiliyordu.

### Yapilan Duzeltme
- `client/src/components/TaskModal.jsx` dosyasina dosya eki bolumu eklendi:
  - Dosya secme alani (tikla ve sec)
  - Secilen dosyalari listeleme (isim + boyut)
  - Dosya silme butonu
  - Gorev kaydedildikten sonra secilen dosyalar otomatik olarak `/api/attachments/task/:taskId` endpointine yukleniyor
  - Hem yeni gorev olusturma hem de mevcut gorevi duzenleme modunda calisiyor

## 3. Degisiklik Yapilan Dosyalar

| Dosya | Degisiklik |
|-------|-----------|
| `nodejs-app/server/src/index.js` | CORS origin guncellendi, path import eklendi, uploads static yolu duzeltildi |
| `nodejs-app/server/src/routes/attachments.js` | Upload dizin yolu mutlak yol olarak duzeltildi |
| `nodejs-app/client/src/components/TaskModal.jsx` | Dosya eki secme ve yukleme ozelligi eklendi |

## 4. Teknik Notlar

- Desteklenen dosya turleri: PDF, DOC, DOCX, XLS, XLSX, PNG, JPG, JPEG, GIF, TXT, ZIP
- Maksimum dosya boyutu: 10MB
- Dosyalar sunucuda `nodejs-app/server/uploads/` dizininde saklanir
- Her dosya icin benzersiz bir isim olusturulur (timestamp + random sayi)
