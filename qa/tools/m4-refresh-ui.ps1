# QA – dựng client Vite :15174 đi qua proxy chậm :13002 → server :13000 (đang chạy) rồi chạy qa/e2e/m4-refresh-ui.mjs.
# Dùng làm -Cmd của qa/tools/run-phase.ps1 (server cần ACCESS_TOKEN_TTL_SEC ngắn). Tắt proxy và Vite khi xong.
param([int]$DelayMs = 17000, [string]$LogDir = 'D:\dw-qa')
$plog = Join-Path $LogDir "m4-proxy-ui.log"
$px = Start-Process -FilePath node -ArgumentList 'qa/tools/slow-proxy.mjs', '--listen', '13002', '--target', '13000', '--delay-ms', $DelayMs -RedirectStandardOutput $plog -RedirectStandardError "$plog.err" -WindowStyle Hidden -PassThru
$env:PORT = '13002'; $env:CLIENT_PORT = '15174'
$vite = Start-Process -FilePath cmd.exe -ArgumentList '/c', 'pnpm --filter @dw/client dev > D:\dw-qa\m4-vite-proxy.log 2>&1' -WindowStyle Hidden -PassThru
try {
  for ($i = 0; $i -lt 60; $i++) { Start-Sleep -Seconds 2; try { if ((Invoke-WebRequest -UseBasicParsing http://localhost:15174/ -TimeoutSec 2).StatusCode -eq 200) { break } } catch { } }
  node qa/e2e/m4-refresh-ui.mjs --client http://localhost:15174 --shots (Join-Path $LogDir 'm4-refresh-ui') --out (Join-Path $LogDir 'm4-refresh-ui.json')
  Get-Content $plog | ForEach-Object { Write-Host "  proxy: $_" }
} finally {
  taskkill /T /F /PID $vite.Id | Out-Null; Stop-Process -Id $px.Id -Force -ErrorAction SilentlyContinue
}
