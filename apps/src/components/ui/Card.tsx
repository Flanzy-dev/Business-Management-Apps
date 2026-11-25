import { MouseEventHandler, ReactNode } from 'react'

interface CardProps {
  children: ReactNode
  className?: string
  padding?: 'none' | 'sm' | 'md' | 'lg'
  /** Forwarded to the underlying div — e.g. src/lib/app/rowInteraction.ts's
   *  rowEditOnDoubleClick, for a card that doubles as a list row. */
  onDoubleClick?: MouseEventHandler<HTMLDivElement>
}

const paddingMap = {
  none: '',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
}

export function Card({ children, className = '', padding = 'md', onDoubleClick }: CardProps) {
  return (
    <div className={`bg-surface-card border border-border-2 rounded-radius-md ${paddingMap[padding]} ${className}`} onDoubleClick={onDoubleClick}>
      {children}
    </div>
  )
}

export function CardHeader({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`mb-4 ${className}`}>
      {children}
    </div>
  )
}

/** A card's heading. `h2` by default: every page has one (visually hidden)
 *  `h1`, and a card is a top-level section under it, the same level the
 *  report tabs' own card headings use. Pass `as="h3"` for a card nested
 *  inside another headed section. */
export function CardTitle({ children, className = '', as: Heading = 'h2' }: { children: ReactNode; className?: string; as?: 'h2' | 'h3' | 'h4' }) {
  return (
    <Heading className={`text-card-title text-text-primary ${className}`}>
      {children}
    </Heading>
  )
}

export function CardContent({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      {children}
    </div>
  )
}
