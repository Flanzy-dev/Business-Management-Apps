// The expense kept across the "+ Add new supplier…" detour (src/lib/reports/expenseDraftStash.ts).
import { describe, it, expect } from 'vitest'
import { restoreWithVendor, stashExpenseDraft, takeExpenseDraft } from '../reports/expenseDraftStash'
import { initialExpenseDraft } from '../reports/expenseForm'

const typed = { ...initialExpenseDraft(new Date(2026, 10, 25)), description: 'Oli 20 liter', amount: '1250000', vendor: '', vendorMode: 'other' as const }

describe('expense draft stash', () => {
  it('gives the draft back once, so a later visit starts clean', () => {
    stashExpenseDraft({ draft: typed, editingId: null })
    expect(takeExpenseDraft()).toEqual({ draft: typed, editingId: null })
    expect(takeExpenseDraft()).toBeNull()
  })

  it('keeps everything typed and picks the new supplier as the vendor', () => {
    const restored = restoreWithVendor({ draft: typed, editingId: 'e-1' }, 'PT Sumber Oli')
    expect(restored).toMatchObject({ description: 'Oli 20 liter', amount: '1250000', vendor: 'PT Sumber Oli', vendorMode: 'select' })
  })

  it('restores the draft unchanged when no supplier came back, and nothing when nothing was stashed', () => {
    expect(restoreWithVendor({ draft: typed, editingId: null }, undefined)).toEqual(typed)
    expect(restoreWithVendor(null, 'PT Sumber Oli')).toBeNull()
  })
})
