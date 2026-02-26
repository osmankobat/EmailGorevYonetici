@echo off
echo ============================================
echo  Cloudflared Kurulum
echo ============================================
echo.

:: Klasor olustur
mkdir C:\cfd 2>nul

:: Indir
echo [1/3] cloudflared.exe indiriliyor...
curl -L -o "C:\cfd\cloudflared.exe" "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
if not exist "C:\cfd\cloudflared.exe" (
    echo.
    echo HATA: Dosya indirilemedi veya ESET sildi!
    echo ESET istisnasini eklediniz mi? C:\cfd klasorunu istisna olarak ekleyin.
    pause
    exit /b 1
)

:: Version kontrol
echo.
echo [2/3] Versiyon kontrol...
C:\cfd\cloudflared.exe --version
if %ERRORLEVEL% neq 0 (
    echo HATA: cloudflared calistirilamadi!
    pause
    exit /b 1
)

:: Servis olarak kur
echo.
echo [3/3] Windows servisi olarak kuruluyor...
C:\cfd\cloudflared.exe service install eyJhIjoiZWRlZTRmOTc1NzE3MmZkN2YwNjUzZmZmZjZiZDMzNGUiLCJ0IjoiODllYjA0OGEtNzY3OS00YWI2LWEzZjgtYzI5NmVmY2YzZjNhIiwicyI6Ik4yUXpaR1UxTkdJdE1ESm1NaTAwTnprekxUaGtZbUV0T1RBeVptSTVObVEyWXpZeiJ9

echo.
echo ============================================
if %ERRORLEVEL% equ 0 (
    echo BASARILI! Tunnel kuruldu.
    echo https://gorev.osmankobat.app adresinden erisebilirsiniz.
) else (
    echo HATA KODU: %ERRORLEVEL%
)
echo ============================================
pause
