# QA – hồi quy phần nối lại sau D-55 (TC-P1-NET-01, NET-08, màn `INTERNAL`): server bản build `dist/main.js` (Ctrl+C thật
# qua send-ctrl-c.ps1), client Vite :15173, người chơi thật là qa/e2e/g2-net.mjs. Chỉ đụng tiến trình và container của QA.
#   powershell -NoProfile -File qa/tools/g2-net.ps1 -Repo D:\dw-qa\g2 -Mode restart|down120|internal [-Label g2]
#   restart : Ctrl+C thật, chờ 10 s sau khi server thoát, bật lại (NET-01).
#   down120 : taskkill /F, chờ 120 s, bật lại; đếm lần thử (NET-08).
#   internal: dừng dwqa-redis-1 rồi bấm "Vào game"; đo tới màn `game-error` (5 lần INTERNAL liên tiếp, A-386).
param([Parameter(Mandatory = $true)][string]$Repo, [string]$Mode = 'restart', [string]$Label = 'g2', [string]$LogDir = 'D:\dw-qa',
  [int]$Port = 13000, [string]$RedisContainer = 'dwqa-redis-1')
Set-Location $Repo
# lượt tải trước đó (bot đăng nhập, QA đăng ký) còn tính vào giới hạn theo IP trong Redis: nới cho server của phép thử
$env:RL_LOGIN_PER_10MIN_PER_IP = '1000'; $env:RL_REGISTER_PER_HOUR_PER_IP = '1000'
function Start-Server([string]$tag) {
  $log = Join-Path $LogDir "$Label-net-srv-$tag.log"
  $p = Start-Process -FilePath node -ArgumentList '--enable-source-maps', 'dist/main.js' -WorkingDirectory (Join-Path $Repo 'apps\server') `
    -RedirectStandardOutput $log -RedirectStandardError "$log.err" -WindowStyle Hidden -PassThru
  $null = $p.Handle
  for ($i = 0; $i -lt 120; $i++) {
    Start-Sleep -Milliseconds 500
    try { if ((Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:$Port/health" -TimeoutSec 2).StatusCode -eq 200) { return @{ p = $p; log = $log } } } catch { }
    if ($p.HasExited) { break }
  }
  throw "server $tag không lên (xem $log.err)"
}
function Wait-State([string]$f, [string]$pattern, [int]$sec) {
  for ($i = 0; $i -lt $sec * 4; $i++) { if ((Test-Path $f) -and ((Get-Content $f -Raw) -match $pattern)) { return $true }; if ($drv -and $drv.HasExited) { Get-Content "$state.err", "$state.log" -Encoding utf8 -ErrorAction SilentlyContinue | Select-Object -First 6 | ForEach-Object { Write-Host $_ }; break }; Start-Sleep -Milliseconds 250 }
  return $false
}
$state = Join-Path $LogDir "$Label-net-$Mode.json"; Remove-Item $state, "$state.go" -ErrorAction SilentlyContinue
$vite = Start-Process -FilePath cmd.exe -ArgumentList '/c', "pnpm --filter @dw/client dev > $LogDir\$Label-net-vite.log 2>&1" -WindowStyle Hidden -PassThru
$servers = @()
try {
  for ($i = 0; $i -lt 60; $i++) { Start-Sleep -Seconds 2; try { if ((Invoke-WebRequest -UseBasicParsing http://127.0.0.1:15173/ -TimeoutSec 2).StatusCode -eq 200) { break } } catch { } }
  $s = Start-Server "$Mode-1"; $servers += $s
  $nodeArgs = @('qa/e2e/g2-net.mjs', '--mode', $(if ($Mode -eq 'internal') { 'internal' } else { 'watch' }), '--state', $state, '--timeout-s', $(if ($Mode -eq 'down120') { '240' } else { '120' }))
  $drv = Start-Process -FilePath node -ArgumentList $nodeArgs -RedirectStandardOutput "$state.log" -RedirectStandardError "$state.err" -WindowStyle Hidden -PassThru
  $info = [ordered]@{ mode = $Mode }
  if ($Mode -eq 'internal') {
    if (-not (Wait-State $state '"readyInternal"' 120)) { throw 'trình duyệt không sẵn sàng' }
    docker stop $RedisContainer | Out-Null; $info.redisStoppedAt = (Get-Date).ToUniversalTime().ToString('o')
    Start-Sleep -Seconds 2; 'go' | Out-File "$state.go"
    $drv.WaitForExit(90000) | Out-Null
    docker start $RedisContainer | Out-Null; $info.redisStartedAt = (Get-Date).ToUniversalTime().ToString('o')
    $info.internalLines = @(Select-String -Path $s.log -Pattern '"code":"INTERNAL"|handshake' | Select-Object -First 8 | ForEach-Object { $_.Line.Substring(0, [Math]::Min(300, $_.Line.Length)) })
  } else {
    if (-not (Wait-State $state '"ready"' 120)) { throw 'trình duyệt không sẵn sàng' }
    Start-Sleep -Seconds 2
    $t0 = Get-Date
    if ($Mode -eq 'restart') {
      $info.ctrlC = (Start-Process -FilePath powershell -ArgumentList '-NoProfile', '-File', (Join-Path $Repo 'qa\tools\send-ctrl-c.ps1'), '-TargetPid', $s.p.Id -Wait -PassThru -WindowStyle Hidden).ExitCode
      $exited = $s.p.WaitForExit(30000); $info.exitCode = if ($exited) { $s.p.ExitCode } else { 'chưa thoát' }
      $info.shutdownComplete = [bool](Select-String -Path $s.log -Pattern '"msg":"shutdown.complete"' -Quiet)
      $info.stopSeconds = [math]::Round(((Get-Date) - $t0).TotalSeconds, 1)
      Start-Sleep -Seconds 10
    } else {
      taskkill /F /PID $s.p.Id | Out-Null; $info.killedAt = (Get-Date).ToUniversalTime().ToString('o')
      Start-Sleep -Seconds 120
    }
    $info.serverStoppedAt = $t0.ToUniversalTime().ToString('o')
    $s2 = Start-Server "$Mode-2"; $servers += $s2; $info.serverBackAt = (Get-Date).ToUniversalTime().ToString('o')
    $drv.WaitForExit(240000) | Out-Null
  }
  Get-Content "$state.log" | ForEach-Object { Write-Host $_ }
  $info | ConvertTo-Json -Depth 4 | Out-File -Encoding utf8 (Join-Path $LogDir "$Label-net-$Mode-orchestrator.json")
  $info.GetEnumerator() | ForEach-Object { Write-Host "  $($_.Key) = $($_.Value)" }
} finally {
  foreach ($x in $servers) { if (-not $x.p.HasExited) { taskkill /T /F /PID $x.p.Id | Out-Null } }
  taskkill /T /F /PID $vite.Id | Out-Null
  if ((docker ps --filter "name=$RedisContainer" --format '{{.Names}}') -ne $RedisContainer) { docker start $RedisContainer | Out-Null }
}
