import { useState, useEffect, useMemo } from 'react'
import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  Calendar,
  ClipboardList,
  Car,
  Users,
  Package,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  User,
  LogOut,
  Settings,
  Keyboard,
  ArrowLeftRight,
  type LucideIcon,
} from 'lucide-react'
import { DropdownMenu } from '../ui/DropdownMenu'
import { useModeSwitch } from '../../hooks/useModeSwitch'
import { canAccessRoute, type Mode } from '../../lib/auth/permissions'
import { ROUTES } from '../../lib/app/routes'
import { useTranslation } from '../../lib/i18n'
import { APP_VERSION } from '../../lib/app/environment'
import { SyncStatusIndicator } from './SyncStatusIndicator'

// Icons are kept here rather than in src/lib/app/routes.ts on purpose — that
// file has zero imports so a Node-only test can read it without pulling in
// lucide-react (see its header comment).
const NAV_ICONS: Record<string, LucideIcon> = {
  '/': LayoutDashboard,
  '/work-orders': ClipboardList,
  '/schedule': Calendar,
  '/vehicles': Car,
  '/customers': Users,
  '/inventory': Package,
  '/reports': BarChart3,
}

type NavEntry = { divider: true } | { path: string; labelKey: string; icon: LucideIcon }

/** Sidebar entries filtered by canAccessRoute (src/lib/auth/permissions.ts) —
 *  the same predicate the route guard and keyboard shortcuts use, so the
 *  sidebar never offers a link RequireAdmin would bounce. A divider is drawn
 *  wherever routes.ts's `section` changes between two consecutive *visible*
 *  items, so a section entirely filtered out for Worker mode just never gets
 *  a divider rather than leaving one stranded. */
function visibleNavigation(mode: Mode): NavEntry[] {
  const visible = ROUTES.filter((r) => r.labelKey && canAccessRoute(mode, r.path))
  const entries: NavEntry[] = []
  visible.forEach((route, i) => {
    if (i > 0 && route.section !== visible[i - 1].section) entries.push({ divider: true })
    entries.push({ path: route.path, labelKey: route.labelKey!, icon: NAV_ICONS[route.path] })
  })
  return entries
}

// Below this the sidebar starts collapsed to its icon rail and the topbar sheds
// its labels, so the shell stays usable on a shop-floor tablet. Matches
// Tailwind's `lg`, which the classNames below use for the same cutoff.
const WIDE_VIEWPORT = '(min-width: 1024px)'

const isWideViewport = () => (typeof window === 'undefined' || !window.matchMedia ? true : window.matchMedia(WIDE_VIEWPORT).matches)

/**
 * The app's left rail: wordmark, filtered navigation, collapse toggle, the
 * operator-identity footer (a click opens its menu, which holds Switch mode —
 * see useModeSwitch), and the sync status footer. Owns its
 * own expanded/collapsed state (and the viewport-crossing effect that
 * follows it) and its profile-dropdown state — Layout.tsx needs neither for
 * anything else.
 */
