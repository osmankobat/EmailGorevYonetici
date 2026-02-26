@echo off
echo ====================================
echo Enterprise Task Manager
echo ====================================
echo.
echo Select option:
echo 1. Start Web App (Streamlit)
echo 2. Start API Server
echo 3. Start Both
echo 4. Run Tests
echo 5. Exit
echo.

set /p choice="Enter choice (1-5): "

if "%choice%"=="1" goto webapp
if "%choice%"=="2" goto api
if "%choice%"=="3" goto both
if "%choice%"=="4" goto tests
if "%choice%"=="5" goto end

:webapp
echo.
echo Starting Web Application...
streamlit run app_enterprise.py --server.port 8501
goto end

:api
echo.
echo Starting API Server...
cd api
uvicorn main:app --reload --host 0.0.0.0 --port 8000
goto end

:both
echo.
echo Starting Web App and API Server...
start "Task Manager Web" streamlit run app_enterprise.py --server.port 8501
timeout /t 3 >nul
cd api
start "Task Manager API" uvicorn main:app --reload --host 0.0.0.0 --port 8000
echo.
echo Both servers started!
echo Web App: http://localhost:8501
echo API: http://localhost:8000
echo API Docs: http://localhost:8000/docs
echo.
pause
goto end

:tests
echo.
echo Running tests...
pytest -v --cov=models --cov=utils --cov=api
pause
goto end

:end
echo.
echo Exiting...
