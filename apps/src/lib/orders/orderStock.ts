// Everything a work order does to stock, as pure plans the ops layer applies.
// No store access: callers pass the ledger, the lots and the product costs in,
// and src/lib/ops/orderOps.ts writes what comes back.
//
// The rule this module owns: the stock ledger, not the order's status, decides
// what an order has taken and what it still owes back. Completing appends
// 'sale' movements and voiding or deleting appends 'sale-reversal' ones, but
// the order row is last-write-wins across devices while the ledger is
// append-only. A tablet that hadn't pulled the completion yet can push the
// order back as 'open'; a second completion then must not take the stock
// again, and a second void must not put it back twice. So every plan here
// starts from what the ledger already records for the order
// (recordedStockForOrder).
import type { StockLot } from '../../store/stockLotStore'
import type { StockMovement } from '../../store/stockMovementStore'
import type { WorkOrder, WorkOrderItem } from '../../store/workOrderStore'
import { drawFifo, type LotBalance } from '../inventory/inventoryCosting'
import { roundQty } from '../inventory/quantity'
import { hydrateLots, qtyOnHand } from '../inventory/stockLedger'

/** A movement ready for addMovements (the store stamps id and createdAt). */
export type NewMovement = Omit<StockMovement, 'id' | 'createdAt'>

/** Who wrote a movement: this device and the mode it was in. */
export type MovementStamp = Pick<StockMovement, 'deviceId' | 'mode'>

/** What the ledger holds for one product on one work order. */
export interface RecordedStock {
  /** Quantity currently out of stock on this order's account: −Σ delta over
   *  every movement tied to it. Positive means taken and not yet put back. */
  netOut: number
  /** Quantity the 'sale' movements took, and what it cost (whole Rupiah) —
   *  what a restore puts back, and at what price. */
  soldQty: number
  soldCost: number
}

/** The ledger's record of one work order, per product. A product the order
 *  never moved has no entry; an empty map means the ledger knows nothing of
 *  this order (never completed, or completed before the ledger existed). */
export function recordedStockForOrder(movements: StockMovement[], orderId: string): Map<string, RecordedStock> {
  const byProduct = new Map<string, RecordedStock>()
  for (const m of movements) {
    if (m.refType !== 'workOrder' || m.refId !== orderId) continue
    const entry = byProduct.get(m.productId) ?? { netOut: 0, soldQty: 0, soldCost: 0 }
    entry.netOut -= m.delta
    if (m.reason === 'sale') {
      entry.soldQty += -m.delta
      entry.soldCost += Math.round(-m.delta * m.unitCost)
    }
    byProduct.set(m.productId, entry)
  }
  for (const entry of byProduct.values()) {
    entry.netOut = roundQty(entry.netOut)
    entry.soldQty = roundQty(entry.soldQty)
  }
  return byProduct
}

/** Split a whole-Rupiah `total` across lines in proportion to `quantities`,
 *  the last line taking the rounding remainder so the parts always sum to
 *  `total` exactly. */
export function allocateCost(total: number, quantities: number[]): number[] {
  const sum = quantities.reduce((a, b) => a + b, 0)
  if (sum <= 0) return quantities.map(() => 0)
  let left = total
  return quantities.map((q, i) => {
    if (i === quantities.length - 1) return left
    const share = Math.round((total * q) / sum)
    left -= share
    return share
  })
}

/** Total quantity per product across an order's product-linked lines, merging
 *  duplicate lines of one product. */
function demandByProduct(items: WorkOrderItem[]): Map<string, number> {
  const demand = new Map<string, number>()
  for (const item of items) {
    if (!item.productId) continue
    demand.set(item.productId, roundQty((demand.get(item.productId) ?? 0) + item.quantity))
  }
  return demand
}

/**
 * How much more of `product` this order can still take: stock on hand minus the
 * quantity already reserved by the order's own lines. Merges duplicate lines of
 * the same product, so adding one product across several lines can't sell past
 * what's on the shelf. The checkout catalog uses it to disable a tile and the
 * line editor to cap a quantity; planCompletionDraw stays the last-line guard.
 */
export function remainingStock(items: WorkOrderItem[], product: { id: string; qtyOnHand: number }): number {
  return roundQty(product.qtyOnHand - (demandByProduct(items).get(product.id) ?? 0))
}

export interface CompletionDrawInput {
  /** The order being completed, with the lines to cost. */
  order: WorkOrder
  /** The full ledger, read once by the caller before anything is written. */
  movements: StockMovement[]
  /** A product's lots, oldest first (stockLotStore.getLotsByProduct). */
  lotsOf: (productId: string) => StockLot[]
  /** A product's own cost price, for stock no lot covers (0 when unknown). */
  costPriceOf: (productId: string) => number
  /** When the stock left: the order's completion time. */
  occurredAt: string
  stamp: MovementStamp
}

export type CompletionDraw =
  | {
      ok: true
      /** The order's lines with costOfGoods frozen onto every product line. */
      items: WorkOrderItem[]
      /** The 'sale' movements to append, in one addMovements call, before the status change. */
      movements: NewMovement[]
    }
  | { ok: false; insufficientProductId: string }

/**
 * Plans the stock side of completing an order: which lots each product line
 * draws from (FIFO), the 'sale' movements that record it, and what every line
 * actually cost, frozen onto the line so a later cost-price edit can never move
 * this order's P&L.
 *
 * Only what the ledger doesn't already show out for this order is drawn. Stock
 * an earlier attempt or another device already booked keeps the cost it was
 * booked at. Refuses, changing nothing, when a product's merged demand
 * (duplicate lines summed) exceeds what is on the shelf.
 */
