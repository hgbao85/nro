# QA – NT1-31, D-02, A-297..A-301: tắt server êm bằng Ctrl+C thật và sập bằng `taskkill /F`, rồi kiểm vị trí khi vào lại.
# Server chạy `node --enable-source-maps dist/main.js` (bản build) trong console riêng; người chơi giả là
# `qa/socket/m4-socket.mjs --cases hold|verify`. Chỉ đụng tiến trình do script bật.
#   powershell -NoProfile -File qa/tools/m4-shutdown.ps1 -Repo D:\dw-qa\m4 [-Mode graceful|crash|both|pgdown] [-CrashAfterSec 20]
param(
  [Parameter(Mandatory = $true)][string]$Repo,
  [string]$Mode = 'both',
  [int]$CrashAfterSec = 20,
  [string]$LogDir = 'D:\dw-qa',
  [int]$Port = 13000,
  [string]$PgContainer = 'dwqa-postgres-1'  # chỉ dùng ở -Mode pgdown; không bao giờ là container của Code
)
Set-Location $Repo
function Start-Server([string]$label) {
  $log = Join-Path $LogDir "m4-srv-$label.log"
  $p = Start-Process -FilePath node -ArgumentList '--enable-source-maps', 'dist/main.js' -WorkingDirectory (Join-Path $Repo 'apps\server') `
    -RedirectStandardOutput $log -RedirectStandardError "$log.err" -WindowStyle Hidden -PassThru
  $null = $p.Handle  # giữ handle để đọc được ExitCode sau khi tiến trình thoát
  for ($i = 0; $i -lt 120; $i++) {
    Start-Sleep -Milliseconds 500
    try { if ((Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:$Port/health" -TimeoutSec 2).StatusCode -eq 200) { return @{ p = $p; log = $log } } } catch { }
    if ($p.HasExited) { break }
  }
  throw "server $label không lên (xem $log.err)"
}
function Wait-File([string]$f, [string]$pattern, [int]$sec) {
  for ($i = 0; $i -lt $sec * 4; $i++) { if ((Test-Path $f) -and ((Get-Content $f -Raw) -match $pattern)) { return $true }; Start-Sleep -Milliseconds 250 }
  return $false
}
$out = [ordered]@{}
if ($Mode -in 'graceful', 'both') {
  $state = Join-Path $LogDir 'm4-hold-graceful.json'; Remove-Item $state, "$state.pos" -ErrorAction SilentlyContinue
  $s = Start-Server 'graceful'
  $drv = Start-Process -FilePath node -ArgumentList 'qa/socket/m4-socket.mjs', '--cases', 'hold', '--state', $state -RedirectStandardOutput "$state.log" -RedirectStandardError "$state.err" -WindowStyle Hidden -PassThru
  if (-not (Wait-File $state '"ready"' 90)) { throw 'người chơi giả không sẵn sàng' }
  Start-Sleep -Seconds 1
  $t0 = Get-Date
  $rc = (Start-Process -FilePath powershell -ArgumentList '-NoProfile', '-File', (Join-Path $Repo 'qa\tools\send-ctrl-c.ps1'), '-TargetPid', $s.p.Id -Wait -PassThru -WindowStyle Hidden).ExitCode
  $exited = $s.p.WaitForExit(30000)
  $sec = [math]::Round(((Get-Date) - $t0).TotalSeconds, 1)
  $code = if ($exited) { $s.p.ExitCode } else { 'chưa thoát' }
  if (-not $exited) { taskkill /T /F /PID $s.p.Id | Out-Null }
  $drv.WaitForExit(30000) | Out-Null
  $out.graceful = [ordered]@{ ctrlC = $rc; exited = $exited; exitCode = $code; seconds = $sec
    shutdownComplete = [bool](Select-String -Path $s.log -Pattern '"msg":"shutdown.complete"' -Quiet)
    shutdownLines = @(Select-String -Path $s.log -Pattern '"msg":"(shutdown|server\.|persistence\.)[^"]*"' | ForEach-Object { $_.Matches.Value }) -join ' ' }
  Write-Host "Ctrl+C: gửi=$rc, thoát=$exited mã=$code sau $sec s; shutdown.complete=$($out.graceful.shutdownComplete)"
  Get-Content "$state.log" | Select-String 'HOLD' | ForEach-Object { Write-Host $_.Line }
  $s2 = Start-Server 'graceful-restart'
  node qa/socket/m4-socket.mjs --cases verify --state $state --out-verify (Join-Path $LogDir 'm4-verify-graceful.json') | Select-String 'VERIFY' | ForEach-Object { Write-Host $_.Line }
  taskkill /T /F /PID $s2.p.Id | Out-Null; Start-Sleep -Seconds 1
}
if ($Mode -in 'crash', 'both') {
  $state = Join-Path $LogDir 'm4-hold-crash.json'; Remove-Item $state, "$state.pos" -ErrorAction SilentlyContinue
  $s = Start-Server 'crash'
  $drv = Start-Process -FilePath node -ArgumentList 'qa/socket/m4-socket.mjs', '--cases', 'hold', '--state', $state, '--walk-ms', '1' -RedirectStandardOutput "$state.log" -RedirectStandardError "$state.err" -WindowStyle Hidden -PassThru
  if (-not (Wait-File $state '"ready"' 90)) { throw 'người chơi giả không sẵn sàng' }
  Start-Sleep -Seconds $CrashAfterSec
  $tKill = Get-Date
  taskkill /F /PID $s.p.Id | Out-Null
  $drv.WaitForExit(30000) | Out-Null
  $saves = @(Select-String -Path $s.log -Pattern '"msg":"(autosave|persistence)[^"]*"' | ForEach-Object { $_.Matches.Value }) -join ' '
  $out.crash = [ordered]@{ killedAfterSec = $CrashAfterSec; killedAt = $tKill.ToString('o'); persistenceLog = $saves }
  Write-Host "taskkill /F sau $CrashAfterSec s đi bộ"
  $s2 = Start-Server 'crash-restart'
  node qa/socket/m4-socket.mjs --cases verify --state $state --out-verify (Join-Path $LogDir 'm4-verify-crash.json') | Select-String 'VERIFY' | ForEach-Object { Write-Host $_.Line }
  taskkill /T /F /PID $s2.p.Id | Out-Null
}
if ($Mode -eq 'pgdown') { # TC-P1-NET-11, D-52: PostgreSQL chết rồi Ctrl+C → mã thoát 1, log error liệt kê nhân vật chưa lưu
  $state = Join-Path $LogDir 'm4-hold-pgdown.json'; Remove-Item $state, "$state.pos" -ErrorAction SilentlyContinue
  $s = Start-Server 'pgdown'
  $drv = Start-Process -FilePath node -ArgumentList 'qa/socket/m4-socket.mjs', '--cases', 'hold', '--state', $state, '--walk-ms', '1' -RedirectStandardOutput "$state.log" -RedirectStandardError "$state.err" -WindowStyle Hidden -PassThru
  if (-not (Wait-File $state '"ready"' 90)) { throw 'người chơi giả không sẵn sàng' }
  Start-Sleep -Seconds 3
  docker stop $PgContainer | Out-Null; $tStop = Get-Date
  Start-Sleep -Seconds 3   # người chơi vẫn đi: có thay đổi mới chưa lưu được
  $t0 = Get-Date
  $rc = (Start-Process -FilePath powershell -ArgumentList '-NoProfile', '-File', (Join-Path $Repo 'qa\tools\send-ctrl-c.ps1'), '-TargetPid', $s.p.Id -Wait -PassThru -WindowStyle Hidden).ExitCode
  $exited = $s.p.WaitForExit(30000)
  $sec = [math]::Round(((Get-Date) - $t0).TotalSeconds, 1)
  $code = if ($exited) { $s.p.ExitCode } else { 'chưa thoát' }
  if (-not $exited) { taskkill /T /F /PID $s.p.Id | Out-Null }
  $drv.WaitForExit(30000) | Out-Null
  docker start $PgContainer | Out-Null
  $errs = @(Select-String -Path $s.log -Pattern '"level":50' | ForEach-Object { $_.Line.Substring(0, [Math]::Min(600, $_.Line.Length)) })
  $out.pgdown = [ordered]@{ ctrlC = $rc; exited = $exited; exitCode = $code; seconds = $sec; pgStoppedAt = $tStop.ToString('o')
    shutdownLines = @(Select-String -Path $s.log -Pattern '"msg":"(shutdown|persistence)[^"]*"' | ForEach-Object { $_.Matches.Value }) -join ' '; errorLines = $errs }
  Write-Host "PostgreSQL dừng → Ctrl+C: gửi=$rc, thoát=$exited mã=$code sau $sec s; dòng error: $($errs.Count)"
  $errs | Select-Object -First 3 | ForEach-Object { Write-Host "  $_" }
  Get-Content "$state.log" | Select-String 'HOLD|kicked' | Select-Object -Last 2 | ForEach-Object { Write-Host $_.Line }
}
$out | ConvertTo-Json -Depth 4 | Out-File -Encoding utf8 (Join-Path $LogDir "m4-shutdown-$Mode.json")
