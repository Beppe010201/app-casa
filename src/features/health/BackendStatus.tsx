import { useEffect, useState } from 'react'
import { healthRepo, type BackendHealth } from '@/data/healthRepo.ts'

const MESSAGES: Record<BackendHealth, string> = {
  ok: 'Backend raggiungibile ✓',
  rejected: 'Backend raggiunto, ma la chiave non è accettata ✗',
  unreachable: 'Backend non raggiungibile ✗',
}

export function BackendStatus() {
  const [health, setHealth] = useState<BackendHealth>()

  useEffect(() => {
    const controller = new AbortController()
    void healthRepo.check(controller.signal).then((result) => {
      if (!controller.signal.aborted) setHealth(result)
    })
    return () => controller.abort()
  }, [])

  const color = !health
    ? 'text-slate-500'
    : health === 'ok'
      ? 'text-green-700'
      : 'text-red-700'

  return (
    <p role="status" className={color}>
      {health ? MESSAGES[health] : 'Verifica del backend in corso…'}
    </p>
  )
}
