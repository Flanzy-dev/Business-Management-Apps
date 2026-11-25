import { useId, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Tabs, tabIdFor } from '../ui/Tabs'
import { resolveTab, withTab } from '../../lib/app/navigation'
import { hasUnsavedEdits } from '../../lib/app/unsavedEdits'
import { useConfirmStore } from '../../store/uiStores'
import { useTranslation } from '../../lib/i18n'

export interface PageTab {
  value: string
  label: string
  render: () => ReactNode
}

/**
 * One sidebar item holding several sections as tabs — Customers · Companies,
 * Appointments · Reminders, Products · Services · Suppliers. Each section is
 * the page it used to be, with its own header and main action, rendered under
 * a row of tabs. The active tab is `?tab=` (src/lib/app/navigation.ts), so the old
 * paths in ROUTE_ALIASES and links from other pages land on the right one.
 *
 * `tabs` must already be filtered to what this mode may see: a tab left out
 * can't be reached by URL either, it falls back to the first tab.
 */
export function TabbedPage({ tabs }: { tabs: PageTab[] }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const active = resolveTab(
    searchParams,
    tabs.map((tab) => tab.value),
    tabs[0].value
  )
  const current = tabs.find((tab) => tab.value === active) ?? tabs[0]
  const panelId = useId()
  const { t } = useTranslation()
  const requestConfirm = useConfirmStore((s) => s.request)

  // Switching tabs unmounts the section, so a half-filled on-page form
  // (Settings' Shop details) asks first, like a dirty dialog does.
  const switchTo = (value: string) => {
    const go = () => setSearchParams(withTab(value))
    if (!hasUnsavedEdits()) return go()
    requestConfirm(
      { title: t('common.discardChangesTitle'), message: t('common.discardChangesMessage'), confirmLabel: t('common.discardChangesConfirm'), tone: 'danger' },
      go
    )
  }

  return (
    <div>
      <Tabs
        className="mb-6"
        variant="pill"
        value={active}
        panelId={panelId}
        onChange={switchTo}
        tabs={tabs.map(({ value, label }) => ({ value, label }))}
      />
      {/* Keyed so switching tabs starts the section fresh (its search box,
          open dialogs), as navigating between the old pages did. */}
      <div key={current.value} role="tabpanel" id={panelId} aria-labelledby={tabIdFor(panelId, current.value)}>
        {current.render()}
      </div>
    </div>
  )
}
