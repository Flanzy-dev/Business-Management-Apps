// The "has this form changed?" test behind Dialog's discard guard (src/lib/app/formDraft.ts).
import { describe, it, expect } from 'vitest'
import { isDraftDirty, sameDraft } from '../app/formDraft'

describe('sameDraft', () => {
  it('compares plain drafts by value, ignoring key order', () => {
    expect(sameDraft({ name: 'Budi', phone: '', tags: ['a'] }, { tags: ['a'], phone: '', name: 'Budi' })).toBe(true)
    expect(sameDraft({ name: 'Budi' }, { name: 'Budi ' })).toBe(false)
    expect(sameDraft({ qty: 1 }, { qty: '1' })).toBe(false)
    expect(sameDraft({ items: [1, 2] }, { items: [2, 1] })).toBe(false)
    expect(sameDraft({ a: null }, { a: undefined })).toBe(false)
  })
})

describe('isDraftDirty', () => {
  it('is clean until the form is seeded, then dirty once anything changes', () => {
    expect(isDraftDirty({ name: 'x' }, null)).toBe(false)
    expect(isDraftDirty({ name: '' }, { name: '' })).toBe(false)
    expect(isDraftDirty({ name: 'B' }, { name: '' })).toBe(true)
  })

  it('is clean again when an edit is typed back to what it was', () => {
    expect(isDraftDirty({ name: 'Budi' }, { name: 'Budi' })).toBe(false)
  })
})
