# Production Deployment Script
# Task Manager Enterprise Edition
# Author: GitHub Copilot
# Date: 2025-10-28

param(
    [string]$Environment = "production",
    [string]$Domain = "taskmanager.local",
    [int]$Port = 8501,
    [switch]$SkipIIS,
    [switch]$InstallNSSM
)

$ErrorActionPreference = "Stop"

Write-Host "════════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "   🚀 Task Manager Enterprise - Production Deployment" -ForegroundColor Green
Write-Host "════════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""

# Configuration
$AppPath = $PSScriptRoot
$PythonExe = (Get-Command python -ErrorAction SilentlyContinue).Source
if (-not $PythonExe) {
    $PythonExe = "C:\Users\Osman KOBAT\AppData\Local\Programs\Python\Python312\python.exe"
}
$DbPath = "C:\TaskManager\Database"
$LogPath = "C:\TaskManager\Logs"
$BackupPath = "C:\TaskManager\Backups"
$NssmPath = "C:\Tools\nssm-2.24\win64\nssm.exe"
$ServiceName = "TaskManagerEnterprise"

# Check if running as Administrator
$IsAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $IsAdmin) {
    Write-Host "⚠️  This script requires Administrator privileges!" -ForegroundColor Red
    Write-Host "Right-click PowerShell and select 'Run as Administrator'" -ForegroundColor Yellow
    exit 1
}

Write-Host "✅ Running with Administrator privileges" -ForegroundColor Green
Write-Host ""

# Step 1: Create directories
Write-Host "📁 Step 1: Creating directories..." -ForegroundColor Yellow
$Directories = @($DbPath, $LogPath, $BackupPath, "C:\Tools")
foreach ($Dir in $Directories) {
    if (-not (Test-Path $Dir)) {
        New-Item -ItemType Directory -Path $Dir -Force | Out-Null
        Write-Host "   Created: $Dir" -ForegroundColor Gray
    } else {
        Write-Host "   Exists: $Dir" -ForegroundColor Gray
    }
}
Write-Host "✅ Directories created" -ForegroundColor Green
Write-Host ""

# Step 2: Install NSSM if needed
if ($InstallNSSM -or -not (Test-Path $NssmPath)) {
    Write-Host "📦 Step 2: Installing NSSM (Non-Sucking Service Manager)..." -ForegroundColor Yellow
    try {
        $NssmZip = "C:\Tools\nssm.zip"
        Invoke-WebRequest -Uri "https://nssm.cc/release/nssm-2.24.zip" -OutFile $NssmZip -UseBasicParsing
        Expand-Archive -Path $NssmZip -DestinationPath "C:\Tools" -Force
        Remove-Item $NssmZip -Force
        Write-Host "✅ NSSM installed successfully" -ForegroundColor Green
    } catch {
        Write-Host "⚠️  Failed to download NSSM. Please install manually from https://nssm.cc/" -ForegroundColor Red
        Write-Host "Continuing without service installation..." -ForegroundColor Yellow
    }
    Write-Host ""
}

# Step 3: Check Python and dependencies
Write-Host "🐍 Step 3: Checking Python environment..." -ForegroundColor Yellow
if (-not (Test-Path $PythonExe)) {
    Write-Host "❌ Python not found at: $PythonExe" -ForegroundColor Red
    exit 1
}
Write-Host "   Python: $PythonExe" -ForegroundColor Gray

$PythonVersion = & $PythonExe --version 2>&1
Write-Host "   Version: $PythonVersion" -ForegroundColor Gray

Write-Host "   Installing dependencies..." -ForegroundColor Gray
& $PythonExe -m pip install -q --upgrade pip
& $PythonExe -m pip install -q -r "$AppPath\requirements-enterprise.txt"
Write-Host "✅ Python environment ready" -ForegroundColor Green
Write-Host ""

# Step 4: Setup database
Write-Host "🗄️  Step 4: Setting up database..." -ForegroundColor Yellow
$SourceDb = "$AppPath\data\tasks_enterprise.db"
$TargetDb = "$DbPath\tasks_enterprise.db"

