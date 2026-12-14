# QA – chạy các lệnh không cần Docker trên bản clone (install, build, typecheck, lint, format:check, test:unit),
# ghi log từng lệnh, mã thoát, thời gian và CPU trung bình. Không đụng working tree của Code.
#   powershell -File qa/tools/static-checks.ps1 -Repo D:\dw-qa\m4 [-Label m4] [-Steps 'install,build,typecheck,lint,format,unit']
param(
  [Parameter(Mandatory = $true)][string]$Repo,
  [string]$Label = 'm4',
  [string]$Steps = 'install,build,typecheck,lint,format,unit',
  [string]$LogDir = 'D:\dw-qa'
)
Set-Location $Repo
$cmds = [ordered]@{
  install   = 'pnpm install --frozen-lockfile'
  build     = 'pnpm build'
  typecheck = 'pnpm typecheck'
  lint      = 'pnpm lint'
  format    = 'pnpm format:check'
  unit      = 'pnpm test:unit'
}
$summary = Join-Path $LogDir "$Label-static-summary.txt"
"bước;exit;giây;CPU" | Out-File -Encoding utf8 $summary
$cpu = Join-Path $LogDir "$Label-static-cpu.csv"
$cp = Start-Process -FilePath node -ArgumentList 'qa/tools/cpu-log.mjs', $cpu, '--every', '2', '--max', '7200' -WindowStyle Hidden -PassThru
try {
  foreach ($s in ($Steps -split ',')) {
    $log = Join-Path $LogDir "$Label-$s.log"
    $start = (Get-Date).ToUniversalTime().ToString('o'); $t0 = Get-Date
    cmd /c "$($cmds[$s]) > `"$log`" 2>&1"
    $code = $LASTEXITCODE
    $sec = [math]::Round(((Get-Date) - $t0).TotalSeconds)
    $c = node qa/tools/cpu-log.mjs --summary $cpu --from $start --to (Get-Date).ToUniversalTime().ToString('o')
    "$s;$code;$sec;$c" | Out-File -Append -Encoding utf8 $summary
    Write-Host "$s exit $code ($sec s)"
  }
} finally {
  if (-not $cp.HasExited) { Stop-Process -Id $cp.Id -Force }
}
