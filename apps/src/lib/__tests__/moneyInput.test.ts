import { describe, expect, it } from 'vitest'
import { caretAfterFormat, formatMoneyDigits, pastedMoneyDigits, sanitizeMoneyDigits } from '../format/moneyInput'

describe('sanitizeMoneyDigits', () => {
  it('keeps digits only, so typed separators and letters vanish', () => {
    expect(sanitizeMoneyDigits('185.000')).toBe('185000')
    expect(sanitizeMoneyDigits('Rp 1,850,000')).toBe('1850000')
    expect(sanitizeMoneyDigits('12a3')).toBe('123')
  })

  it('drops leading zeros but keeps a lone zero and an empty field', () => {
    expect(sanitizeMoneyDigits('007')).toBe('7')
    expect(sanitizeMoneyDigits('0')).toBe('0')
    expect(sanitizeMoneyDigits('')).toBe('')
  })

  it('caps the length so the value stays exact', () => {
    expect(sanitizeMoneyDigits('1'.repeat(20))).toHaveLength(12)
  })
})

describe('formatMoneyDigits', () => {
  it('groups thousands the way the rest of the app shows rupiah', () => {
    expect(formatMoneyDigits('185000')).toBe('185.000')
    expect(formatMoneyDigits('1850000')).toBe('1.850.000')
    expect(formatMoneyDigits('950')).toBe('950')
    expect(formatMoneyDigits('')).toBe('')
  })

  it('rounds a fractional draft seeded from a stored number instead of reading it as 15005', () => {
    expect(formatMoneyDigits('1500.5')).toBe('1.501')
    expect(formatMoneyDigits('185000.0')).toBe('185.000')
  })
})

describe('pastedMoneyDigits', () => {
  it('reads a grouped paste as thousands', () => {
    expect(pastedMoneyDigits('185.000')).toBe('185000')
    expect(pastedMoneyDigits('1,850,000')).toBe('1850000')
    expect(pastedMoneyDigits('Rp 1.850.000')).toBe('1850000')
  })

  it('rounds a pasted fraction instead of reading it as more zeros', () => {
    expect(pastedMoneyDigits('185.50')).toBe('186')
    expect(pastedMoneyDigits('185,4')).toBe('185')
    expect(pastedMoneyDigits('1.850.000,25')).toBe('1850000')
  })

  it('passes a plain number straight through', () => {
    expect(pastedMoneyDigits('185000')).toBe('185000')
  })
})

describe('caretAfterFormat', () => {
  it('puts the caret after the same digit it was after before regrouping', () => {
    // "1.850.000" with 2 digits before the caret: after the "8".
    expect(caretAfterFormat('1.850.000', 2)).toBe(3)
  })

  it('handles the ends', () => {
    expect(caretAfterFormat('1.850.000', 0)).toBe(0)
    expect(caretAfterFormat('1.850.000', 7)).toBe(9)
    expect(caretAfterFormat('', 3)).toBe(0)
  })
})
