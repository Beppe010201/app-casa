import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { assertNoSecretKeys, parseEnv } from './src/lib/envSchema.ts'

const HOST_PLACEHOLDER = '__SUPABASE_HOST__'

/**
 * Writes the Supabase host of this build into dist/_headers, so the CSP allows
 * that project only (dev or prod) and no project id is stored in the repo.
 */
function cspSupabaseHost(supabaseUrl: string): Plugin {
  return {
    name: 'csp-supabase-host',
    apply: 'build',
    writeBundle({ dir }) {
      if (!dir) throw new Error('Missing output directory')
      const file = join(dir, '_headers')
      const template = readFileSync(file, 'utf8')
      if (!template.includes(HOST_PLACEHOLDER)) {
        throw new Error(`${HOST_PLACEHOLDER} not found in public/_headers`)
      }
      const host = new URL(supabaseUrl).host
      writeFileSync(file, template.replaceAll(HOST_PLACEHOLDER, host))
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, import.meta.dirname, 'VITE_')
  assertNoSecretKeys(env)
  // Never publish a build with a missing or wrong configuration
  const buildEnv = command === 'build' ? parseEnv(env) : undefined

  return {
    plugins: [
      react(),
      tailwindcss(),
      buildEnv && cspSupabaseHost(buildEnv.VITE_SUPABASE_URL),
      VitePWA({
        registerType: 'autoUpdate',
        // External script: an inline one would be blocked by our CSP
        injectRegister: 'script-defer',
        // Not implied by autoUpdate with a plain script: a new version takes
        // over at once and is shown the next time the app is opened
        workbox: { skipWaiting: true, clientsClaim: true },
        manifest: {
          id: '/',
          name: 'Casa',
          short_name: 'Casa',
          description: 'Blocco appunti condiviso per la casa',
          lang: 'it',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          theme_color: '#0f766e',
          background_color: '#f8fafc',
          icons: [
            {
              src: '/pwa-64x64.png',
              sizes: '64x64',
              type: 'image/png',
            },
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: '/maskable-icon-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
      }),
    ],
    resolve: {
      alias: {
        // Keep in sync with "paths" in tsconfig.app.json
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  }
})
