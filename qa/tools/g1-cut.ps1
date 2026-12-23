# QA – D-55: dựng client Vite :15174 đi qua qa/tools/cut-proxy.mjs :13002 → server :13000 (đang chạy, CORS có :15174),
# chạy qa/e2e/g1-cut.mjs. Dùng làm -Cmd của qa/tools/run-phase.ps1. Tắt proxy và Vite khi xong.
param([int]$CutMs = 5000, [int]$Reps = 5, [string]$LogDir = 'D:\dw-qa')
$plog = Join-Path $LogDir "g1-cut-proxy-$CutMs.log"
$px = Start-Process -FilePath node -ArgumentList 'qa/tools/cut-proxy.mjs', '--listen', '13002', '--target', '13000' -RedirectStandardOutput $plog -RedirectStandardError "$plog.err" -WindowStyle Hidden -PassThru
$env:PORT = '13002'; $env:CLIENT_PORT = '15174'
$vite = Start-Process -FilePath cmd.exe -ArgumentList '/c', "pnpm --filter @dw/client dev > D:\dw-qa\g1-cut-vite.log 2>&1" -WindowStyle Hidden -PassThru
try {
  for ($i = 0; $i -lt 60; $i++) { Start-Sleep -Seconds 2; try { if ((Invoke-WebRequest -UseBasicParsing http://127.0.0.1:15174/ -TimeoutSec 2).StatusCode -eq 200) { break } } catch { } }
  node qa/e2e/g1-cut.mjs --client http://localhost:15174 --cut-ms $CutMs --reps $Reps --out (Join-Path $LogDir "g1-cut-$CutMs.json")
} finally {
  taskkill /T /F /PID $vite.Id | Out-Null; Stop-Process -Id $px.Id -Force -ErrorAction SilentlyContinue
}
