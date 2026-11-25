// The one stock reading behind inventory badges (src/lib/inventory/stockLedger.ts's stockLevel).
import { describe, it, expect } from 'vitest'
import { stockLevel } from '../inventory/stockLedger'

describe('stockLevel', () => {
  it('reads oversold, out, low and ok', () => {
    expect(stockLevel({ qtyOnHand: -1, reorderPoint: 2 })).toBe('oversold')
    expect(stockLevel({ qtyOnHand: 0, reorderPoint: 2 })).toBe('out')
    expect(stockLevel({ qtyOnHand: 0, reorderPoint: 0 })).toBe('out')
    expect(stockLevel({ qtyOnHand: 2, reorderPoint: 2 })).toBe('low')
    expect(stockLevel({ qtyOnHand: 0.5, reorderPoint: 1 })).toBe('low')
    expect(stockLevel({ qtyOnHand: 3, reorderPoint: 2 })).toBe('ok')
    expect(stockLevel({ qtyOnHand: 3, reorderPoint: 0 })).toBe('ok')
  })
})
