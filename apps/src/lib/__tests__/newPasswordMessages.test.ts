// Settings' new-password forms put each message under its own field (src/lib/auth/newPasswordMessages.ts).
import { describe, it, expect } from 'vitest'
import { newPasswordMessages } from '../auth/newPasswordMessages'
import { MIN_PASSWORD_LENGTH } from '../auth/password'

const t = (key: string, vars?: Record<string, string | number>) => (vars ? `${key}:${JSON.stringify(vars)}` : key)

describe('newPasswordMessages', () => {
  it('is empty for a valid input', () => {
    const good = 'x'.repeat(MIN_PASSWORD_LENGTH)
    expect(newPasswordMessages({ username: 'owner', password: good, confirmPassword: good }, t)).toEqual({})
  })

  it('puts each failure under the field to fix', () => {
    expect(newPasswordMessages({ username: ' ', password: 'a', confirmPassword: 'b' }, t)).toEqual({
      username: 'auth.lockScreen.usernameRequired',
      password: `auth.lockScreen.tooShort:${JSON.stringify({ count: MIN_PASSWORD_LENGTH })}`,
      confirmPassword: 'auth.lockScreen.mismatch',
    })
  })
})
