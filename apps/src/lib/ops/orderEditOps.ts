// Changes to a work order that aren't its lines (orderLineOps.ts) or its
// lifecycle (orderOps.ts): creating it, editing its header, the discount, tax
// and odometer at checkout, and extending an unpaid invoice's due date. These
// used to be written straight to the store from the dialogs, where the only
// thing keeping a completed order from being edited was a `readOnly` prop.
//
// Every op reads the order fresh through `deps` and checks its own
// precondition here: header, discount, tax and odometer edits need an OPEN
// order (orderLifecycle.ts's requireOpen); a due-date extension needs a
// completed, unpaid one and an admin. None of them writes `status`, so none
// can trip the sync host's no-going-backwards rule (server/pushPolicy.ts).
import type { WorkOrder } from '../../store/workOrderStore'
import { applyDetailsEdit, applyDueDateExtension, requireOpen, type OrderDetailsEdit } from '../orders/orderLifecycle'
import { newOrderDraftToData, type NewOrderDraft } from '../orders/newOrderForm'
import { overdueServiceSuggestions } from '../schedule/serviceSuggestions'
import { activeRulesForVehicle } from '../schedule/scheduleEngine'
import { canExtendPaymentDue } from '../auth/permissions'
import { translate } from '../i18n'
import { createOrderLineOps, type OrderLineOpsDeps } from './orderLineOps'
import { realOpsDeps, type OpsDeps } from './deps'

export type OrderEditResult = { ok: true; order: WorkOrder } | { ok: false; reason: string }

export type OrderEditOpsDeps = Pick<
  OpsDeps,
  'workOrders' | 'vehicles' | 'scheduleRules' | 'serviceCatalog' | 'settings' | 'mode' | 'now'
> &
  OrderLineOpsDeps

export function createOrderEditOps(deps: OrderEditOpsDeps) {
  const lineOps = createOrderLineOps(deps)

  const findOrder = (id: string) => deps.workOrders.getState().getWorkOrder(id)
  const notFound: OrderEditResult = { ok: false, reason: translate('workOrders.orderNotFoundError') }

  /** Writes `patch` to an open order and returns the order as stored. */
  function patchOpenOrder(id: string, write: (order: WorkOrder) => void): OrderEditResult {
    const order = findOrder(id)
    if (!order) return notFound
    const notOpen = requireOpen(order)
    if (notOpen) return { ok: false, reason: notOpen }
    write(order)
    return { ok: true, order: findOrder(id)! }
  }

  /**
   * Opens a new order. A service order needs a vehicle; a counter sale
   * (`counterSale`) never has one, whatever the draft says. With
   * `autoAddOverdue` (an order started from an Overdue Reminders row), a line
   * is added for each service the vehicle is overdue for, measured at the
   * odometer the order was just created with, through orderLineOps so the
   * usual merge rule applies.
   */
  function createOrder(
    draft: NewOrderDraft,
    options: { counterSale: boolean; autoAddOverdue?: boolean }
  ): (OrderEditResult & { ok: true; overdueAdded: number }) | { ok: false; reason: string } {
    const vehicleId = options.counterSale ? '' : draft.vehicleId
    if (!options.counterSale && !vehicleId) return { ok: false, reason: translate('workOrders.pleaseSelectVehicle') }
    const vehicle = vehicleId ? deps.vehicles.getState().getVehicle(vehicleId) : undefined
    const now = deps.now()
    const created = deps.workOrders.getState().addWorkOrder(
      newOrderDraftToData(
        options.counterSale ? { ...draft, vehicleId: '', driverId: '', odometer: '' } : draft,
        deps.settings.getState().settings.taxRate,
        vehicle?.currentMileage ?? null,
        now
      )
    )

    let overdueAdded = 0
    if (options.autoAddOverdue && !options.counterSale) {
      const liveRules = activeRulesForVehicle(deps.scheduleRules.getState().scheduleRules, vehicleId)
      const overdue = overdueServiceSuggestions(deps.serviceCatalog.getState().services, liveRules, created.odometerAtArrival ?? 0, now)
      for (const suggestion of overdue) lineOps.addServiceToOrder(created.id, suggestion.service)
      overdueAdded = overdue.length
    }
    return { ok: true, order: findOrder(created.id)!, overdueAdded }
  }

  /** The Edit details dialog's save: vehicle, technician, complaint, arrival
   *  odometer, and a counter sale's buyer (see applyDetailsEdit). */
  function updateOrderDetails(id: string, edit: OrderDetailsEdit): OrderEditResult {
    const order = findOrder(id)
    if (!order) return notFound
    const result = applyDetailsEdit(order, edit, (vehicleId) => deps.vehicles.getState().getVehicle(vehicleId))
    if (!result.ok) return result
    deps.workOrders.getState().updateWorkOrder(id, result.patch)
    return { ok: true, order: findOrder(id)! }
  }

  /** Discount in whole Rupiah; the store clamps it to the subtotal and recomputes totals in one write. */
  function setOrderDiscount(id: string, discountAmount: number): OrderEditResult {
    return patchOpenOrder(id, () => deps.workOrders.getState().setDiscount(id, discountAmount))
  }

  /** Tax rate in percent; the store clamps it to 0–100 and recomputes totals in one write. */
  function setOrderTaxPercent(id: string, taxPercent: number): OrderEditResult {
    return patchOpenOrder(id, () => deps.workOrders.getState().setTaxPercent(id, taxPercent))
  }

  /** The odometer reading taken during the service (null clears it). */
  function setServiceOdometer(id: string, reading: number | null): OrderEditResult {
    return patchOpenOrder(id, () => deps.workOrders.getState().updateWorkOrder(id, { odometerAtService: reading }))
  }

  /** Moves an unpaid invoice's due date later. Admin only, same as the button
   *  that offers it (permissions.ts's canExtendPaymentDue); the date rules are
   *  orderLifecycle.ts's applyDueDateExtension. */
  function extendDueDate(id: string, newDueDate: string): OrderEditResult {
    if (!canExtendPaymentDue(deps.mode())) return { ok: false, reason: translate('receivables.extendDueAdminOnlyError') }
    const order = findOrder(id)
    if (!order) return notFound
    const result = applyDueDateExtension(order, newDueDate, deps.now())
    if (!result.ok) return result
    deps.workOrders.getState().updateWorkOrder(id, result.patch)
    return { ok: true, order: findOrder(id)! }
  }

  return { createOrder, updateOrderDetails, setOrderDiscount, setOrderTaxPercent, setServiceOdometer, extendDueDate }
}

// The one real instance the running app uses.
const defaultOps = createOrderEditOps(realOpsDeps)

export const createOrder = defaultOps.createOrder
export const updateOrderDetails = defaultOps.updateOrderDetails
export const setOrderDiscount = defaultOps.setOrderDiscount
export const setOrderTaxPercent = defaultOps.setOrderTaxPercent
export const setServiceOdometer = defaultOps.setServiceOdometer
export const extendDueDate = defaultOps.extendDueDate
