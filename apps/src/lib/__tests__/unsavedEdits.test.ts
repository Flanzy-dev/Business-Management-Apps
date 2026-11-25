// The registry TabbedPage checks before a tab switch (src/lib/app/unsavedEdits.ts).
import { describe, it, expect } from 'vitest'
import { hasUnsavedEdits, setUnsaved } from '../app/unsavedEdits'

describe('unsavedEdits', () => {
  it('reports unsaved edits until every dirty form is clean again', () => {
    expect(hasUnsavedEdits()).toBe(false)
    setUnsaved('shop', true)
    setUnsaved('other', true)
    expect(hasUnsavedEdits()).toBe(true)
    setUnsaved('shop', false)
    expect(hasUnsavedEdits()).toBe(true)
    setUnsaved('other', false)
    expect(hasUnsavedEdits()).toBe(false)
  })

  it('treats marking a form clean twice as harmless', () => {
    setUnsaved('shop', false)
    setUnsaved('shop', false)
    expect(hasUnsavedEdits()).toBe(false)
  })
})
