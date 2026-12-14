# QA – gửi Ctrl+C thật (CTRL_C_EVENT) tới một tiến trình console khác trên Windows, như người dùng nhấn Ctrl+C trong
# terminal chạy server. Chạy trong một tiến trình PowerShell riêng: script tự rời console của mình, gắn vào console của
# tiến trình đích, tắt xử lý Ctrl+C của chính nó rồi phát sự kiện cho cả console đó.
#   powershell -NoProfile -File qa/tools/send-ctrl-c.ps1 -TargetPid <pid>
param([Parameter(Mandatory = $true)][int]$TargetPid)
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class QaCtrlC {
  [DllImport("kernel32.dll", SetLastError = true)] public static extern bool FreeConsole();
  [DllImport("kernel32.dll", SetLastError = true)] public static extern bool AttachConsole(uint pid);
  [DllImport("kernel32.dll", SetLastError = true)] public static extern bool SetConsoleCtrlHandler(IntPtr h, bool add);
  [DllImport("kernel32.dll", SetLastError = true)] public static extern bool GenerateConsoleCtrlEvent(uint ev, uint group);
}
'@
[QaCtrlC]::FreeConsole() | Out-Null
if (-not [QaCtrlC]::AttachConsole([uint32]$TargetPid)) { exit 2 }
[QaCtrlC]::SetConsoleCtrlHandler([IntPtr]::Zero, $true) | Out-Null
if (-not [QaCtrlC]::GenerateConsoleCtrlEvent(0, 0)) { exit 3 }
Start-Sleep -Milliseconds 300
[QaCtrlC]::FreeConsole() | Out-Null
exit 0
