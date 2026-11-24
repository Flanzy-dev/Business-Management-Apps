// Pure work-order status transitions: which moves are allowed and what the
// order row looks like after them. The stock side of completing, voiding and
// deleting is planned in orderStock.ts, from the ledger rather than from the
// status. No store access here; callers (src/lib/ops/) apply the results.
import type { WorkOrder } from '../../store/workOrderStore'
import { translate } from '../i18n'
import { dayKeyLocal } from '../format/dateKeys'
import { formatDate } from '../format/dates'
import { ownerFields, type OwnerRef } from '../vehicles/vehicleOwner'
import { isCounterSale } from './orderOwner'

export type CompletionResult =
  | { ok: true; order: WorkOrder }
  | { ok: false; reason: string }

/**
 * open → completed. Returns the completed order; its stock is planned
 * separately (orderStock.ts's planCompletionDraw). Rejects re-completion and
 * empty orders.
 *
 * `paymentDueDate` is only ever carried onto the order when paymentMethod is
 * 'pending' — a cash/qris/card/check sale is settled the moment it completes,
 * so it can never end up holding a due date (src/lib/orders/receivables.ts reads
 * `paymentMethod === 'pending'` as the sole signal that a debt exists).
 */
export function applyCompletion(
  order: WorkOrder,
  paymentMethod: WorkOrder['paymentMethod'],
  paymentDueDate: string | null = null,
  now: Date = new Date()
): CompletionResult {
  if (order.status === 'completed') {
    return { ok: false, reason: translate('workOrders.orderAlreadyCompletedError') }
  }
  if (order.status === 'cancelled') {
    return { ok: false, reason: translate('workOrders.orderCancelledCannotCompleteError') }
  }
  if (order.items.length === 0) {
    return { ok: false, reason: translate('workOrders.orderNoItemsError') }
  }
  return {
    ok: true,
    order: {
      ...order,
      status: 'completed',
      paymentMethod,
      completedAt: now.toISOString(),
      paymentDueDate: paymentMethod === 'pending' ? paymentDueDate : null,
    },
  }
}

export type PaymentResult =
  | { ok: true; order: WorkOrder }
  | { ok: false; reason: string }

/**
 * Collect a completed order's outstanding debt: flips paymentMethod from
 * 'pending' to whatever it was actually paid with and stamps paidAt/
 * amountReceived. No stock/lot/movement/schedule effect — the sale already
 * completed, so the parts already left the shelf; this only settles how it
 * was paid. Rejects an order that isn't completed, one that isn't currently
 * 'pending' (already collected, or never unpaid — guards double-collection),
 * and 'pending' itself as the settling method.
 */
export function applyPayment(
  order: WorkOrder,
  method: WorkOrder['paymentMethod'],
  amountReceived: number | null,
  now: Date = new Date()
): PaymentResult {
  if (order.status !== 'completed') {
    return { ok: false, reason: translate('workOrders.orderNotCompletedError') }
  }
  if (order.paymentMethod !== 'pending') {
    return { ok: false, reason: translate('workOrders.orderAlreadyPaidError') }
  }
  if (method === 'pending') {
    return { ok: false, reason: translate('workOrders.paymentMethodRequiredError') }
  }
  return {
    ok: true,
    order: {
      ...order,
      paymentMethod: method,
      amountReceived,
      paidAt: now.toISOString(),
    },
  }
}

export type DueDateExtensionResult =
  | { ok: true; patch: Pick<WorkOrder, 'paymentDueDate'> }
  | { ok: false; reason: string }

/** True for a real calendar 'YYYY-MM-DD' — '2026-02-31' is not one. Checked by
 *  round-tripping through a local Date, since Date.parse is lenient about it. */
function isCalendarDay(day: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  if (!m) return false
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return dayKeyLocal(d) === day
}

/**
 * Give an unpaid invoice more time: moves a completed, still-unpaid order's
 * due date later. It only ever extends — a date at or before the current one is
 * refused, since pulling a promised date earlier is not an extension — and
 * never to a day already gone. Touches nothing but the due date: no stock,
 * ledger or payment field, so the debt itself is exactly as it was. Days are
 * compared as local 'YYYY-MM-DD' strings, never parsed into a UTC Date.
 */
export function applyDueDateExtension(order: WorkOrder, newDueDate: string, now: Date = new Date()): DueDateExtensionResult {
  if (order.status !== 'completed' || order.paymentMethod !== 'pending') {
    return { ok: false, reason: translate('receivables.extendDueNotUnpaidError') }
  }
  if (!isCalendarDay(newDueDate)) {
    return { ok: false, reason: translate('receivables.extendDueInvalidError') }
  }
  if (newDueDate < dayKeyLocal(now)) {
    return { ok: false, reason: translate('receivables.extendDuePastError') }
  }
  const current = order.paymentDueDate
  if (current && newDueDate <= current) {
    return { ok: false, reason: translate('receivables.extendDueNotLaterError', { date: formatDate(current) }) }
  }
  return { ok: true, patch: { paymentDueDate: newDueDate } }
}

