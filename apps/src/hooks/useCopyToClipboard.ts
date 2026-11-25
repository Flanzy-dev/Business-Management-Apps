import { useEffect, useRef, useState } from 'react'

export type CopyState = 'idle' | 'copied' | 'failed'

/**
 * Copies text and reports whether it really landed on the clipboard.
 *
 * LAN tablets load the app over plain `http://`, which is not a secure context:
 * there `navigator.clipboard` is undefined, and the old `?.writeText(...)` calls
 * did nothing while the button still said "Done". For a one-time recovery code
 * that is the difference between saved and lost. So: the async Clipboard API
 * where it exists, else the legacy copy command (which still works over http),
 * and `false` when neither did.
 */
export async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to the legacy path (e.g. permission denied).
    }
  }
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  const previous = document.activeElement as HTMLElement | null
  area.select()
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  area.remove()
  previous?.focus()
  return ok
}

/** `copy(text)` plus a state that says "copied" or "failed" for a moment, for
 *  a Copy button's label. */
export function useCopyToClipboard(resetMs = 2000) {
  const [state, setState] = useState<CopyState>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  const copy = async (text: string) => {
    const ok = await copyText(text)
    setState(ok ? 'copied' : 'failed')
    if (timer.current) clearTimeout(timer.current)
    // A failure stays up until the next try: the user has to copy by hand.
    if (ok) timer.current = setTimeout(() => setState('idle'), resetMs)
  }

  const reset = () => setState('idle')

  return { state, copy, reset }
}
