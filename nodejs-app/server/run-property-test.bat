@echo off
npx cross-env NODE_OPTIONS=--experimental-vm-modules jest src/routes/__tests__/tasks-dependencies-roundtrip.property.test.js
