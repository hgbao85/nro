# QA – nghiệm thu GĐ1, tải NT1-38 (20 bot, quan sát desktop) và NT1-37 (30 bot, quan sát mobile giả lập) đúng lệnh của
# README "Hướng dẫn chạy GĐ1" mục 9, trên bản clone QA (cổng lấy từ apps/server/.env của clone). Log server ghi suốt
# lượt để lấy tickMs p50/p95/p99 từ dòng `metrics` (ROADMAP mục 6 mục 7). Chỉ đụng tiến trình do script bật.
#   powershell -NoProfile -File qa/tools/g1-load.ps1 -Repo D:\dw-qa\g1 [-Runs 'desktop,mobile']
param([Parameter(Mandatory = $true)][string]$Repo, [string]$Runs = 'desktop,mobile', [string]$LogDir = 'D:\dw-qa', [string]$Label = 'g1')
Set-Location $Repo
$sum = Join-Path $LogDir "$Label-load-summary.txt"
"bước;bắt đầu;kết thúc;exit" | Out-File -Encoding utf8 $sum
function Step([string]$name, [string]$cmd) {
  $log = Join-Path $LogDir "$Label-load-$name.log"; $a = (Get-Date).ToUniversalTime().ToString('o')
  cmd /c "$cmd > `"$log`" 2>&1"; $c = $LASTEXITCODE
  "$name;$a;$((Get-Date).ToUniversalTime().ToString('o'));$c" | Out-File -Append -Encoding utf8 $sum
  Write-Host "$name exit $c"
}
# Terminal 2 của README: seed đủ 30 bot cho đo mobile
$env:SEED_BOT_COUNT = '30'; Step 'seed' 'pnpm seed:bots'; Remove-Item Env:SEED_BOT_COUNT
# Terminal 1 của README: server + client với biến của lượt tải (biến tiến trình thắng .env)
$env:DEV_TOOLS = 'true'; $env:RL_LOGIN_PER_10MIN_PER_IP = '1000'
$dev = Start-Process -FilePath cmd.exe -ArgumentList '/c', ('pnpm dev > "' + (Join-Path $LogDir "$Label-load-dev.log") + '" 2>&1') -WorkingDirectory $Repo -WindowStyle Hidden -PassThru
Remove-Item Env:DEV_TOOLS, Env:RL_LOGIN_PER_10MIN_PER_IP
try {
  for ($i = 0; $i -lt 120; $i++) { Start-Sleep -Seconds 2; try { if ((Invoke-WebRequest -UseBasicParsing http://127.0.0.1:13000/health -TimeoutSec 2).StatusCode -eq 200 -and (Invoke-WebRequest -UseBasicParsing http://127.0.0.1:15173/ -TimeoutSec 2).StatusCode -eq 200) { break } } catch { } }
  Start-Sleep -Seconds 15
  if ($Runs -match 'desktop') { Step 'desktop' 'pnpm bots --count 20 --map dawn_village --duration 300 --spread 600' }
  if ($Runs -match 'mobile') { Start-Sleep -Seconds 65; Step 'mobile' 'pnpm bots --count 30 --map dawn_village --duration 300 --spread 600 --observer mobile' }
} finally {
  taskkill /T /F /PID $dev.Id | Out-Null
}
