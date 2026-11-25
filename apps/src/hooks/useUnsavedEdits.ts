import { useEffect, useId } from 'react'
import { setUnsaved } from '../lib/app/unsavedEdits'

/** Tells TabbedPage this on-page form holds unsaved edits, so switching tabs
 *  asks first (src/lib/app/unsavedEdits.ts). Cleared on unmount. */
export function useUnsavedEdits(dirty: boolean): void {
  const id = useId()
  useEffect(() => {
    setUnsaved(id, dirty)
    return () => setUnsaved(id, false)
  }, [id, dirty])
}
