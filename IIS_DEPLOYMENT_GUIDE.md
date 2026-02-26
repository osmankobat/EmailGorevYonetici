# 🌐 IIS Deployment ve Domain Yapılandırması Rehberi

## 📍 Veritabanı Konumları

### Mevcut Veritabanları

#### 1. Basic Versiyon
```
Konum: C:\Users\Osman KOBAT\email-task-manager\data\tasks.db
Boyut: ~50-500 KB (görev sayısına göre)
Tip: SQLite
Tablolar: tasks, email_sync
```

#### 2. Enterprise Versiyon
```
Konum: C:\Users\Osman KOBAT\email-task-manager\data\tasks_enterprise.db
Boyut: ~100 KB - 5 MB (kullanıcı ve görev sayısına göre)
Tip: SQLite
Tablolar: users, projects, tasks, comments, attachments, 
          activity_logs, email_sync, notifications
```

### Veritabanı Bulma Komutları

```powershell
# Veritabanı dosyalarını bul
Get-ChildItem -Path "C:\Users\Osman KOBAT\email-task-manager" -Recurse -Filter "*.db"

# Veritabanı içeriğini görüntüle (sqlite3 gerekli)
sqlite3 "C:\Users\Osman KOBAT\email-task-manager\data\tasks.db" ".tables"
sqlite3 "C:\Users\Osman KOBAT\email-task-manager\data\tasks.db" "SELECT * FROM tasks;"
```

## 🚀 IIS'e Deployment

### ⚠️ ÖNEMLİ NOT

**Streamlit uygulamaları IIS ile doğrudan çalışmaz!** Bunun yerine 3 seçenek var:

---

## Seçenek 1: IIS + Reverse Proxy (Önerilen)

### Adım 1: URL Rewrite Modülü Kurulumu

```powershell
# IIS URL Rewrite modülünü indir ve kur
# https://www.iis.net/downloads/microsoft/url-rewrite
```

### Adım 2: Application Request Routing (ARR) Kurulumu

```powershell
# ARR modülünü indir ve kur
# https://www.iis.net/downloads/microsoft/application-request-routing
```

### Adım 3: Streamlit Servisini Oluştur

```powershell
# Python scriptini Windows Service olarak çalıştır
# NSSM (Non-Sucking Service Manager) kullan

# NSSM'i indir
Invoke-WebRequest -Uri "https://nssm.cc/release/nssm-2.24.zip" -OutFile "nssm.zip"
Expand-Archive -Path "nssm.zip" -DestinationPath "C:\Tools"

# Streamlit servisini oluştur
C:\Tools\nssm-2.24\win64\nssm.exe install TaskManagerStreamlit "C:\Users\Osman KOBAT\AppData\Local\Programs\Python\Python312\python.exe"
C:\Tools\nssm-2.24\win64\nssm.exe set TaskManagerStreamlit AppDirectory "C:\Users\Osman KOBAT\email-task-manager"
C:\Tools\nssm-2.24\win64\nssm.exe set TaskManagerStreamlit AppParameters "-m streamlit run app_enterprise.py --server.port=8501 --server.address=localhost"
C:\Tools\nssm-2.24\win64\nssm.exe start TaskManagerStreamlit
```

### Adım 4: IIS Reverse Proxy Yapılandırması

1. **IIS Manager'ı aç**
2. **Yeni site oluştur**: `TaskManager`
3. **Site klasörü**: `C:\inetpub\wwwroot\taskmanager`
4. **Port**: 80 (HTTP) veya 443 (HTTPS)

