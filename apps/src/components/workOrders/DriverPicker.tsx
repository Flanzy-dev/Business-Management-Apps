import type { Driver } from '../../store/companyStore'
import { useTranslation } from '../../lib/i18n'
import { Select } from '../ui/Input'
import { Button } from '../ui/Button'

const ADD_NEW = '__add_new__'

/**
 * The optional driver picker for a company/fleet order — a Select when the
 * company has drivers on file, or an inline "no drivers yet" prompt with an
 * add-new link when it doesn't. Same shape as OwnerVehiclePicker.
 */
export function DriverPicker({
  drivers,
  driverId,
  onSelectDriver,
  onAddNew,
}: {
  drivers: Driver[]
  driverId: string
  onSelectDriver: (driverId: string) => void
  onAddNew: () => void
}) {
  const { t } = useTranslation()
  return (
    <div>
      {drivers.length === 0 ? (
        <>
        <p className="block text-2xs uppercase font-semibold tracking-wide text-fg-3 mb-1.5">{t('workOrders.driverOptionalLabel')}</p>
        <div className="flex items-center gap-3">
          <p className="text-text-secondary text-sm">{t('workOrders.noDriversForCompany')}</p>
          <Button variant="link" size="inline" onClick={onAddNew}>
            {t('workOrders.addNewDriver')}
          </Button>
        </div>
        </>
      ) : (
        <Select
          label={t('workOrders.driverOptionalLabel')}
          value={driverId}
          onChange={(e) => {
            const v = e.target.value
            if (v === ADD_NEW) {
              onAddNew()
              return
            }
            onSelectDriver(v)
          }}
        >
          <option value="">{t('workOrders.selectDriver')}</option>
          <option value={ADD_NEW}>{t('workOrders.addNewDriverEllipsis')}</option>
          {drivers.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
      )}
    </div>
  )
}
