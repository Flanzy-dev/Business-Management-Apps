import { memo, useState } from 'react'
import { useTranslation } from '../../lib/i18n'
import { activeDateLocale } from '../../lib/format/locale'
import { busiestDay, type HeatmapDay, type HeatmapGrid } from '../../lib/reports/heatmap'

const LEVEL_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-surface-sunken',
  1: 'bg-accent/25',
  2: 'bg-accent/50',
  3: 'bg-accent/75',
  4: 'bg-accent',
}

/** Formats a 'YYYY-MM-DD' day key as local midnight, avoiding the UTC day-shift
 * pitfall `new Date(str)` has for date-only strings (see expenseDate in finance.ts). */
function formatDayKey(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(activeDateLocale(), {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

interface CustomerActivityHeatmapProps {
  grid: HeatmapGrid
  className?: string
}

function CustomerActivityHeatmapImpl({ grid, className = '' }: CustomerActivityHeatmapProps) {
  const { t, tc } = useTranslation()
  const labelByWeek = new Map(grid.monthLabels.map(m => [m.weekIndex, m.label]))
  // A tapped day's count, shown in words: `title` alone needs a mouse.
  const [picked, setPicked] = useState<HeatmapDay | null>(null)
  const busiest = busiestDay(grid)
  const summary = [
    t('heatmap.totalSuffix', { count: grid.totalCount }),
    busiest ? t('heatmap.busiestDay', { date: formatDayKey(busiest.date), count: busiest.count }) : '',
  ].filter(Boolean).join('. ')

  return (
    <div className={className}>
      <p className="text-caption mb-3">{t('heatmap.totalSuffix', { count: grid.totalCount })}</p>
      {/* One named image for screen readers, not 365 unlabeled squares. */}
      <div role="img" aria-label={summary} className="overflow-x-auto">
        <div className="inline-flex flex-col gap-1">
          <div className="flex gap-1.5">
            {grid.weeks.map((_, i) => (
              <div key={i} className="w-4 text-[10px] text-text-secondary shrink-0">
                {labelByWeek.get(i) ?? ''}
              </div>
            ))}
          </div>
          <div className="flex gap-1.5">
            {grid.weeks.map((week, i) => (
              <div key={i} className="flex flex-col gap-1.5">
                {week.days.map((day, j) => (
                  <div
                    key={j}
                    title={day ? tc('heatmap.tooltip', day.count, { date: formatDayKey(day.date) }) : undefined}
                    onClick={day ? () => setPicked(day) : undefined}
                    className={`w-4 h-4 rounded-[3px] ${day ? LEVEL_CLASSES[day.level] : 'bg-transparent'} ${
                      day && picked?.date === day.date ? 'ring-2 ring-fg-1' : ''
                    }`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-2xs text-fg-3">
        <p aria-live="polite" className="min-h-[1rem]">
          {picked ? tc('heatmap.tooltip', picked.count, { date: formatDayKey(picked.date) }) : t('heatmap.tapHint')}
        </p>
        {/* What the shades mean: lighter is fewer customers that day. */}
        <div className="flex items-center gap-1" aria-hidden="true">
          <span className="mr-1">{t('heatmap.legendLess')}</span>
          {([0, 1, 2, 3, 4] as const).map((level) => (
            <span key={level} className={`w-3 h-3 rounded-[3px] ${LEVEL_CLASSES[level]}`} />
          ))}
          <span className="ml-1">{t('heatmap.legendMore')}</span>
        </div>
      </div>
    </div>
  )
}

export const CustomerActivityHeatmap = memo(CustomerActivityHeatmapImpl)
