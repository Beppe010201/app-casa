import { BackendStatus } from '@/features/health/BackendStatus.tsx'

function App() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-slate-50 p-6 text-slate-900">
      <h1 className="text-3xl font-semibold">Hello casa</h1>
      <BackendStatus />
    </main>
  )
}

export default App