if (Test-Path $SourceDb) {
    Copy-Item $SourceDb -Destination $TargetDb -Force
    Write-Host "   Database copied to: $TargetDb" -ForegroundColor Gray
} else {
    Write-Host "   Creating new database..." -ForegroundColor Gray
    & $PythonExe -c "from models.database_enterprise import DatabaseManager; DatabaseManager()"
    if (Test-Path "$AppPath\data\tasks_enterprise.db") {
        Copy-Item "$AppPath\data\tasks_enterprise.db" -Destination $TargetDb -Force
    }
}

# Set proper permissions
$Acl = Get-Acl $DbPath
$Acl.SetAccessRuleProtection($true, $false)
$Rule = New-Object System.Security.AccessControl.FileSystemAccessRule(
    "Users", "FullControl", "ContainerInherit,ObjectInherit", "None", "Allow"
)
$Acl.AddAccessRule($Rule)
Set-Acl $DbPath $Acl

Write-Host "✅ Database configured" -ForegroundColor Green
Write-Host ""

# Step 5: Create environment file
Write-Host "⚙️  Step 5: Configuring environment..." -ForegroundColor Yellow
$SecretKey = [System.Guid]::NewGuid().ToString()
$EnvContent = @"
# Production Configuration - Generated $(Get-Date -Format "yyyy-MM-dd HH:mm:ss")
DATABASE_URL=sqlite:///$($TargetDb.Replace('\', '/'))
SECRET_KEY=$SecretKey
JWT_SECRET_KEY=$SecretKey
ENVIRONMENT=$Environment
ENABLE_AI_ANALYSIS=true
ENABLE_DESKTOP_NOTIFICATIONS=false
ENABLE_EMAIL_NOTIFICATIONS=true
ENABLE_TEAM_COLLABORATION=true
ENABLE_CACHING=true
LOG_LEVEL=INFO
LOG_FILE=$LogPath\app.log
"@
$EnvContent | Out-File -FilePath "$AppPath\.env" -Encoding UTF8 -Force
Write-Host "   Environment file created: $AppPath\.env" -ForegroundColor Gray
Write-Host "✅ Environment configured" -ForegroundColor Green
Write-Host ""

# Step 6: Create Windows Service
if (Test-Path $NssmPath) {
    Write-Host "🔧 Step 6: Creating Windows Service..." -ForegroundColor Yellow
    
    # Remove existing service if present
    $ExistingService = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
    if ($ExistingService) {
        Write-Host "   Stopping existing service..." -ForegroundColor Gray
        & $NssmPath stop $ServiceName
        Start-Sleep -Seconds 2
        & $NssmPath remove $ServiceName confirm
        Start-Sleep -Seconds 2
    }
    
    # Install new service
    Write-Host "   Installing service..." -ForegroundColor Gray
    & $NssmPath install $ServiceName $PythonExe
    & $NssmPath set $ServiceName AppDirectory $AppPath
    & $NssmPath set $ServiceName AppParameters "-m streamlit run app_enterprise.py --server.port=$Port --server.address=0.0.0.0 --server.headless=true"
    & $NssmPath set $ServiceName DisplayName "Task Manager Enterprise"
    & $NssmPath set $ServiceName Description "Enterprise Task Management System with Gmail Integration"
    & $NssmPath set $ServiceName Start SERVICE_AUTO_START
    & $NssmPath set $ServiceName AppStdout "$LogPath\service-stdout.log"
    & $NssmPath set $ServiceName AppStderr "$LogPath\service-stderr.log"
    & $NssmPath set $ServiceName AppRotateFiles 1
    & $NssmPath set $ServiceName AppRotateBytes 10485760  # 10 MB
    
    # Start service
    Write-Host "   Starting service..." -ForegroundColor Gray
    & $NssmPath start $ServiceName
    Start-Sleep -Seconds 5
    
    $ServiceStatus = & $NssmPath status $ServiceName
    if ($ServiceStatus -match "SERVICE_RUNNING") {
        Write-Host "✅ Windows Service created and started" -ForegroundColor Green
    } else {
        Write-Host "⚠️  Service created but not running. Status: $ServiceStatus" -ForegroundColor Yellow
        Write-Host "   Check logs at: $LogPath" -ForegroundColor Gray
    }
} else {
    Write-Host "⚠️  Step 6: NSSM not found, skipping service creation" -ForegroundColor Yellow
    Write-Host "   You can start manually: streamlit run app_enterprise.py" -ForegroundColor Gray
}
Write-Host ""

