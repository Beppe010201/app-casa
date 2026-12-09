import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { authRepo } from './authRepo.ts'
import { DataError } from './errors.ts'

const USER = {
  id: '6f1b2c4e-0c1a-4f7e-9a51-2b0c8f3d9e10',
  email: 'prova1@example.com',
}

const INPUT = {
  code: 'ABCDEFGHJK23',
  displayName: 'Prova Quattro',
  email: 'prova4@example.com',
  password: 'segreto-di-prova',
}

function functionError(status: number, body: string) {
  return new FunctionsHttpError(new Response(body, { status }))
}

const { auth, functions, removeLocal } = vi.hoisted(() => ({
  auth: {
    getSession: vi.fn(),
    signInWithPassword: vi.fn(),
    signOut: vi.fn(),
    updateUser: vi.fn(),
    onAuthStateChange: vi.fn(),
  },
  functions: { invoke: vi.fn() },
  removeLocal: vi.fn(),
}))

vi.mock('./supabaseClient.ts', () => ({
  getSupabase: () => ({ auth, functions }),
  sessionStorageKey: () => 'sb-test-auth-token',
}))

vi.mock('@/lib/env.ts', () => ({
  getEnv: () => ({ VITE_SUPABASE_URL: 'https://test.supabase.co' }),
}))

vi.mock('./local/localStore.ts', () => ({
  localStore: { remove: removeLocal },
}))

function authError(code: string, name = 'AuthApiError', status = 400) {
  return { name, code, status, message: 'ignored' }
}

beforeEach(() => {
  vi.resetAllMocks()
  auth.getSession.mockResolvedValue({
    data: { session: { user: USER } },
    error: null,
  })
  auth.signInWithPassword.mockResolvedValue({
    data: { user: USER },
    error: null,
  })
  auth.updateUser.mockResolvedValue({ data: { user: USER }, error: null })
  auth.signOut.mockResolvedValue({ error: null })
  removeLocal.mockResolvedValue(undefined)
})

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
  } catch (error) {
    if (error instanceof DataError) return error.code
    throw error
  }
  throw new Error('expected a DataError')
}

describe('authRepo.changePassword', () => {
  it('checks the current password before setting the new one', async () => {
    await authRepo.changePassword('attuale', 'nuova-password')

    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: USER.email,
      password: 'attuale',
    })
    expect(auth.updateUser).toHaveBeenCalledWith({
      password: 'nuova-password',
      current_password: 'attuale',
    })
    const checkOrder = auth.signInWithPassword.mock.invocationCallOrder[0]!
    const updateOrder = auth.updateUser.mock.invocationCallOrder[0]!
    expect(checkOrder).toBeLessThan(updateOrder)
  })

  it('refuses a wrong current password without changing anything', async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: { user: null },
      error: authError('invalid_credentials'),
    })

    expect(await codeOf(authRepo.changePassword('sbagliata', 'nuova'))).toBe(
      'wrong_password',
    )
    expect(auth.updateUser).not.toHaveBeenCalled()
  })

  it('requires a signed-in user', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null })

    expect(await codeOf(authRepo.changePassword('a', 'b'))).toBe(
      'not_signed_in',
    )
    expect(auth.signInWithPassword).not.toHaveBeenCalled()
  })

  it.each([
    ['same_password', 'same_password'],
    ['weak_password', 'weak_password'],
    ['over_request_rate_limit', 'rate_limited'],
    ['something_new', 'unknown'],
  ])('maps the server error %s to %s', async (serverCode, expected) => {
    auth.updateUser.mockResolvedValue({
      data: { user: null },
      error: authError(serverCode),
    })
    expect(await codeOf(authRepo.changePassword('attuale', 'nuova'))).toBe(
      expected,
    )
  })

  it('reports a network failure during the check (no change)', async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: { user: null },
      error: authError('', 'AuthRetryableFetchError', 0),
    })
    expect(await codeOf(authRepo.changePassword('attuale', 'nuova'))).toBe(
      'network',
    )
    expect(auth.updateUser).not.toHaveBeenCalled()
  })
})

