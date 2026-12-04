import { beforeEach, describe, expect, it, vi } from 'vitest'
import { authRepo } from './authRepo.ts'
import { DataError } from './errors.ts'

const USER = {
  id: '6f1b2c4e-0c1a-4f7e-9a51-2b0c8f3d9e10',
  email: 'prova1@example.com',
}

const auth = {
  getSession: vi.fn(),
  signInWithPassword: vi.fn(),
  updateUser: vi.fn(),
}

vi.mock('./supabaseClient.ts', () => ({
  getSupabase: () => ({ auth }),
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

  it('reports a network failure during the check', async () => {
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
