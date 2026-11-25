import { useEffect, useState } from 'react'
import type { ProductWithStock } from '../../lib/inventory/stockLedger'
import { reconcileStock } from '../../lib/ops/inventoryOps'
import { parseQty } from '../../lib/inventory/quantity'
import { unitLabel } from '../../lib/format/entities'
import { useTranslation } from '../../lib/i18n'
import { Dialog, DialogFooter } from '../ui/Dialog'
import { Input } from '../ui/Input'
import { Button } from '../ui/Button'
import { useToastStore } from '../../store/uiStores'
import { formatNumber } from '../../lib/format/numbers'

/**
 * Correct a product flagged with negative derived stock — see
 * src/lib/inventory/stockLedger.ts's negativeStockProducts and
 * src/lib/ops/inventoryOps.ts's reconcileStock. Shown from the Inventory
 * page only for a product that's actually gone negative; the counted
 * quantity the shop enters becomes a single reconciling movement.
 */
export function ReconcileStockDialog({
  open,
  product,
  onClose,
}: {
  open: boolean
  product: ProductWithStock | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [counted, setCounted] = useState('0')
  const showToast = useToastStore((s) => s.show)

  useEffect(() => {
    if (open) setCounted('0')
  }, [open, product?.id])

  const handleConfirm = () => {
    if (!product) return
    const qty = parseQty(counted)
    reconcileStock(product.id, qty)
    showToast({ tone: 'success', title: t('inventory.stockAddedToast', { name: product.name, qty: formatNumber(qty), unit: unitLabel(product.unit) }) })
    onClose()
  }

  return (
    <Dialog closeOnScrimClick={false} open={open && !!product} onClose={onClose} title={product ? t('inventory.reconcileDialogTitle', { product: product.name }) : ''} size="sm">
      {product && (
        <>
          <p className="text-sm text-text-secondary mb-4">
            {t('inventory.reconcileDialogMessage', { qty: product.qtyOnHand })}
          </p>
          <Input
            label={t('inventory.reconcileCountedLabel')}
            type="number"
            mono
            min="0"
            step="any"
            value={counted}
            onChange={(e) => setCounted(e.target.value)}
            hint={unitLabel(product.unit)}
            autoFocus
          />
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button variant="primary" onClick={handleConfirm}>
              {t('inventory.reconcileConfirm')}
            </Button>
          </DialogFooter>
        </>
      )}
    </Dialog>
  )
}
