// Renders the add/edit-vehicle form and nothing else: which owner, what counts
// as valid, and how the fields become a Vehicle all live in
// src/lib/vehicles/vehicleForm.ts, where they're testable (this component body isn't —
// see that module's header).
import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Vehicle, useVehicleStore } from '../../store/vehicleStore'
import { useServiceItemTypeStore } from '../../store/serviceItemTypeStore'
import { useServiceCatalogStore } from '../../store/serviceCatalogStore'
import { formatVIN, formatLicensePlate, validateVIN, validateLicensePlate } from '../../lib/format/validators'
import {
  initialVehicleDraft,
  ownerHasVehicle,
  scheduleChoiceFromForm,
  scheduleSetupCandidates,
  initialScheduleSelection,
  toggleScheduleSelection,
  validateVehicleDraft,
  vehicleDraftToData,
  type ScheduleChoice,
  type ScheduleMode,
  type VehicleDraft,
} from '../../lib/vehicles/vehicleForm'
import { decodeVin } from '../../lib/vehicles/vinDecode'
import { ownerName, vinDecodeSummary } from '../../lib/format/entities'
import { useTranslation } from '../../lib/i18n'
import { Dialog, DialogFooter } from '../ui/Dialog'
import { Input, Select, Textarea } from '../ui/Input'
import { Button } from '../ui/Button'
import { ScheduleRulesEditor } from './ScheduleRulesEditor'
import { NewVehicleScheduleFields } from './NewVehicleScheduleFields'
import { useRequiredFields } from '../../hooks/useRequiredFields'
import { RadioGroup } from '../ui/Checkbox'
import { sameDraft } from '../../lib/app/formDraft'