# Step 7: IIS Configuration
if (-not $SkipIIS) {
    Write-Host "🌐 Step 7: Configuring IIS..." -ForegroundColor Yellow
    
    # Check if IIS is installed
    $IISInstalled = Get-WindowsFeature -Name Web-Server -ErrorAction SilentlyContinue
    if (-not $IISInstalled -or $IISInstalled.InstallState -ne "Installed") {
        Write-Host "   IIS not installed. Skipping IIS configuration." -ForegroundColor Yellow
        Write-Host "   Install IIS with: Install-WindowsFeature -name Web-Server -IncludeManagementTools" -ForegroundColor Gray
    } else {
        $SitePath = "C:\inetpub\wwwroot\taskmanager"
        
        # Create site directory
        if (-not (Test-Path $SitePath)) {
            New-Item -ItemType Directory -Path $SitePath -Force | Out-Null
        }
        
        # Create web.config
        $WebConfig = @"
<?xml version="1.0" encoding="UTF-8"?>
<configuration>
    <system.webServer>
        <rewrite>
            <rules>
                <rule name="Streamlit Reverse Proxy" stopProcessing="true">
                    <match url="(.*)" />
                    <action type="Rewrite" url="http://localhost:$Port/{R:1}" />
                    <serverVariables>
                        <set name="HTTP_X_FORWARDED_HOST" value="{HTTP_HOST}" />
                        <set name="HTTP_X_FORWARDED_PROTO" value="http" />
                    </serverVariables>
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
"@
        $WebConfig | Out-File -FilePath "$SitePath\web.config" -Encoding UTF8 -Force
        
        # Configure IIS site
        Import-Module WebAdministration -ErrorAction SilentlyContinue
        
        # Remove existing site if present
        if (Test-Path "IIS:\Sites\TaskManager") {
            Remove-Website -Name "TaskManager" -ErrorAction SilentlyContinue
        }
        
        # Create new site
        New-Website -Name "TaskManager" -PhysicalPath $SitePath -Port 80 -HostHeader $Domain -Force -ErrorAction SilentlyContinue
        
        Write-Host "   IIS site created: http://$Domain" -ForegroundColor Gray
        Write-Host "   web.config: $SitePath\web.config" -ForegroundColor Gray
        Write-Host "✅ IIS configured" -ForegroundColor Green
        
        # Update hosts file
        $HostsFile = "C:\Windows\System32\drivers\etc\hosts"
        $HostsContent = Get-Content $HostsFile
        if ($HostsContent -notcontains "127.0.0.1    $Domain") {
            Add-Content -Path $HostsFile -Value "`n127.0.0.1    $Domain"
            Write-Host "   Added to hosts file: 127.0.0.1 $Domain" -ForegroundColor Gray
        }
    }
} else {
    Write-Host "⏭️  Step 7: Skipping IIS configuration (--SkipIIS flag)" -ForegroundColor Yellow
}
Write-Host ""

# Step 8: Setup backup task
Write-Host "💾 Step 8: Setting up automatic backups..." -ForegroundColor Yellow
$BackupScript = @"
# Automatic Database Backup Script
`$BackupPath = "$BackupPath"
`$DbPath = "$TargetDb"
`$Date = Get-Date -Format "yyyyMMdd_HHmmss"
`$BackupFile = "`$BackupPath\tasks_enterprise_`$Date.db"

Copy-Item `$DbPath -Destination `$BackupFile -Force
Write-Host "Backup created: `$BackupFile"

# Cleanup old backups (keep last 30 days)
Get-ChildItem `$BackupPath -Filter "*.db" | 
    Where-Object { `$_.LastWriteTime -lt (Get-Date).AddDays(-30) } |
    Remove-Item -Force
