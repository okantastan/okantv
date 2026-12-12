# OkanTV Android TV APK derleme (Windows / PowerShell)
# Kullanım: tv klasöründe sağ tık > "PowerShell ile çalıştır"  ya da  powershell -ExecutionPolicy Bypass -File .\build-apk.ps1
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

# Android Studio ile gelen Java ve Android SDK yolları (tanımlı değilse)
if (-not $env:JAVA_HOME) {
  foreach ($p in @("$env:ProgramFiles\Android\Android Studio\jbr", "$env:ProgramFiles\Android\Android Studio\jre")) {
    if (Test-Path "$p\bin\java.exe") { $env:JAVA_HOME = $p; break }
  }
}
if (-not $env:ANDROID_HOME) {
  $sdk = "$env:LOCALAPPDATA\Android\Sdk"
  if (Test-Path $sdk) { $env:ANDROID_HOME = $sdk }
}
if (-not $env:JAVA_HOME) { Write-Host "Java bulunamadı. Android Studio kurulu mu?" -ForegroundColor Red; exit 1 }
if (-not $env:ANDROID_HOME) { Write-Host "Android SDK bulunamadı. Android Studio'yu bir kez açıp SDK'yı kurun." -ForegroundColor Red; exit 1 }
Write-Host "JAVA_HOME=$env:JAVA_HOME"
Write-Host "ANDROID_HOME=$env:ANDROID_HOME"

Write-Host "`n[1/3] Paketler kuruluyor..." -ForegroundColor Yellow
npm install

Write-Host "`n[2/3] Android projesi hazırlanıyor..." -ForegroundColor Yellow
npx expo prebuild --platform android --clean --no-install

Write-Host "`n[3/3] APK derleniyor (ilk seferde 5-15 dk sürebilir)..." -ForegroundColor Yellow
Push-Location android
.\gradlew.bat assembleRelease
Pop-Location

$apk = "android\app\build\outputs\apk\release\app-release.apk"
if (Test-Path $apk) {
  Copy-Item $apk "OkanTV-TV.apk" -Force
  Write-Host "`nHazır: $PSScriptRoot\OkanTV-TV.apk" -ForegroundColor Green
} else {
  Write-Host "APK bulunamadı, yukarıdaki hataya bakın." -ForegroundColor Red
  exit 1
}
