import { AlertCircle, CheckCircle2, CloudOff, RefreshCw, type LucideIcon } from 'lucide-react'
import { useSyncStatusStore } from '../../store/syncStatusStore'
import { syncStatusLabel, syncStatusIcon, SYNC_TONE_BY_PHASE, type SyncIconKind } from '../../lib/app/syncStatus'
import { useTranslation } from '../../lib/i18n'
import { Badge } from '../ui/Badge'

const ICONS: Record<SyncIconKind, LucideIcon> = {
  synced: CheckCircle2,
  syncing: RefreshCw,
  offline: CloudOff,
  problem: AlertCircle,
}

/**
 * Sidebar readout for the multi-device sync engine (src/lib/sync/engine.ts).
 * Deliberately visible rather than a silent background process — a shop
 * relying on this for consistent inventory across devices needs to see at a
 * glance whether it's actually working, especially "offline, N pending".
 */
export function SyncStatusIndicator({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation()
  const { phase, pendingCount } = useSyncStatusStore()

  if (phase === 'idle') return null

  const label = syncStatusLabel(phase, pendingCount, t)

  if (compact) {
    // Tablets only ever see this one: an icon per phase, named for screen
    // readers, rather than a coloured dot whose meaning lived in `title`.
    const { kind, className } = syncStatusIcon(phase)
    const Icon = ICONS[kind]
    return (
      <span role="img" aria-label={label} title={label} className="flex items-center justify-center">
        <Icon size={14} aria-hidden="true" className={`${className} ${kind === 'syncing' ? 'motion-safe:animate-spin' : ''}`} />
      </span>
    )
  }

  return (
    <Badge tone={SYNC_TONE_BY_PHASE[phase]} dot className="w-full justify-center normal-case font-normal tracking-normal">
      {label}
    </Badge>
  )
}
