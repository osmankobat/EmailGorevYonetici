@echo off
cd /d "%~dp0"
npm test -- --testPathPattern=FilterService.roundtrip