export type VoidResult =
  | { ok: true; order: WorkOrder }
  | { ok: false; reason: string }

/**
 * completed → cancelled (voided). Unlike a delete, the row is kept — the sale
 * stays in history with a reason. Returns the updated order; putting its stock
 * back is planned from the ledger (orderStock.ts's planRestore). Only a
 * completed order can be voided.
 */
export function applyVoid(order: WorkOrder, reason: string, now: Date = new Date()): VoidResult {
  if (order.status !== 'completed') {
    return { ok: false, reason: translate('workOrders.orderNotVoidableError') }
  }
  return {
    ok: true,
    order: {
      ...order,
      status: 'cancelled',
      voidedAt: now.toISOString(),
      voidReason: reason,
    },
  }
}

export type VehicleChangeResult =
  | { ok: true; patch: Pick<WorkOrder, 'vehicleId' | 'driverId' | 'odometerAtArrival' | 'odometerAtService'> }
  | { ok: false; reason: string }

/**
 * Moves an OPEN order onto a different vehicle — the counter picked the wrong
 * car. Safe only before completion: nothing on an open order is tied to its
 * vehicle yet. Stock is reserved per product, not per car, and the service
 * events, schedule changes and requested intervals are all written at
 * completion, against whatever vehicle the order has by then.
 *
 * The odometer readings belonged to the other car, so the arrival reading
 * restarts from the new vehicle's mileage on file and the service reading is
 * cleared. A fleet driver is kept only when both vehicles belong to the same
 * company; otherwise it would name a driver of someone else's fleet.
 */
export function applyVehicleChange(
  order: WorkOrder,
  from: { companyId?: string | null } | undefined,
  to: { id: string; companyId?: string | null; currentMileage?: number | null }
): VehicleChangeResult {
  if (order.status !== 'open') {
    return { ok: false, reason: translate('workOrders.vehicleChangeNotOpenError') }
  }
  const sameFleet = !!from?.companyId && from.companyId === to.companyId
  return {
    ok: true,
    patch: {
      vehicleId: to.id,
      driverId: sameFleet ? order.driverId : null,
      odometerAtArrival: to.currentMileage ?? null,
      odometerAtService: null,
    },
  }
}

/** Why an order's lines or header can't be edited any more, or null while it
 *  is open. A completed order's lines are its sale record (stock was drawn and
 *  costed from them) and a voided one is history; both are changed only
 *  through their own transitions (void, record payment, extend due date). */
export function requireOpen(order: Pick<WorkOrder, 'status'>): string | null {
  return order.status === 'open' ? null : translate('workOrders.orderNotOpenError')
}

/** What the Edit details dialog collects, as typed. */
export interface OrderDetailsEdit {
  /** The vehicle the order should be on: empty keeps a counter sale a sale. */
  vehicleId: string
  workerId: string
  notes: string
  /** Arrival odometer as typed; ignored for a counter sale. */
  odometer: string
  /** A counter sale's named buyer; ignored once the order has a vehicle. */
  buyer: OwnerRef | null
}

export type DetailsEditResult =
  | { ok: true; patch: Partial<WorkOrder> }
  | { ok: false; reason: string }

/**
 * The patch for editing an open order's header. Moving it to another vehicle
 * goes through applyVehicleChange (odometer reset, a driver from another fleet
 * dropped). A counter sale given a vehicle becomes an ordinary service order:
 * the car's owner is now the customer, so the buyer named on the sale is
 * cleared rather than left behind. A sale that stays a sale keeps (or clears)
 * its buyer and has no odometer.
 */
export function applyDetailsEdit(
  order: WorkOrder,
  edit: OrderDetailsEdit,
  findVehicle: (id: string) => { id: string; companyId?: string | null; currentMileage?: number | null } | undefined
): DetailsEditResult {
  const notOpen = requireOpen(order)
  if (notOpen) return { ok: false, reason: notOpen }

  let vehiclePatch: Partial<WorkOrder> = {}
  const target = edit.vehicleId ? findVehicle(edit.vehicleId) : undefined
  if (target && target.id !== order.vehicleId) {
    const change = applyVehicleChange(order, findVehicle(order.vehicleId), target)
    if (!change.ok) return change
    vehiclePatch = isCounterSale(order) ? { ...change.patch, ...ownerFields(null) } : change.patch
  }
  const staysSale = isCounterSale({ vehicleId: edit.vehicleId })
  return {
    ok: true,
    patch: {
      ...vehiclePatch,
      ...(staysSale
        ? ownerFields(edit.buyer)
        : { odometerAtArrival: edit.odometer.trim() ? parseInt(edit.odometer, 10) : null }),
      workerId: edit.workerId || null,
      notes: edit.notes.trim(),
    },
  }
}
