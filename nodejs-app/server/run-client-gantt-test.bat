@echo off
cd ..\client
call npm run test -- --run src/components/GanttChart.property.test.jsx
