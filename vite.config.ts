import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // 'prompt' lets main.tsx choose the moment to reload (never over an open sheet).
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Oh Right!',
        short_name: 'Oh Right!',
        description: 'A shared medicine log for caregivers.',
        start_url: '/home',
        scope: '/',
        display: 'standalone',
        background_color: '#efece4',
        theme_color: '#efece4',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        // Firebase Hosting reserved URLs must reach the network.
        navigateFallbackDenylist: [/^\/__\//],
        globPatterns: ['**/*.{js,css,html,svg,png,webp,webmanifest,woff2}'],
      },
    }),
  ],
  server: { host: true },
});
