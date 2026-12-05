# QA – bật server @dw/server (đã build dist) của bản clone với .env của một pha smoke, chờ /health, chạy lệnh kiểm, rồi tắt.
# Chỉ đụng tiến trình do chính script bật. Ví dụ:
#   powershell -File qa/tools/run-phase.ps1 -Repo D:\dw-qa\m3 -Label C -Env 'DEV_TOOLS=false;RL_API_PER_MIN_PER_IP=6000' -Cmd 'node qa/api/m3-devtools.mjs --expect off --label C'
param(
  [Parameter(Mandatory = $true)][string]$Repo,
  [Parameter(Mandatory = $true)][string]$Label,
  [string]$Env = '',  # các cặp KEY=VALUE cách nhau bằng dấu ;
  [Parameter(Mandatory = $true)][string]$Cmd,
  [string]$LogDir = 'D:\dw-qa',
  [int]$Port = 13000
)
$ErrorActionPreference = 'Stop'
Set-Location $Repo
$pairs = @($Env -split ';' | Where-Object { $_ })
node qa/tools/mkenv.mjs . @pairs | Out-Host
$log = Join-Path $LogDir "m3-server-$Label.log"
$p = Start-Process -FilePath node -ArgumentList '--enable-source-maps', 'dist/main.js' -WorkingDirectory (Join-Path $Repo 'apps\server') `
  -RedirectStandardOutput $log -RedirectStandardError "$log.err" -WindowStyle Hidden -PassThru
try {
  $ok = $false
  for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Milliseconds 500
    try { $h = Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:$Port/health" -TimeoutSec 2; if ($h.StatusCode -eq 200) { $ok = $true; break } } catch { }
    if ($p.HasExited) { break }
  }
  if (-not $ok) { Write-Host "server pha $Label không lên; xem $log và $log.err"; Get-Content "$log.err" -Tail 20 | Out-Host; exit 2 }
  Write-Host "server pha $Label đã lên (pid $($p.Id))"
  Invoke-Expression $Cmd
  $code = $LASTEXITCODE
} finally {
  if (-not $p.HasExited) { taskkill /T /F /PID $p.Id | Out-Null }
}
exit $code
