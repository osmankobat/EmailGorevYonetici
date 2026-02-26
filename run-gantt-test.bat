@echo off
echo Running Gantt Chart Property Test...
cd nodejs-app\client
call npm run test -- --run src/components/GanttChart.property.test.jsx