export function Sidebar({
  mode,
  isAdmin,
  adminUsername,
  onOpenSettings,
  onOpenProfile,
  onOpenShortcuts,
  onSwitchAccount,
}: {
  mode: Mode
  isAdmin: boolean
  adminUsername: string | null
  onOpenSettings: () => void
  onOpenProfile: () => void
  onOpenShortcuts: () => void
  onSwitchAccount: () => void
}) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(isWideViewport)
  const modeSwitch = useModeSwitch()

  const navigation = useMemo(() => visibleNavigation(mode), [mode])

  // Follow the viewport across the breakpoint, but only on an actual crossing —
  // so a manual collapse/expand sticks until the window is genuinely resized.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const query = window.matchMedia(WIDE_VIEWPORT)
    const handleChange = (e: MediaQueryListEvent) => setExpanded(e.matches)
    query.addEventListener('change', handleChange)
    return () => query.removeEventListener('change', handleChange)
  }, [])

  // A double-click also selects the "Worker"/"Admin" label - clear it so a
  // toast/dialog doesn't open over a highlighted word.
  return (
    <aside
      className={`${expanded ? 'w-56' : 'w-16'} flex-shrink-0 bg-bg-0 border-r border-border-1 flex flex-col transition-[width] duration-med ease-out motion-reduce:transition-none`}
    >
      {/* Header — plain-type wordmark, no logo mark (DESIGN_SYSTEM.md §3/§6) */}
      <div className={`p-4 border-b border-border-1 flex items-center ${expanded ? 'gap-3' : 'justify-center'}`}>
        {expanded ? (
          <p className="font-display font-semibold text-md tracking-wide text-fg-1 whitespace-nowrap overflow-hidden">
            SURYA<span className="text-accent">BARU</span>
          </p>
        ) : (
          <span className="font-display font-semibold text-md tracking-wide text-accent">SB</span>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
        {navigation.map((item, index) => {
          if ('divider' in item) {
            return <div key={index} className="h-px bg-border-1 my-2 mx-1" />
          }
          const Icon = item.icon
          return (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center gap-2.5 h-[34px] coarse:h-[44px] px-2.5 rounded-radius-sm transition-colors duration-fast ease-out focus-ring ${
                  expanded ? '' : 'justify-center'
                } ${isActive ? 'bg-accent-muted text-accent font-medium' : 'text-fg-2 font-normal hover:bg-bg-3 hover:text-fg-1'}`
              }
              title={!expanded ? t(item.labelKey) : undefined}
            >
              <Icon size={17} className="flex-shrink-0" />
              {expanded && <span className="text-sm whitespace-nowrap">{t(item.labelKey)}</span>}
            </NavLink>
          )
        })}
      </nav>

      {/* Collapse/Expand Button */}
      <div className="p-2.5 border-t border-border-1">
        <button
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          className={`w-full flex items-center gap-2.5 h-[34px] coarse:h-[44px] px-2.5 rounded-radius-sm text-fg-2 hover:text-fg-1 hover:bg-bg-3 transition-colors duration-fast ease-out focus-ring ${
            expanded ? '' : 'justify-center'
          }`}
          title={expanded ? t('layout.collapseSidebarTitle') : t('layout.expandSidebarTitle')}
        >
          {expanded ? (
            <>
              <ChevronLeft size={17} className="flex-shrink-0" />
              <span className="text-sm">{t('layout.collapseSidebar')}</span>
            </>
          ) : (
            <ChevronRight size={17} />
          )}
        </button>
      </div>

      {/* Operator identity footer (DESIGN_SYSTEM.md §3) — reflects the real
          Admin/Worker mode from src/store/authStore.ts. A click opens the
          menu; switching mode is an item in it. */}
      <div className="p-2.5 border-t border-border-1">
        {/* The shared DropdownMenu: arrow keys, Escape and focus return, the
            same as every other menu in the app. Settings, profile and
            shortcuts, then (after the divider) the two session actions.
            Switch account replaced both Lock and Sign out: see
            src/store/authStore.ts's signOut. Switching Worker <-> Admin is
            shown both ways: Admin -> Worker needs no credential, and
            Worker -> Admin is gated by the elevate dialog's signInAsAdmin. */}
        <DropdownMenu
          className="block w-full"
          align="left"
          items={[
            ...(isAdmin ? [{ label: t('layout.settingsMenuItem'), icon: Settings, onClick: onOpenSettings }] : []),
            { label: t('layout.viewProfileMenuItem'), icon: User, onClick: onOpenProfile },
            { label: t('layout.shortcutsMenuItem'), icon: Keyboard, onClick: onOpenShortcuts },
            {
              label: isAdmin ? t('layout.switchToWorkerMenuItem') : t('layout.switchToAdminMenuItem'),
              icon: ArrowLeftRight,
              onClick: modeSwitch,
              separatorBefore: true,
            },
            { label: t('auth.session.switchAccountMenuItem'), icon: LogOut, onClick: onSwitchAccount },
          ]}
          trigger={({ onClick, ariaProps }) => (
            <button
              type="button"
              onClick={onClick}
              {...ariaProps}
              // Collapsed, the button shows only initials; name the mode in full.
              aria-label={isAdmin ? t('auth.mode.adminLabel') : t('auth.mode.workerLabel')}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-radius-sm text-fg-2 hover:text-fg-1 hover:bg-bg-3 transition-colors duration-fast ease-out focus-ring ${
                expanded ? '' : 'justify-center'
              }`}
            >
              <div className="w-7 h-7 rounded-full bg-bg-3 border border-border-2 flex items-center justify-center flex-shrink-0">
                <span aria-hidden="true" className="text-2xs font-semibold text-fg-2">{isAdmin ? t('auth.mode.adminInitials') : t('auth.mode.workerInitials')}</span>
              </div>
              {expanded && (
                <>
                  <div className="flex-1 text-left overflow-hidden">
                    <p className="text-sm font-medium text-fg-1 truncate">{isAdmin ? t('auth.mode.adminLabel') : t('auth.mode.workerLabel')}</p>
                    <p className="text-xs text-fg-3 truncate" title={isAdmin && adminUsername ? adminUsername : t('layout.operatorRole')}>{isAdmin && adminUsername ? adminUsername : t('layout.operatorRole')}</p>
                  </div>
                  <ArrowLeftRight size={14} className="text-fg-3 flex-shrink-0" />
                </>
              )}
            </button>
          )}
        />
      </div>

      {/* Version + sync status footer */}
      <div className={`border-t border-border-1 ${expanded ? 'p-4 space-y-2' : 'p-2.5 flex justify-center'}`}>
        {expanded ? (
          <>
            <p className="text-xs text-fg-3">{t('layout.versionFooter', { version: APP_VERSION })}</p>
            <SyncStatusIndicator />
          </>
        ) : (
          <SyncStatusIndicator compact />
        )}
      </div>
    </aside>
  )
}
