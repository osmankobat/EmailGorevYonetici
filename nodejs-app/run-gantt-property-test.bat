@echo off
echo Running Gantt Chart Property Test...
cd /d "%~dp0client"
call npm run test -- --run src/components/GanttChart.property.test.jsx
pause
