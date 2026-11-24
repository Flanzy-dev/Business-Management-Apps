import { describe, it, expect } from 'vitest'
import type { WorkOrder, WorkOrderItem } from '../../store/workOrderStore'
import { applyCompletion, applyDueDateExtension, applyPayment, applyVehicleChange, applyVoid } from '../orders/orderLifecycle'

let nextId = 1

function item(overrides: Partial<WorkOrderItem> = {}): WorkOrderItem {
  return {
    id: `item-${nextId++}`,
    description: 'Line item',
    quantity: 1,
    unitPrice: 0,
    lineTotal: 0,
    productId: null,
    ...overrides,
  }
}

function order(overrides: Partial<WorkOrder> = {}): WorkOrder {
  return {
    id: `wo-${nextId++}`,
    orderNumber: 1001,
    vehicleId: 'v-1',
    workerId: null,
    driverId: null,
    odometerAtArrival: null,
    odometerAtService: null,
    date: '2026-06-15',
    items: [item()],
    subtotal: 0,
    discountAmount: 0,
    taxPercent: 0,
    taxAmount: 0,
    total: 0,
    paymentMethod: 'pending',
    status: 'open',
    notes: '',
    createdAt: new Date(2026, 5, 15, 9, 0).toISOString(),
    completedAt: null,
    ...overrides,
  }
}

describe('applyCompletion', () => {
  it('completes an open order and stamps payment method + completedAt', () => {
    const now = new Date(2026, 6, 1, 14, 30)
    const result = applyCompletion(order(), 'cash', null, now)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.order.status).toBe('completed')
    expect(result.order.paymentMethod).toBe('cash')
    expect(result.order.completedAt).toBe(now.toISOString())
  })

  it('rejects completing an already-completed order (would double-deduct)', () => {
    const result = applyCompletion(order({ status: 'completed' }), 'cash')
    expect(result.ok).toBe(false)
  })

  it('rejects completing a cancelled order', () => {
    const result = applyCompletion(order({ status: 'cancelled' }), 'cash')
    expect(result.ok).toBe(false)
  })

  it('rejects completing an order with no items', () => {
    const result = applyCompletion(order({ items: [] }), 'cash')
    expect(result.ok).toBe(false)
  })

  it('carries the due date onto the order when paying pending', () => {
    const result = applyCompletion(order(), 'pending', '2026-07-15')
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.order.paymentDueDate).toBe('2026-07-15')
  })

  it('never stamps a due date on a non-pending method, even if one is passed in', () => {
    const result = applyCompletion(order(), 'cash', '2026-07-15')
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.order.paymentDueDate).toBeNull()
  })
})

describe('applyPayment', () => {
  const now = new Date(2026, 6, 20, 9, 0)

  it('collects a pending completed order and stamps paidAt', () => {
    const pendingOrder = order({ status: 'completed', paymentMethod: 'pending', total: 150_000 })
    const result = applyPayment(pendingOrder, 'cash', 150_000, now)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.order.paymentMethod).toBe('cash')
    expect(result.order.amountReceived).toBe(150_000)
    expect(result.order.paidAt).toBe(now.toISOString())
  })

  it('rejects an order that never completed', () => {
    const result = applyPayment(order({ status: 'open', paymentMethod: 'pending' }), 'cash', null, now)
    expect(result.ok).toBe(false)
  })

  it('rejects an order that is not currently pending (guards double-collection)', () => {
    const result = applyPayment(order({ status: 'completed', paymentMethod: 'cash' }), 'card', null, now)
    expect(result.ok).toBe(false)
  })

  it('rejects settling as "pending" itself', () => {
    const result = applyPayment(order({ status: 'completed', paymentMethod: 'pending' }), 'pending', null, now)
    expect(result.ok).toBe(false)
  })
})