describe('authRepo.redeemInvite', () => {
  it('creates the account, then signs in with the same email and password', async () => {
    functions.invoke.mockResolvedValue({ data: { ok: true }, error: null })

    expect(await authRepo.redeemInvite(INPUT)).toEqual(USER)
    expect(functions.invoke).toHaveBeenCalledWith('redeem-invite', {
      body: INPUT,
    })
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: INPUT.email,
      password: INPUT.password,
    })
  })

  it.each([
    ['invalid_invite', 400],
    ['email_taken', 409],
    ['weak_password', 400],
    ['invalid_request', 400],
  ])(
    'maps the function error %s and does not sign in',
    async (code, status) => {
      functions.invoke.mockResolvedValue({
        data: null,
        error: functionError(
          status,
          JSON.stringify({ ok: false, error: code }),
        ),
      })

      expect(await codeOf(authRepo.redeemInvite(INPUT))).toBe(code)
      expect(auth.signInWithPassword).not.toHaveBeenCalled()
    },
  )

  it.each([
    ['server error', JSON.stringify({ ok: false, error: 'server_error' })],
    ['unreadable body', 'not json'],
    ['unexpected shape', JSON.stringify({ message: 'boom' })],
  ])('answers "unknown" for a %s', async (_label, body) => {
    functions.invoke.mockResolvedValue({
      data: null,
      error: functionError(500, body),
    })
    expect(await codeOf(authRepo.redeemInvite(INPUT))).toBe('unknown')
    expect(auth.signInWithPassword).not.toHaveBeenCalled()
  })

  it('reports a network failure', async () => {
    functions.invoke.mockResolvedValue({
      data: null,
      error: new FunctionsFetchError(new TypeError('Failed to fetch')),
    })
    expect(await codeOf(authRepo.redeemInvite(INPUT))).toBe('network')
  })
})

describe('authRepo.onAuthChange', () => {
  it('passes the user, null for unexpected data, and stops listening', async () => {
    const unsubscribe = vi.fn()
    let notify: (event: string, session: unknown) => void = () => {}
    auth.onAuthStateChange.mockImplementation((callback) => {
      notify = callback
      return { data: { subscription: { unsubscribe } } }
    })
    const seen: unknown[] = []

    const stop = authRepo.onAuthChange((user) => seen.push(user))
    notify('SIGNED_IN', { user: USER })
    notify('SIGNED_IN', { user: { id: 'not-a-uuid', email: '' } })
    notify('SIGNED_OUT', null)
    stop()

    expect(seen).toEqual([USER, null, null])
    expect(unsubscribe).toHaveBeenCalledOnce()
  })
})

describe('authRepo.onAuthChange at start without a connection', () => {
  /** Starts listening and sends INITIAL_SESSION with no session. */
  async function startWithoutSession(): Promise<unknown[]> {
    let notify: (event: string, session: unknown) => void = () => {}
    auth.onAuthStateChange.mockImplementation((callback) => {
      notify = callback
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    })
    const seen: unknown[] = []
    authRepo.onAuthChange((user) => seen.push(user))
    notify('INITIAL_SESSION', null)
    await vi.waitFor(() => expect(seen).toHaveLength(1))
    return seen
  }

  beforeEach(() => {
    const saved = new Map([
      ['sb-test-auth-token', JSON.stringify({ user: USER, access_token: 'x' })],
    ])
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => saved.get(key) ?? null,
    })
    return () => vi.unstubAllGlobals()
  })

  it('keeps the saved user when the session could not be renewed for lack of connection', async () => {
    auth.getSession.mockResolvedValue({
      data: { session: null },
      error: { name: 'AuthRetryableFetchError', status: 0 },
    })
    expect(await startWithoutSession()).toEqual([USER])
  })

  it('reports nobody when there is no session at all', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
    expect(await startWithoutSession()).toEqual([null])
  })

  it('reports nobody when the server refused the session', async () => {
    auth.getSession.mockResolvedValue({
      data: { session: null },
      error: authError('refresh_token_not_found'),
    })
    expect(await startWithoutSession()).toEqual([null])
  })

  it('reports nobody when the saved session cannot be read', async () => {
    vi.stubGlobal('localStorage', { getItem: () => '{not json' })
    auth.getSession.mockResolvedValue({
      data: { session: null },
      error: { name: 'AuthRetryableFetchError', status: 0 },
    })
    expect(await startWithoutSession()).toEqual([null])
  })
})

describe('authRepo.signOut', () => {
  it('signs out on this device and deletes the local copy of this user', async () => {
    await authRepo.signOut()
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(removeLocal).toHaveBeenCalledWith(USER.id)
  })

  it('keeps the local copy when the sign-out fails', async () => {
    auth.signOut.mockResolvedValue({
      error: { name: 'AuthRetryableFetchError', status: 0 },
    })
    expect(await codeOf(authRepo.signOut())).toBe('network')
    expect(removeLocal).not.toHaveBeenCalled()
  })

  it('is done even if the local copy cannot be deleted now', async () => {
    removeLocal.mockRejectedValue(new Error('blocked'))
    await expect(authRepo.signOut()).resolves.toBeUndefined()
  })
})
