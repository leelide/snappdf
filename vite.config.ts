import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  optimizeDeps: {
    exclude: ['mupdf'],
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-192.png', 'icon-512.png', 'gs/gs.js', 'gs/gs.wasm'],
      manifest: {
        name: 'SnapPDF — 專業 PDF 編輯器',
        short_name: 'SnapPDF',
        description: '100% 本機離線處理的專業 PDF 編輯與壓縮工作室。',
        start_url: './',
        scope: './',
        theme_color: '#C81432',
        background_color: '#F3F4F6',
        display: 'standalone',
        orientation: 'any',
        icons: [
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,svg,png,wasm,mjs}'],
      },
    }),
  ],
  worker: {
    format: 'es',
  },
});
