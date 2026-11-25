import { describe, it, expect } from 'vitest'
import { syncStatusLabel, syncStatusIcon, SYNC_TONE_BY_PHASE } from '../app/syncStatus'

const t = (key: string, vars?: Record<string, string | number>) => `${key}${vars ? `:${JSON.stringify(vars)}` : ''}`

describe('syncStatusLabel', () => {
  it('labels each simple phase', () => {
    expect(syncStatusLabel('synced', 0, t)).toBe('sync.statusSynced')
    expect(syncStatusLabel('syncing', 0, t)).toBe('sync.statusSyncing')
    expect(syncStatusLabel('error', 0, t)).toBe('sync.statusError')
    expect(syncStatusLabel('unauthorized', 0, t)).toBe('sync.statusUnauthorized')
  })

  it('shows the plain offline label with nothing pending', () => {
    expect(syncStatusLabel('offline', 0, t)).toBe('sync.statusOffline')
  })

  it('shows the pending-count label once something is queued', () => {
    expect(syncStatusLabel('offline', 3, t)).toBe('sync.statusOfflinePending:{"count":3}')
  })
})

describe('syncStatusIcon', () => {
  it('gives each phase its own shape and colour', () => {
    expect(syncStatusIcon('synced')).toEqual({ kind: 'synced', className: 'text-success' })
    expect(syncStatusIcon('syncing')).toEqual({ kind: 'syncing', className: 'text-info' })
    expect(syncStatusIcon('offline')).toEqual({ kind: 'offline', className: 'text-warning' })
    expect(syncStatusIcon('error')).toEqual({ kind: 'problem', className: 'text-danger' })
    expect(syncStatusIcon('unauthorized')).toEqual({ kind: 'problem', className: 'text-danger' })
  })

  it('never shows syncing and offline alike', () => {
    expect(syncStatusIcon('syncing').className).not.toBe(syncStatusIcon('offline').className)
    expect(SYNC_TONE_BY_PHASE.syncing).not.toBe(SYNC_TONE_BY_PHASE.offline)
  })
})

describe('SYNC_TONE_BY_PHASE', () => {
  it('covers every phase', () => {
    expect(Object.keys(SYNC_TONE_BY_PHASE).sort()).toEqual(['error', 'idle', 'offline', 'synced', 'syncing', 'unauthorized'])
  })
})
