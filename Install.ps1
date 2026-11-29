# Instala o CodeNext Launcher para o utilizador atual (sem administrador).
# Copia os ficheiros para %LOCALAPPDATA%\Programs\CodeNext Launcher, cria atalhos e a entrada em "Aplicações instaladas".
param([switch]$Uninstall, [switch]$StartWithWindows)
$ErrorActionPreference = 'Stop'
$name = 'CodeNext Launcher'
$dest = Join-Path $env:LOCALAPPDATA "Programs\$name"
$menu = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\$name.lnk"
$desk = Join-Path ([Environment]::GetFolderPath('Desktop')) "$name.lnk"
$uninst = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$name"
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'

if ($Uninstall) {
  Get-Process -Name $name -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep -Milliseconds 500
  Remove-Item $menu, $desk -ErrorAction SilentlyContinue
  Remove-ItemProperty -Path $run -Name $name -ErrorAction SilentlyContinue
  Remove-Item $uninst -Recurse -ErrorAction SilentlyContinue
  # Os teus dados (biblioteca, cópias) ficam em %APPDATA%\CodeNext Launcher; só se apagam à mão.
  Remove-Item $dest -Recurse -Force -ErrorAction SilentlyContinue
  Write-Host "$name desinstalado. Os teus dados ficaram em $env:APPDATA\$name."
  exit 0
}

$src = Split-Path -Parent $MyInvocation.MyCommand.Path
$exe = Join-Path $src "$name.exe"
if (-not (Test-Path $exe)) { throw "Não encontrei '$name.exe' ao lado deste instalador." }
Get-Process -Name $name -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Milliseconds 500
New-Item -ItemType Directory -Force $dest | Out-Null
# Instalação normal: guarda os dados em %APPDATA%, por isso não copiar portable.flag nem a pasta data.
Get-ChildItem $src -Force | Where-Object { $_.Name -notin 'data', 'portable.flag', 'Install.ps1', 'Instalar.cmd' } | Copy-Item -Destination $dest -Recurse -Force
Copy-Item (Join-Path $src 'Install.ps1') $dest -Force
$target = Join-Path $dest "$name.exe"
$sh = New-Object -ComObject WScript.Shell
foreach ($p in $menu, $desk) {
  New-Item -ItemType Directory -Force (Split-Path $p) | Out-Null
  $l = $sh.CreateShortcut($p); $l.TargetPath = $target; $l.WorkingDirectory = $dest; $l.IconLocation = "$target,0"; $l.Save()
}
New-Item $uninst -Force | Out-Null
$ver = (Get-Item $target).VersionInfo.ProductVersion
Set-ItemProperty $uninst DisplayName $name
Set-ItemProperty $uninst DisplayVersion $ver
Set-ItemProperty $uninst Publisher 'CodeNext'
Set-ItemProperty $uninst DisplayIcon $target
Set-ItemProperty $uninst InstallLocation $dest
Set-ItemProperty $uninst UninstallString "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$dest\Install.ps1`" -Uninstall"
Set-ItemProperty $uninst NoModify 1
Set-ItemProperty $uninst NoRepair 1
if ($StartWithWindows) { Set-ItemProperty -Path $run -Name $name -Value "`"$target`" --minimized" }
Write-Host "$name instalado em $dest"
Start-Process $target
