// Whether a work order has been paid, and how that reads on screen and on
// paper. Before this module the rule ("a debt exists only for a completed
// order still marked 'pending'") was re-spelled in about nine places, and the
// copies disagreed: one screen showed a voided order as "Unpaid", another
// showed nothing. Every payment question goes through here now.
//
// The stored fields: `status` is the lifecycle (open → completed, or
// cancelled when voided) and `paymentMethod` is how it was settled, with
// 'pending' meaning not yet. An open order is also 'pending', because nobody
// has paid for an unfinished job, so 'pending' alone never means a debt.
import type { WorkOrder } from '../../store/workOrderStore'
import { dayKeyLocal } from '../format/dateKeys'
import { isCounterSale } from './orderOwner'
import { ownerOf } from '../vehicles/vehicleOwner'

/**
 * Where an order stands on payment:
 * - `open`: still being worked on; nothing to pay yet.
 * - `paid`: completed and settled (cash, QRIS, card, check).
 * - `unpaid`: completed as "invoice later" and not collected yet. The only
 *   state that is a debt (receivables, the unpaid tab, Record payment).
 * - `void`: voided. Never collectible, whatever method it completed with.
 */
export type PaymentState = 'open' | 'paid' | 'unpaid' | 'void'

export function paymentState(order: Pick<WorkOrder, 'status' | 'paymentMethod'>): PaymentState {
  if (order.status === 'open') return 'open'
  if (order.status === 'cancelled') return 'void'
  return order.paymentMethod === 'pending' ? 'unpaid' : 'paid'
}

/** Finished, but the money hasn't come in yet: a debt. */
export function isUnpaid(order: Pick<WorkOrder, 'status' | 'paymentMethod'>): boolean {
  return paymentState(order) === 'unpaid'
}

/** Whether completing with this method settles the order on the spot. Only
 *  "invoice later" ('pending') leaves a debt, and only then is a due date kept. */
export function settlesOnCompletion(method: WorkOrder['paymentMethod']): boolean {
  return method !== 'pending'
}

/** The i18n key (under `workOrders.`) for each way a customer can actually
 *  pay. 'pending' is not one: it is a state, not a way of paying. */
export const PAID_METHOD_KEYS = {
  cash: 'paymentCash',
  qris: 'paymentQris',
  card: 'paymentCard',
  check: 'paymentCheck',
} as const

export type PaidMethod = keyof typeof PAID_METHOD_KEYS

/** The i18n key (under `workOrders.`) for any stored method, 'pending' included
 *  (read as "Pending", e.g. on a printed receipt). */
export function paymentMethodKey(method: WorkOrder['paymentMethod']): string {
  return method === 'pending' ? 'paymentPending' : PAID_METHOD_KEYS[method]
}

/** The key for how the order was actually paid, or null when it hasn't been
 *  (open, unpaid, or voided before anyone paid). */
export function settledMethodKey(order: Pick<WorkOrder, 'paymentMethod'>): string | null {
  return order.paymentMethod === 'pending' ? null : PAID_METHOD_KEYS[order.paymentMethod]
}

/** What the customer handed over minus the total: change when positive, short
 *  when negative, 0 when nothing was typed (paid exactly). */
export function changeFromReceived(received: number | null, total: number): number {
  return received === null ? 0 : received - total
}

/** The change handed back on a completed cash sale, for the ticket and the
 *  receipt; null when no cash amount was recorded. Never negative: a sale
 *  can't complete short. */
export function changeToHandBack(order: Pick<WorkOrder, 'paymentMethod' | 'amountReceived' | 'total'>): number | null {
  if (order.paymentMethod !== 'cash' || order.amountReceived == null) return null
  return Math.max(0, changeFromReceived(order.amountReceived, order.total))
}

/** `termDays` out from `from`, as the 'YYYY-MM-DD' a date input expects. */
export function defaultPaymentDueDate(from: Date, termDays: number): string {
  const due = new Date(from)
  due.setDate(due.getDate() + termDays)
  return dayKeyLocal(due)
}

/**
 * Whether this order may be completed as "invoice later". A walk-in counter
 * sale with no named buyer has nobody to send the bill to, so it is settled on
 * the spot unless it names a customer or company. An order with a car always
 * could: the car's owner is the debtor.
 */
export function canRecordUnpaid(order: Pick<WorkOrder, 'vehicleId' | 'customerId' | 'companyId'>): boolean {
  return !isCounterSale(order) || ownerOf(order) !== null
}
