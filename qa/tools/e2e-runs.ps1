# QA – chạy `pnpm test:e2e` N lần liên tiếp trên bản clone QA (stack dwqa), ghi log từng lượt và CPU của cả máy.
# Không đặt SMTP_HOST (retest QA-P1-07). Cổng e2e riêng của QA để không đụng cổng của Code.
#   powershell -File qa/tools/e2e-runs.ps1 -Repo D:\dw-qa\m3 -Runs 3 -Workers 2 [-Extra '...'] [-Label m3-e2e]
param(
  [Parameter(Mandatory = $true)][string]$Repo,
  [int]$Runs = 3,
  [int]$Workers = 2,
  [string]$Extra = '',
  [string]$Script = 'test:e2e',
  [string]$Label = 'm3-e2e',
  [string]$LogDir = 'D:\dw-qa',
  [string]$SaveFile = ''  # file cần giữ lại sau mỗi lượt, ví dụ test-results/perf-summary.json
)
Set-Location $Repo
$env:DATABASE_URL_TEST = 'postgresql://dw:dw_dev_password@127.0.0.1:15432/dragonworld_test?schema=public&connection_limit=10'
$env:REDIS_URL = 'redis://localhost:16379/1'
$env:MAILPIT_URL = 'http://localhost:18025'
$env:SMTP_PORT = '11025'
$env:DW_E2E_SERVER_PORT = '13001'
$env:CLIENT_PORT = '15180'
Remove-Item Env:SMTP_HOST -ErrorAction SilentlyContinue
$cpu = Join-Path $LogDir "$Label-cpu.csv"
$cp = Start-Process -FilePath node -ArgumentList 'qa/tools/cpu-log.mjs', $cpu, '--every', '2', '--max', '14400' -WindowStyle Hidden -PassThru
$summary = Join-Path $LogDir "$Label-summary.txt"
"lượt;bắt đầu;kết thúc;exit;CPU" | Out-File -Encoding utf8 $summary
try {
  for ($i = 1; $i -le $Runs; $i++) {
    $log = Join-Path $LogDir "$Label-run$i.log"
    $start = (Get-Date).ToUniversalTime().ToString('o')
    $w = if ($Workers -gt 0) { "--workers=$Workers" } else { '' }  # 0 = giữ số worker của cấu hình (gate A-383)
    $cmdline = "pnpm $Script $w $Extra > `"$log`" 2>&1"
    cmd /c $cmdline
    $code = $LASTEXITCODE
    $end = (Get-Date).ToUniversalTime().ToString('o')
    $c = node qa/tools/cpu-log.mjs --summary $cpu --from $start --to $end
    "$i;$start;$end;$code;$c" | Out-File -Append -Encoding utf8 $summary
    if ($SaveFile -and (Test-Path $SaveFile)) { Copy-Item $SaveFile (Join-Path $LogDir ("$Label-run$i-" + (Split-Path $SaveFile -Leaf))) -Force }
    # lượt đỏ: giữ test-results (trace, ảnh, error-context) trước khi lượt sau xoá thư mục này
    if ($code -ne 0 -and (Test-Path 'test-results')) { Copy-Item 'test-results' (Join-Path $LogDir "$Label-run$i-test-results") -Recurse -Force }
    Write-Host "lượt $i xong, exit $code, CPU $c"
  }
} finally {
  if (-not $cp.HasExited) { Stop-Process -Id $cp.Id -Force }
}
