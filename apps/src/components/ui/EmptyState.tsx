import { LucideIcon } from 'lucide-react'
import { ReactNode } from 'react'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  message?: string
  action?: ReactNode
  /** Heading level: `h2` for a page-level empty list; `h3` inside a card or
   *  dialog that already has its own heading. */
  as?: 'h2' | 'h3'
}

/**
 * Rich empty state (icon + heading + copy + optional action) — the pattern
 * from the Bays page, shared so list pages don't fall back to a bare line.
 */
export function EmptyState({ icon: Icon, title, message, action, as: Heading = 'h2' }: EmptyStateProps) {
  return (
    <div className="bg-surface-card border border-border-2 rounded-radius-md p-12 text-center">
      <Icon size={48} className="mx-auto mb-4 text-text-secondary opacity-50" />
      <Heading className="font-display text-lg font-medium text-text-primary mb-2">{title}</Heading>
      {message && <p className="text-sm text-text-secondary max-w-md mx-auto">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
