import { beforeEach, describe, expect, it } from 'vitest'
import { completionToastText } from '../orders/completionToast'
import { useLanguageStore } from '../../store/languageStore'

const base = { orderNumber: 1001, orderNumberSuffix: undefined, total: 190_000, paymentMethod: 'cash' as const, paymentDueDate: null }

describe('completionToastText', () => {
  beforeEach(() => useLanguageStore.getState().setLanguage('en'))

  it('says money was received for a paid order', () => {
    const toast = completionToastText(base)
    expect(toast.title).toBe('Order completed')
    expect(toast.description).toContain('received')
  })

  it('never says "received" for an unpaid order, and names the due date', () => {
    const toast = completionToastText({ ...base, paymentMethod: 'pending', paymentDueDate: '2026-12-11' })
    expect(toast.title).toBe('Order completed, unpaid')
    expect(toast.description).not.toContain('received')
    expect(toast.description).toContain('still to collect')
    expect(toast.description).toContain('2026')
  })

  it('still reads as unpaid when no due date was set', () => {
    const toast = completionToastText({ ...base, paymentMethod: 'pending' })
    expect(toast.description).toContain('still to collect')
    expect(toast.description).not.toContain('due')
  })

  it('has an Indonesian unpaid wording that avoids "diterima"', () => {
    useLanguageStore.getState().setLanguage('id')
    const toast = completionToastText({ ...base, paymentMethod: 'pending', paymentDueDate: '2026-12-11' })
    expect(toast.title).toBe('Pesanan selesai, belum dibayar')
    expect(toast.description).not.toContain('diterima')
    expect(toast.description).toContain('masih ditagih')
  })
})
