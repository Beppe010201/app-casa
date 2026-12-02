import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { assertNoSecretKeys, parseEnv } from './src/lib/envSchema.ts'

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, import.meta.dirname, 'VITE_')
  assertNoSecretKeys(env)
  // Never publish a build with a missing or wrong configuration
  if (command === 'build') parseEnv(env)

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        // Keep in sync with "paths" in tsconfig.app.json
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  }
})
