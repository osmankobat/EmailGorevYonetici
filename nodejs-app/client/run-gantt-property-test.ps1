$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
npm run test -- --run src/components/GanttChart.property.test.jsx
