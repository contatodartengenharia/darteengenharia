import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import sitemap from 'vite-plugin-sitemap'
import path from 'path'

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    sitemap({
      hostname: loadEnv(mode, process.cwd()).VITE_SITE_URL,
      // O painel não entra no Google; robots.txt é gerado em scripts/package.mjs.
      exclude: ['/admin'],
      generateRobotsTxt: false,
    }),
  ],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
}))
