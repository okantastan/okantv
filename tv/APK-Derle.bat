@echo off
chcp 65001 >nul
title OkanTV APK derleniyor...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0build-apk.ps1"
echo.
echo Pencereyi kapatmak icin bir tusa basin.
pause >nul
