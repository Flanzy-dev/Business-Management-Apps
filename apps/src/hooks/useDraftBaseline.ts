import { useCallback, useState } from 'react'
import { isDraftDirty } from '../lib/app/formDraft'

/**
 * Remembers what a form opened with, for Dialog's `dirty` prop.
 *
 *   const { markClean, isDirty } = useDraftBaseline<Draft>()
 *   // wherever the form seeds its draft:
 *   const seed = draftFrom(editing); setDraft(seed); markClean(seed)
 *   <Dialog dirty={isDirty(draft)} …>
 */
export function useDraftBaseline<T>() {
  const [baseline, setBaseline] = useState<T | null>(null)
  const markClean = useCallback((value: T) => setBaseline(value), [])
  const isDirty = (draft: T) => isDraftDirty(draft, baseline)
  return { markClean, isDirty }
}
