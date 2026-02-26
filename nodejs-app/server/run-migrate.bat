@echo off
set "DATABASE_URL=file:./prisma/dev.db"
cd /d "%~dp0"
node run-migrate.mjs
