@echo off
cd /d "%~dp0"
npm run test -- --run src/components/GanttChart.property.test.jsx
