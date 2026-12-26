# QA – retest QA-P1-15 (ô chat cảm ứng giữ focus): dựng Vite :15173 → server :13000 đang chạy rồi chạy ca cgu4 của
# qa/e2e/m4-ui.mjs. Dùng làm một phần của -Cmd trong qa/tools/run-phase.ps1. Tắt Vite khi xong.
param([string]$Label = 'g2', [string]$LogDir = 'D:\dw-qa')
$env:PORT = '13000'; $env:CLIENT_PORT = '15173'
$vite = Start-Process -FilePath cmd.exe -ArgumentList '/c', "pnpm --filter @dw/client dev > $LogDir\$Label-cgu4-vite.log 2>&1" -WindowStyle Hidden -PassThru
try {
  for ($i = 0; $i -lt 60; $i++) { Start-Sleep -Seconds 1; try { if ((Invoke-WebRequest -UseBasicParsing http://127.0.0.1:15173/ -TimeoutSec 2).StatusCode -eq 200) { break } } catch { } }
  node qa/e2e/m4-ui.mjs --only cgu4 --shots (Join-Path $LogDir "$Label-shots-cgu4") --out (Join-Path $LogDir "$Label-cgu4.json")
} finally { taskkill /T /F /PID $vite.Id | Out-Null }
