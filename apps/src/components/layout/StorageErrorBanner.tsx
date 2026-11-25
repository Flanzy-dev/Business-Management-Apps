import { useEffect, useState } from 'react'
import { AlertTriangle, X } from 'lucide-react'
import { onStorageError } from '../../lib/storage/storageAdapter'
import { exportBackup } from '../../lib/ops/backupOps'
import { useTranslation } from '../../lib/i18n'

/**
 * A persistent (never auto-dismissing) banner shown when a storage write
 * fails — a synchronous IPC failure, or a deferred SQLite flush the Electron
 * main process reports after the fact (src/lib/storage/storageAdapter.ts's
 * onStorageError). A toast is wrong here: it disappears in 3.5s and the user
 * must not miss "your last change may not be on disk". Offers the same
 * exportBackup() escape hatch ErrorBoundary does.
 *
 * Not positioned itself — Layout.tsx stacks this with the other banners in
 * normal flow above the topbar, storage-error on top, so a banner pushes the
 * page down rather than covering the title, search and New order.
 */
export function StorageErrorBanner() {
  const { t } = useTranslation()
  const [failed, setFailed] = useState(false)
  // A full browser storage quota needs a different explanation from a disk
  // write failure: restarting won't help, and the fix is on this device.
  const [quota, setQuota] = useState(false)

  useEffect(
    () =>
      onStorageError((info) => {
        setFailed(true)
        if (info.kind === 'quota') setQuota(true)
      }),
    []
  )

  if (!failed) return null

  const handleDownload = () => {
    exportBackup()
  }

  return (
    <div role="alert" className="flex items-start gap-3 border-b border-danger bg-danger-muted px-4 py-3 text-sm">
      <AlertTriangle size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-danger" />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-fg-1">{t(quota ? 'storageError.quotaTitle' : 'storageError.title')}</p>
        <p className="text-fg-2">{t(quota ? 'storageError.quotaMessage' : 'storageError.message')}</p>
      </div>
      <button
        onClick={handleDownload}
        className="shrink-0 rounded-radius-sm border border-danger px-3 py-1.5 font-medium text-danger hover:bg-danger/10 focus-ring coarse:min-h-[44px]"
      >
        {t('storageError.downloadBackup')}
      </button>
      <button
        onClick={() => setFailed(false)}
        aria-label={t('storageError.dismiss')}
        className="shrink-0 p-1 rounded-radius-xs text-fg-3 hover:text-fg-1 focus-ring coarse:min-h-[44px] coarse:min-w-[44px] coarse:flex coarse:items-center coarse:justify-center"
      >
        <X size={16} />
      </button>
    </div>
  )
}
