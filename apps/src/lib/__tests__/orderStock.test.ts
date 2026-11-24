import { describe, expect, it } from 'vitest'
import { allocateCost, planCompletionDraw, planRestore, recordedStockForOrder, remainingStock, restoreMovement } from '../orders/orderStock'
import type { StockMovement } from '../../store/stockMovementStore'
import type { StockLot } from '../../store/stockLotStore'
import type { WorkOrderItem } from '../../store/workOrderStore'
import { order } from './helpers/vehicleFixtures'

function movement(overrides: Partial<StockMovement>): StockMovement {
  return {
    id: `m-${Math.random()}`,
    productId: 'p-1',
    delta: -1,
    reason: 'sale',
    lotId: 'lot-1',
    unitCost: 50_000,
    refType: 'workOrder',
    refId: 'wo-1',
    occurredAt: '2026-08-10T09:00:00.000Z',
    deviceId: 'd-1',
    createdAt: '2026-08-10T09:00:00.000Z',
    ...overrides,
  }
}

describe('recordedStockForOrder', () => {
  it('knows nothing of an order the ledger has never seen', () => {
    expect(recordedStockForOrder([movement({ refId: 'other' })], 'wo-1').size).toBe(0)
  })

  it('adds up what a sale took out and what it cost', () => {
    const ledger = [
      movement({ delta: -2, unitCost: 50_000 }),
      movement({ delta: -1, unitCost: 70_000, lotId: null }),
    ]
    expect(recordedStockForOrder(ledger, 'wo-1').get('p-1')).toEqual({
      netOut: 3,
      soldQty: 3,
      soldCost: 170_000,
    })
  })

  it('counts a reversal as stock put back, leaving nothing out', () => {
    const ledger = [movement({ delta: -2 }), movement({ delta: 2, reason: 'sale-reversal' })]
    const recorded = recordedStockForOrder(ledger, 'wo-1').get('p-1')!
    expect(recorded.netOut).toBe(0)
    // The sale itself still happened, and is what a later restore would price from.
    expect(recorded.soldQty).toBe(2)
  })

  it('keeps products apart and ignores other orders and non-order movements', () => {
    const ledger = [
      movement({ productId: 'p-1', delta: -1 }),
      movement({ productId: 'p-2', delta: -4 }),
      movement({ productId: 'p-1', delta: -9, refId: 'wo-2' }),
      movement({ productId: 'p-1', delta: 50, refType: 'expense', refId: 'wo-1', reason: 'purchase' }),
    ]
    const recorded = recordedStockForOrder(ledger, 'wo-1')
    expect(recorded.get('p-1')?.netOut).toBe(1)
    expect(recorded.get('p-2')?.netOut).toBe(4)
  })

  it('rounds fractional litres instead of leaving float noise', () => {
    const ledger = [movement({ delta: -2.2 }), movement({ delta: 2.2, reason: 'sale-reversal' }), movement({ delta: -0.1 }), movement({ delta: -0.2 })]
    expect(recordedStockForOrder(ledger, 'wo-1').get('p-1')?.netOut).toBe(0.3)
  })
})

describe('allocateCost', () => {
  it('splits in proportion to quantity', () => {
    expect(allocateCost(300_000, [1, 2])).toEqual([100_000, 200_000])
  })

  it('always sums back to the total, whatever the rounding', () => {
    const parts = allocateCost(100_001, [1, 1, 1])
    expect(parts.reduce((a, b) => a + b, 0)).toBe(100_001)
  })

  it('gives every line 0 when there is no quantity to split by', () => {
    expect(allocateCost(5_000, [0, 0])).toEqual([0, 0])
  })

  it('hands a single line the whole amount', () => {
    expect(allocateCost(123_456, [3])).toEqual([123_456])
  })
})

// ── Planning: the pure half of src/lib/ops/orderOps.ts's complete/void/delete ──

function line(overrides: Partial<WorkOrderItem> = {}): WorkOrderItem {
  return { id: 'l-1', description: 'Oil', quantity: 1, unitPrice: 0, lineTotal: 0, productId: 'p-1', ...overrides }
}

function lot(id: string, unitCost: number, receivedAt: string): StockLot {
  return { id, productId: 'p-1', unitCost, qtyReceived: 0, receivedAt, expenseId: null, createdAt: receivedAt }
}

/** A purchase putting `qty` into `lotId`. */
function stocked(lotId: string, qty: number): StockMovement {
  return movement({ delta: qty, reason: 'purchase', lotId, refType: 'expense', refId: 'e-1' })
}

const stamp = { deviceId: 'd-1', mode: 'admin' as const }
const lots = [lot('lot-old', 40_000, '2026-01-01'), lot('lot-new', 60_000, '2026-02-01')]

function plan(items: WorkOrderItem[], movements: StockMovement[], costPrice = 55_000) {
  return planCompletionDraw({
    order: order({ id: 'wo-1', items }),
    movements,
    lotsOf: () => lots,
    costPriceOf: () => costPrice,
    occurredAt: '2026-08-10T09:00:00.000Z',
    stamp,
  })
}

describe('remainingStock', () => {
  const product = { id: 'p-1', qtyOnHand: 10 }

  it('is the full stock when the order has no lines for that product', () => {
    expect(remainingStock([], product)).toBe(10)
    expect(remainingStock([line({ productId: 'other', quantity: 3 })], product)).toBe(10)
  })

  it('subtracts across every line of the same product', () => {
    const items = [line({ quantity: 4 }), line({ id: 'l-2', quantity: 3 }), line({ id: 'l-3', productId: null, quantity: 2 })]
    expect(remainingStock(items, product)).toBe(3)
  })

  it('goes negative when the order already over-reserves (caller decides how to react)', () => {
    expect(remainingStock([line({ quantity: 12 })], product)).toBe(-2)
  })

  it('subtracts litres exactly (3 - 2.2 is 0.8, not 0.7999...)', () => {
    expect(remainingStock([line({ quantity: 2.2 })], { id: 'p-1', qtyOnHand: 3 })).toBe(0.8)
  })
})

