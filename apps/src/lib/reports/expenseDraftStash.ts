// Holds a half-typed expense while the user detours to Suppliers to add the
// vendor ("+ Add new supplier…"). The detour navigates away, which unmounts
// the Expenses page and its form; without this the date, amount and
// description typed so far were gone when the form reopened with only the new
// supplier filled in.
//
// In memory on purpose: the trip is one in-app navigation there and back, so
// nothing needs to survive a reload, and nothing lingers in storage or sync.
import type { ExpenseDraft } from './expenseForm'

export interface StashedExpense {
  draft: ExpenseDraft
  /** The expense being edited when the detour began, or null for a new one. */
  editingId: string | null
}

let stashed: StashedExpense | null = null

export function stashExpenseDraft(entry: StashedExpense): void {
  stashed = entry
}

/** The stashed draft, once: taking it clears it, so a later visit starts clean. */
export function takeExpenseDraft(): StashedExpense | null {
  const entry = stashed
  stashed = null
  return entry
}

/** The draft to reopen with: the stashed one with the new supplier picked as
 *  its vendor, or null when there is nothing to restore. */
export function restoreWithVendor(entry: StashedExpense | null, vendor: string | undefined): ExpenseDraft | null {
  if (!entry) return null
  return vendor ? { ...entry.draft, vendor, vendorMode: 'select' } : entry.draft
}
