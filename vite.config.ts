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
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        globIgnores: ['**/*.wasm', '**/*.zst'],
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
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
