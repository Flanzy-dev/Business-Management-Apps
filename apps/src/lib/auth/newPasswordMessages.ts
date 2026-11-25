// The messages Settings' two new-password forms (AdminPasswordSection,
// WorkerAccountSection) show under each CredentialFields box. password.ts
// stays translation-free on purpose; this is the one place its codes become
// words for those forms.
import { MIN_PASSWORD_LENGTH, newPasswordFieldErrors, type NewPasswordField, type NewPasswordInput } from './password'

const KEYS = {
  usernameRequired: 'auth.lockScreen.usernameRequired',
  tooShort: 'auth.lockScreen.tooShort',
  mismatch: 'auth.lockScreen.mismatch',
} as const

/** One message per failing field (empty when the input is fine), each under
 *  the box the user should fix: a mismatch under Confirm, not under Username. */
export function newPasswordMessages(
  input: NewPasswordInput,
  t: (key: string, vars?: Record<string, string | number>) => string
): Partial<Record<NewPasswordField, string>> {
  const codes = newPasswordFieldErrors(input)
  const messages: Partial<Record<NewPasswordField, string>> = {}
  for (const field of Object.keys(codes) as NewPasswordField[]) {
    const code = codes[field]!
    messages[field] = code === 'tooShort' ? t(KEYS.tooShort, { count: MIN_PASSWORD_LENGTH }) : t(KEYS[code])
  }
  return messages
}