**web.config** dosyası oluştur:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<configuration>
    <system.webServer>
        <rewrite>
            <rules>
                <rule name="ReverseProxyInboundRule1" stopProcessing="true">
                    <match url="(.*)" />
                    <action type="Rewrite" url="http://localhost:8501/{R:1}" />
                </rule>
            </rules>
        </rewrite>
        <httpProtocol>
            <customHeaders>
                <add name="Access-Control-Allow-Origin" value="*" />
                <add name="Access-Control-Allow-Methods" value="GET, POST, PUT, DELETE, OPTIONS" />
                <add name="Access-Control-Allow-Headers" value="Content-Type, Authorization" />
            </customHeaders>
        </httpProtocol>
    </system.webServer>
</configuration>
```

---

## Seçenek 2: FastAPI ile IIS (Enterprise API için)

### Adım 1: FastAPI'yi Production Sunucuya Dönüştür

```powershell
# Gunicorn benzeri bir WSGI sunucu kullan (Windows için Waitress)
pip install waitress

# Production sunucu scripti oluştur
```

**production_server.py** dosyası:

```python
from waitress import serve
from api.main import app

if __name__ == '__main__':
    # Production modda çalıştır
    serve(
        app,
        host='127.0.0.1',
        port=8000,
        threads=4,
        url_scheme='http'
    )
```

### Adım 2: Windows Service Oluştur

```powershell
# NSSM ile FastAPI servisini oluştur
C:\Tools\nssm-2.24\win64\nssm.exe install TaskManagerAPI "C:\Users\Osman KOBAT\AppData\Local\Programs\Python\Python312\python.exe"
C:\Tools\nssm-2.24\win64\nssm.exe set TaskManagerAPI AppDirectory "C:\Users\Osman KOBAT\email-task-manager"
C:\Tools\nssm-2.24\win64\nssm.exe set TaskManagerAPI AppParameters "production_server.py"
C:\Tools\nssm-2.24\win64\nssm.exe start TaskManagerAPI
```

### Adım 3: IIS Reverse Proxy (API için)

**web.config** (API için):

```xml
<?xml version="1.0" encoding="UTF-8"?>
<configuration>
    <system.webServer>
        <rewrite>
            <rules>
                <rule name="API Proxy" stopProcessing="true">
                    <match url="api/(.*)" />
                    <action type="Rewrite" url="http://localhost:8000/api/{R:1}" />
                </rule>
            </rules>
        </rewrite>
    </system.webServer>
</configuration>
```

---

## Seçenek 3: Alternatif - Azure/Cloud Deployment (En İyi Seçenek)

### Streamlit Cloud (Ücretsiz)

```bash
# 1. GitHub'a yükle
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/username/email-task-manager.git
git push -u origin main

# 2. Streamlit Cloud'da deploy et
# https://streamlit.io/cloud
# GitHub repo'sunu bağla
# app_enterprise.py'ı seç
# Deploy!
```

### Azure App Service

```powershell
# Azure CLI kurulumu
winget install Microsoft.AzureCLI

# Login
az login

# App Service oluştur
az webapp up --name taskmanager --resource-group myResourceGroup --runtime "PYTHON:3.12"
```

---

## 🌍 Domain Yapılandırması

### Seçenek A: IIS ile Local Domain

#### 1. Hosts Dosyasını Düzenle

```powershell
# Hosts dosyasını aç (Admin olarak)
notepad C:\Windows\System32\drivers\etc\hosts

# Ekle:
127.0.0.1    taskmanager.local
127.0.0.1    tasks.mycompany.com
```

#### 2. IIS Site Binding

1. IIS Manager → Site → Bindings
2. Add → Type: http, Port: 80, Host name: `taskmanager.local`
3. Add → Type: http, Port: 80, Host name: `tasks.mycompany.com`

### Seçenek B: Gerçek Domain ile IIS

#### 1. DNS Ayarları (Domain sağlayıcınızda)

```
A Record: tasks.yourcompany.com → Sunucu IP adresi (örn: 203.0.113.42)
```

#### 2. IIS Site Binding

```
Type: http
Port: 80
Host name: tasks.yourcompany.com
```

#### 3. SSL/HTTPS Kurulumu (Önemli!)

```powershell
# Let's Encrypt ile ücretsiz SSL (Win-ACME kullan)
Invoke-WebRequest -Uri "https://github.com/win-acme/win-acme/releases/download/v2.2.5/win-acme.v2.2.5.1557.x64.pluggable.zip" -OutFile "win-acme.zip"
Expand-Archive -Path "win-acme.zip" -DestinationPath "C:\Tools\win-acme"

