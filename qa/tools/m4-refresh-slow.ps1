# QA – chạy qa/api/m4-refresh-slow.mjs với proxy làm chậm phản hồi refresh (qa/tools/slow-proxy.mjs) trên server :13000
# đang chạy. Dùng làm -Cmd của qa/tools/run-phase.ps1. Ghi log proxy để thấy server trả lời ngay còn phản hồi bị giữ.
param([int[]]$DelaysMs = @(17000, 14000), [string]$LogDir = 'D:\dw-qa')
foreach ($d in $DelaysMs) {
  $plog = Join-Path $LogDir "m4-proxy-$d.log"
  $px = Start-Process -FilePath node -ArgumentList 'qa/tools/slow-proxy.mjs', '--listen', '13002', '--target', '13000', '--delay-ms', $d -RedirectStandardOutput $plog -RedirectStandardError "$plog.err" -WindowStyle Hidden -PassThru
  Start-Sleep -Seconds 2
  Write-Host "=== phản hồi refresh bị giữ $d ms"
  node qa/api/m4-refresh-slow.mjs --delay-ms $d --out (Join-Path $LogDir "m4-refresh-slow-$d.json")
  Start-Sleep -Seconds ([math]::Ceiling($d / 1000) + 2)
  Get-Content $plog | ForEach-Object { Write-Host "  proxy: $_" }
  Stop-Process -Id $px.Id -Force
}