describe('planCompletionDraw', () => {
  it('draws the oldest lot first and freezes what the line actually cost', () => {
    const result = plan([line({ quantity: 3 })], [stocked('lot-old', 2), stocked('lot-new', 5)])
    if (!result.ok) throw new Error('expected ok')
    expect(result.items[0].costOfGoods).toBe(2 * 40_000 + 60_000)
    expect(result.movements.map((m) => [m.lotId, m.delta, m.reason])).toEqual([
      ['lot-old', -2, 'sale'],
      ['lot-new', -1, 'sale'],
    ])
    expect(result.movements[0]).toMatchObject({ refType: 'workOrder', refId: 'wo-1', deviceId: 'd-1', mode: 'admin' })
  })

  it('checks merged demand: two lines of 4 against 5 on the shelf is refused', () => {
    const result = plan([line({ quantity: 4 }), line({ id: 'l-2', quantity: 4 })], [stocked('lot-old', 5)])
    expect(result).toEqual({ ok: false, insufficientProductId: 'p-1' })
  })

  it('two lines of one product draw in turn, not both from the first lot', () => {
    const result = plan([line({ quantity: 2 }), line({ id: 'l-2', quantity: 2 })], [stocked('lot-old', 2), stocked('lot-new', 5)])
    if (!result.ok) throw new Error('expected ok')
    expect(result.items.map((i) => i.costOfGoods)).toEqual([80_000, 120_000])
  })

  it('lets the last 0.8 L be sold', () => {
    const result = plan([line({ quantity: 0.8 })], [stocked('lot-old', 3), movement({ delta: -2.2, lotId: 'lot-old', refId: 'wo-0' })])
    expect(result.ok).toBe(true)
  })

  it('prices stock no lot covers at the product cost, and still books a movement for it', () => {
    const shelfOnly = movement({ delta: 2, reason: 'opening', lotId: null, refType: 'manual', refId: null })
    const result = plan([line({ quantity: 2 })], [shelfOnly], 55_000)
    if (!result.ok) throw new Error('expected ok')
    expect(result.items[0].costOfGoods).toBe(110_000)
    expect(result.movements).toEqual([expect.objectContaining({ lotId: null, delta: -2, unitCost: 55_000 })])
  })

  it('does not take stock the ledger already shows out for this order, and keeps its booked cost', () => {
    const alreadyBooked = movement({ delta: -2, unitCost: 40_000, lotId: 'lot-old' })
    const result = plan([line({ quantity: 2 })], [stocked('lot-old', 2), alreadyBooked])
    if (!result.ok) throw new Error('expected ok')
    expect(result.movements).toEqual([])
    expect(result.items[0].costOfGoods).toBe(80_000)
  })

  it('draws only the part the ledger does not cover, splitting the cost across duplicate lines', () => {
    const partlyBooked = movement({ delta: -1, unitCost: 40_000, lotId: 'lot-old' })
    const result = plan([line({ quantity: 1 }), line({ id: 'l-2', quantity: 2 })], [stocked('lot-old', 1), stocked('lot-new', 5), partlyBooked])
    if (!result.ok) throw new Error('expected ok')
    expect(result.movements.map((m) => m.delta)).toEqual([-2])
    const costs = result.items.map((i) => i.costOfGoods ?? 0)
    expect(costs[0] + costs[1]).toBe(40_000 + 2 * 60_000)
  })

  it('leaves lines with no product untouched', () => {
    const labour = line({ id: 'l-9', productId: null })
    const result = plan([labour], [])
    if (!result.ok) throw new Error('expected ok')
    expect(result.items[0]).toBe(labour)
  })
})

describe('planRestore', () => {
  const completed = order({ id: 'wo-1', status: 'completed', completedAt: '2026-08-10T09:00:00.000Z', items: [line({ quantity: 3 })] })

  it('puts back what the ledger took out, at the average sold cost', () => {
    const ledger = [movement({ delta: -2, unitCost: 40_000 }), movement({ delta: -1, unitCost: 70_000, lotId: null })]
    expect(planRestore(completed, ledger, () => 0)).toEqual([{ productId: 'p-1', quantity: 3, unitCost: 50_000 }])
  })

  it('plans nothing once the stock is already back (a second void on another device)', () => {
    const ledger = [movement({ delta: -3 }), movement({ delta: 3, reason: 'sale-reversal' })]
    expect(planRestore(completed, ledger, () => 0)).toEqual([])
  })

  it('falls back to the lines only when the ledger has never seen the order', () => {
    const legacy = { ...completed, items: [line({ quantity: 2, costOfGoods: 90_000 }), line({ id: 'l-2', productId: null })] }
    expect(planRestore(legacy, [], () => 0)).toEqual([{ productId: 'p-1', quantity: 2, unitCost: 45_000 }])
  })

  it('builds the reversal movement dated when the order consumed the stock', () => {
    const m = restoreMovement({ productId: 'p-1', quantity: 3, unitCost: 50_000 }, 'lot-back', completed, stamp)
    expect(m).toMatchObject({ delta: 3, reason: 'sale-reversal', lotId: 'lot-back', occurredAt: '2026-08-10T09:00:00.000Z', refId: 'wo-1' })
  })
})
