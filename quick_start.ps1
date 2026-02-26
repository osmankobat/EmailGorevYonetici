# Email Task Manager Pro - Hızlı Başlangıç
# Bu script, uygulamayı test modunda çalıştırır

Write-Host "=====================================" -ForegroundColor Cyan
Write-Host "Email Task Manager Pro - Test Modu" -ForegroundColor Cyan
Write-Host "=====================================" -ForegroundColor Cyan
Write-Host ""

# 1. Test senaryolarını çalıştır
Write-Host "[1/3] Gelişmiş mail analizi test ediliyor..." -ForegroundColor Yellow
python test_advanced_analysis.py

if ($LASTEXITCODE -eq 0) {
    Write-Host "✅ Mail analizi testleri BAŞARILI" -ForegroundColor Green
} else {
    Write-Host "❌ Mail analizi testlerinde HATA" -ForegroundColor Red
}

Write-Host ""

# 2. Veritabanı kontrolü
Write-Host "[2/3] Veritabanı kontrol ediliyor..." -ForegroundColor Yellow

if (Test-Path "data\tasks.db") {
    Write-Host "✅ Veritabanı mevcut" -ForegroundColor Green
} else {
    Write-Host "ℹ️  Veritabanı oluşturulacak (ilk çalıştırmada otomatik)" -ForegroundColor Blue
}

Write-Host ""

# 3. Ortam değişkenlerini kontrol et
Write-Host "[3/3] Ortam değişkenleri kontrol ediliyor..." -ForegroundColor Yellow

if (Test-Path ".env") {
    Write-Host "✅ .env dosyası mevcut" -ForegroundColor Green
    
    # API key kontrolü
    $envContent = Get-Content .env -Raw
    
    if ($envContent -match "OPENAI_API_KEY=sk-") {
        Write-Host "✅ OpenAI API key yapılandırılmış" -ForegroundColor Green
    } else {
        Write-Host "⚠️  OpenAI API key eksik veya hatalı" -ForegroundColor Yellow
        Write-Host "   Lütfen .env dosyasında OPENAI_API_KEY'i ayarlayın" -ForegroundColor Yellow
    }
    
    if ($envContent -match "GITHUB_TOKEN=ghp_") {
        Write-Host "✅ GitHub token yapılandırılmış (Copilot özellikleri aktif)" -ForegroundColor Green
    } else {
        Write-Host "ℹ️  GitHub token eksik (Copilot özellikleri deaktif)" -ForegroundColor Blue
        Write-Host "   Copilot özelliklerini kullanmak için GITHUB_TOKEN ekleyin" -ForegroundColor Blue
    }
} else {
    Write-Host "⚠️  .env dosyası bulunamadı" -ForegroundColor Yellow
    Write-Host "   .env.example dosyasını kopyalayıp düzenleyin:" -ForegroundColor Yellow
    Write-Host "   Copy-Item .env.example .env" -ForegroundColor White
}

Write-Host ""
Write-Host "=====================================" -ForegroundColor Cyan
Write-Host "Hazırlık Tamamlandı!" -ForegroundColor Green
Write-Host "=====================================" -ForegroundColor Cyan
Write-Host ""

# Kullanıcıya seçenek sun
Write-Host "Uygulamayı başlatmak ister misiniz? (E/H)" -ForegroundColor Yellow
$response = Read-Host

if ($response -eq "E" -or $response -eq "e") {
    Write-Host ""
    Write-Host "🚀 Uygulama başlatılıyor..." -ForegroundColor Cyan
    Write-Host "   Tarayıcınızda otomatik olarak açılacak" -ForegroundColor Cyan
    Write-Host "   Kapatmak için Ctrl+C tuşlarına basın" -ForegroundColor Cyan
    Write-Host ""
    
    streamlit run app.py
} else {
    Write-Host ""
    Write-Host "Uygulamayı manuel olarak başlatmak için:" -ForegroundColor Cyan
    Write-Host "   streamlit run app.py" -ForegroundColor White
    Write-Host ""
}
