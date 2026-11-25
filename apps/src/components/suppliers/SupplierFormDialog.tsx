import { useEffect } from 'react'
import type { SupplierDraft } from '../../lib/inventory/supplierForm'
import { useTranslation } from '../../lib/i18n'
import { Dialog, DialogActions } from '../ui/Dialog'
import { Input, Textarea } from '../ui/Input'
import { useRequiredFields } from '../../hooks/useRequiredFields'

export function SupplierFormDialog({
  open,
  editing,
  draft,
  onChange,
  onClose,
  onSave,
  dirty = false,
}: {
  open: boolean
  editing: boolean
  draft: SupplierDraft
  onChange: (fields: Partial<SupplierDraft>) => void
  onClose: () => void
  onSave: () => void
  /** Unsaved edits: Esc/✕ ask before discarding (Dialog's `dirty`). */
  dirty?: boolean
}) {
  const { t } = useTranslation()
  const { errors, validate, clear, reset } = useRequiredFields<'name'>()
  useEffect(() => {
    if (open) reset()
  }, [open, reset])

  // A blank name is marked on the field and focused, not reported by toast.
  const handleSave = () => {
    if (!validate({ name: draft.name })) return
    onSave()
  }

  return (
    <Dialog closeOnScrimClick={false} dirty={dirty} open={open} onClose={onClose} title={editing ? t('suppliers.editTitle') : t('suppliers.addTitle')}>
      <div className="space-y-4">
        <Input
          label={t('suppliers.nameLabel')}
          value={draft.name}
          onChange={e => { onChange({ name: e.target.value }); clear('name') }}
          error={errors.name}
          aria-required="true"
        />
        <Input label={t('suppliers.phoneLabel')} type="tel" value={draft.phone} onChange={e => onChange({ phone: e.target.value })} />
        <Input label={t('suppliers.emailLabel')} type="email" value={draft.email} onChange={e => onChange({ email: e.target.value })} />
        <Input label={t('suppliers.addressLabel')} value={draft.address} onChange={e => onChange({ address: e.target.value })} />
        <Textarea label={t('suppliers.notesLabel')} value={draft.notes} onChange={e => onChange({ notes: e.target.value })} rows={2} />
      </div>
      <DialogActions onCancel={onClose} onConfirm={handleSave} confirmLabel={editing ? t('suppliers.saveChanges') : t('suppliers.addSupplier')} />
    </Dialog>
  )
}
