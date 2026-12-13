# OkanTV Android TV APK derleme (Windows / PowerShell)
# Kullanım: APK-Derle.bat dosyasına çift tıkla
#   ya da:  powershell -ExecutionPolicy Bypass -File .\build-apk.ps1
#
# Windows'ta uzun klasör yolları derlemeyi bozabildiği için proje önce
# kısa bir klasöre (%USERPROFILE%\okt) kopyalanır, derleme orada yapılır,
# hazır APK bu klasöre (tv\OkanTV-TV.apk) geri kopyalanır.
$ErrorActionPreference = "Continue"
$Here = $PSScriptRoot
$Repo = Split-Path $Here -Parent
$Work = Join-Path $env:USERPROFILE "okt"
$Log  = Join-Path $Here "derleme.log"
Set-Content -Path $Log -Value "OkanTV APK derleme - $(Get-Date)" -Encoding UTF8

function Log($msg, $color = "Yellow") {
  Write-Host $msg -ForegroundColor $color
  Add-Content -Path $Log -Value $msg -Encoding UTF8
}
function Fail($msg) {
  Log "`nHATA: $msg" "Red"
  Log "DURUM: HATA" "Red"
  exit 1
}
# Komutu cmd ile çalıştırır (stderr dahil), çıktıyı hem ekrana hem log'a yazar
function Run($title, $cmd, $dir) {
  Log "`n=== $title ==="
  Push-Location $dir
  cmd /c "$cmd 2>&1" | ForEach-Object {
    Write-Host $_
    [IO.File]::AppendAllText($Log, "$_`r`n")
  }
  $code = $LASTEXITCODE
  Pop-Location
  if ($code -ne 0) { Fail "$title başarısız (çıkış kodu $code)" }
}

# Android Studio ile gelen Java ve Android SDK
if (-not $env:JAVA_HOME -or -not (Test-Path "$env:JAVA_HOME\bin\java.exe")) {
  $env:JAVA_HOME = $null
  foreach ($p in @("$env:ProgramFiles\Android\Android Studio\jbr", "$env:ProgramFiles\Android\Android Studio\jre", "${env:ProgramFiles(x86)}\Android\Android Studio\jbr")) {
    if (Test-Path "$p\bin\java.exe") { $env:JAVA_HOME = $p; break }
  }
}
if (-not $env:ANDROID_HOME) {
  foreach ($p in @($env:ANDROID_SDK_ROOT, "$env:LOCALAPPDATA\Android\Sdk")) {
    if ($p -and (Test-Path $p)) { $env:ANDROID_HOME = $p; break }
  }
}
if (-not $env:JAVA_HOME) { Fail "Java bulunamadı. Android Studio kurulu mu?" }
if (-not $env:ANDROID_HOME) { Fail "Android SDK bulunamadı. Android Studio'yu bir kez açıp SDK kurulumunu tamamlayın." }
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:Path"
Log "JAVA_HOME=$env:JAVA_HOME" "Gray"
Log "ANDROID_HOME=$env:ANDROID_HOME" "Gray"
if (-not (Test-Path "$env:ANDROID_HOME\licenses\android-sdk-license")) {
  Log "UYARI: SDK lisansları kabul edilmemiş görünüyor. Hata olursa Android Studio > SDK Manager'dan lisansları kabul edin." "Red"
}
$node = (cmd /c "node -v" 2>$null)
if (-not $node) { Fail "Node.js bulunamadı." }
Log "Node $node" "Gray"

Log "`n[1/4] Proje kısa klasöre kopyalanıyor: $Work"
New-Item -ItemType Directory -Force -Path $Work | Out-Null
robocopy $Repo $Work /E /XD node_modules android .git dist release out /XF derleme.log OkanTV-TV.apk /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { Fail "Kopyalama başarısız (robocopy $LASTEXITCODE)" }
$Tv = Join-Path $Work "tv"

Run "[2/4] Paketler kuruluyor (npm install)" "npm install --no-audit --no-fund" $Tv
Run "[3/4] Android projesi hazırlanıyor (expo prebuild)" "npx expo prebuild --platform android --clean --no-install" $Tv
Run "[4/4] APK derleniyor - ilk seferde 10-20 dk sürebilir" "gradlew.bat assembleRelease --console=plain" (Join-Path $Tv "android")

$apk = Join-Path $Tv "android\app\build\outputs\apk\release\app-release.apk"
if (-not (Test-Path $apk)) { Fail "APK dosyası bulunamadı." }
Copy-Item $apk (Join-Path $Here "OkanTV-TV.apk") -Force
$mb = [math]::Round((Get-Item $apk).Length / 1MB, 1)
Log "`nHazır: $Here\OkanTV-TV.apk ($mb MB)" "Green"
Log "DURUM: TAMAM" "Green"
