@echo off
echo ====================================
echo Enterprise Task Manager - Setup
echo ====================================
echo.

REM Check Python
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ERROR: Python not found!
    echo Please install Python 3.8+ from python.org
    pause
    exit /b 1
)

echo [1/6] Python found...

REM Create directories
echo [2/6] Creating directories...
if not exist "data" mkdir data
if not exist "exports" mkdir exports
if not exist "logs" mkdir logs
if not exist "backups" mkdir backups
if not exist "uploads" mkdir uploads

REM Upgrade pip
echo [3/6] Upgrading pip...
python -m pip install --upgrade pip

REM Install enterprise requirements
echo [4/6] Installing enterprise packages...
echo This may take a few minutes...
pip install -r requirements-enterprise.txt

REM Setup environment
echo [5/6] Setting up environment...
if not exist ".env" (
    copy .env.enterprise .env
    echo Environment file created. Please edit .env with your settings.
)

REM Initialize database
echo [6/6] Initializing enterprise database...
python -c "from models.database_enterprise import DatabaseManager; db = DatabaseManager(); print('Database initialized successfully!')"

echo.
echo ====================================
echo Setup Complete!
echo ====================================
echo.
echo Next steps:
echo 1. Edit .env file with your settings
echo 2. Run: streamlit run app_enterprise.py
echo 3. Or run API: cd api ^&^& uvicorn main:app --reload
echo.
echo Demo login:
echo   Username: demo
echo   Password: demo123
echo.
pause
