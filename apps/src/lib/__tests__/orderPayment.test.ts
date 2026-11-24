// Whether an order has been paid (src/lib/orders/orderPayment.ts). The rule
// every screen reads: a debt is a completed order still marked 'pending'. An
// open order is 'pending' too, and a voided one may be, and neither is a debt.
import { describe, it, expect } from 'vitest'
import type { WorkOrder } from '../../store/workOrderStore'
import {
  paymentState,
  isUnpaid,
  settlesOnCompletion,
  paymentMethodKey,
  settledMethodKey,
  changeFromReceived,
  changeToHandBack,
  defaultPaymentDueDate,
} from '../orders/orderPayment'
import { order } from './helpers/vehicleFixtures'

const STATUSES: WorkOrder['status'][] = ['open', 'completed', 'cancelled']
const METHODS: WorkOrder['paymentMethod'][] = ['pending', 'cash', 'qris', 'card', 'check']

describe('paymentState', () => {
  const expected: Record<WorkOrder['status'], (m: WorkOrder['paymentMethod']) => string> = {
    open: () => 'open',
    completed: m => (m === 'pending' ? 'unpaid' : 'paid'),
    cancelled: () => 'void',
  }

  for (const status of STATUSES) {
    for (const paymentMethod of METHODS) {
      it(`${status} + ${paymentMethod} is ${expected[status](paymentMethod)}`, () => {
        const o = { status, paymentMethod }
        expect(paymentState(o)).toBe(expected[status](paymentMethod))
        expect(isUnpaid(o)).toBe(status === 'completed' && paymentMethod === 'pending')
      })
    }
  }
})

describe('settlesOnCompletion', () => {
  it('only "invoice later" leaves a debt', () => {
    expect(METHODS.filter(m => !settlesOnCompletion(m))).toEqual(['pending'])
  })
})

describe('method keys', () => {
  it('reads every stored method, pending included, for a receipt', () => {
    expect(paymentMethodKey('pending')).toBe('paymentPending')
    expect(paymentMethodKey('cash')).toBe('paymentCash')
    expect(paymentMethodKey('check')).toBe('paymentCheck')
  })

  it('names how an order was settled, or nothing when it was not', () => {
    expect(settledMethodKey({ paymentMethod: 'qris' })).toBe('paymentQris')
    expect(settledMethodKey({ paymentMethod: 'pending' })).toBeNull()
  })
})

describe('change', () => {
  it('is the raw difference while the cashier types: negative means short', () => {
    expect(changeFromReceived(120_000, 100_000)).toBe(20_000)
    expect(changeFromReceived(80_000, 100_000)).toBe(-20_000)
    expect(changeFromReceived(null, 100_000)).toBe(0)
  })

  it('hands back change only on a cash sale with an amount recorded, never negative', () => {
    expect(changeToHandBack(order({ paymentMethod: 'cash', amountReceived: 150_000, total: 125_000 }))).toBe(25_000)
    expect(changeToHandBack(order({ paymentMethod: 'cash', amountReceived: 100_000, total: 125_000 }))).toBe(0)
    expect(changeToHandBack(order({ paymentMethod: 'cash', amountReceived: null, total: 125_000 }))).toBeNull()
    expect(changeToHandBack(order({ paymentMethod: 'qris', amountReceived: 150_000, total: 125_000 }))).toBeNull()
  })
})

describe('defaultPaymentDueDate', () => {
  it('adds the term in days, as a YYYY-MM-DD string', () => {
    expect(defaultPaymentDueDate(new Date(2026, 5, 20), 14)).toBe('2026-07-04')
  })

  it('counts calendar days across a month end in local time', () => {
    expect(defaultPaymentDueDate(new Date(2026, 0, 31, 23, 30), 1)).toBe('2026-02-01')
  })
})
