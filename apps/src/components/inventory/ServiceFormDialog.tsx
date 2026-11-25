import { useEffect, useState } from 'react'
import { useServiceCatalogStore, type ServiceCatalogItem } from '../../store/serviceCatalogStore'
import { useServiceItemTypeStore } from '../../store/serviceItemTypeStore'
import { serviceItemTypeLabel, serviceCatalogLabel, isBuiltinServiceCatalogItem, type IntervalAxis } from '../../lib/format/entities'
import {
  initialCatalogDraft,
  catalogDraftToData,
  axisOnTagChange,
  NO_SCHEDULE_TAG,
  type ServiceCatalogDraft,
} from '../../lib/schedule/serviceCatalog'
import { useTranslation } from '../../lib/i18n'
import { Dialog, DialogActions } from '../ui/Dialog'
import { Badge } from '../ui/Badge'
import { Input, Select, Textarea } from '../ui/Input'
import { MoneyInput } from '../ui/MoneyInput'
import { useRequiredFields } from '../../hooks/useRequiredFields'
import { RadioGroup } from '../ui/Checkbox'
import { useDraftBaseline } from '../../hooks/useDraftBaseline'
import { useToastStore } from '../../store/uiStores'

const INTERVAL_AXIS_I18N_KEYS: Record<IntervalAxis, string> = {
  none: 'common.intervalAxisNone',
  km: 'common.intervalAxisKm',
  months: 'common.intervalAxisMonths',
  both: 'common.intervalAxisBoth',
}

/**
 * Add/Edit Service dialog — the shop's labor price list entry form. Draft
 * state and its conversions live in src/lib/schedule/serviceCatalog.ts, same shape as
 * ProductFormDialog + productForm.ts in the same directory.
 */
export function ServiceFormDialog({
  open,
  editing,
  onClose,
}: {
  open: boolean
  /** The service being edited, or null for a brand-new one. */
  editing: ServiceCatalogItem | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const addService = useServiceCatalogStore((s) => s.addService)
  const updateService = useServiceCatalogStore((s) => s.updateService)
  const serviceItemTypes = useServiceItemTypeStore((s) => s.serviceItemTypes)

  const [draft, setDraft] = useState<ServiceCatalogDraft>(() => initialCatalogDraft(editing))
  const { markClean, isDirty } = useDraftBaseline<ServiceCatalogDraft>()

  // Seed the form when the dialog opens — from the row being edited, or blank
  // for a new service.
  useEffect(() => {
    if (!open) return
    const seed = initialCatalogDraft(editing)
    setDraft(seed)
    markClean(seed)
    reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- editing?.id identifies which row to reseed from
  }, [open, editing?.id])

  const { errors, validate, clear, reset } = useRequiredFields<'name'>()
  const showToast = useToastStore((s) => s.show)
  const set = <K extends keyof ServiceCatalogDraft>(key: K, value: ServiceCatalogDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    if (key === 'name') clear('name')
  }

  const handleSave = () => {
    if (!validate({ name: draft.name })) return

    const data = catalogDraftToData(draft)
    if (editing) updateService(editing.id, data)
    else addService(data)
    showToast({ tone: 'success', title: t(editing ? 'common.updatedToast' : 'common.addedToast', { name: serviceCatalogLabel(data.name) }) })
    onClose()
  }

  return (
    <Dialog closeOnScrimClick={false} dirty={isDirty(draft)} open={open} onClose={onClose} title={editing ? t('inventory.editServiceTitle') : t('inventory.addServiceTitle')} size="lg">
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          {editing && isBuiltinServiceCatalogItem(editing.name) ? (
            // Built-in name is locked, same reason TaxonomyList locks a
            // built-in category/item-type: the stored name is the
            // translation key (entities.ts's BUILTIN_SERVICE_I18N_KEYS) and
            // the join serviceUsageCounts/CheckoutServiceCards rely on —
            // typing over it would silently detach both. Everything else
            // (price above all, since that's what the shop must fill in)
            // stays editable below.
            <div className="flex items-center gap-2 h-[34px]">
              <span className="text-sm text-fg-1">{t('inventory.serviceNameLabel')}: {serviceCatalogLabel(editing.name)}</span>
              <Badge>{t('settings.builtinBadge')}</Badge>
            </div>
          ) : (
            <Input
              label={t('inventory.serviceNameLabel')}
              value={draft.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder={t('inventory.serviceNamePlaceholder')}
              aria-required="true"
              error={errors.name}
            />
          )}
        </div>
        <MoneyInput
          label={t('inventory.servicePriceLabel')}
          value={draft.price}
          onValueChange={(digits) => set('price', digits)}
          placeholder="0"
        />
        <div>
          <Select
            label={t('inventory.serviceScheduleTagLabel')}
            value={draft.serviceItemTypeId}
            hint={t('inventory.serviceScheduleTagHint')}
            onChange={(e) => {
              const serviceItemTypeId = e.target.value
              setDraft((d) => ({ ...d, serviceItemTypeId, intervalAxis: axisOnTagChange(serviceItemTypeId, d.intervalAxis) }))
            }}
          >
            <option value={NO_SCHEDULE_TAG}>{t('inventory.serviceScheduleTagNone')}</option>
            {serviceItemTypes.map((it) => (
              <option key={it.id} value={it.id}>
                {serviceItemTypeLabel(it.name)}
              </option>
            ))}
          </Select>
        </div>
        <div className="col-span-2">
          <RadioGroup
            className="mb-3"
            legend={t('inventory.serviceIntervalAxisLabel')}
            value={draft.intervalAxis}
            onChange={(axis) => set('intervalAxis', axis)}
            options={(['none', 'km', 'months', 'both'] as const).map((axis) => ({ value: axis, label: t(INTERVAL_AXIS_I18N_KEYS[axis]) }))}
          />
          {draft.intervalAxis !== 'none' && (
            <div className="grid grid-cols-2 gap-4">
              {(draft.intervalAxis === 'km' || draft.intervalAxis === 'both') && (
                <Input
                  label={t('inventory.serviceIntervalKmLabel')}
                  type="number"
                  min="0"
                  mono
                  value={draft.intervalKm}
                  onChange={(e) => set('intervalKm', e.target.value)}
                  placeholder="0"
                />
              )}
              {(draft.intervalAxis === 'months' || draft.intervalAxis === 'both') && (
                <Input
                  label={t('inventory.serviceIntervalMonthsLabel')}
                  type="number"
                  min="0"
                  mono
                  value={draft.intervalMonths}
                  onChange={(e) => set('intervalMonths', e.target.value)}
                  placeholder="0"
                />
              )}
            </div>
          )}
          <p className="mt-1 text-2xs text-fg-3">
            {draft.intervalAxis === 'both' ? t('inventory.serviceIntervalBothHint') : t('inventory.serviceIntervalHint')}
          </p>
        </div>
        <div className="col-span-2">
          <Textarea label={t('inventory.notesLabel')} value={draft.notes} onChange={(e) => set('notes', e.target.value)} rows={2} />
        </div>
      </div>
      <DialogActions onCancel={onClose} onConfirm={handleSave} confirmLabel={editing ? t('inventory.saveChanges') : t('inventory.addService')} />
    </Dialog>
  )
}
