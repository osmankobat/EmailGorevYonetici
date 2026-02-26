@echo off
C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "& {$profilePath = '%USERPROFILE%\Documents\WindowsPowerShell\Microsoft.PowerShell_profile.ps1'; $content = Get-Content '%CD%\fix-powershell-profile.ps1' -Raw; Invoke-Expression $content}"
