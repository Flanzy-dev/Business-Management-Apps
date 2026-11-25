import { useMode } from '../../store/authStore'
import { canAccessRoute } from '../../lib/auth/permissions'
import { ROUTES } from '../../lib/app/routes'
import { useTranslation } from '../../lib/i18n'

function Row({ keys, label }: { keys: string[]; label: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-1.5">
      <span className="text-sm text-fg-2">{label}</span>
      <span className="flex gap-1 shrink-0">
        {keys.map((k) => (
          <kbd key={k} className="rounded border border-border-2 bg-bg-0 px-1.5 py-0.5 text-2xs font-mono text-fg-1">{k}</kbd>
        ))}
      </span>
    </div>
  )
}

/**
 * Every keyboard shortcut, built from routes.ts's own shortcut table (the
 * source useKeyboardShortcuts.ts binds from), so it can't drift. Shown in the
 * "?" cheatsheet (ShortcutsHelp) and on Settings' Shop tab, which used to
 * keep its own hand-written list. Nav rows are filtered by the current mode.
 */
export function ShortcutList() {
  const { t } = useTranslation()
  const mode = useMode()

  const navRows = ROUTES.filter((r) => r.shortcut && r.labelKey && canAccessRoute(mode, r.path))
  // A browser tab (a tablet on the LAN) keeps Ctrl+N and Ctrl+1–9 for its
  // own windows and tabs, so those rows only appear in the desktop app.
  const inDesktopApp = typeof window !== 'undefined' && !!window.electronAPI

  return (
    <div className="divide-y divide-border-1">
      {inDesktopApp && <Row keys={['Ctrl', 'N']} label={t('shortcuts.newOrder')} />}
      <Row keys={['Ctrl', 'K']} label={t('shortcuts.search')} />
      {inDesktopApp && navRows.map((r) => (
        <Row key={r.path} keys={['Ctrl', r.shortcut!.toUpperCase()]} label={t('shortcuts.goTo', { page: t(r.labelKey!) })} />
      ))}
      <Row keys={['F11']} label={t('shortcuts.fullscreen')} />
      <Row keys={['Esc']} label={t('shortcuts.closeDialog')} />
      <Row keys={['?']} label={t('shortcuts.showHelp')} />
    </div>
  )
}
