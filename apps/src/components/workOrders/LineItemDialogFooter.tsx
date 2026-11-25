import { useTranslation } from '../../lib/i18n'
import { DialogFooter } from '../ui/Dialog'
import { Button } from '../ui/Button'

export function LineItemDialogFooter({
  mode,
  onRemove,
  onClose,
}: {
  mode: 'custom' | 'edit'
  onRemove?: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()

  return (
    <DialogFooter>
      {mode === 'edit' && onRemove && (
        <Button variant="danger" type="button" onClick={onRemove} className="mr-auto">
          {t('workOrders.removeAction')}
        </Button>
      )}
      <Button variant="ghost" type="button" onClick={onClose}>
        {t('common.cancel')}
      </Button>
      {/* Submits the dialog's form, so Enter in any field saves too. */}
      <Button variant="primary" type="submit">
        {mode === 'custom' ? t('common.add') : t('common.save')}
      </Button>
    </DialogFooter>
  )
}