# SSL sertifikası al
cd C:\Tools\win-acme
.\wacs.exe

# Adımlar:
# N - Create certificate
# 1 - Single binding of an IIS site
# tasks.yourcompany.com seç
# Otomatik yenileme aktif
```

### Seçenek C: Cloudflare Tunnel (En Kolay!)

```powershell
# Cloudflare Tunnel kurulumu
# 1. https://one.dash.cloudflare.com/ adresine git
# 2. Zero Trust → Access → Tunnels → Create Tunnel
# 3. Connector'ı indir

cloudflared.exe tunnel --url http://localhost:8501

# Domain: https://your-tunnel.trycloudflare.com
# Veya kendi domain'inizi bağla
```

---

## 📦 Production Deployment Scripti

### deploy_production.ps1

```powershell
# Production Deployment Scripti
param(
    [string]$Environment = "production",
    [string]$Domain = "taskmanager.local"
)

Write-Host "🚀 Deploying Task Manager to Production..." -ForegroundColor Green

# 1. Bağımlılıkları kontrol et
Write-Host "📦 Checking dependencies..." -ForegroundColor Yellow
pip install -r requirements-enterprise.txt

# 2. Veritabanını güvenli konuma taşı
Write-Host "🗄️ Setting up database..." -ForegroundColor Yellow
$DbPath = "C:\TaskManager\Database"
New-Item -ItemType Directory -Force -Path $DbPath
Copy-Item "data\tasks_enterprise.db" -Destination "$DbPath\tasks_enterprise.db" -Force

# 3. Environment dosyasını oluştur
Write-Host "⚙️ Configuring environment..." -ForegroundColor Yellow
@"
# Production Configuration
DATABASE_URL=sqlite:///$DbPath/tasks_enterprise.db
SECRET_KEY=$(New-Guid)
ENVIRONMENT=production
ENABLE_AI_ANALYSIS=true
ENABLE_DESKTOP_NOTIFICATIONS=false
ENABLE_EMAIL_NOTIFICATIONS=true
"@ | Out-File -FilePath ".env" -Encoding UTF8

# 4. Windows Service oluştur (NSSM gerekli)
Write-Host "🔧 Creating Windows Service..." -ForegroundColor Yellow
$NssmPath = "C:\Tools\nssm-2.24\win64\nssm.exe"
$PythonPath = "C:\Users\Osman KOBAT\AppData\Local\Programs\Python\Python312\python.exe"
$AppPath = "C:\Users\Osman KOBAT\email-task-manager"

& $NssmPath install TaskManagerApp $PythonPath
& $NssmPath set TaskManagerApp AppDirectory $AppPath
& $NssmPath set TaskManagerApp AppParameters "-m streamlit run app_enterprise.py --server.port=8501 --server.address=0.0.0.0"
& $NssmPath set TaskManagerApp DisplayName "Task Manager Enterprise"
& $NssmPath set TaskManagerApp Description "Enterprise Task Management System"
& $NssmPath set TaskManagerApp Start SERVICE_AUTO_START

# 5. Servisi başlat
Write-Host "▶️ Starting service..." -ForegroundColor Yellow
& $NssmPath start TaskManagerApp

# 6. IIS yapılandırması
Write-Host "🌐 Configuring IIS..." -ForegroundColor Yellow
$SitePath = "C:\inetpub\wwwroot\taskmanager"
New-Item -ItemType Directory -Force -Path $SitePath

