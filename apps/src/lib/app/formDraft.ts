// Whether a form's draft still matches what it opened with: the test behind
// Dialog's "Discard your changes?" guard (Dialog.tsx's `dirty`).

/** Deep equality for plain form drafts: strings, numbers, booleans, null,
 *  arrays and plain objects. Key order doesn't matter. */
export function sameDraft(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => sameDraft(item, b[i]))
  }
  const ra = a as Record<string, unknown>
  const rb = b as Record<string, unknown>
  const keys = new Set([...Object.keys(ra), ...Object.keys(rb)])
  for (const key of keys) {
    if (!sameDraft(ra[key], rb[key])) return false
  }
  return true
}

/** True once the draft differs from its baseline. No baseline yet (the form
 *  hasn't been seeded) counts as clean, so a dialog never asks before it has
 *  shown anything. */
export function isDraftDirty<T>(draft: T, baseline: T | null): boolean {
  return baseline !== null && !sameDraft(draft, baseline)
}
