import { describe, expect, it, vi } from 'vitest'
import {
  SafeError,
  redeemInvite,
  type CreateUserResult,
  type RedeemDeps,
} from './redeemInvite.ts'

const CODE = 'ABCD-EFGH-JK23'
const NORMALIZED = 'ABCDEFGHJK23'
const EMAIL = 'Prova3@Example.com'
const PASSWORD = 'segreto-di-prova'
const NAME = 'Persona Prova'

const validRequest = {
  code: CODE,
  displayName: `  ${NAME} `,
  email: ` ${EMAIL} `,
  password: PASSWORD,
}

interface FakeOptions {
  inviteValid?: boolean | Error
  createUser?: CreateUserResult | Error
  redeem?: boolean | Error
  deleteUser?: Error
}

function fakeDeps(options: FakeOptions = {}) {
  const logs: unknown[][] = []
  const deps = {
    isInviteValid: vi.fn(async (code: string) => {
      void code
      if (options.inviteValid instanceof Error) throw options.inviteValid
      return options.inviteValid ?? true
    }),
    createUser: vi.fn(
      async (email: string, password: string, displayName: string) => {
        void [email, password, displayName]
        if (options.createUser instanceof Error) throw options.createUser
        return options.createUser ?? { ok: true as const, userId: 'user-1' }
      },
    ),
    redeemInvite: vi.fn(async (code: string, userId: string) => {
      void [code, userId]
      if (options.redeem instanceof Error) throw options.redeem
      return options.redeem ?? true
    }),
    deleteUser: vi.fn(async (userId: string) => {
      void userId
      if (options.deleteUser) throw options.deleteUser
    }),
    log: vi.fn((...args: unknown[]) => {
      logs.push(args)
    }),
  } satisfies RedeemDeps
  return { deps, logs }
}

