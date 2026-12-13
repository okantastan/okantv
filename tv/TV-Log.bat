@echo off
chcp 65001 >nul
title OkanTV - TV log toplama
set "ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe"
set "OUT=%~dp0tv-log.txt"
set "PKG=com.okantastan.okantv.tv"

if not exist "%ADB%" goto noadb

echo TV'de once Gelistirici secenekleri ^> "Ag uzerinden hata ayiklama" (ADB) acik olmali.
echo.
set /p IP=TV'nin IP adresini yazip Enter'a basin (ornek 192.168.1.45):
"%ADB%" disconnect >nul 2>&1
"%ADB%" connect %IP%:5555
echo.
echo TV ekraninda "Hata ayiklamaya izin verilsin mi?" sorusu cikarsa
echo kumandayla "Her zaman izin ver" isaretleyip Tamam'a basin. Bekleniyor...
"%ADB%" -s %IP%:5555 wait-for-device

echo.
echo Bagladi. Uygulama yeniden baslatiliyor...
"%ADB%" -s %IP%:5555 logcat -c
"%ADB%" -s %IP%:5555 shell am force-stop %PKG%
"%ADB%" -s %IP%:5555 shell monkey -p %PKG% -c android.intent.category.LEANBACK_LAUNCHER 1 >nul 2>&1
echo.
echo Uygulamayi TV'de normal kullanin. Kapanana kadar bekleyin.
echo Kapaninca (ya da en fazla 3 dakika sonra) bir tusa basin.
timeout /t 180

echo.
echo Kayitlar kaydediliyor...
> "%OUT%" echo ===== CIHAZ =====
"%ADB%" -s %IP%:5555 shell getprop ro.product.manufacturer >> "%OUT%"
"%ADB%" -s %IP%:5555 shell getprop ro.product.model >> "%OUT%"
"%ADB%" -s %IP%:5555 shell getprop ro.build.version.release >> "%OUT%"
"%ADB%" -s %IP%:5555 shell getprop ro.product.cpu.abilist >> "%OUT%"
"%ADB%" -s %IP%:5555 shell getprop dalvik.vm.heapgrowthlimit >> "%OUT%"
"%ADB%" -s %IP%:5555 shell getprop dalvik.vm.heapsize >> "%OUT%"
"%ADB%" -s %IP%:5555 shell head -3 /proc/meminfo >> "%OUT%"
>> "%OUT%" echo ===== CRASH =====
"%ADB%" -s %IP%:5555 logcat -d -b crash -v time >> "%OUT%" 2>&1
>> "%OUT%" echo ===== HAFIZA =====
"%ADB%" -s %IP%:5555 shell dumpsys meminfo %PKG% >> "%OUT%" 2>&1
>> "%OUT%" echo ===== LOG =====
"%ADB%" -s %IP%:5555 logcat -d -v time >> "%OUT%" 2>&1
echo.
echo Tamam: %OUT%
echo Pencereyi kapatabilirsiniz.
pause >nul
exit /b

:noadb
echo adb bulunamadi: %ADB%
echo Android Studio ^> SDK Manager ^> SDK Tools ^> "Android SDK Platform-Tools" kurulu olmali.
pause