export function VehicleModal({
  vehicle,
  customers,
  companies,
  initialOwnerType,
  initialCustomerId,
  initialCompanyId,
  initialPlate,
  ownerLocked = false,
  onSave,
  onClose,
  onOpenExisting,
}: {
  vehicle: Vehicle | null
  customers: { id: string; name: string }[]
  companies: { id: string; companyName: string }[]
  initialOwnerType?: 'customer' | 'company'
  initialCustomerId?: string
  initialCompanyId?: string
  /** Prefill for a new vehicle's plate — e.g. what was typed into the New
   *  Order dialog's Quick Find before it came up empty. */
  initialPlate?: string
  /** The caller already chose the owner (the New Order dialog); don't ask again. */
  ownerLocked?: boolean
  onSave: (data: Omit<Vehicle, 'id' | 'createdAt'>, schedule: ScheduleChoice) => void
  onClose: () => void
  /** The plate typed already belongs to this vehicle — open it instead. */
  onOpenExisting?: (vehicle: Vehicle) => void
}) {
  const { t } = useTranslation()
  const vehicles = useVehicleStore(s => s.vehicles)
  const serviceItemTypes = useServiceItemTypeStore(s => s.serviceItemTypes)
  const services = useServiceCatalogStore(s => s.services)

  const [draft, setDraft] = useState<VehicleDraft>(() => {
    const initial = initialVehicleDraft(vehicle, {
      ownerType: initialOwnerType,
      customerId: initialCustomerId,
      companyId: initialCompanyId,
    })
    return !vehicle && initialPlate ? { ...initial, licensePlate: formatLicensePlate(initialPlate) } : initial
  })
  // Mounted fresh on every open, so the first draft is the baseline.
  const [initialDraft] = useState(draft)
  // Only meaningful when creating — governs which ScheduleRules
  // Vehicles.tsx auto-seeds from the catalog defaults. Candidates are
  // recomputed every render (cheap, pure), but the ticked state itself is
  // seeded once at mount, same "seed the form once when the dialog opens"
  // convention `draft` above uses.
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>('workshop_default')
  const candidates = scheduleSetupCandidates(serviceItemTypes, services)
  const [selectedServiceIds, setSelectedServiceIds] = useState<Record<string, boolean>>(() =>
    initialScheduleSelection(candidates)
  )
  const [oilIntervalKmOverride, setOilIntervalKmOverride] = useState('')
  const [vinError, setVinError] = useState<string | undefined>()
  const [plateError, setPlateError] = useState<string | undefined>()
  const [duplicateOf, setDuplicateOf] = useState<Vehicle | undefined>()
  const duplicateMessageId = useId()
  const [oilIntervalError, setOilIntervalError] = useState<string | undefined>()
  const [showMore, setShowMore] = useState(false)
  // Forced open while a field inside it has an error, so a failed save
  // never points at something the user can't see.
  const moreOpen = showMore || !!vinError || !!oilIntervalError

  const { errors, flag, clear } = useRequiredFields<'make' | 'model'>()
  const set = <K extends keyof VehicleDraft>(key: K, value: VehicleDraft[K]) => {
    setDraft(d => ({ ...d, [key]: value }))
    if (key === 'make' || key === 'model') clear(key)
  }

  // Formatted as it's typed, then validated so the error shows immediately
  // rather than only on submit.
  const handleVinChange = (value: string) => {
    const formatted = formatVIN(value)
    set('vin', formatted)
    setVinError(validateVIN(formatted).error)
  }

  const handlePlateChange = (value: string) => {
    const formatted = formatLicensePlate(value)
    set('licensePlate', formatted)
    setPlateError(validateLicensePlate(formatted).error)
  }

  // Offline best-effort decode (see lib/vehicles/vinDecode.ts) — cheap enough to
  // recompute on every render rather than needing an effect.
  const decoded = draft.vin.length === 17 ? decodeVin(draft.vin) : null
  const canApplyDecoded =
    !!decoded && ((!!decoded.manufacturer && !draft.make) || (!!decoded.modelYear && !draft.year))

  // Only ever fills a field that's currently blank — never overwrites what
  // the tech already typed or what an existing vehicle already had.
  const applyDecodedVin = () => {
    if (!decoded) return
    setDraft(d => ({
      ...d,
      make: decoded.manufacturer && !d.make ? decoded.manufacturer : d.make,
      year: decoded.modelYear && !d.year ? String(decoded.modelYear) : d.year,
    }))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const validation = validateVehicleDraft(draft, { vehicles, editingId: vehicle?.id })
    // Schedule choice only matters when creating — an edit's onSave ignores
    // the second argument entirely (see Vehicles.tsx's handleSave), so this
    // dummy value here can't leak into it.
    const schedule = vehicle
      ? { mode: 'custom' as const, serviceIds: [] }
      : scheduleChoiceFromForm(scheduleMode, selectedServiceIds, oilIntervalKmOverride)
    if (!validation.ok || !schedule) {
      // Surface every field error at once, in the app's language (not the
      // browser's native `required` bubble — see useRequiredFields).
      flag({
        make: !draft.make.trim() && t('common.requiredField'),
        model: !draft.model.trim() && t('common.requiredField'),
      })
      setVinError(validation.ok ? undefined : validation.vinError)
      setPlateError(validation.ok ? undefined : validation.plateError)
      setDuplicateOf(validation.ok ? undefined : validation.duplicateOf)
      setOilIntervalError(schedule ? undefined : t('vehicles.customerIntervalRequiredError'))
      return
    }
    onSave(
      vehicleDraftToData(draft, {
        isNew: !vehicle,
        ownerHasVehicles: ownerHasVehicle(vehicles, draft),
      }),
      schedule
    )
  }

  return (
    <Dialog closeOnScrimClick={false} dirty={!sameDraft(draft, initialDraft)} open onClose={onClose} title={vehicle ? t('vehicles.editTitle') : t('vehicles.addTitle')} size="xl">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Hidden when an order already chose the owner — asking again was
              a second pick of something just picked. */}
          {!ownerLocked && (
            <div className="bg-surface-sunken p-4 rounded-radius-sm">
              <RadioGroup
                className="mb-3"
                legend={t('vehicles.ownerLabel')}
                value={draft.ownerType}
                onChange={(type) => set('ownerType', type)}
                options={[
                  { value: 'customer', label: t('vehicles.individualCustomer') },
                  { value: 'company', label: t('vehicles.companyFleet') },
                ]}
              />
              {draft.ownerType === 'customer' ? (
                <Select aria-label={t('vehicles.ownerLabel')} value={draft.customerId} onChange={(e) => set('customerId', e.target.value)}>
                  <option value="">{t('vehicles.selectCustomerPlaceholder')}</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </Select>
              ) : (
                <Select aria-label={t('vehicles.ownerLabel')} value={draft.companyId} onChange={(e) => set('companyId', e.target.value)}>
                  <option value="">{t('vehicles.selectCompanyPlaceholder')}</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>{c.companyName}</option>
                  ))}
                </Select>
              )}
            </div>
          )}

          {/* What the counter needs for an oil change, in the order it asks:
              the plate, what the car is, its odometer, and its oil. */}
          <div>
            <h3 className="text-sm font-semibold text-text-primary mb-3">{t('vehicles.basicInformationHeading')}</h3>
            <div className="grid grid-cols-2 gap-4">
              <Input
                label={t('vehicles.licensePlateLabel')}
                mono
                value={draft.licensePlate}
                onChange={(e) => handlePlateChange(e.target.value)}
                placeholder="B 1234 XYZ"
                error={plateError}
                // The duplicate-plate line sits below the row (it carries a
                // button), so it is tied to this field by id instead.
                aria-describedby={duplicateOf ? duplicateMessageId : undefined}
              />
              <Input label={t('vehicles.currentMileageLabel')} type="text" inputMode="numeric" mono value={draft.currentMileage} onChange={(e) => set('currentMileage', e.target.value.replace(/\D/g, ''))} placeholder="50000" />
              {duplicateOf && (
                <p id={duplicateMessageId} role="alert" className="col-span-2 text-xs text-danger">
                  {t('vehicles.duplicatePlateError', {
                    plate: duplicateOf.licensePlate,
                    owner: ownerName(duplicateOf, customers, companies),
                  })}
                  {onOpenExisting && (
                    <Button variant="link" size="inline" className="ml-2" onClick={() => onOpenExisting(duplicateOf)}>
                      {t('vehicles.duplicatePlateOpen')}
                    </Button>
                  )}
                </p>
              )}
              <Input label={t('vehicles.makeLabel')} value={draft.make} onChange={(e) => set('make', e.target.value)} placeholder={t('vehicles.makePlaceholder')} aria-required="true" error={errors.make} />
              <Input label={t('vehicles.modelLabel')} value={draft.model} onChange={(e) => set('model', e.target.value)} placeholder={t('vehicles.modelPlaceholder')} aria-required="true" error={errors.model} />
              <Input label={t('vehicles.oilTypeRequiredLabel')} value={draft.oilTypeRequired} onChange={(e) => set('oilTypeRequired', e.target.value)} placeholder="5W-30, 0W-20" />
              <Input label={t('vehicles.oilCapacityLabel')} value={draft.oilCapacity} onChange={(e) => set('oilCapacity', e.target.value)} placeholder="4.5 L" />
            </div>
          </div>

          {/* Editing an existing vehicle manages its schedule right here —
           *  no separate "Manage Schedule" dialog anymore (see Vehicles.tsx). */}
          {vehicle && <ScheduleRulesEditor vehicle={vehicle} />}

          {/* Everything else, folded away: most cars at the counter need only
              the fields above, and a new car's schedule defaults to the
              workshop's own intervals. Opens by itself while something inside
              needs attention (a VIN error, a required interval). */}
          <div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowMore((isOpen) => !isOpen)}
              aria-expanded={moreOpen}
              className="font-semibold text-text-primary"
            >
              <ChevronDown size={16} className={`transition-transform ${moreOpen ? '' : '-rotate-90'}`} />
              {t('vehicles.moreDetailsToggle')}
            </Button>

            {moreOpen && (
              <div className="space-y-6 mt-4">
                <div className="grid grid-cols-2 gap-4">
                  <Input label={t('vehicles.yearLabel')} type="number" mono value={draft.year} onChange={(e) => set('year', e.target.value)} placeholder="2020" />
                  <Input label={t('vehicles.colorLabel')} value={draft.color} onChange={(e) => set('color', e.target.value)} placeholder={t('vehicles.colorPlaceholder')} />
                  <div className="col-span-2">
                    <Input
                      label={t('vehicles.vinFieldLabel')}
                      mono
                      value={draft.vin}
                      onChange={(e) => handleVinChange(e.target.value)}
                      placeholder="1HGBH41JXMN109186"
                      error={vinError}
                    />
                    {!vinError && draft.vin && draft.vin.length < 17 && (
                      <p className="text-xs text-text-secondary mt-1">{t('vehicles.vinCharCount', { count: draft.vin.length })}</p>
                    )}
                    {decoded && vinDecodeSummary(decoded) && (
                      <p className="mt-1 text-xs text-fg-3">
                        {vinDecodeSummary(decoded)}
                        {canApplyDecoded && (
                          <Button variant="link" size="inline" className="ml-2" onClick={applyDecodedVin}>
                            {t('vehicles.vinApplyDecoded')}
                          </Button>
                        )}
                      </p>
                    )}
                  </div>
                </div>

                {!vehicle && (
                  <NewVehicleScheduleFields
                    mode={scheduleMode}
                    onModeChange={setScheduleMode}
                    candidates={candidates}
                    selected={selectedServiceIds}
                    onToggle={(serviceId) =>
                      setSelectedServiceIds((s) => toggleScheduleSelection(candidates, s, serviceId))
                    }
                    oilIntervalKm={oilIntervalKmOverride}
                    onOilIntervalKmChange={(value) => {
                      setOilIntervalKmOverride(value)
                      setOilIntervalError(undefined)
                    }}
                    oilIntervalError={oilIntervalError}
                  />
                )}

                <div>
                  <h3 className="text-sm font-semibold text-text-primary mb-3">{t('vehicles.engineHeading')}</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <Select label={t('vehicles.engineTypeLabel')} value={draft.engineType} onChange={(e) => set('engineType', e.target.value)}>
                      <option value="">{t('vehicles.selectPlaceholder')}</option>
                      <option value="Gasoline">{t('vehicles.engineGasoline')}</option>
                      <option value="Diesel">{t('vehicles.engineDiesel')}</option>
                      <option value="Hybrid">{t('vehicles.engineHybrid')}</option>
                      <option value="Electric">{t('vehicles.engineElectric')}</option>
                    </Select>
                    <Input label={t('vehicles.engineSizeLabel')} value={draft.engineSize} onChange={(e) => set('engineSize', e.target.value)} placeholder="2.5L, V6" />
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-text-primary mb-3">{t('vehicles.transmissionHeading')}</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <Select label={t('vehicles.transmissionTypeLabel')} value={draft.transmissionType} onChange={(e) => set('transmissionType', e.target.value)}>
                      <option value="">{t('vehicles.selectPlaceholder')}</option>
                      <option value="Automatic">{t('vehicles.transmissionAutomatic')}</option>
                      <option value="Manual">{t('vehicles.transmissionManual')}</option>
                      <option value="CVT">{t('vehicles.transmissionCVT')}</option>
                      <option value="ATF">{t('vehicles.transmissionATF')}</option>
                    </Select>
                    <Input label={t('vehicles.transmissionFluidTypeLabel')} value={draft.transmissionFluidType} onChange={(e) => set('transmissionFluidType', e.target.value)} placeholder="ATF Type T-IV" />
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-text-primary mb-3">{t('vehicles.gardanHeading')}</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <Select label={t('vehicles.driveTypeLabel')} value={draft.driveType} onChange={(e) => set('driveType', e.target.value)}>
                      <option value="">{t('vehicles.selectPlaceholder')}</option>
                      <option value="FWD">{t('vehicles.driveFWD')}</option>
                      <option value="RWD">{t('vehicles.driveRWD')}</option>
                      <option value="AWD">{t('vehicles.driveAWD')}</option>
                      <option value="4WD">{t('vehicles.drive4WD')}</option>
                    </Select>
                    <Input label={t('vehicles.differentialFluidTypeLabel')} value={draft.differentialFluidType} onChange={(e) => set('differentialFluidType', e.target.value)} placeholder="75W-90" />
                  </div>
                </div>

                <Textarea label={t('vehicles.notesLabel')} value={draft.notes} onChange={(e) => set('notes', e.target.value)} rows={2} />
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="ghost" type="button" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button variant="primary" type="submit">
              {vehicle ? t('vehicles.saveChanges') : t('vehicles.addVehicle')}
            </Button>
          </DialogFooter>
        </form>
    </Dialog>
  )
}
