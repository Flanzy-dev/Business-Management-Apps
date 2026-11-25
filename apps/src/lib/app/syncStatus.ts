// Display logic for SyncStatusIndicator, pulled out as pure functions so the
// per-phase decisions (which label, which dot color) are testable without a
// component render — same reasoning as every other lib/ display-decision
// module in this codebase (deletion.ts, receivables.ts's tone helpers).
import type { SyncPhase } from '../../store/syncStatusStore'

// Syncing is info (blue), not accent: --accent and --warning are the same
// amber, so "syncing" and "offline" used to be one colour.
export const SYNC_TONE_BY_PHASE: Record<SyncPhase, 'success' | 'info' | 'warning' | 'danger' | 'neutral'> = {
  idle: 'neutral',
  syncing: 'info',
  synced: 'success',
  offline: 'warning',
  error: 'danger',
  unauthorized: 'danger',
}

/** The status text for every phase but 'idle' — the component never calls
 *  this for 'idle', since it renders nothing at all in that phase. */
export function syncStatusLabel(
  phase: Exclude<SyncPhase, 'idle'>,
  pendingCount: number,
  t: (key: string, vars?: Record<string, string | number>) => string
): string {
  switch (phase) {
    case 'synced':
      return t('sync.statusSynced')
    case 'syncing':
      return t('sync.statusSyncing')
    case 'error':
      return t('sync.statusError')
    case 'unauthorized':
      return t('sync.statusUnauthorized')
    case 'offline':
      return pendingCount > 0 ? t('sync.statusOfflinePending', { count: pendingCount }) : t('sync.statusOffline')
  }
}

export type SyncIconKind = 'synced' | 'syncing' | 'offline' | 'problem'

/** The compact (collapsed sidebar, tablet) readout: a shape per phase as well
 *  as a colour, so it reads without colour vision and without hovering. */
export function syncStatusIcon(phase: Exclude<SyncPhase, 'idle'>): { kind: SyncIconKind; className: string } {
  if (phase === 'synced') return { kind: 'synced', className: 'text-success' }
  if (phase === 'syncing') return { kind: 'syncing', className: 'text-info' }
  if (phase === 'offline') return { kind: 'offline', className: 'text-warning' }
  return { kind: 'problem', className: 'text-danger' }
}