export function planCompletionDraw(input: CompletionDrawInput): CompletionDraw {
  const { order, movements, lotsOf, costPriceOf, occurredAt, stamp } = input
  const recorded = recordedStockForOrder(movements, order.id)
  const demand = demandByProduct(order.items)

  for (const [productId, required] of demand) {
    const alreadyOut = Math.max(0, recorded.get(productId)?.netOut ?? 0)
    const stillNeeded = roundQty(required - alreadyOut)
    if (stillNeeded > qtyOnHand(movements, productId)) return { ok: false, insufficientProductId: productId }
  }

  const newMovements: NewMovement[] = []
  // Scoped to this one plan, so two lines of one product draw in turn from the
  // same opening lots instead of both drawing the first lot.
  const workingLots = new Map<string, LotBalance[]>()

  /** Draws `qty` of one product from its FIFO lots, appending the movements;
   *  returns what it cost, in whole Rupiah. */
  function drawProduct(productId: string, qty: number): number {
    if (!workingLots.has(productId)) workingLots.set(productId, hydrateLots(lotsOf(productId), movements))
    const lots = workingLots.get(productId)!
    const draw = drawFifo(lots, qty)
    for (const c of draw.consumptions) {
      const lot = lots.find((l) => l.id === c.lotId)
      if (lot) lot.qtyRemaining = roundQty(lot.qtyRemaining - c.quantity)
      newMovements.push(saleMovement(productId, -c.quantity, c.lotId, c.unitCost))
    }
    // Stock with no lot behind it (rows predating lot costing, or an addition
    // with no purchase recorded) is priced at the product's own cost rather
    // than at zero, and still gets a movement, so the ledger accounts for the
    // full quantity sold.
    const fallbackCost = costPriceOf(productId)
    if (draw.shortfallQty > 0) newMovements.push(saleMovement(productId, -draw.shortfallQty, null, fallbackCost))
    return draw.cost + Math.round(draw.shortfallQty * fallbackCost)
  }

  function saleMovement(productId: string, delta: number, lotId: string | null, unitCost: number): NewMovement {
    return { productId, delta, reason: 'sale', lotId, unitCost, refType: 'workOrder', refId: order.id, occurredAt, ...stamp }
  }

  // Products the ledger already shows (partly) out: cost the covered part at its
  // booked price, draw only the rest, and split the total across the lines.
  const costByItemId = new Map<string, number>()
  for (const [productId, rec] of recorded) {
    if (rec.netOut <= 0) continue
    const lines = order.items.filter((item) => item.productId === productId)
    if (lines.length === 0) continue
    const required = demand.get(productId) ?? 0
    const covered = Math.min(required, rec.netOut)
    const coveredCost = rec.soldQty > 0 ? Math.round((rec.soldCost * covered) / rec.soldQty) : 0
    const totalCost = coveredCost + drawProduct(productId, roundQty(required - covered))
    const shares = allocateCost(totalCost, lines.map((item) => item.quantity))
    lines.forEach((item, i) => costByItemId.set(item.id, shares[i]))
  }

  const items = order.items.map((item) => {
    if (!item.productId) return item
    const booked = costByItemId.get(item.id)
    return { ...item, costOfGoods: booked ?? drawProduct(item.productId, item.quantity) }
  })
  return { ok: true, items, movements: newMovements }
}

/** One product's worth of stock to put back: a new lot of `quantity` at `unitCost`. */
export interface RestoreEntry {
  productId: string
  quantity: number
  unitCost: number
}

/**
 * Plans putting a completed order's stock back (void or delete): exactly what
 * the ledger says this order took out and hasn't returned, at the average cost
 * it was sold at. Reading the order's current lines instead would restore the
 * wrong quantities after a sync changed the row, and a second device voiding
 * the same order would put the stock back twice. An order already restored
 * plans nothing.
 *
 * Only when the ledger has no record of the order at all (it was completed
 * before the ledger existed, when stock left through a stored counter) are the
 * lines the source, priced at their frozen costOfGoods.
 */
export function planRestore(
  order: WorkOrder,
  movements: StockMovement[],
  costPriceOf: (productId: string) => number
): RestoreEntry[] {
  const recorded = recordedStockForOrder(movements, order.id)
  if (recorded.size > 0) {
    const entries: RestoreEntry[] = []
    for (const [productId, rec] of recorded) {
      if (rec.netOut <= 0) continue
      const unitCost = rec.soldQty > 0 ? Math.round(rec.soldCost / rec.soldQty) : costPriceOf(productId)
      entries.push({ productId, quantity: rec.netOut, unitCost })
    }
    return entries
  }
  return order.items
    .filter((item): item is WorkOrderItem & { productId: string } => !!item.productId && item.quantity > 0)
    .map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
      unitCost: item.costOfGoods != null ? Math.round(item.costOfGoods / item.quantity) : costPriceOf(item.productId),
    }))
}

/** When restored stock re-enters FIFO: the moment the order consumed it, not
 *  behind everything bought since. */
export function restoreReceivedAt(order: WorkOrder): string {
  return order.completedAt ?? order.createdAt
}

/** The 'sale-reversal' movement for one restored entry, tied to the new lot
 *  its stock went back into. */
export function restoreMovement(entry: RestoreEntry, lotId: string, order: WorkOrder, stamp: MovementStamp): NewMovement {
  return {
    productId: entry.productId,
    delta: entry.quantity,
    reason: 'sale-reversal',
    lotId,
    unitCost: entry.unitCost,
    refType: 'workOrder',
    refId: order.id,
    occurredAt: restoreReceivedAt(order),
    ...stamp,
  }
}