# web.config oluştur
@"
<?xml version="1.0" encoding="UTF-8"?>
<configuration>
    <system.webServer>
        <rewrite>
            <rules>
                <rule name="Streamlit Proxy" stopProcessing="true">
                    <match url="(.*)" />
                    <action type="Rewrite" url="http://localhost:8501/{R:1}" />
                </rule>
            </rules>
        </rewrite>
    </system.webServer>
</configuration>
"@ | Out-File -FilePath "$SitePath\web.config" -Encoding UTF8

# 7. IIS sitesini oluştur (PowerShell cmdlet)
Import-Module WebAdministration
New-Website -Name "TaskManager" -PhysicalPath $SitePath -Port 80 -HostHeader $Domain -Force

Write-Host "✅ Deployment completed!" -ForegroundColor Green
Write-Host "🌐 Access application at: http://$Domain" -ForegroundColor Cyan
Write-Host "📝 Database location: $DbPath\tasks_enterprise.db" -ForegroundColor Cyan
```

---

## 🔒 Güvenlik ve Performans

### 1. Veritabanı Güvenliği

```powershell
# Veritabanı klasörüne sadece uygulama erişebilsin
$DbPath = "C:\TaskManager\Database"
$Acl = Get-Acl $DbPath
$Acl.SetAccessRuleProtection($true, $false)
$Rule = New-Object System.Security.AccessControl.FileSystemAccessRule(
    "NETWORK SERVICE", "FullControl", "ContainerInherit,ObjectInherit", "None", "Allow"
)
$Acl.AddAccessRule($Rule)
Set-Acl $DbPath $Acl
```

### 2. Firewall Kuralları

```powershell
# Sadece local'den erişime izin ver
New-NetFirewallRule -DisplayName "Streamlit App" -Direction Inbound -Protocol TCP -LocalPort 8501 -Action Allow -RemoteAddress LocalSubnet
```

### 3. SSL/HTTPS Zorunlu Kılma

**web.config** güncellemesi:

```xml
<rule name="Redirect to HTTPS" stopProcessing="true">
    <match url="(.*)" />
    <conditions>
        <add input="{HTTPS}" pattern="off" ignoreCase="true" />
    </conditions>
    <action type="Redirect" url="https://{HTTP_HOST}/{R:1}" redirectType="Permanent" />
</rule>
```

### 4. Rate Limiting (API için)

```python
# api/main.py içinde
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

limiter = Limiter(key_func=get_remote_address)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

@app.get("/api/tasks")
@limiter.limit("100/minute")
async def get_tasks(request: Request):
    ...
```

---

## 📊 Monitoring ve Logging

### 1. Windows Event Log

```python
# logging_config.py
import logging
import logging.handlers

def setup_logging():
    logger = logging.getLogger()
    logger.setLevel(logging.INFO)
    
    # Windows Event Log handler
    handler = logging.handlers.NTEventLogHandler("Task Manager")
    handler.setLevel(logging.WARNING)
    logger.addHandler(handler)
    
    # Dosya handler
    file_handler = logging.FileHandler('C:\\TaskManager\\Logs\\app.log')
    file_handler.setLevel(logging.INFO)
    logger.addHandler(file_handler)
```

### 2. Health Check Endpoint

```python
# api/main.py içine ekle
@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "timestamp": datetime.utcnow().isoformat(),
        "database": "connected" if db.session else "disconnected"
    }
