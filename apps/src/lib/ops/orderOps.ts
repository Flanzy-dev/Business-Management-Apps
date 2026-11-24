// Cross-store orchestration for the work-order lifecycle. Pages call these
// instead of composing store actions themselves, so the status change and its
// inventory side effect can never be applied separately.
//
// Stores arrive through `deps` (src/lib/ops/deps.ts). The schedule side effect
// runs through an inline createScheduleOps built from those same deps, so a
// test driving completeOrder with fakes sees the schedule move too rather than
// silently hitting the live singletons. Named exports at the bottom keep every
// call site unchanged.
import { WorkOrder, WorkOrderItem } from '../../store/workOrderStore'
import { Vehicle } from '../../store/vehicleStore'
import { applyCompletion, applyPayment, applyVoid } from '../orders/orderLifecycle'
import { planCompletionDraw, planRestore, restoreMovement, restoreReceivedAt, type MovementStamp } from '../orders/orderStock'
import { buildServiceEventFromOrder } from '../schedule/serviceEventLifecycle'
import { bayHoldingOrder, estimatedEnd } from '../orders/bayAssignment'
import { createScheduleOps, type ScheduleOpsDeps } from './scheduleOps'
import { realOpsDeps, type OpsDeps } from './deps'
import { translate } from '../i18n'
import { localDayOf } from '../format/dateKeys'
import { visitOdometer } from '../vehicles/visitOdometer'

type CompleteOrderResult =
  | { ok: true; order: WorkOrder }
  | { ok: false; reason: string }

export type OrderOpsDeps = Pick<
  OpsDeps,
  | 'workOrders'
  | 'inventory'
  | 'vehicles'
  | 'serviceEvents'
  | 'stockLots'
  | 'movements'
  | 'mode'
  | 'deviceId'
  | 'bays'
  | 'reminderFollowUps'
> &
  ScheduleOpsDeps

