# 4lii-OS For Chrome: installs the helper that lets the extension ask Claude Code on this computer.
# Made by the extension's welcome page for extension @@ID@@. For this user only: no administrator rights.
# Run:     powershell -ExecutionPolicy Bypass -File 4lii-helper.ps1
# Remove:  powershell -ExecutionPolicy Bypass -File 4lii-helper.ps1 -Remove
param([switch]$Remove)
$ErrorActionPreference = 'Stop'

$Name = 'io.github.aliihjt.fourlii_os_for_chrome'
$Id = '@@ID@@'
$Dir = Join-Path $env:LOCALAPPDATA '4lii-OS-For-Chrome'
$Keys = @('HKCU:\Software\Google\Chrome\NativeMessagingHosts', 'HKCU:\Software\Chromium\NativeMessagingHosts',
          'HKCU:\Software\Microsoft\Edge\NativeMessagingHosts', 'HKCU:\Software\BraveSoftware\Brave-Browser\NativeMessagingHosts',
          'HKCU:\Software\Vivaldi\NativeMessagingHosts')

if ($Remove) {
    foreach ($k in $Keys) { Remove-Item -Path "$k\$Name" -Recurse -ErrorAction SilentlyContinue }
    Remove-Item -Path $Dir -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host 'The helper is removed. You can remove the extension in Chrome''s Extensions page.'
    exit 0
}

# Python: the py launcher first; "python" alone can be the Microsoft Store's placeholder
$Py = $null
# (no double quotes in the Python code: Windows PowerShell 5 drops them from a program's arguments)
foreach ($try in @(@{ exe = 'py'; first = @('-3') }, @{ exe = 'python'; first = @() }, @{ exe = 'python3'; first = @() })) {
    try {
        $first = $try.first
        $exe = & $try.exe @first -c 'import sys; print(sys.executable if sys.version_info >= (3, 8) else str())' 2>$null
        if ($LASTEXITCODE -eq 0 -and $exe -and (Test-Path $exe.Trim())) { $Py = $exe.Trim(); break }
    } catch { }
}
if (-not $Py) {
    Write-Host 'Python 3.8 or newer is needed and was not found.' -ForegroundColor Red
    Write-Host 'Install it with:  winget install Python.Python.3.12   (or from https://www.python.org/downloads/), then run this again.'
    exit 1
}

$Claude = $null
$cmd = Get-Command claude -ErrorAction SilentlyContinue
foreach ($c in @($(if ($cmd) { $cmd.Source }), "$env:USERPROFILE\.local\bin\claude.exe", "$env:APPDATA\npm\claude.cmd")) {
    if ($c -and (Test-Path $c)) { $Claude = $c; break }
}

New-Item -ItemType Directory -Force -Path $Dir | Out-Null
$utf8 = New-Object System.Text.UTF8Encoding($false)
$hostPy = @'
@@HOST_PY@@
'@
[IO.File]::WriteAllText((Join-Path $Dir 'host.py'), $hostPy, $utf8)
[IO.File]::WriteAllText((Join-Path $Dir 'host.bat'), "@echo off`r`n`"$Py`" `"%~dp0host.py`" %*`r`n", $utf8)
[IO.File]::WriteAllText((Join-Path $Dir 'config.json'), (@{ claude = $Claude } | ConvertTo-Json -Compress), $utf8)
$manifest = [ordered]@{ name = $Name; description = '4lii-OS For Chrome: Claude beside the page'; path = (Join-Path $Dir 'host.bat');
                        type = 'stdio'; allowed_origins = @("chrome-extension://$Id/") }
$manifestPath = Join-Path $Dir "$Name.json"
[IO.File]::WriteAllText($manifestPath, ($manifest | ConvertTo-Json), $utf8)
foreach ($k in $Keys) {
    New-Item -Path "$k\$Name" -Force | Out-Null
    Set-ItemProperty -Path "$k\$Name" -Name '(default)' -Value $manifestPath
}

Write-Host 'The helper is installed.' -ForegroundColor Green
if (-not $Claude) {
    Write-Host 'Claude Code was not found. Get it in PowerShell with:' -ForegroundColor Yellow
    Write-Host '    irm https://claude.ai/install.ps1 | iex'
    Write-Host '  then type claude, press Enter and sign in. The helper finds it by itself afterwards.'
} else {
    Write-Host "  Claude Code: $Claude"
}
Write-Host '  Go back to Chrome and press Check.'
