import { BarChart3 } from 'lucide-react'
import { useTranslation } from '../../lib/i18n'

/** Stands in for a chart with nothing to draw, at the chart's own height,
 *  instead of a flat line on an axis that runs from 0 to 0. */
export function ChartEmpty({ className = 'h-48' }: { className?: string }) {
  const { t } = useTranslation()
  return (
    <div className={`flex flex-col items-center justify-center gap-2 text-sm text-fg-3 ${className}`}>
      <BarChart3 size={20} aria-hidden="true" />
      <p>{t('charts.noData')}</p>
    </div>
  )
}
