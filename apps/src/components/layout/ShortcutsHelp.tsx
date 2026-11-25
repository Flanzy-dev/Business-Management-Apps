import { useShortcutsHelpStore } from '../../store/uiStores'
import { useTranslation } from '../../lib/i18n'
import { Dialog } from '../ui/Dialog'
import { ShortcutList } from './ShortcutList'

/**
 * The keyboard-shortcut cheatsheet ("?") — the app had no discoverability
 * surface at all, so Ctrl+N (its most-repeated action) was unlearnable. The
 * rows themselves are ShortcutList, shared with Settings.
 */
export function ShortcutsHelp() {
  const { t } = useTranslation()
  const open = useShortcutsHelpStore((s) => s.open)
  const setOpen = useShortcutsHelpStore((s) => s.setOpen)

  return (
    <Dialog open={open} onClose={() => setOpen(false)} title={t('shortcuts.title')} size="sm">
      <p className="mb-3 text-xs text-fg-3">{t('shortcuts.hint')}</p>
      <ShortcutList />
    </Dialog>
  )
}
