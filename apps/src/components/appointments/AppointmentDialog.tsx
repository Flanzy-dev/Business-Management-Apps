import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppointmentStore } from '../../store/appointmentStore'
import { useCustomerStore } from '../../store/customerStore'
import { useCompanyStore } from '../../store/companyStore'
import { useVehicleStore } from '../../store/vehicleStore'
import { useConfirmStore, useToastStore } from '../../store/uiStores'
import { initialAppointmentDraft, validateAppointmentDraft, appointmentDraftToData, type AppointmentDraft } from '../../lib/customers/appointmentForm'
import { useTranslation } from '../../lib/i18n'
import { Dialog, DialogFooter } from '../ui/Dialog'
import { Button } from '../ui/Button'
import { Input, Textarea } from '../ui/Input'
import { OwnerTypeRadios } from '../owners/OwnerTypeRadios'
import { OwnerVehicleFields } from './OwnerVehicleFields'
import { vehiclesOf } from '../../lib/vehicles/vehicleOwner'
import { Checkbox } from '../ui/Checkbox'
import { useDraftBaseline } from '../../hooks/useDraftBaseline'
import { useRequiredFields } from '../../hooks/useRequiredFields'

/**
 * Creates a scheduled appointment or a walk-in queue entry — replaces the
 * "coming soon" placeholder that used to sit behind every create button on
 * the Appointments page. Owner/vehicle picker mirrors the fallback picker in
 * components/workOrders/NewWorkOrderDialog.tsx; no inline add-customer /
 * add-vehicle detours here (rare mid-booking) — an owner with no vehicle on
 * file just points at the Vehicles page.
 */
export function AppointmentDialog({
  open,
  walkIn: walkInDefault,
  onClose,
}: {
  open: boolean
  walkIn: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const addAppointment = useAppointmentStore((s) => s.addAppointment)
  const customers = useCustomerStore((s) => s.customers)
  const companies = useCompanyStore((s) => s.companies)
  const vehicles = useVehicleStore((s) => s.vehicles)
  const showToast = useToastStore((s) => s.show)
  const requestConfirm = useConfirmStore((s) => s.request)
  const navigate = useNavigate()

  const [draft, setDraft] = useState<AppointmentDraft>(() => initialAppointmentDraft(walkInDefault))
  const patch = (fields: Partial<AppointmentDraft>) => setDraft((d) => ({ ...d, ...fields }))

  // Reset every time the dialog (re)opens — including flipping the walk-in
  // default to match which button was pressed.
  const { markClean, isDirty } = useDraftBaseline<AppointmentDraft>()
  const { errors, flag, clear, reset } = useRequiredFields<'owner' | 'vehicle' | 'date'>()
  useEffect(() => {
    if (!open) return
    const seed = initialAppointmentDraft(walkInDefault)
    setDraft(seed)
    markClean(seed)
    reset()
  }, [open, walkInDefault, markClean, reset])

  const ownerVehicles = useMemo(
    () =>
      vehiclesOf(vehicles, { type: draft.ownerType, id: draft.ownerId }),
    [vehicles, draft.ownerType, draft.ownerId],
  )

  // Off to the Vehicles page's add form, under the owner already picked. It
  // used to be a plain link that dropped the booking without a word.
  const handleAddVehicle = () => {
    const go = () => {
      onClose()
      const params = new URLSearchParams({ new: '1', ownerType: draft.ownerType, ownerId: draft.ownerId })
      navigate(`/vehicles?${params.toString()}`)
    }
    if (!isDirty(draft)) return go()
    requestConfirm(
      {
        title: t('common.discardChangesTitle'),
        message: t('common.discardChangesMessage'),
        confirmLabel: t('common.discardChangesConfirm'),
      },
      go,
    )
  }

  const handleCreate = (e: FormEvent) => {
    e.preventDefault()
    const result = validateAppointmentDraft(draft)
    if (!result.ok) {
      if (result.error === 'invalidDate') flag({ date: t('appointments.invalidDateError') })
      else if (!draft.ownerId) flag({ owner: t('common.requiredField') })
      else flag({ vehicle: t('appointments.vehicleRequired') })
      return
    }
    addAppointment(appointmentDraftToData(draft, result.scheduledAt))
    showToast({
      tone: 'success',
      title: draft.isWalkIn ? t('appointments.walkInAddedToast') : t('appointments.createdToast'),
    })
    onClose()
  }

  return (
    <Dialog closeOnScrimClick={false}
      dirty={isDirty(draft)}
      open={open}
      onClose={onClose}
      title={draft.isWalkIn ? t('appointments.dialogTitleWalkIn') : t('appointments.dialogTitleScheduled')}
    >
      {/* A form so Enter books it, like every other create dialog. */}
      <form onSubmit={handleCreate}>
      <div className="space-y-4">
        <Checkbox checked={draft.isWalkIn} onChange={(checked) => patch({ isWalkIn: checked })}>
          {t('appointments.walkInToggle')}
        </Checkbox>

        <OwnerTypeRadios
          value={draft.ownerType}
          onChange={(next) => patch({ ownerType: next, ownerId: '', vehicleId: '' })}
          label={t('appointments.ownerTypeLabel')}
          individualLabel={t('appointments.ownerIndividual')}
          companyLabel={t('appointments.ownerCompany')}
        />

        <OwnerVehicleFields
          ownerType={draft.ownerType}
          ownerId={draft.ownerId}
          onOwnerIdChange={(id) => { patch({ ownerId: id, vehicleId: '' }); clear('owner'); clear('vehicle') }}
          customers={customers}
          companies={companies}
          ownerVehicles={ownerVehicles}
          vehicleId={draft.vehicleId}
          onVehicleIdChange={(id) => { patch({ vehicleId: id }); clear('vehicle') }}
          ownerError={errors.owner}
          vehicleError={errors.vehicle}
          onAddVehicle={handleAddVehicle}
        />

        {!draft.isWalkIn && (
          <div className="grid grid-cols-2 gap-3">
            <Input label={t('appointments.dateField')} type="date" value={draft.date} error={errors.date} aria-required="true" onChange={(e) => { patch({ date: e.target.value }); clear('date') }} />
            <Input label={t('appointments.timeField')} type="time" value={draft.time} onChange={(e) => patch({ time: e.target.value })} />
          </div>
        )}

        <Input
          label={t('appointments.durationField')}
          type="number"
          min="5"
          mono
          value={draft.duration}
          onChange={(e) => patch({ duration: e.target.value })}
        />

        <Input
          label={t('appointments.serviceTypeField')}
          value={draft.serviceType}
          onChange={(e) => patch({ serviceType: e.target.value })}
          placeholder={t('appointments.serviceTypePlaceholder')}
        />

        <Textarea
          label={t('appointments.notesField')}
          value={draft.notes}
          onChange={(e) => patch({ notes: e.target.value })}
          rows={2}
        />
      </div>

      <DialogFooter>
        <Button variant="ghost" type="button" onClick={onClose}>{t('common.cancel')}</Button>
        <Button variant="primary" type="submit">
          {draft.isWalkIn ? t('appointments.addToQueueButton') : t('appointments.createButton')}
        </Button>
      </DialogFooter>
      </form>
    </Dialog>
  )
}
