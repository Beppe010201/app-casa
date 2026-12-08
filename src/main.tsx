import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from '@/app/App.tsx'
import { ErrorBoundary } from '@/components/ErrorBoundary.tsx'
import { getEnv } from '@/lib/env.ts'
import { ConfigError } from '@/lib/envSchema.ts'

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Root element #root not found in index.html')
}

try {
  getEnv()
  createRoot(rootElement).render(
    <StrictMode>
      {/* Last safety net: never a blank page */}
      <ErrorBoundary variant="app">
        <App />
      </ErrorBoundary>
    </StrictMode>,
  )
} catch (error) {
  if (!(error instanceof ConfigError)) throw error
  createRoot(rootElement).render(
    <pre className="p-6 whitespace-pre-wrap text-red-700">{error.message}</pre>,
  )
}
