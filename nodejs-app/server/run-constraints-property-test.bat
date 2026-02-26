@echo off
cd /d "%~dp0"
npx cross-env NODE_OPTIONS=--experimental-vm-modules jest src/routes/__tests__/tasks-dependencies-constraints.property.test.js
