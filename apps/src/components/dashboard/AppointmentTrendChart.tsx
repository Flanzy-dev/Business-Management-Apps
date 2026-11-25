import { memo } from 'react'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceDot, ReferenceLine } from 'recharts'
import { chartTheme, chartTooltipStyle, chartAxis, chartAnimation } from '../../lib/app/chartTheme'
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion'
import { useTranslation } from '../../lib/i18n'
import { ChartEmpty } from '../charts/ChartEmpty'
import { hasAnyValue } from '../../lib/reports/chartData'

interface TrendData {
  month: string
  appointments: number
}

interface AppointmentTrendChartProps {
  data: TrendData[]
  currentMonth?: string
  className?: string
}

function AppointmentTrendChartImpl({ data, currentMonth, className = '' }: AppointmentTrendChartProps) {
  const currentMonthData = currentMonth ? data.find(d => d.month === currentMonth) : null
  const prefersReducedMotion = usePrefersReducedMotion()
  const { t } = useTranslation()

  if (!hasAnyValue(data, ['appointments'])) return <ChartEmpty className={`h-48 ${className}`} />
  const total = data.reduce((sum, d) => sum + d.appointments, 0)
  const peak = data.reduce((best, d) => (d.appointments > best.appointments ? d : best), data[0])

  return (
    <div
      className={`h-48 ${className}`}
      role="img"
      aria-label={t('charts.appointmentTrendSummary', { total, month: peak.month, count: peak.appointments })}
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <defs>
            <linearGradient id="appointmentGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={chartTheme.accent} stopOpacity={0.3} />
              <stop offset="95%" stopColor={chartTheme.accent} stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis dataKey="month" {...chartAxis} />
          <YAxis {...chartAxis} />
          <Tooltip {...chartTooltipStyle} />
          <Area
            type="monotone"
            dataKey="appointments"
            name={t('nav.appointments')}
            stroke={chartTheme.accent}
            fill="url(#appointmentGradient)"
            strokeWidth={2.5}
            {...chartAnimation(prefersReducedMotion)}
          />
          {currentMonthData && (
            <>
              <ReferenceLine x={currentMonthData.month} stroke={chartTheme.border3} strokeDasharray="3 3" />
              <ReferenceDot
                x={currentMonthData.month}
                y={currentMonthData.appointments}
                r={4}
                fill={chartTheme.accent}
                stroke={chartTheme.bg2}
                strokeWidth={2}
              />
            </>
          )}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export const AppointmentTrendChart = memo(AppointmentTrendChartImpl)
