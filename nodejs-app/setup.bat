@echo off
echo ========================================
echo Email Task Manager - Node.js Setup
echo ========================================

echo.
echo [1/4] Installing root dependencies...
call npm install

echo.
echo [2/4] Installing server dependencies...
cd server
call npm install

echo.
echo [3/4] Setting up database...
copy .env.example .env
call npx prisma generate
call npx prisma db push

echo.
echo [4/4] Installing client dependencies...
cd ../client
call npm install

cd ..
echo.
echo ========================================
echo Setup complete!
echo.
echo To start the app:
echo   npm run dev
echo.
echo Server: http://localhost:3001
echo Client: http://localhost:5173
echo ========================================
