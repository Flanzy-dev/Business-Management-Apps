// The non-line, non-lifecycle order writes (src/lib/ops/orderEditOps.ts), run
// against in-memory stores built from the real store creators, so totals,
// numbering and clamping are the production rules.
import { describe, it, expect } from 'vitest'
import { createOrderEditOps } from '../ops/orderEditOps'
import { buildFakeOpsDeps, type FakeWorldSeed } from './helpers/fakeOpsDeps'
import { order, rule, vehicle } from './helpers/vehicleFixtures'
import type { NewOrderDraft } from '../orders/newOrderForm'
import type { ServiceCatalogItem } from '../../store/serviceCatalogStore'

const oilChange: ServiceCatalogItem = {
  id: 's-oil',
  name: 'Ganti Oli Mesin',
  price: 50_000,
  serviceItemTypeId: 'oil',
  intervalKm: 5000,
  intervalMonths: null,
  notes: '',
  createdAt: '2024-01-01T00:00:00.000Z',
}

function world(seed: FakeWorldSeed = {}) {
  const w = buildFakeOpsDeps({ now: new Date(2026, 7, 10, 9, 0), ...seed })
  return { w, ops: createOrderEditOps(w.deps) }
}

const draft = (overrides: Partial<NewOrderDraft> = {}): NewOrderDraft => ({
  vehicleId: 'v-1', workerId: '', driverId: '', odometer: '', notes: '', ...overrides,
})

describe('createOrder', () => {
  it('refuses a service order with no vehicle', () => {
    const { w, ops } = world()
    expect(ops.createOrder(draft({ vehicleId: '' }), { counterSale: false }).ok).toBe(false)
    expect(w.workOrders.workOrders).toHaveLength(0)
  })

  it('opens a counter sale with its buyer and never a car, driver or odometer', () => {
    const { ops } = world({ vehicles: [vehicle()] })
    const result = ops.createOrder(draft({ customerId: 'c-9', driverId: 'd-1', odometer: '15000' }), { counterSale: true })
    if (!result.ok) throw new Error(result.reason)
    expect(result.order).toMatchObject({ status: 'open', vehicleId: '', customerId: 'c-9', driverId: null, odometerAtArrival: null })
    expect(result.order.orderNumber).toBe(1001)
    expect(result.order.date).toBe(new Date(2026, 7, 10, 9, 0).toISOString())
  })

  it('adds a line per overdue service, at the odometer the order opened with, and totals follow', () => {
    const { ops } = world({
      vehicles: [vehicle({ currentMileage: 110_000 })],
      scheduleRules: [rule({ itemTypeId: 'oil', baseOdometer: 100_000, intervalKm: 5000 })],
      services: [oilChange],
    })
    const result = ops.createOrder(draft(), { counterSale: false, autoAddOverdue: true })
    if (!result.ok) throw new Error(result.reason)
    expect(result.overdueAdded).toBe(1)
    expect(result.order.odometerAtArrival).toBe(110_000)
    expect(result.order.items).toEqual([expect.objectContaining({ description: 'Ganti Oli Mesin', quantity: 1 })])
    expect(result.order.subtotal).toBe(50_000)
  })
})

describe('open-only header edits', () => {
  it('sets the discount and recomputes totals in the store', () => {
    const items = [{ id: 'l-1', description: 'Oil', quantity: 1, unitPrice: 100_000, lineTotal: 100_000, productId: null }]
    const { ops } = world({ workOrders: [order({ status: 'open', items, subtotal: 100_000, total: 100_000 })] })
    const result = ops.setOrderDiscount('wo-1', 10_000)
    if (!result.ok) throw new Error(result.reason)
    expect(result.order).toMatchObject({ discountAmount: 10_000, total: 90_000 })
  })

  it('refuses the discount, tax and odometer on a completed order, leaving the sale as it was', () => {
    const completed = order({ status: 'completed', total: 100_000 })
    const { w, ops } = world({ workOrders: [completed] })
    expect(ops.setOrderDiscount('wo-1', 10_000).ok).toBe(false)
    expect(ops.setOrderTaxPercent('wo-1', 11).ok).toBe(false)
    expect(ops.setServiceOdometer('wo-1', 123_000).ok).toBe(false)
    expect(w.workOrders.workOrders[0]).toEqual(completed)
  })

  it('turns a counter sale given a vehicle into a service order, clearing the named buyer', () => {
    const sale = order({ status: 'open', vehicleId: '', customerId: 'c-9', companyId: null })
    const { ops } = world({ workOrders: [sale], vehicles: [vehicle({ id: 'v-2', currentMileage: 40_000 })] })
    const result = ops.updateOrderDetails('wo-1', { vehicleId: 'v-2', workerId: 'w-1', notes: ' noisy ', odometer: '40100', buyer: null })
    if (!result.ok) throw new Error(result.reason)
    expect(result.order).toMatchObject({ vehicleId: 'v-2', customerId: null, companyId: null, odometerAtArrival: 40_100, workerId: 'w-1', notes: 'noisy' })
  })

  it('keeps a counter sale a sale: sets its buyer and leaves the odometer alone', () => {
    const sale = order({ status: 'open', vehicleId: '' })
    const { ops } = world({ workOrders: [sale] })
    const result = ops.updateOrderDetails('wo-1', { vehicleId: '', workerId: '', notes: '', odometer: '999', buyer: { type: 'company', id: 'co-1' } })
    if (!result.ok) throw new Error(result.reason)
    expect(result.order).toMatchObject({ customerId: null, companyId: 'co-1', odometerAtArrival: null })
  })

  it('refuses a details edit on a completed order', () => {
    const { ops } = world({ workOrders: [order({ status: 'completed' })] })
    expect(ops.updateOrderDetails('wo-1', { vehicleId: 'v-1', workerId: '', notes: 'x', odometer: '', buyer: null }).ok).toBe(false)
  })
})

describe('extendDueDate', () => {
  const unpaid = order({ status: 'completed', paymentMethod: 'pending', paymentDueDate: '2026-08-15' })

  it('moves an unpaid invoice later for an admin', () => {
    const { ops } = world({ workOrders: [unpaid] })
    const result = ops.extendDueDate('wo-1', '2026-08-30')
    if (!result.ok) throw new Error(result.reason)
    expect(result.order.paymentDueDate).toBe('2026-08-30')
  })

  it('refuses a worker, even though the date itself is fine', () => {
    const { w, ops } = world({ workOrders: [unpaid], mode: 'worker' })
    expect(ops.extendDueDate('wo-1', '2026-08-30').ok).toBe(false)
    expect(w.workOrders.workOrders[0].paymentDueDate).toBe('2026-08-15')
  })
})
