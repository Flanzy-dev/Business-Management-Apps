// Shaping shared by the report charts (src/lib/reports/chartData.ts).
import { describe, it, expect } from 'vitest'
import { hasAnyValue, topWithOther } from '../reports/chartData'

describe('hasAnyValue', () => {
  it('is false for no rows or all-zero rows', () => {
    expect(hasAnyValue([] as { a: number }[], ['a'])).toBe(false)
    expect(hasAnyValue([{ a: 0, b: 0 }, { a: 0, b: 0 }], ['a', 'b'])).toBe(false)
  })

  it('is true once any listed key has a value', () => {
    expect(hasAnyValue([{ a: 0, b: 0 }, { a: 0, b: 3 }], ['a', 'b'])).toBe(true)
    expect(hasAnyValue([{ a: 0, b: 3 }], ['a'])).toBe(false)
  })
})

describe('topWithOther', () => {
  const rows = [
    { label: 'Oil', value: 50 },
    { label: 'Filters', value: 30 },
    { label: 'Tyres', value: 0 },
    { label: 'Brakes', value: 10 },
    { label: 'Wipers', value: 5 },
    { label: 'Bulbs', value: 3 },
    { label: 'Belts', value: 2 },
  ]

  it('keeps the largest and sums the rest into Other', () => {
    expect(topWithOther(rows, 5, 'Other')).toEqual([
      { label: 'Oil', value: 50 },
      { label: 'Filters', value: 30 },
      { label: 'Brakes', value: 10 },
      { label: 'Wipers', value: 5 },
      { label: 'Other', value: 5 },
    ])
  })

  it('leaves a short list alone, minus its zero rows', () => {
    expect(topWithOther(rows.slice(0, 4), 5, 'Other')).toEqual([
      { label: 'Oil', value: 50 },
      { label: 'Filters', value: 30 },
      { label: 'Brakes', value: 10 },
    ])
  })
})
