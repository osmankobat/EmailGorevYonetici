@echo off
cd /d "%~dp0"
call npx cross-env NODE_OPTIONS=--experimental-vm-modules jest tasks-dependencies.test.js --verbose
pause
