import { z } from 'zod'

// Zod's JIT tries eval(), which our CSP forbids: use the plain interpreter.
// Always import z from this file, never from 'zod' directly.
z.config({ jitless: true })

export { z }
