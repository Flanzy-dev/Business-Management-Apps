import { useRef, useState, type FormEvent } from 'react'
import { HardHat } from 'lucide-react'
import { useSecurityStore } from '../../store/securityStore'
import { useToastStore, useConfirmStore } from '../../store/uiStores'
import { requireAdminPassword } from '../../lib/auth/requireAdminPassword'
import { hashPassword, NEW_PASSWORD_FIELD_ORDER, type NewPasswordField } from '../../lib/auth/password'
import { newPasswordMessages } from '../../lib/auth/newPasswordMessages'
import { usernameTakenBy } from '../../lib/auth/username'
import { useTranslation } from '../../lib/i18n'
import { Button } from '../ui/Button'
import { CredentialFields, type CredentialFieldsHandle } from '../auth/CredentialFields'

/**
 * The worker-account half of SecurityCard, mirroring AdminPasswordSection's
 * shape: a status line with a Set/Change button, or the create form.
 *
 * What this account is NOT: a login the shop floor has to pass every
 * morning. Worker mode is still one tap with no password (authStore's
 * enterWorkerMode), deliberately — a technician blocked by a forgotten
 * password can't take a work order. This credential exists for the case one
 * tap cannot cover: proving to ANOTHER device that you belong to this shop,
 * at server/syncServer.ts's POST /api/login, so a new tablet can be paired
 * by someone who was never given the admin password.
 *
 * Optional throughout. A shop that never makes one simply pairs its devices
 * with the admin account instead, and server/shopAccounts.ts skips the
 * worker entry entirely when either half is unset.
 */
export function WorkerAccountSection() {
  const { t } = useTranslation()
  const { security, setWorkerAccount } = useSecurityStore()
  const showToast = useToastStore((s) => s.show)
  const requestConfirm = useConfirmStore((s) => s.request)

  const [showForm, setShowForm] = useState(false)
  const [usernameInput, setUsernameInput] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<NewPasswordField, string>>>({})
  const [saving, setSaving] = useState(false)
  const fieldsRef = useRef<CredentialFieldsHandle>(null)

  const isSet = !!security.workerPasswordHash

  const handleOpenForm = async () => {
    // Always re-auths, unlike AdminPasswordSection's first-password
    // carve-out: creating a worker account is never the first credential a
    // shop sets (there is an admin account by then, or requireAdminPassword
    // waves it through anyway), so there is no bootstrap case to special-case.
    if (!(await requireAdminPassword(t('auth.reauth.reasonChangeWorkerAccount')))) return
    setUsernameInput(security.workerUsername ?? '')
    setNewPassword('')
    setConfirmNewPassword('')
    setFieldErrors({})
    setShowForm(true)
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return
    // Each message under the field it is about, not all of them under Confirm.
    const messages = newPasswordMessages({ username: usernameInput, password: newPassword, confirmPassword: confirmNewPassword }, t)
    // Guarded because both accounts are matched by name at sign-in
    // (authStore's signIn, and the server's own /api/login): two accounts
    // sharing a username would make the worker one permanently unreachable,
    // since admin is tried first.
    if (!messages.username && usernameTakenBy(usernameInput, security.adminUsername)) {
      messages.username = t('auth.security.workerNameTakenError')
    }
    setFieldErrors(messages)
    const firstBad = NEW_PASSWORD_FIELD_ORDER.find((field) => messages[field])
    if (firstBad) {
      fieldsRef.current?.focus(firstBad)
      return
    }
    setSaving(true)
    setWorkerAccount(usernameInput.trim(), await hashPassword(newPassword))
    setSaving(false)
    setShowForm(false)
    showToast({ tone: 'success', title: t('auth.security.workerAccountSavedToast') })
  }

  const handleRemove = () => {
    requestConfirm(
      {
        title: t('auth.security.removeWorkerConfirmTitle'),
        message: t('auth.security.removeWorkerConfirmMessage'),
        confirmLabel: t('auth.security.removeWorkerAccountButton'),
        tone: 'danger',
      },
      async () => {
        if (!(await requireAdminPassword(t('auth.reauth.reasonChangeWorkerAccount')))) return
        setWorkerAccount(null, null)
        showToast({ tone: 'success', title: t('auth.security.workerAccountRemovedToast') })
      }
    )
  }

  return (
    <div>
      <p className="block text-2xs uppercase font-semibold tracking-wide text-fg-3 mb-1.5">
        {t('auth.security.workerAccountLabel')}
      </p>
      {!showForm ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-text-secondary">
              {isSet
                ? t('auth.security.workerAccountSetStatus', { username: security.workerUsername ?? '' })
                : t('auth.security.workerAccountNotSetStatus')}
            </span>
            <Button variant="secondary" size="sm" icon={HardHat} onClick={handleOpenForm}>
              {isSet ? t('auth.security.changeWorkerAccountButton') : t('auth.security.setWorkerAccountButton')}
            </Button>
            {isSet && (
              <Button variant="ghost" size="sm" onClick={handleRemove}>
                {t('auth.security.removeWorkerAccountButton')}
              </Button>
            )}
          </div>
          <p className="mt-1 text-xs text-fg-3">{t('auth.security.workerAccountHint')}</p>
        </>
      ) : (
        // A form so Enter saves.
        <form onSubmit={handleSave} className="max-w-sm space-y-3">
          <CredentialFields
            ref={fieldsRef}
            username={usernameInput}
            onUsernameChange={setUsernameInput}
            password={newPassword}
            onPasswordChange={setNewPassword}
            confirmPassword={confirmNewPassword}
            onConfirmPasswordChange={setConfirmNewPassword}
            autoFocusUsername
            // No revealToggle, no passwordHint: this form's original shape,
            // unlike the login screen's two forms.
            errors={fieldErrors}
          />
          <div className="flex gap-2">
            <Button type="submit" variant="primary" size="sm" loading={saving}>
              {t('settings.saveButton')}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setShowForm(false)}>
              {t('common.cancel')}
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
