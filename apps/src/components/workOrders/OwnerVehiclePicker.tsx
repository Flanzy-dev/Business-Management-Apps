import type { Vehicle } from '../../store/vehicleStore'
import { useTranslation } from '../../lib/i18n'
import { Select } from '../ui/Input'
import { Button } from '../ui/Button'

const ADD_NEW = '__add_new__'

/**
 * The vehicle picker for whichever owner is selected — a Select when the
 * owner has vehicles on file, or an inline "no vehicles yet" prompt with an
 * add-new link when they don't. `ownerVehicles` is expected pre-filtered and
 * pre-sorted (default vehicle first) by the caller.
 */
export function OwnerVehiclePicker({
  ownerType,
  ownerVehicles,
  vehicleId,
  onSelectVehicle,
  onAddNew,
  error,
}: {
  ownerType: 'customer' | 'company'
  ownerVehicles: Vehicle[]
  vehicleId: string
  onSelectVehicle: (vehicleId: string) => void
  onAddNew: () => void
  /** Inline message under the picker, e.g. from useRequiredFields. */
  error?: string
}) {
  const { t } = useTranslation()
  return (
    <div>
      {ownerVehicles.length === 0 ? (
        <>
          <p className="block text-2xs uppercase font-semibold tracking-wide text-fg-3 mb-1.5">{t('workOrders.vehicleLabel')}</p>
          <div className="flex items-center gap-3">
            <p className="text-text-secondary text-sm">
              {ownerType === 'customer' ? t('workOrders.noVehiclesForCustomer') : t('workOrders.noVehiclesForCompany')}
            </p>
            <Button variant="link" size="inline" onClick={onAddNew}>
              {t('workOrders.addNewVehicle')}
            </Button>
          </div>
          {error && <p role="alert" className="mt-1 text-xs text-danger">{error}</p>}
        </>
      ) : (
        <Select
          label={t('workOrders.vehicleLabel')}
          error={error}
          aria-required="true"
          value={vehicleId}
          onChange={(e) => {
            const v = e.target.value
            if (v === ADD_NEW) {
              onAddNew()
              return
            }
            onSelectVehicle(v)
          }}
        >
          <option value="">{t('workOrders.selectVehicle')}</option>
          <option value={ADD_NEW}>{t('workOrders.addNewVehicleEllipsis')}</option>
          {ownerVehicles.map((v) => (
            <option key={v.id} value={v.id}>
              {v.year} {v.make} {v.model} - {v.licensePlate}
            </option>
          ))}
        </Select>
      )}
    </div>
  )
}
