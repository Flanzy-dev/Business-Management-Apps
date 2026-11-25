import { ReactNode, useEffect, useId, useMemo, useRef } from 'react'
import { X } from 'lucide-react'
import { IconButton } from './IconButton'
import { Button } from './Button'
import { useTranslation } from '../../lib/i18n'
import { hasOpenDialog, isTopDialog, pushDialog, removeDialog } from '../../lib/app/dialogStack'
import { translate } from '../../lib/i18n'
import { useConfirmStore } from '../../store/uiStores'

interface DialogProps {
  open: boolean
  onClose: () => void
  children: ReactNode
  title?: string
  size?: 'sm' | 'md' | 'lg' | 'xl'
  /** Set false for a dialog opened by a keyboard shortcut fired many times a
   *  day — at that frequency an entrance is friction, not polish. The only
   *  current opt-out is NewWorkOrderDialog (Ctrl+N). */
  animate?: boolean
  /** Whether a click on the dimmed area outside the panel closes the dialog
   *  (default true). Turn it off on any dialog that holds fields: on a touch
   *  screen one stray tap outside would otherwise throw away everything typed.
   *  Esc, the ✕ button and Cancel still close it. */
  closeOnScrimClick?: boolean
  /** The form holds edits not yet saved. Esc, ✕ and a scrim click then ask
   *  "Discard your changes?" before closing, so one stray key or tap doesn't
   *  throw away a half-filled form. (The form's own Cancel button still
   *  closes straight away: that one is a deliberate, labelled choice.)
   *  Work it out with useDraftBaseline. */
  dirty?: boolean
  /** The dialog's accessible name when it has no visible `title`. */
  ariaLabel?: string
}

