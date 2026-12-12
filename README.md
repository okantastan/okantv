# OkanTV

Bilgisayar için hafif, Netflix tarzı arayüzlü IPTV oynatıcı. Xtream Codes (sunucu + kullanıcı adı + şifre) ve düz M3U listelerini destekler.

- **Ana Sayfa:** öne çıkan film, izlemeye devam et, yeni eklenen filmler/diziler, canlı kanallar, kategori satırları
- **Filmler / Diziler:** her kategori ayrı satır, "Tümünü gör" ile sıralanabilir grid
- **Detay sayfaları:** özet, oyuncular, puan, fragman; dizilerde sezon/bölüm listesi, kaldığın yerden devam
- **Canlı TV:** kategoriler, kanal listesi, favoriler, gömülü oynatıcı ve yayın akışı (EPG)
- **Arama, Listem, Ayarlar:** kategori gizleme, canlı yayın formatı (HLS/TS), harici oynatıcı yolu
- Uygulama içinde oynamayan yayınlar için tek tıkla **VLC'de aç**

## Teknoloji

- [Tauri 2](https://tauri.app) (Rust) + React + Vite + TypeScript
- Oynatma: `hls.js`, `mpegts.js`, yerel `<video>`
- Rust tarafında küçük bir yerel proxy (127.0.0.1) yayınları CORS'a takılmadan oynatır ve HLS listelerini yeniden yazar
- Hesap ve ayarlar `localStorage`'da, büyük kanal/film listesi IndexedDB'de önbelleklenir; bilgiler sadece bu bilgisayarda kalır

## Windows kurulum dosyası

GitHub Actions her push'ta Windows'ta derler. **Actions → son çalıştırma → Artifacts → OkanTV-windows** altından:

- `OkanTV_x.y.z_x64-setup.exe` — kurulum
- `OkanTV_x.y.z_x64_en-US.msi` — MSI kurulum
- `OkanTV-portable.exe` — kurulumsuz (Windows 10/11'de WebView2 hazır gelir)

`v0.1.0` gibi bir etiket atınca dosyalar otomatik olarak **Releases** sayfasına da eklenir:

```bash
git tag v0.1.0 && git push origin v0.1.0
```

## Yerelde geliştirme

Gerekenler: Node 20+, Rust (stable), Windows'ta Visual Studio C++ Build Tools.

```bash
npm install
npm run tauri dev     # geliştirme penceresi
npm run tauri build   # src-tauri/target/release/bundle altında kurulum dosyaları
```

Sadece arayüzü tarayıcıda denemek için `npm run dev` (bu modda IPTV sunucusunun CORS izni vermesi gerekir).

## Klasör yapısı

```
src/
  app/AppContext.tsx     durum, gezinme, kütüphane yükleme
  lib/xtream.ts          Xtream API istemcisi
  lib/m3u.ts             M3U ayrıştırıcı
  lib/clean.ts           "TR | AKSİYON" gibi kategori/başlık temizliği
  components/            kartlar, satırlar, hero, oynatıcı
  pages/                 ekranlar
src-tauri/
  src/lib.rs             Tauri komutları (http_get, open_external, …)
  src/proxy.rs           yerel stream proxy'si
```
