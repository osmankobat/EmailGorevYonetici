$ErrorActionPreference = "Stop"
Write-Host "Running Gantt Chart Property Test..." -ForegroundColor Cyan
Set-Location "nodejs-app\client"
npm run test -- --run src/components/GanttChart.property.test.jsx