```

---

## 🎯 Deployment Checklist

### Pre-Deployment

- [ ] Bağımlılıklar kurulu (`requirements-enterprise.txt`)
- [ ] `.env` dosyası yapılandırıldı
- [ ] Veritabanı başlatıldı ve test edildi
- [ ] Gmail credentials ayarlandı (opsiyonel)
- [ ] OpenAI API key ayarlandı (opsiyonel)
- [ ] Test suite çalıştırıldı (`pytest`)

### Deployment

- [ ] NSSM ile Windows Service oluşturuldu
- [ ] Service başlatıldı ve çalıştığı doğrulandı
- [ ] IIS kuruldu ve yapılandırıldı
- [ ] URL Rewrite ve ARR modülleri kuruldu
- [ ] web.config oluşturuldu
- [ ] IIS site binding yapılandırıldı

### Post-Deployment

- [ ] Uygulama erişilebilir (http://domain/)
- [ ] Login/Register çalışıyor
- [ ] Task oluşturma/düzenleme çalışıyor
- [ ] Export fonksiyonları çalışıyor
- [ ] API endpoint'leri çalışıyor (http://domain/api/docs)
- [ ] SSL sertifikası kuruldu (production için)
- [ ] Monitoring ve logging aktif
- [ ] Backup stratejisi oluşturuldu

---

## 🔄 Backup ve Restore

### Otomatik Backup Scripti

```powershell
# backup_database.ps1
$BackupPath = "C:\TaskManager\Backups"
$DbPath = "C:\TaskManager\Database\tasks_enterprise.db"
$Date = Get-Date -Format "yyyyMMdd_HHmmss"
$BackupFile = "$BackupPath\tasks_enterprise_$Date.db"

# Backup oluştur
Copy-Item $DbPath -Destination $BackupFile -Force

# Eski backupları temizle (30 günden eski)
Get-ChildItem $BackupPath -Filter "*.db" | 
    Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-30) } |
    Remove-Item -Force

Write-Host "✅ Backup created: $BackupFile"

# Task Scheduler'a ekle (günlük 2:00 AM)
$Action = New-ScheduledTaskAction -Execute "PowerShell.exe" -Argument "-File C:\TaskManager\backup_database.ps1"
$Trigger = New-ScheduledTaskTrigger -Daily -At 2:00AM
Register-ScheduledTask -TaskName "TaskManager Backup" -Action $Action -Trigger $Trigger -Description "Daily database backup"
```

---

## 📞 Troubleshooting

### Problem: Uygulama başlamıyor

```powershell
# Service loglarını kontrol et
Get-EventLog -LogName Application -Source "Task Manager" -Newest 50

# Service durumunu kontrol et
& C:\Tools\nssm-2.24\win64\nssm.exe status TaskManagerApp
```

### Problem: IIS proxy çalışmıyor

```powershell
# URL Rewrite modülünü test et
appcmd list config "TaskManager" -section:system.webServer/rewrite/rules

# ARR'ın aktif olduğunu kontrol et
Get-WebConfigurationProperty -pspath 'MACHINE/WEBROOT/APPHOST' -filter "system.webServer/proxy" -name "enabled"
```

### Problem: Port 8501 kullanımda

```powershell
# Port'u kullanan process'i bul
netstat -ano | findstr :8501

# Process'i kapat
taskkill /PID <PID> /F
```

---

## 🎉 Özet

**Önerilen Deployment Yöntemi:**

1. **Development**: Lokal Streamlit (`streamlit run app_enterprise.py`)
2. **Production (Küçük Şirket)**: NSSM + IIS Reverse Proxy + Local Domain
3. **Production (Büyük Şirket)**: Azure App Service + PostgreSQL + Custom Domain + SSL
4. **Quick Share**: Streamlit Cloud (Ücretsiz, 5 dakikada deploy)

**Domain Seçenekleri:**

- **Local**: `taskmanager.local` (hosts dosyası ile)
- **Intranet**: `tasks.company.local` (Active Directory DNS)
- **Internet**: `tasks.yourcompany.com` (DNS provider + SSL)

**Veritabanı:**

- **Location**: `C:\Users\Osman KOBAT\email-task-manager\data\tasks_enterprise.db`
- **Production**: `C:\TaskManager\Database\tasks_enterprise.db`
- **Backup**: Günlük otomatik backup (Task Scheduler)

Deploy etmeye hazır! 🚀
