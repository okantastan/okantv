import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Electron dosyayı file:// üzerinden yüklediği için göreli yollar (base: './') gerekli.
export default defineConfig({
  base: './',
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    target: 'chrome130',
    sourcemap: false,
    // hls.js tek başına ~580 KB; zaten sadece oynatırken yükleniyor
    chunkSizeWarningLimit: 700,
  },
});