describe('redeemInvite', () => {
  it('creates the account and redeems the invite with normalized data', async () => {
    const { deps } = fakeDeps()
    const result = await redeemInvite(validRequest, deps)

    expect(result).toEqual({ status: 200, body: { ok: true } })
    expect(deps.isInviteValid).toHaveBeenCalledWith(NORMALIZED)
    expect(deps.createUser).toHaveBeenCalledWith(
      'prova3@example.com',
      PASSWORD,
      NAME,
    )
    expect(deps.redeemInvite).toHaveBeenCalledWith(NORMALIZED, 'user-1')
    expect(deps.deleteUser).not.toHaveBeenCalled()
  })

  it.each([
    ['not an object', 'testo'],
    ['missing password', { ...validRequest, password: undefined }],
    ['password too short', { ...validRequest, password: '12345' }],
    ['password too long', { ...validRequest, password: 'x'.repeat(73) }],
    ['empty name', { ...validRequest, displayName: '   ' }],
    ['name too long', { ...validRequest, displayName: 'x'.repeat(51) }],
    ['invalid email', { ...validRequest, email: 'non-una-email' }],
  ])(
    'rejects invalid input (%s) without touching the backend',
    async (_label, input) => {
      const { deps } = fakeDeps()
      const result = await redeemInvite(input, deps)

      expect(result).toEqual({
        status: 400,
        body: { ok: false, error: 'invalid_request' },
      })
      expect(deps.isInviteValid).not.toHaveBeenCalled()
      expect(deps.createUser).not.toHaveBeenCalled()
    },
  )

  it('accepts a 6-character password', async () => {
    const { deps } = fakeDeps()
    const result = await redeemInvite(
      { ...validRequest, password: '123456' },
      deps,
    )
    expect(result.status).toBe(200)
  })

  it('rejects a malformed code without asking the database', async () => {
    const { deps } = fakeDeps()
    const result = await redeemInvite(
      { ...validRequest, code: 'ABCD-EFGH-IJK1' },
      deps,
    )

    expect(result).toEqual({
      status: 400,
      body: { ok: false, error: 'invalid_invite' },
    })
    expect(deps.isInviteValid).not.toHaveBeenCalled()
  })

  it('checks the code before the email: no hint about existing accounts', async () => {
    const { deps } = fakeDeps({
      inviteValid: false,
      createUser: { ok: false, reason: 'email_taken' },
    })
    const result = await redeemInvite(validRequest, deps)

    expect(result).toEqual({
      status: 400,
      body: { ok: false, error: 'invalid_invite' },
    })
    expect(deps.createUser).not.toHaveBeenCalled()
  })

  it('reports a taken email only after the code proved valid', async () => {
    const { deps } = fakeDeps({
      createUser: { ok: false, reason: 'email_taken' },
    })
    const result = await redeemInvite(validRequest, deps)

    expect(deps.isInviteValid).toHaveBeenCalled()
    expect(result).toEqual({
      status: 409,
      body: { ok: false, error: 'email_taken' },
    })
    expect(deps.redeemInvite).not.toHaveBeenCalled()
  })

  it('reports a password refused by Auth', async () => {
    const { deps } = fakeDeps({
      createUser: { ok: false, reason: 'weak_password' },
    })
    const result = await redeemInvite(validRequest, deps)
    expect(result).toEqual({
      status: 400,
      body: { ok: false, error: 'weak_password' },
    })
  })

  it('deletes the new account if the code was used in the meantime', async () => {
    const { deps } = fakeDeps({ redeem: false })
    const result = await redeemInvite(validRequest, deps)

    expect(result).toEqual({
      status: 400,
      body: { ok: false, error: 'invalid_invite' },
    })
    expect(deps.deleteUser).toHaveBeenCalledWith('user-1')
  })

  it('deletes the new account if redeeming fails', async () => {
    const { deps, logs } = fakeDeps({ redeem: new SafeError('rpc_XX000') })
    const result = await redeemInvite(validRequest, deps)

    expect(result).toEqual({
      status: 500,
      body: { ok: false, error: 'server_error' },
    })
    expect(deps.deleteUser).toHaveBeenCalledWith('user-1')
    expect(logs).toContainEqual(['redeem_failed', 'rpc_XX000'])
  })

  it('logs a failed rollback', async () => {
    const { deps, logs } = fakeDeps({
      redeem: false,
      deleteUser: new SafeError('auth_500'),
    })
    await redeemInvite(validRequest, deps)
    expect(logs).toContainEqual(['rollback_failed', 'auth_500'])
  })

  it('answers server_error when the invite check fails', async () => {
    const { deps } = fakeDeps({ inviteValid: new Error('connection lost') })
    const result = await redeemInvite(validRequest, deps)

    expect(result).toEqual({
      status: 500,
      body: { ok: false, error: 'server_error' },
    })
    expect(deps.createUser).not.toHaveBeenCalled()
  })

  it('never logs the password, the code, the email or the name', async () => {
    // An error message that echoes request data must not reach the logs either
    const leaky = new Error(`${EMAIL} ${PASSWORD} ${CODE} ${NAME}`)
    const scenarios: FakeOptions[] = [
      {},
      { inviteValid: false },
      { inviteValid: leaky },
      { createUser: { ok: false, reason: 'email_taken' } },
      { createUser: { ok: false, reason: 'weak_password' } },
      {
        createUser: {
          ok: false,
          reason: 'failed',
          errorCode: 'unexpected_failure',
        },
      },
      { createUser: leaky },
      { redeem: false },
      { redeem: leaky },
      { redeem: leaky, deleteUser: leaky },
    ]
    const inputs: unknown[] = [
      validRequest,
      { ...validRequest, password: '1' },
      'testo',
    ]

    const allLogs: string[] = []
    for (const options of scenarios) {
      for (const input of inputs) {
        const { deps, logs } = fakeDeps(options)
        await redeemInvite(input, deps)
        allLogs.push(JSON.stringify(logs))
      }
    }
    const text = allLogs.join('\n').toLowerCase()
    for (const secret of [
      EMAIL,
      PASSWORD,
      CODE,
      NORMALIZED,
      NAME,
      'connection lost',
    ]) {
      expect(text).not.toContain(secret.toLowerCase())
    }
    // Something was logged in every run
    expect(allLogs.every((entry) => entry !== '[]')).toBe(true)
  })
})
