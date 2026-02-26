# Fix PowerShell Profile
$profilePath = "$env:USERPROFILE\Documents\WindowsPowerShell\Microsoft.PowerShell_profile.ps1"

# Create new profile content
$newContent = @'
function gem {
  & "$env:APPDATA\npm\gemini.cmd" `
    --model gemini-2.5-flash `
    --output-format text `
    --allowed-mcp-server-names serena,context7,"morphllm-fast-apply",playwright,superagent,sequential-thinking `
    @Args
}

# Only load kiro integration if kiro command exists
if ($env:TERM_PROGRAM -eq "kiro") {
  if (Get-Command kiro -ErrorAction SilentlyContinue) {
    . "$(kiro --locate-shell-integration-path pwsh)"
  }
}
'@

# Write new profile
$newContent | Out-File -FilePath $profilePath -Encoding UTF8 -Force

Write-Host "PowerShell profile fixed successfully!"