const sizeStyles = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function Dialog({ open, onClose, children, title, size = 'md', animate = true, closeOnScrimClick = true, dirty = false, ariaLabel }: DialogProps) {
  const titleId = useId()
  const { t } = useTranslation()
  const panelRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const stackToken = useRef<object>({})
  // Always-latest ref so the effect below doesn't need `onClose` in its
  // deps — call sites pass an inline arrow function that gets a new
  // identity every render, and re-running this effect on every keystroke
  // would re-steal focus to the first field (see Dialog.tsx bug notes).
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty
  // Every dismissal that isn't the form's own Cancel goes through here.
  const requestCloseRef = useRef(() => {
    if (!dirtyRef.current) return onCloseRef.current()
    useConfirmStore.getState().request(
      {
        title: translate('common.discardChangesTitle'),
        message: translate('common.discardChangesMessage'),
        confirmLabel: translate('common.discardChangesConfirm'),
      },
      () => onCloseRef.current(),
    )
  })
  // The element focused just before opening, read while rendering: by the time
  // the effect below runs, a field with `autoFocus` inside the dialog has
  // already taken focus, and reading it there would make that field the
  // "opener" and lose the real one.
  const opener = useMemo(() => (open ? (document.activeElement as HTMLElement | null) : null), [open])

  useEffect(() => {
    if (!open) return

    // Remember the opener so focus can return to it on close.
    openerRef.current = opener
    // Move focus into the dialog body (not the header): first focusable
    // control there, else the panel itself. Scoped to the body so the header
    // close (✕) button — which sits before the body in DOM order — never
    // steals initial focus from the first form field. A field that asked for
    // focus itself (`autoFocus`: Quick Find, the amount received) already has
    // it, and keeps it.
    const panel = panelRef.current
    if (!panel?.contains(document.activeElement)) {
      const first = bodyRef.current?.querySelector<HTMLElement>(FOCUSABLE)
      ;(first ?? panel)?.focus()
    }

    // Only the topmost dialog answers Escape and the Tab trap (see dialogStack.ts).
    const token = stackToken.current
    pushDialog(token)

    const handleKeydown = (e: KeyboardEvent) => {
      if (!isTopDialog(token)) return
      if (e.key === 'Escape') {
        requestCloseRef.current()
        return
      }
      // Trap Tab inside the panel.
      if (e.key === 'Tab' && panel) {
        const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE))
        if (focusables.length === 0) {
          e.preventDefault()
          return
        }
        const firstEl = focusables[0]
        const lastEl = focusables[focusables.length - 1]
        const active = document.activeElement
        if (e.shiftKey && (active === firstEl || active === panel)) {
          e.preventDefault()
          lastEl.focus()
        } else if (!e.shiftKey && active === lastEl) {
          e.preventDefault()
          firstEl.focus()
        }
      }
    }

    document.addEventListener('keydown', handleKeydown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', handleKeydown)
      removeDialog(token)
      // Keep the page scroll-locked while another dialog is still open beneath.
      if (!hasOpenDialog()) document.body.style.overflow = ''
      // Hand focus back only if it went nowhere (the panel is gone, so focus
      // fell to <body>). When closing opened something that took focus on
      // purpose, such as the checkout catalog search after New order, leave it.
      const active = document.activeElement
      if (!active || active === document.body || panel?.contains(active)) openerRef.current?.focus()
    }
    // onClose is read through onCloseRef, so this only re-runs on open/close, not on every parent render.
  }, [open, opener])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-overlay flex items-center justify-center p-4">
      {/* Scrim */}
      <div
        className={`absolute inset-0${animate ? ' overlay-scrim-enter' : ''}`}
        style={{ backgroundColor: 'var(--overlay-scrim)', backdropFilter: 'blur(var(--blur-overlay))' }}
        onClick={closeOnScrimClick ? () => requestCloseRef.current() : undefined}
      />

      {/* Panel */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : ariaLabel}
        tabIndex={-1}
        className={`relative w-full ${sizeStyles[size]} bg-surface-card border border-border-2 rounded-radius-lg shadow-lg max-h-[85dvh] overflow-y-auto${animate ? ' overlay-panel-enter' : ''}`}
      >
        {title && (
          // Sticky, so ✕ stays in reach on a long form; dvh above keeps the
          // footer on screen when a tablet's keyboard is up.
          <div className="sticky top-0 z-10 bg-surface-card flex items-center justify-between px-5 pt-5 pb-1">
            <h2 id={titleId} className="font-display text-lg font-[540] text-fg-1">{title}</h2>
            <IconButton label={t('common.close')} onClick={() => requestCloseRef.current()}>
              <X size={18} />
            </IconButton>
          </div>
        )}
        <div ref={bodyRef} className="px-5 pt-3 pb-5 text-sm text-fg-2 leading-normal">
          {children}
        </div>
      </div>
    </div>
  )
}

export function DialogFooter({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`flex justify-end gap-3 mt-4 pt-3 px-5 pb-3 -mx-5 -mb-5 border-t border-border-1 ${className}`}>
      {children}
    </div>
  )
}

/**
 * The cancel/save button pair every add-or-edit dialog in the app ends with —
 * was hand-duplicated across 7 call sites. `confirmType: 'submit'` is the
 * escape hatch for a dialog whose fields sit inside a `<form onSubmit>`
 * (Companies/Technicians): pass no `onConfirm` there and let the native
 * submit fire it instead.
 */
export function DialogActions({
  onCancel,
  onConfirm,
  confirmLabel,
  confirmType = 'button',
  confirmDisabled,
}: {
  onCancel: () => void
  onConfirm?: () => void
  confirmLabel: string
  confirmType?: 'button' | 'submit'
  confirmDisabled?: boolean
}) {
  const { t } = useTranslation()
  return (
    <DialogFooter>
      <Button variant="ghost" onClick={onCancel}>
        {t('common.cancel')}
      </Button>
      <Button variant="primary" type={confirmType} onClick={confirmType === 'submit' ? undefined : onConfirm} disabled={confirmDisabled}>
        {confirmLabel}
      </Button>
    </DialogFooter>
  )
}