export function createOrderOps(deps: OrderOpsDeps) {
  const { applyChangedServiceToSchedule, unwindScheduleForOrder } = createScheduleOps(deps)

  /**
   * Claim a bay for this order — releasing whatever bay held it before (a
   * re-assignment to a different bay), so an order never occupies two bays
   * at once. Bay occupancy is otherwise entirely derived from the order
   * lifecycle: completeOrder/voidOrder/deleteOrder all release it below,
   * which is what keeps a bay from being left "in service" forever once its
   * order is done.
   */
  function assignOrderToBay(orderId: string, bayId: string, workerId: string | null, estimatedMinutes: number): void {
    const bayStore = deps.bays.getState()
    const previous = bayHoldingOrder(bayStore.bays, orderId)
    if (previous && previous.id !== bayId) bayStore.clearBay(previous.id)
    bayStore.assignWorkOrder(bayId, orderId, workerId, estimatedEnd(deps.now(), estimatedMinutes))
  }

  /** Release whatever bay holds this order, if any. Safe no-op when the
   *  order was never assigned a bay. */
  function releaseOrderBay(orderId: string): void {
    const bayStore = deps.bays.getState()
    const bay = bayHoldingOrder(bayStore.bays, orderId)
    if (bay) bayStore.clearBay(bay.id)
  }

  /** Who this device's ledger writes are attributed to. */
  function stamp(): MovementStamp {
    return { deviceId: deps.deviceId(), mode: deps.mode() }
  }

  /** A product's own cost price, for stock no lot covers. */
  function costPriceOf(productId: string): number {
    return deps.inventory.getState().getProduct(productId)?.costPrice ?? 0
  }

  /** The odometer reading this completion happened at — the service reading
   *  wins, then arrival, then the vehicle's own last-known mileage. Falls
   *  back that far so a "changed" service completed with no odometer typed
   *  in never moves the schedule's base to null and leaves the vehicle
   *  reading overdue immediately after being serviced. */
  function resolveServiceOdometer(order: WorkOrder, vehicle: Vehicle | undefined): number | null {
    return visitOdometer(order) ?? vehicle?.currentMileage ?? null
  }

  /** Move the schedule base for every tagged line marked "changed" — a
   *  top-up never touches the schedule. Only called once a ServiceEvent
   *  actually exists for this order (see completeOrder). */
  function applyScheduleMovesForOrder(order: WorkOrder, currentOdometer: number | null): void {
    const completionDate = localDayOf(order.completedAt ?? order.createdAt)
    // One move per item type, however many lines carry it: oil sold as a 4 L
    // jug plus a 1 L bottle is one oil change, and two moves would chain two
    // rules for it. A line carrying the customer's own interval wins.
    const changed = new Map<string, WorkOrderItem>()
    for (const item of order.items) {
      if (!item.serviceItemTypeId || item.serviceAction !== 'changed') continue
      const kept = changed.get(item.serviceItemTypeId)
      if (!kept || (kept.requestedIntervalKm == null && item.requestedIntervalKm != null)) {
        changed.set(item.serviceItemTypeId, item)
      }
    }
    for (const [itemTypeId, item] of changed) {
      applyChangedServiceToSchedule(order.vehicleId, itemTypeId, order.id, {
        newBaseOdometer: currentOdometer,
        newBaseDate: completionDate,
        requestedIntervalKm: item.requestedIntervalKm ?? null,
      })
    }
  }

  /** Raise the vehicle's currentMileage to this reading, if it's actually
   *  higher — outside the service-event branch on purpose: an odometer
   *  reading is a fact about the car, not about the servicing. A visit that
   *  only sold a wiper blade still saw the real number, and leaving it
   *  unrecorded is what makes the next visit's due badges and suggestions
   *  wrong. */
  function writeBackOdometer(vehicleId: string, currentOdometer: number | null): void {
    if (currentOdometer == null) return
    const vehicleStore = deps.vehicles.getState()
    const vehicle = vehicleStore.getVehicle(vehicleId)
    if (vehicle && currentOdometer > (vehicle.currentMileage ?? 0)) {
      vehicleStore.updateVehicle(vehicle.id, { currentMileage: currentOdometer })
    }
  }

  /**
   * Complete an order: flip status, stamp payment, deduct linked stock, and —
   * if any line was tagged as a service item — record a ServiceEvent and move
   * the schedule base for any tagged line marked "changed". A top-up never
   * touches the schedule.
   */
  function completeOrder(
    orderId: string,
    paymentMethod: WorkOrder['paymentMethod'],
    amountReceived?: number | null,
    paymentDueDate?: string | null
  ): CompleteOrderResult {
    const workOrderStore = deps.workOrders.getState()
    const order = workOrderStore.getWorkOrder(orderId)
    if (!order) return { ok: false, reason: translate('workOrders.orderNotFoundError') }

    const result = applyCompletion(order, paymentMethod, paymentDueDate ?? null, deps.now())
    if (!result.ok) return result

    // The ledger is read once, before any mutation, and the whole stock side
    // is planned from that one snapshot (src/lib/orders/orderStock.ts): a
    // refused completion is checked against exactly the state it leaves alone.
    const draw = planCompletionDraw({
      order: result.order,
      movements: deps.movements.getState().movements,
      lotsOf: (productId) => deps.stockLots.getState().getLotsByProduct(productId),
      costPriceOf,
      occurredAt: result.order.completedAt ?? result.order.createdAt,
      stamp: stamp(),
    })
    if (!draw.ok) {
      const productName = deps.inventory.getState().getProduct(draw.insufficientProductId)?.name ?? translate('workOrders.genericItemLabel')
      return { ok: false, reason: translate('workOrders.orderInsufficientStockError', { product: productName }) }
    }
    const costedOrder = { ...result.order, items: draw.items, amountReceived: amountReceived ?? null }

    // Ledger first, in ONE write, then the status. If storage gives out
    // between the two, the order is left open with its stock already booked —
    // which a retry completes without taking the stock twice — instead of
    // "completed" with nothing deducted, which nothing would ever notice.
    deps.movements.getState().addMovements(draw.movements)
    workOrderStore.updateWorkOrder(orderId, costedOrder)

    const vehicleForOdometer = deps.vehicles.getState().getVehicle(costedOrder.vehicleId)
    const currentOdometer = resolveServiceOdometer(costedOrder, vehicleForOdometer)

    const serviceEvent = buildServiceEventFromOrder(costedOrder)
    if (serviceEvent) {
      deps.serviceEvents.getState().addServiceEvent(serviceEvent)
      applyScheduleMovesForOrder(costedOrder, currentOdometer)

      // The vehicle just had real work done — any "contacted about being
      // overdue"/snooze note (src/store/reminderFollowUpStore.ts) is about
      // this due cycle specifically and no longer applies, whether or not
      // this particular visit was what advanced the schedule. It reads fresh
      // the next time the vehicle comes due again. Void/delete deliberately
      // don't touch this, same as they don't reverse the odometer write-back.
      deps.reminderFollowUps.getState().clear(costedOrder.vehicleId)
    }

    writeBackOdometer(costedOrder.vehicleId, currentOdometer)

    // The vehicle is done and leaving — whatever bay held this order is free
    // again. This is what keeps bay occupancy derived from the order
    // lifecycle instead of a parallel truth someone has to remember to clear.
    releaseOrderBay(orderId)

    return { ok: true, order: costedOrder }
  }

  /**
   * Collect a completed order's outstanding debt. Pure delegation to
   * applyPayment — no stock/lot/movement/schedule effect, since the sale
   * already completed and the parts already left the shelf.
   */
  function recordPayment(
    orderId: string,
    method: WorkOrder['paymentMethod'],
    amountReceived: number | null
  ): { ok: true; order: WorkOrder } | { ok: false; reason: string } {
    const workOrderStore = deps.workOrders.getState()
    const order = workOrderStore.getWorkOrder(orderId)
    if (!order) return { ok: false, reason: translate('workOrders.orderNotFoundError') }

    const result = applyPayment(order, method, amountReceived, deps.now())
    if (!result.ok) return result

    workOrderStore.updateWorkOrder(orderId, result.order)
    return { ok: true, order: result.order }
  }

  /** Put a completed order's stock back (shared by deleteOrder and voidOrder):
   *  one new lot per product, re-entering FIFO at the moment the order consumed
   *  it, plus its 'sale-reversal' movement, all in one ledger write. What to put
   *  back comes from the ledger (planRestore), so a restore never repeats.
   *  Lots are permanent history, never resurrected. */
  function restoreCompletedOrderStock(order: WorkOrder): void {
    const lotStore = deps.stockLots.getState()
    const receivedAt = restoreReceivedAt(order)
    const entries = planRestore(order, deps.movements.getState().movements, costPriceOf)
    const reversals = entries.map((entry) => {
      const lot = lotStore.addLot({ productId: entry.productId, unitCost: entry.unitCost, qtyReceived: entry.quantity, receivedAt, expenseId: null })
      return restoreMovement(entry, lot.id, order, stamp())
    })
    deps.movements.getState().addMovements(reversals)
  }

  /**
   * Delete an order; a completed order's consumed stock is put back first, and
   * any schedule move its "changed" services caused is unwound (see
   * unwindScheduleForOrder) — a deleted order should leave no trace, including
   * on the vehicle's next-due. The odometer write-back is the one exception:
   * a reading is a fact about the car, not about the sale, there's no stored
   * prior value to restore it to, and a mis-typed one is corrected by editing
   * the vehicle directly.
   */
  function deleteOrder(orderId: string): void {
    const workOrderStore = deps.workOrders.getState()
    const order = workOrderStore.getWorkOrder(orderId)
    if (!order) return
    if (order.status === 'completed') restoreCompletedOrderStock(order)
    deps.serviceEvents.getState().deleteServiceEventsByWorkOrder(orderId)
    unwindScheduleForOrder(orderId)
    workOrderStore.deleteWorkOrder(orderId)
    releaseOrderBay(orderId)
  }

  /**
   * Void a completed order: put its stock back, unwind any schedule move it
   * caused (same as deleteOrder — see unwindScheduleForOrder), and keep the
   * row (status 'cancelled') with a reason, so the sale stays in history
   * instead of vanishing the way deleteOrder makes it. The odometer
   * write-back is still not reversed, for the same reason deleteOrder leaves
   * it: no prior value is stored to restore, and a mis-typed reading is fixed
   * on the vehicle itself.
   */
  function voidOrder(orderId: string, reason: string): { ok: boolean; reason?: string } {
    const workOrderStore = deps.workOrders.getState()
    const order = workOrderStore.getWorkOrder(orderId)
    if (!order) return { ok: false, reason: translate('workOrders.orderNotFoundError') }
    const decision = applyVoid(order, reason, deps.now())
    if (!decision.ok) return { ok: false, reason: decision.reason }
    restoreCompletedOrderStock(order)
    deps.serviceEvents.getState().deleteServiceEventsByWorkOrder(orderId)
    unwindScheduleForOrder(orderId)
    workOrderStore.updateWorkOrder(orderId, {
      status: 'cancelled',
      voidedAt: decision.order.voidedAt,
      voidReason: decision.order.voidReason,
    })
    releaseOrderBay(orderId)
    return { ok: true }
  }

  return { completeOrder, deleteOrder, voidOrder, recordPayment, assignOrderToBay, releaseOrderBay }
}

// The one real instance the running app uses.
const defaultOps = createOrderOps(realOpsDeps)

export const completeOrder = defaultOps.completeOrder
export const deleteOrder = defaultOps.deleteOrder
export const voidOrder = defaultOps.voidOrder
export const recordPayment = defaultOps.recordPayment
export const assignOrderToBay = defaultOps.assignOrderToBay
export const releaseOrderBay = defaultOps.releaseOrderBay
