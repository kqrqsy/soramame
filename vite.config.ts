import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// 公開するときのパス。
// GitHub Pages では「https://ユーザー名.github.io/リポジトリ名/」で公開されるため、
// GitHub Actions でビルドするときに BASE_PATH="/リポジトリ名/" を渡す。
// 手元で動かすときは何も指定しないので「/」になる。
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      // 新しい版を公開したら、次に開いたときに自動で入れ替わる
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'icon.svg'],
      manifest: {
        id: base,
        name: 'そらまめ',
        short_name: 'そらまめ',
        description: '作業時間を記録する、自分専用のアプリ',
        lang: 'ja',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        // DESIGN.md §2.1 の画面の背景（--lounge-bg）
        theme_color: '#2b211a',
        background_color: '#2b211a',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // オフラインでも開けるように、画面の部品をすべて保存しておく（json は地図のデータ）
        globPatterns: ['**/*.{js,css,html,svg,png,ico,json}'],
        // 書体（DESIGN.md §2.4）：日本語の書体はファイルが多いので最初には保存せず、使ったものを保存して、2回目からはオフラインでも使う
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.endsWith('.woff2'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'fonts',
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  server: {
    // 同じWi-Fiのスマホから開けるようにする
    host: true,
  },
  preview: {
    host: true,
  },
});
