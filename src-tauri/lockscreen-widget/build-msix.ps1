param(
  [switch]$Sign,
  [switch]$Install
)

$ErrorActionPreference = "Stop"

$widgetRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$winlibs = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\BrechtSanders.WinLibs*" -Directory -ErrorAction SilentlyContinue |
  Select-Object -First 1 -ExpandProperty FullName
if ($winlibs) {
  $env:PATH = "$winlibs\mingw64\bin;$env:PATH"
}

$kitRoot = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\bin\10.*" -Directory |
  Sort-Object Name -Descending |
  Where-Object { Test-Path (Join-Path $_.FullName "x64\makeappx.exe") } |
  Select-Object -First 1 -ExpandProperty FullName

if (-not $kitRoot) {
  throw "Windows 10/11 SDK (makeappx.exe) not found under Windows Kits."
}

$makeAppx = Join-Path $kitRoot "x64\makeappx.exe"
$signTool = Join-Path $kitRoot "x64\signtool.exe"

Write-Host "Building betterytm-lockscreen-widget (release)..."
cargo build --manifest-path (Join-Path $widgetRoot "Cargo.toml") --release --offline
if ($LASTEXITCODE -ne 0) {
  throw "cargo build failed with exit code $LASTEXITCODE"
}

$exePath = Join-Path $widgetRoot "target\release\betterytm-lockscreen-widget.exe"
$stagingDir = Join-Path $widgetRoot "target\msix-staging"
$outputMsix = Join-Path $widgetRoot "target\BetterYTM.LockScreenWidget.msix"

if (Test-Path $stagingDir) {
  Remove-Item $stagingDir -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $stagingDir | Out-Null

Copy-Item (Join-Path $widgetRoot "msix\Assets") (Join-Path $stagingDir "Assets") -Recurse -Force
Copy-Item (Join-Path $widgetRoot "msix\Public") (Join-Path $stagingDir "Public") -Recurse -Force
Copy-Item (Join-Path $widgetRoot "msix\Package.appxmanifest") (Join-Path $stagingDir "AppxManifest.xml") -Force
Copy-Item $exePath (Join-Path $stagingDir "betterytm-lockscreen-widget.exe") -Force

if (Test-Path $outputMsix) {
  Remove-Item $outputMsix -Force
}

Write-Host "Packaging MSIX via makeappx.exe..."
& $makeAppx pack /o /d $stagingDir /p $outputMsix
if ($LASTEXITCODE -ne 0) {
  throw "makeappx pack failed with exit code $LASTEXITCODE"
}
Remove-Item $stagingDir -Recurse -Force

if ($Sign -or $Install) {
  $certSubject = "CN=BetterYTM"
  $cert = Get-ChildItem Cert:\CurrentUser\My |
    Where-Object { $_.Subject -eq $certSubject -and $_.HasPrivateKey } |
    Select-Object -First 1

  if (-not $cert) {
    Write-Host "Creating self-signed dev certificate ($certSubject)..."
    $cert = New-SelfSignedCertificate `
      -Type Custom `
      -Subject $certSubject `
      -KeyUsage DigitalSignature `
      -FriendlyName "BetterYTM Lock Screen Widget Dev" `
      -CertStoreLocation "Cert:\CurrentUser\My" `
      -TextExtension @("2.5.29.37={text}1.3.6.1.5.5.7.3.3", "2.5.29.19={text}")
  }

  Write-Host "Signing MSIX via signtool.exe..."
  & $signTool sign /fd SHA256 /sha1 $cert.Thumbprint $outputMsix
  if ($LASTEXITCODE -ne 0) {
    throw "signtool failed with exit code $LASTEXITCODE"
  }
}

if ($Install) {
  Write-Host "Installing MSIX package for current user..."
  Add-AppxPackage -Path $outputMsix -ForceApplicationShutdown
}

Write-Host "MSIX ready: $outputMsix"
