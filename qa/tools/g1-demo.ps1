# QA – NT1-01: demo clone sạch, bấm giờ 4 lệnh của README (docker compose up -d, pnpm install, pnpm bootstrap, pnpm dev).
# Sai khác bắt buộc của QA: compose chạy với `-p dwqa` + cổng DW_* (file compose đặt name dragonworld = stack của Code);
# apps/server/.env tạo trước bằng qa/tools/mkenv.mjs (cổng QA, DB riêng `dragonworld_demo` còn trống) để bootstrap
# không nối vào PostgreSQL 5432 của Code. pnpm dev để chạy nền; PID ghi ở g1-demo.json để tắt sau.
#   powershell -NoProfile -File qa/tools/g1-demo.ps1 -Repo D:\dw-qa\g1b -Commit ba99c01
param([Parameter(Mandatory = $true)][string]$Repo, [string]$Commit = 'ba99c01', [string]$Source = 'D:\nro', [string]$LogDir = 'D:\dw-qa',
  [string]$DbName = 'dragonworld_demo', [string]$Label = 'g1')
$ErrorActionPreference = 'Stop'
$res = [ordered]@{ repo = $Repo; commit = $Commit; steps = @() }
function Timed([string]$name, [string]$cmd, [string]$cwd) {
  $log = Join-Path $LogDir "$Label-demo-$name.log"; $sw = [Diagnostics.Stopwatch]::StartNew()
  Push-Location $cwd; cmd /c "$cmd > `"$log`" 2>&1"; $c = $LASTEXITCODE; Pop-Location
  $s = [math]::Round($sw.Elapsed.TotalSeconds, 1); Write-Host "$name exit $c, $s s"
  $script:res.steps += [ordered]@{ name = $name; cmd = $cmd; exit = $c; seconds = $s }
  if ($c -ne 0) { throw "$name lỗi (exit $c), xem $log" }
}
if (Test-Path $Repo) {
  # Dùng lại bản clone có sẵn nếu còn sạch: đúng commit, chưa cài, chưa có .env, không file lạ
  $head = (git -C $Repo rev-parse --short HEAD).Trim()
  if (-not $head.StartsWith($Commit) -or (Test-Path (Join-Path $Repo 'node_modules')) -or (Test-Path (Join-Path $Repo 'apps/server/.env')) -or (git -C $Repo status --short --ignored)) { throw "$Repo không còn sạch" }
  $res.steps += [ordered]@{ name = 'clone'; cmd = 'có sẵn, sạch'; exit = 0; seconds = $null }
} else {
  Timed 'clone' "git clone --quiet `"$Source`" `"$Repo`" && git -C `"$Repo`" checkout --quiet $Commit" $LogDir
}
& node (Join-Path $PSScriptRoot 'mkenv.mjs') $Repo "DATABASE_URL=postgresql://dw:dw_dev_password@127.0.0.1:15432/${DbName}?schema=public&connection_limit=10" | Out-Null
$env:DW_PG_HOST_PORT = '15432'; $env:DW_REDIS_HOST_PORT = '16379'; $env:DW_SMTP_HOST_PORT = '11025'; $env:DW_MAILPIT_UI_HOST_PORT = '18025'
Timed 'compose' 'docker compose -p dwqa up -d' $Repo
Timed 'install' 'pnpm install' $Repo
Timed 'bootstrap' 'pnpm bootstrap' $Repo
$sw = [Diagnostics.Stopwatch]::StartNew()
$dev = Start-Process -FilePath cmd.exe -ArgumentList '/c', ('pnpm dev > "' + (Join-Path $LogDir "$Label-demo-dev.log") + '" 2>&1') -WorkingDirectory $Repo -WindowStyle Hidden -PassThru
$ready = $false
for ($i = 0; $i -lt 300 -and -not $ready; $i++) {
  Start-Sleep -Milliseconds 500
  try { $ready = (Invoke-WebRequest -UseBasicParsing http://127.0.0.1:13000/health -TimeoutSec 2).StatusCode -eq 200 -and (Invoke-WebRequest -UseBasicParsing http://127.0.0.1:15173/ -TimeoutSec 2).StatusCode -eq 200 } catch { }
}
$res.steps += [ordered]@{ name = 'dev'; cmd = 'pnpm dev'; ready = $ready; seconds = [math]::Round($sw.Elapsed.TotalSeconds, 1); pid = $dev.Id }
Write-Host "dev ready=$ready sau $([math]::Round($sw.Elapsed.TotalSeconds, 1)) s, PID $($dev.Id)"
$res | ConvertTo-Json -Depth 4 | Out-File -Encoding utf8 (Join-Path $LogDir "$Label-demo.json")