"@
$BackupScriptPath = "C:\TaskManager\backup_database.ps1"
$BackupScript | Out-File -FilePath $BackupScriptPath -Encoding UTF8 -Force

# Create scheduled task
$TaskExists = Get-ScheduledTask -TaskName "TaskManager Backup" -ErrorAction SilentlyContinue
if ($TaskExists) {
    Unregister-ScheduledTask -TaskName "TaskManager Backup" -Confirm:$false
}

$Action = New-ScheduledTaskAction -Execute "PowerShell.exe" -Argument "-ExecutionPolicy Bypass -File `"$BackupScriptPath`""
$Trigger = New-ScheduledTaskTrigger -Daily -At 2:00AM
$Settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
Register-ScheduledTask -TaskName "TaskManager Backup" -Action $Action -Trigger $Trigger -Settings $Settings -Description "Daily database backup for Task Manager" -User "SYSTEM" | Out-Null

Write-Host "   Backup script: $BackupScriptPath" -ForegroundColor Gray
Write-Host "   Schedule: Daily at 2:00 AM" -ForegroundColor Gray
Write-Host "✅ Automatic backups configured" -ForegroundColor Green
Write-Host ""

# Step 9: Summary
Write-Host "════════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "   ✅ Deployment completed successfully!" -ForegroundColor Green
Write-Host "════════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""
Write-Host "📊 Deployment Summary:" -ForegroundColor White
Write-Host ""
Write-Host "   🌐 Application URL:" -ForegroundColor Yellow
if (-not $SkipIIS) {
    Write-Host "      http://$Domain" -ForegroundColor Cyan
}
Write-Host "      http://localhost:$Port" -ForegroundColor Cyan
Write-Host ""
Write-Host "   🗄️  Database:" -ForegroundColor Yellow
Write-Host "      $TargetDb" -ForegroundColor Cyan
Write-Host ""
Write-Host "   📝 Logs:" -ForegroundColor Yellow
Write-Host "      $LogPath" -ForegroundColor Cyan
Write-Host ""
Write-Host "   💾 Backups:" -ForegroundColor Yellow
Write-Host "      $BackupPath (Daily at 2:00 AM)" -ForegroundColor Cyan
Write-Host ""
Write-Host "   🔐 Default Credentials:" -ForegroundColor Yellow
Write-Host "      Username: demo" -ForegroundColor Cyan
Write-Host "      Password: demo123" -ForegroundColor Cyan
Write-Host "      Role: Admin" -ForegroundColor Cyan
Write-Host ""
Write-Host "   🔧 Windows Service:" -ForegroundColor Yellow
if (Test-Path $NssmPath) {
    Write-Host "      Name: $ServiceName" -ForegroundColor Cyan
    Write-Host "      Status: $(& $NssmPath status $ServiceName)" -ForegroundColor Cyan
    Write-Host "      Control: Services.msc or 'net stop/start $ServiceName'" -ForegroundColor Cyan
} else {
    Write-Host "      Not configured (NSSM not found)" -ForegroundColor Cyan
}
Write-Host ""
Write-Host "════════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""
Write-Host "Next Steps:" -ForegroundColor White
Write-Host "1. Access the application at http://$Domain" -ForegroundColor Gray
Write-Host "2. Login with demo/demo123 or create a new account" -ForegroundColor Gray
Write-Host "3. Configure Gmail credentials (optional): Place credentials.json in $AppPath" -ForegroundColor Gray
Write-Host "4. Configure OpenAI API key (optional): Add to .env file" -ForegroundColor Gray
Write-Host "5. Setup SSL certificate for production (optional)" -ForegroundColor Gray
Write-Host ""
Write-Host "For SSL/HTTPS setup, run:" -ForegroundColor Yellow
Write-Host "   .\setup_ssl.ps1 -Domain $Domain" -ForegroundColor Cyan
Write-Host ""
Write-Host "Enjoy your Enterprise Task Manager! 🎉" -ForegroundColor Green
