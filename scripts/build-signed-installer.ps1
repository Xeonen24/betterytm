param(
  [switch]$TrustCert,
  [string]$CertSubject = "CN=BetterYTM Open Source"
)

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$OutDir = Join-Path $RepoRoot "installer-out"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

function Find-SignTool {
  $fromPath = Get-Command signtool.exe -ErrorAction SilentlyContinue
  if ($fromPath) {
    return $fromPath.Source
  }
  $kitsRoot = Join-Path ${env:ProgramFiles(x86)} "Windows Kits\10\bin"
  if (Test-Path $kitsRoot) {
    $candidate = Get-ChildItem -Path $kitsRoot -Recurse -Filter signtool.exe -ErrorAction SilentlyContinue |
      Where-Object { $_.FullName -match "\\x64\\signtool\.exe$" } |
      Sort-Object FullName -Descending |
      Select-Object -First 1
    if ($candidate) {
      return $candidate.FullName
    }
  }
  throw "signtool.exe not found. Install Windows 10/11 SDK or add signtool.exe to PATH."
}

function Get-OrCreateSelfSignedCert {
  param([string]$Subject)
  $existing = Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert |
    Where-Object { $_.Subject -eq $Subject -and $_.NotAfter -gt (Get-Date).AddDays(7) } |
    Sort-Object NotAfter -Descending |
    Select-Object -First 1
  if ($existing) {
    return $existing
  }
  Write-Host "Creating free self-signed code-signing certificate ($Subject)..." -ForegroundColor Cyan
  return New-SelfSignedCertificate `
    -Type CodeSigningCert `
    -Subject $Subject `
    -FriendlyName "BetterYTM Local Code Signing" `
    -CertStoreLocation "Cert:\CurrentUser\My" `
    -NotAfter (Get-Date).AddYears(3)
}

Write-Host "==> Building BetterYTM frontend & Windows installers (NSIS + MSI)..." -ForegroundColor Cyan
Push-Location $RepoRoot
try {
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "npm run build failed." }

  npx tauri build --bundles nsis,msi
  if ($LASTEXITCODE -ne 0) { throw "tauri build failed." }
} finally {
  Pop-Location
}

$SignTool = Find-SignTool
$Cert = Get-OrCreateSelfSignedCert -Subject $CertSubject
$PublicCerPath = Join-Path $OutDir "BetterYTM-CodeSign.cer"
Export-Certificate -Cert $Cert -FilePath $PublicCerPath -Force | Out-Null

if ($TrustCert) {
  Write-Host "==> Trusting public certificate in CurrentUser\TrustedPublisher & Root..." -ForegroundColor Yellow
  Import-Certificate -FilePath $PublicCerPath -CertStoreLocation "Cert:\CurrentUser\TrustedPublisher" | Out-Null
  Import-Certificate -FilePath $PublicCerPath -CertStoreLocation "Cert:\CurrentUser\Root" | Out-Null
}

$BundleDir = Join-Path $RepoRoot "src-tauri\target\release\bundle"
$Installers = @()
$Installers += Get-ChildItem -Path (Join-Path $BundleDir "nsis") -Filter "*.exe" -ErrorAction SilentlyContinue
$Installers += Get-ChildItem -Path (Join-Path $BundleDir "msi") -Filter "*.msi" -ErrorAction SilentlyContinue

if ($Installers.Count -eq 0) {
  throw "No built installers found under $BundleDir."
}

foreach ($installer in $Installers) {
  $dest = Join-Path $OutDir $installer.Name
  Copy-Item -Path $installer.FullName -Destination $dest -Force
  Write-Host "==> Signing $($installer.Name)..." -ForegroundColor Cyan
  & $SignTool sign /sha1 $Cert.Thumbprint /fd SHA256 /tr "http://timestamp.digicert.com" /td SHA256 $dest
  if ($LASTEXITCODE -ne 0) {
    Write-Warning "Timestamp server failed; retrying signature without timestamp..."
    & $SignTool sign /sha1 $Cert.Thumbprint /fd SHA256 $dest
    if ($LASTEXITCODE -ne 0) {
      throw "signtool failed for $dest"
    }
  }
  $hash = Get-FileHash -Algorithm SHA256 -Path $dest
  Write-Host "    Signed: $dest" -ForegroundColor Green
  Write-Host "    SHA256: $($hash.Hash)" -ForegroundColor DarkGray
}

Write-Host ""
Write-Host "Done! Signed installers saved to: $OutDir" -ForegroundColor Green
Write-Host "Public cert exported to: $PublicCerPath (safe to share for local trust; private key stays in Cert:\CurrentUser\My)." -ForegroundColor Gray
Write-Host "Tip: Run with -TrustCert to trust on your PC, or apply to SignPath Foundation (free for open source) for global SmartScreen trust." -ForegroundColor Gray
