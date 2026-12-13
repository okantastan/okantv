# OkanTV — Android TV

Masaüstü uygulamasıyla aynı tasarım ve özellikler, kumandayla kullanım için. Expo + React Native (TV sürümü),
oynatıcı olarak Android'in ExoPlayer'ı (HLS, TS, MKV; AC3/E-AC3 cihaz destekliyorsa donanımda çözülür).

Xtream/M3U bağlantısı, kategori temizliği, film/dizi ayırma, sürüm birleştirme, türler ve platform rozetleri
masaüstüyle **ortak koddan** gelir (`../src/lib`).

## APK derleme (Windows)

Gerekenler: Node 20+, Android Studio (içindeki Java ve Android SDK yeterli).

`tv\APK-Derle.bat` dosyasına çift tıkla (ya da `powershell -ExecutionPolicy Bypass -File .\build-apk.ps1`).

Betik projeyi uzun yol sorunlarına karşı `%USERPROFILE%\okt` klasörüne kopyalayıp orada derler.
Sadece ARM (armeabi-v7a + arm64-v8a) için derlenir; tüm Android TV ve TV kutuları ARM'dır.

Sonuç: `tv\OkanTV-TV.apk`, ayrıntılı çıktı: `tv\derleme.log`

## TV'ye kurma

- APK'yı USB belleğe at, TV'de bir dosya yöneticisiyle aç; ya da
- TV'ye "Downloader" uygulamasını kurup APK linkinden indir; ya da
- `adb connect <TV-IP>` ve `adb install -r OkanTV-TV.apk`

TV ayarlarında "Bilinmeyen kaynaklar"a izin vermek gerekebilir.

## Kumanda

| Tuş | Görev |
|---|---|
| Yön tuşları + OK | Gezinme, seçme |
| Geri | Önceki ekran / oynatıcıyı kapat |
| Oynatırken OK | Durdur / devam |
| Oynatırken ← → | 10 sn geri / ileri (art arda basınca birikir) |
| Oynatırken ↑ | Ses dili menüsü (film/dizi) |
| Canlı yayında ↑ ↓ | Önceki / sonraki kanal |
