@echo off
echo ====================================
echo Email Task Manager - Kurulum
echo ====================================
echo.

REM Check Python installation
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo Python bulunamadi! Lutfen Python yukleyin.
    exit /b 1
)

echo [1/4] Python bulundu...

REM Install/upgrade pip
echo [2/4] pip guncelleniyor...
python -m pip install --upgrade pip

REM Install requirements
echo [3/4] Paketler yukleniyor...
pip install streamlit google-auth google-auth-oauthlib google-auth-httplib2 google-api-python-client sqlalchemy python-dotenv openai pandas plotly schedule python-dateutil

REM Create data directory
echo [4/4] Klasorler olusturuluyor...
if not exist "data" mkdir data

echo.
echo ====================================
echo Kurulum tamamlandi!
echo ====================================
echo.
echo Demo gorevler olusturmak icin:
echo   python demo.py create
echo.
echo Uygulamayi baslatmak icin:
echo   streamlit run app.py
echo.
pause
