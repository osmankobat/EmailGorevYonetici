@echo off
echo ====================================
echo Email Task Manager
echo ====================================
echo.

cd /d "%~dp0"

echo Virtual environment activating...
call venv\Scripts\activate.bat

echo Uygulama baslatiliyor...
streamlit run app.py

pause
