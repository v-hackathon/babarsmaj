param(
  [string]$DatabaseUrl = $env:DATABASE_URL,
  [string]$OutputDir = ".\backups"
)

if (-not (Test-Path $OutputDir)) {
  New-Item -ItemType Directory -Path $OutputDir | Out-Null
}

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$outFile = Join-Path $OutputDir "babar-community-$timestamp.sql"
& "C:\Program Files\PostgreSQL\18\bin\pg_dump.exe" $DatabaseUrl -f $outFile
Write-Host "Backup saved to $outFile"
