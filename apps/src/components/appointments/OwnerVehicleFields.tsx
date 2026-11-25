import type { Customer } from '../../store/customerStore'
import type { Company } from '../../store/companyStore'
import type { Vehicle } from '../../store/vehicleStore'
import { useTranslation } from '../../lib/i18n'
import { Select } from '../ui/Input'
import { Button } from '../ui/Button'

/**
 * Owner picker + the vehicle picker it drives (or a "no vehicles on file"
 * pointer to the Vehicles page) — the pair only appears once an owner type
 * is chosen, and the vehicle half only once that owner has a vehicle to
 * pick. `ownerVehicles` is already filtered to the selected owner.
 */
export function OwnerVehicleFields({
  ownerType,
  ownerId,
  onOwnerIdChange,
  customers,
  companies,
  ownerVehicles,
  vehicleId,
  onVehicleIdChange,
  ownerError,
  vehicleError,
  onAddVehicle,
}: {
  ownerType: 'customer' | 'company'
  ownerId: string
  onOwnerIdChange: (id: string) => void
  customers: Customer[]
  companies: Company[]
  ownerVehicles: Vehicle[]
  vehicleId: string
  onVehicleIdChange: (id: string) => void
  /** Inline messages under each picker, e.g. from useRequiredFields. */
  ownerError?: string
  vehicleError?: string
  /** "No vehicles on file": leave for the Vehicles page's add form. The caller
   *  owns this so it can ask before discarding what's been typed. */
  onAddVehicle: () => void
}) {
  const { t } = useTranslation()

  return (
    <>
      <Select
        label={ownerType === 'customer' ? t('appointments.customerField') : t('appointments.companyField')}
        value={ownerId}
        error={ownerError}
        aria-required="true"
        onChange={(e) => onOwnerIdChange(e.target.value)}
      >
        <option value="">
          {ownerType === 'customer' ? t('appointments.selectCustomer') : t('appointments.selectCompany')}
        </option>
        {ownerType === 'customer'
          ? customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)
          : companies.map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
      </Select>

      {ownerId && (
        ownerVehicles.length === 0 ? (
          <div>
            <p className="text-sm text-text-secondary">
              {t('appointments.ownerHasNoVehicles')}{' '}
              <Button variant="link" size="inline" onClick={onAddVehicle}>{t('appointments.goToVehicles')}</Button>
            </p>
            {vehicleError && <p role="alert" className="mt-1 text-xs text-danger">{vehicleError}</p>}
          </div>
        ) : (
          <Select label={t('appointments.vehicleField')} value={vehicleId} error={vehicleError} aria-required="true" onChange={(e) => onVehicleIdChange(e.target.value)}>
            <option value="">{t('appointments.selectVehicle')}</option>
            {ownerVehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {[v.year, v.make, v.model].filter(Boolean).join(' ')}{v.licensePlate ? ` — ${v.licensePlate}` : ''}
              </option>
            ))}
          </Select>
        )
      )}
    </>
  )
}
