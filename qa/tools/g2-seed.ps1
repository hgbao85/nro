# QA – retest QA-P1-17 (A-388): trên clone sạch đã bootstrap, với `pnpm dev` đang chạy, chạy `pnpm db:seed` và
# `pnpm bootstrap` (nhánh Prisma Client đã khớp), rồi làm client lệch bằng cách thêm một dòng chú thích vào bản sao
# schema.prisma của clone QA (nhánh phải sinh lại), xem lệnh có báo rõ phải dừng server không; trả schema về bản cũ, dừng
# `pnpm dev`, chạy `pnpm db:seed` để sinh lại sạch. Chỉ dùng trên clone của QA.
#   powershell -NoProfile -File qa/tools/g2-seed.ps1 -Repo D:\dw-qa\g2b -DevLog D:\dw-qa\g2b-demo-dev.log -DevPid <pid> [-Label g2b]
param([Parameter(Mandatory = $true)][string]$Repo, [Parameter(Mandatory = $true)][string]$DevLog, [Parameter(Mandatory = $true)][int]$DevPid,
  [string]$Label = 'g2b', [string]$LogDir = 'D:\dw-qa')
Set-Location $Repo
$res = [ordered]@{}
function Listens() { @(Select-String -Path $DevLog -Pattern '"msg":"server.listening"').Count }
function Step([string]$name, [string]$cmd) {
  $log = Join-Path $LogDir "$Label-seed-$name.log"; $l0 = Listens; $sw = [Diagnostics.Stopwatch]::StartNew()
  cmd /c "$cmd > `"$log`" 2>&1"; $c = $LASTEXITCODE; $s = [math]::Round($sw.Elapsed.TotalSeconds, 1)
  Start-Sleep -Seconds 8  # chờ watch của pnpm dev khởi động lại nếu có
  $h = try { (Invoke-WebRequest -UseBasicParsing http://127.0.0.1:13000/health -TimeoutSec 3).StatusCode } catch { 'lỗi' }
  $lines = @(Select-String -Path $log -Pattern 'Prisma Client|prisma generate|EPERM|dừng|server|LỖI|Gợi ý' | ForEach-Object { $_.Line.Trim() } | Select-Object -First 8)
  $script:res[$name] = [ordered]@{ cmd = $cmd; exit = $c; seconds = $s; health = $h; serverRestarts = (Listens) - $l0; lines = $lines }
  Write-Host "$name ($cmd): exit $c sau $s s, /health $h, server khởi động lại $((Listens) - $l0) lần"; $lines | ForEach-Object { Write-Host "   $_" }
}
$schema = Join-Path $Repo 'apps\server\prisma\schema.prisma'; $bak = "$schema.qa-bak"
Step 'seed-match' 'pnpm db:seed'
Step 'bootstrap-match' 'pnpm bootstrap'
Copy-Item $schema $bak -Force
try {
  Add-Content -Path $schema -Value "`n// qa: dòng chú thích để Prisma Client đã sinh không còn khớp (QA-P1-17)" -Encoding utf8
  Step 'seed-stale' 'pnpm db:seed'
  Step 'bootstrap-stale' 'pnpm bootstrap'
} finally {
  Copy-Item $bak $schema -Force; Remove-Item $bak
}
Step 'seed-after-restore-dev-running' 'pnpm db:seed'
taskkill /T /F /PID $DevPid | Out-Null; Start-Sleep -Seconds 3
Step 'seed-dev-stopped' 'pnpm db:seed'
$res.gitStatus = @(git -C $Repo status --short) -join ' | '
$res | ConvertTo-Json -Depth 5 | Out-File -Encoding utf8 (Join-Path $LogDir "$Label-seed.json")
Write-Host "git status của clone sau khi trả schema: '$($res.gitStatus)'"
