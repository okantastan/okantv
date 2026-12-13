# OkanTV

Bilgisayar için Netflix tarzı arayüzlü IPTV oynatıcı. Xtream Codes (sunucu + kullanıcı adı + şifre) ve düz M3U listelerini destekler.

- **Ana Sayfa:** öne çıkan film, izlemeye devam et, yeni eklenen filmler/diziler, canlı kanallar, kategori satırları
- **Filmler / Diziler:** her kategori ayrı satır, "Tümünü gör" ile sıralanabilir grid
- **Detay sayfaları:** özet, oyuncular, puan, fragman; dizilerde sezon/bölüm listesi, kaldığın yerden devam
- **Canlı TV:** kategoriler, kanal listesi, favoriler, gömülü oynatıcı ve yayın akışı (EPG)
- **Arama, Listem, Ayarlar:** kategori gizleme, canlı yayın formatı (HLS/TS), harici oynatıcı yolu
- Uygulama içinde oynamayan yayınlar için tek tıkla **VLC'de aç**

## Teknoloji

- [Electron](https://www.electronjs.org) + React + Vite + TypeScript
- Oynatma: `hls.js`, `mpegts.js`, yerel `<video>`
- Ana süreç IPTV isteklerinde CORS engelini kaldırır ve VLC kullanıcı ajanıyla bağlanır (`electron/main.cjs`)
- Hesap ve ayarlar `localStorage`'da, büyük kanal/film listesi IndexedDB'de önbelleklenir; bilgiler sadece bu bilgisayarda kalır

## Windows'ta derleme

Sadece [Node.js](https://nodejs.org) 20.19+ gerekir (C++ / Rust gerekmez).

```bash
git clone https://github.com/okantastan/okantv
cd okantv
npm install
npm run dist
```

`release/` klasöründe:

- `OkanTV-Kurulum-x.y.z.exe` — kurulum dosyası (başlat menüsü + masaüstü kısayolu)
- `OkanTV-Tasinabilir-x.y.z.exe` — kurulumsuz tek dosya

## Geliştirme

```bash
npm run electron:dev   # Vite + Electron penceresi, kod değiştikçe yenilenir
npm run dev            # sadece arayüz, tarayıcıda (sunucunun CORS izni gerekir)
```

GitHub Actions her push'ta Windows'ta derler (Actions → Artifacts). `v0.1.0` gibi bir etiket atınca dosyalar Releases sayfasına da eklenir.

## Klasör yapısı

```
electron/main.cjs        pencere, CORS, VLC'de aç
electron/preload.cjs     arayüze açılan köprü
src/app/AppContext.tsx   durum, gezinme, kütüphane yükleme
src/lib/xtream.ts        Xtream API istemcisi
src/lib/m3u.ts           M3U ayrıştırıcı
src/lib/clean.ts         "TR | AKSİYON" gibi kategori/başlık temizliği
src/components/          kartlar, satırlar, hero, oynatıcı
src/pages/               ekranlar
```
