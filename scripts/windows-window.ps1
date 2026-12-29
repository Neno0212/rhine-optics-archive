# Collect only the test app's window, never the whole runner desktop.
param([int]$AppId, [string]$OutputFile)
$ErrorActionPreference='Stop'
$app=Get-Process -Id $AppId
$handle=$app.MainWindowHandle
Write-Host "Application window: $handle; title: $($app.MainWindowTitle); responsive: $($app.Responding)"
if ($handle -eq 0) { throw "No application window found" }
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System;
using System.Runtime.InteropServices;
public class WindowCapture {
    [StructLayout(LayoutKind.Sequential)]
    public struct Rect { public int left,top,right,bottom; }
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out Rect rect);
    [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint flags);
}
'@
$rect = New-Object WindowCapture+Rect
if (![WindowCapture]::GetWindowRect($handle, [ref]$rect)) { throw 'No bounds' }
$bitmap = [System.Drawing.Bitmap]::new($rect.right-$rect.left,$rect.bottom-$rect.top)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$dc = $graphics.GetHdc()
try {
    if (![WindowCapture]::PrintWindow($handle,$dc,2)) { throw 'Window capture failed' }
} finally {
    $graphics.ReleaseHdc($dc)
    $graphics.Dispose()
}
$bitmap.Save($OutputFile,[System.Drawing.Imaging.ImageFormat]::Png)
$bitmap.Dispose()
