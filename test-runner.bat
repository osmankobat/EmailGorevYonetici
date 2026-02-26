@echo off
cd nodejs-app\server
call npm test -- --testPathPattern=FilterService.property.test.js
