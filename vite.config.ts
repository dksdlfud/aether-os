import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ command }) => ({
  base: command === 'build' ? './' : '/',
  define: {
    'process.env.IS_PREACT': JSON.stringify('false'),
  },
  optimizeDeps: {
    exclude: [
      '@betteroffice/docx',
      '@betteroffice/xlsx',
      '@betteroffice/pptx',
      '@betteroffice/docx-react',
      '@betteroffice/xlsx-react',
      '@betteroffice/pptx-react',
      '@betteroffice/fonts',
      '@betteroffice/fonts-latin',
      '@ffmpeg/ffmpeg',
      '@ffmpeg/util',
    ],
  },
  worker: {
    format: 'es',
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 30,
            },
            {
              name: 'state-vendor',
              test: /[\\/]node_modules[\\/](zustand|idb|jszip)[\\/]/,
              priority: 20,
            },
            {
              name: 'icons-vendor',
              test: /[\\/]node_modules[\\/]lucide-react[\\/]/,
              priority: 15,
            },
            {
              name: 'lazy-three',
              test: /[\\/]node_modules[\\/]three[\\/]/,
              priority: 12,
            },
            {
              name: 'lazy-math',
              test: /[\\/]node_modules[\\/](mathjs|decimal\.js|complex\.js|fraction\.js|typed-function)[\\/]/,
              priority: 12,
            },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        // Precache only core desktop shell & stable vendor chunks; lazy app chunks cache on demand
        globPatterns: [
          'index.html',
          'favicon.svg',
          'manifest.webmanifest',
          'assets/index-*.{js,css}',
          'assets/rolldown-runtime-*.js',
          'assets/*-vendor-*.js',
        ],
        globIgnores: ['**/*.wasm', '**/*.zst'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ request }) =>
              request.destination === 'script' || request.destination === 'style',
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'aether-app-chunks-v1',
              expiration: {
                maxEntries: 120,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/wallpapers/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'aether-wallpapers-v1',
              expiration: {
                maxEntries: 16,
                maxAgeSeconds: 60 * 60 * 24 * 60,
              },
            },
          },
        ],
      },
      manifest: {
        name: 'AetherOS — Personal Web Desktop',
        short_name: 'AetherOS',
        description: 'Zero-backend personal web desktop operating system with IndexedDB virtual file system',
        theme_color: '#0f1722',
        background_color: '#0f1722',
        display: 'standalone',
        icons: [
          {
            src: 'favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
          },
        ],
      },
    }),
  ],
}))
