import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Tauri ile çalışacak şekilde ayarlandı: sabit port, Windows WebView2 (Chromium) hedefi.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**'] },
  },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  build: {
    target: 'chrome105',
    sourcemap: false,
    // hls.js tek başına ~580 KB; zaten sadece oynatırken yükleniyor
    chunkSizeWarningLimit: 700,
  },
});
