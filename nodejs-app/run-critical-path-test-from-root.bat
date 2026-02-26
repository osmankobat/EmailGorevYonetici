@echo off
cd server
npx cross-env NODE_OPTIONS=--experimental-vm-modules jest src/routes/__tests__/tasks-critical-path.property.test.js
cd ..
