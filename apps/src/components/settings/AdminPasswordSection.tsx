import { useRef, useState, type FormEvent } from 'react'
import { KeyRound } from 'lucide-react'
import { useSecurityStore } from '../../store/securityStore'
import { useToastStore } from '../../store/uiStores'
import { requireAdminPassword } from '../../lib/auth/requireAdminPassword'
import { hashPassword, MIN_PASSWORD_LENGTH, NEW_PASSWORD_FIELD_ORDER, type NewPasswordField } from '../../lib/auth/password'
import { newPasswordMessages } from '../../lib/auth/newPasswordMessages'
import { getDeviceId } from '../../lib/app/environment'
import { useTranslation } from '../../lib/i18n'
import { Button } from '../ui/Button'
import { CredentialFields, type CredentialFieldsHandle } from '../auth/CredentialFields'

/**
 * The admin-password half of SecurityCard: status line + Set/Change button,
 * or the create-new-password form. Split out on its own since the form's
 * five fields of local state and its validate-then-save handler were most of
 * SecurityCard's complexity — the LAN token half is a separate, unrelated
 * concern that never needs any of this state.
 */
export function AdminPasswordSection() {
  const { t } = useTranslation()
  const { security, setAdminPasswordHash, setAdminUsername, setAdminDeviceId } = useSecurityStore()
  const showToast = useToastStore((s) => s.show)

  const [showPasswordForm, setShowPasswordForm] = useState(false)
  const [usernameInput, setUsernameInput] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<NewPasswordField, string>>>({})
  const [saving, setSaving] = useState(false)
  const fieldsRef = useRef<CredentialFieldsHandle>(null)

  const handleOpenPasswordForm = async () => {
    // Changing an existing password re-asks it first; setting the very
    // first one (nothing to verify against yet) skips straight to the form
    // — same "nothing to verify" carve-out as requireAdminPassword itself.
    if (security.adminPasswordHash) {
      if (!(await requireAdminPassword(t('auth.reauth.reasonChangePassword')))) return
    }
    setUsernameInput(security.adminUsername ?? '')
    setNewPassword('')
    setConfirmNewPassword('')
    setFieldErrors({})
    setShowPasswordForm(true)
  }

  const handleSavePassword = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return
    // Each message under the field it is about, not all of them under Confirm.
    const messages = newPasswordMessages({ username: usernameInput, password: newPassword, confirmPassword: confirmNewPassword }, t)
    setFieldErrors(messages)
    const firstBad = NEW_PASSWORD_FIELD_ORDER.find((field) => messages[field])
    if (firstBad) {
      fieldsRef.current?.focus(firstBad)
      return
    }
    setSaving(true)
    setAdminPasswordHash(await hashPassword(newPassword))
    setAdminUsername(usernameInput.trim())
    // Claimed only if unbound (e.g. this is the first password this shop has
    // ever had, or an existing shop upgrading from before adminDeviceId
    // existed) — never unconditionally, so a routine password change from
    // the already-bound device can't re-point anything. See
    // src/store/securityStore.ts's adminDeviceId doc comment.
    if (!security.adminDeviceId) setAdminDeviceId(getDeviceId())
    setSaving(false)
    setShowPasswordForm(false)
    showToast({ tone: 'success', title: t('auth.security.passwordChangedToast') })
  }

  return (
    <div>
      <p className="block text-2xs uppercase font-semibold tracking-wide text-fg-3 mb-1.5">
        {t('auth.security.adminPasswordLabel')}
      </p>
      {!showPasswordForm ? (
        <div className="flex items-center gap-3">
          <span className="text-sm text-text-secondary">
            {security.adminPasswordHash
              ? security.adminUsername
                ? t('auth.security.passwordSetStatusWithUsername', { username: security.adminUsername })
                : t('auth.security.passwordSetStatus')
              : t('auth.security.passwordNotSetStatus')}
          </span>
          <Button variant="secondary" size="sm" icon={KeyRound} onClick={handleOpenPasswordForm}>
            {security.adminPasswordHash ? t('auth.security.changePasswordButton') : t('auth.security.setPasswordButton')}
          </Button>
        </div>
      ) : (
        // A form so Enter saves.
        <form onSubmit={handleSavePassword} className="max-w-sm space-y-3">
          <CredentialFields
            ref={fieldsRef}
            username={usernameInput}
            onUsernameChange={setUsernameInput}
            password={newPassword}
            onPasswordChange={setNewPassword}
            confirmPassword={confirmNewPassword}
            onConfirmPasswordChange={setConfirmNewPassword}
            autoFocusUsername
            revealToggle
            passwordHint={t('auth.lockScreen.passwordHint', { count: MIN_PASSWORD_LENGTH })}
            errors={fieldErrors}
          />
          <div className="flex gap-2">
            <Button type="submit" variant="primary" size="sm" loading={saving}>
              {t('settings.saveButton')}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setShowPasswordForm(false)}>
              {t('common.cancel')}
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