describe('applyDueDateExtension', () => {
  // Wed 12 Aug 2026, mid-day local — a due date is a calendar day, so the
  // comparison must not wobble with the time of day or the timezone.
  const now = new Date(2026, 7, 12, 14, 30)
  const unpaid = (overrides: Partial<WorkOrder> = {}) =>
    order({ status: 'completed', paymentMethod: 'pending', paymentDueDate: '2026-08-14', ...overrides })

  it('moves the due date of an unpaid, completed order later', () => {
    const result = applyDueDateExtension(unpaid(), '2026-08-28', now)
    expect(result).toEqual({ ok: true, patch: { paymentDueDate: '2026-08-28' } })
  })

  it('touches nothing but the due date', () => {
    const result = applyDueDateExtension(unpaid(), '2026-08-28', now)
    expect(result.ok && Object.keys(result.patch)).toEqual(['paymentDueDate'])
  })

  it('extends an invoice that is already overdue, as long as the new date is still ahead', () => {
    const result = applyDueDateExtension(unpaid({ paymentDueDate: '2026-08-01' }), '2026-08-19', now)
    expect(result.ok).toBe(true)
  })

  it('gives a due date to an invoice that never had one', () => {
    expect(applyDueDateExtension(unpaid({ paymentDueDate: null }), '2026-08-20', now).ok).toBe(true)
    expect(applyDueDateExtension(unpaid({ paymentDueDate: undefined }), '2026-08-20', now).ok).toBe(true)
  })

  it('accepts today — a promise to pay by the end of the day is still an extension', () => {
    expect(applyDueDateExtension(unpaid({ paymentDueDate: '2026-08-01' }), '2026-08-12', now).ok).toBe(true)
  })

  it('refuses a day that has already gone', () => {
    expect(applyDueDateExtension(unpaid({ paymentDueDate: null }), '2026-08-11', now).ok).toBe(false)
  })

  it('refuses to pull the date earlier, or to keep it where it is — that is not an extension', () => {
    expect(applyDueDateExtension(unpaid(), '2026-08-13', now).ok).toBe(false)
    expect(applyDueDateExtension(unpaid(), '2026-08-14', now).ok).toBe(false)
  })

  it('refuses text that is not a real calendar day', () => {
    for (const bad of ['', 'soon', '2026-8-20', '20-08-2026', '2026-02-31', '2026-13-01']) {
      expect(applyDueDateExtension(unpaid(), bad, now).ok).toBe(false)
    }
  })

  it('refuses an order that is not an unpaid invoice', () => {
    expect(applyDueDateExtension(unpaid({ paymentMethod: 'cash' }), '2026-08-28', now).ok).toBe(false)
    expect(applyDueDateExtension(unpaid({ status: 'open' }), '2026-08-28', now).ok).toBe(false)
    expect(applyDueDateExtension(unpaid({ status: 'cancelled' }), '2026-08-28', now).ok).toBe(false)
  })
})

describe('applyVoid', () => {
  const now = new Date(2026, 5, 20, 10, 0)

  it('rejects an order that was never completed', () => {
    expect(applyVoid(order({ status: 'open' }), 'oops', now).ok).toBe(false)
    expect(applyVoid(order({ status: 'cancelled' }), 'oops', now).ok).toBe(false)
  })

  it('cancels a completed order and records the reason (its stock is planned in orderStock.ts)', () => {
    const items = [item({ productId: 'oil-5w30', quantity: 3 }), item({ productId: null, quantity: 1 })]
    const result = applyVoid(order({ status: 'completed', items }), 'wrong vehicle', now)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.order.status).toBe('cancelled')
    expect(result.order.voidReason).toBe('wrong vehicle')
    expect(result.order.voidedAt).toBe(now.toISOString())
  })
})

describe('applyVehicleChange', () => {
  it('moves an open order to the new vehicle and restarts its odometer from that car', () => {
    const result = applyVehicleChange(
      order({ odometerAtArrival: 50_000, odometerAtService: 50_010 }),
      { companyId: null },
      { id: 'v-2', currentMileage: 81_000 }
    )
    expect(result).toEqual({
      ok: true,
      patch: { vehicleId: 'v-2', driverId: null, odometerAtArrival: 81_000, odometerAtService: null },
    })
  })

  it('keeps the fleet driver when both vehicles belong to the same company', () => {
    const result = applyVehicleChange(order({ driverId: 'd-1' }), { companyId: 'co-1' }, { id: 'v-2', companyId: 'co-1' })
    expect(result.ok && result.patch.driverId).toBe('d-1')
  })

  it('drops the driver when the new vehicle is someone else\'s', () => {
    const result = applyVehicleChange(order({ driverId: 'd-1' }), { companyId: 'co-1' }, { id: 'v-2', companyId: 'co-2' })
    expect(result.ok && result.patch.driverId).toBeNull()
  })

  it('refuses a completed order — its stock and schedule effects already happened', () => {
    expect(applyVehicleChange(order({ status: 'completed' }), undefined, { id: 'v-2' }).ok).toBe(false)
  })
})
