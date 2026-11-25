import { useEffect, useRef } from 'react'
import type { ServiceItemType } from '../../store/serviceItemTypeStore'
import type { ScheduleRule } from '../../store/scheduleRuleStore'
import { validateScheduleDraft, previewScheduleDraft, type ScheduleRuleDraft, type SchedulePrefill } from '../../lib/schedule/scheduleRuleForm'
import { formatDueLine } from '../../lib/schedule/scheduleEngine'
import { serviceItemTypeLabel } from '../../lib/format/entities'
import { useTranslation } from '../../lib/i18n'
import { Select } from '../ui/Input'
import { Button } from '../ui/Button'
import { ScheduleAxisFields } from './ScheduleAxisFields'
import { ScheduleSourceRadios } from './ScheduleSourceRadios'

/** The item-type picker plus, once one's selected, its axis/interval/source
 *  fields — the add/edit half of the schedule editor. Selecting an item type
 *  with an existing rule loads it for editing; the prefill decision itself
 *  lives in scheduleRuleForm.ts's scheduleDraftFor (see ScheduleRulesEditor). */
export function ScheduleRuleForm({
  serviceItemTypes,
  liveRules,
  selectedItemTypeId,
  onSelectItemType,
  draft,
  set,
  prefilledFrom,
  currentMileage,
  showMissing,
  onSave,
  bordered,
}: {
  serviceItemTypes: ServiceItemType[]
  liveRules: ScheduleRule[]
  selectedItemTypeId: string
  onSelectItemType: (id: string) => void
  draft: ScheduleRuleDraft
  set: <K extends keyof ScheduleRuleDraft>(key: K, value: ScheduleRuleDraft[K]) => void
  prefilledFrom: SchedulePrefill | null
  currentMileage: number | null
  /** Save has been pressed with blanks left: mark them too, not only wrong values. */
  showMissing: boolean
  onSave: () => void
  bordered: boolean
}) {
  const { t } = useTranslation()
  const formRef = useRef<HTMLDivElement>(null)
  // The form sits under the rule list; picking a rule to edit from the top of a
  // long list would otherwise open it below the fold, out of sight.
  useEffect(() => {
    if (selectedItemTypeId) formRef.current?.scrollIntoView({ block: 'nearest' })
  }, [selectedItemTypeId])
  const errors = validateScheduleDraft(draft, { requireFilled: showMissing }).errors
  const preview = previewScheduleDraft(draft)
  const previewWhen = preview ? formatDueLine({ ...preview, itemTypeIds: [] }, () => '').when : ''

  return (
    <div ref={formRef} className={bordered ? 'border-t border-border-subtle pt-4' : ''}>
      <Select label={t('vehicles.itemTypeLabel')} value={selectedItemTypeId} onChange={(e) => onSelectItemType(e.target.value)}>
        <option value="">{t('vehicles.selectItemType')}</option>
        {serviceItemTypes.map((itemType) => (
          <option key={itemType.id} value={itemType.id}>
            {serviceItemTypeLabel(itemType.name)}
            {liveRules.some((r) => r.itemTypeId === itemType.id) ? t('vehicles.editExistingSuffix') : ''}
          </option>
        ))}
      </Select>

      {selectedItemTypeId && (
        <div className="mt-3">
          <ScheduleAxisFields draft={draft} set={set} errors={errors} prefilledFrom={prefilledFrom} currentMileage={currentMileage} />
          {previewWhen && (
            <p className="mt-3 text-sm text-text-primary tabular-nums" aria-live="polite">
              {t('vehicles.schedulePreview', { when: previewWhen })}
            </p>
          )}
          <div className="mt-4">
            <ScheduleSourceRadios source={draft.source} onChange={(source) => set('source', source)} />
          </div>
          <div className="mt-4 flex justify-end">
            {/* Saves immediately, independent of the vehicle form's own
             *  Save/Cancel — same behavior the standalone dialog had. */}
            {/* Enabled while incomplete: pressing it marks what's missing (DESIGN_SYSTEM §7). */}
            <Button
              variant="secondary"
              type="button"
              onClick={() => {
                onSave()
                // After React commits the marks: focus the first one, like useRequiredFields.
                requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
              }}
            >
              {t('common.save')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
