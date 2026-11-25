// Small shaping decisions the report charts share, kept out of the .tsx
// components so they can be tested in Node.

/** False when every row is zero (or missing) on every key: the chart would
 *  draw a flat line on a 0–0 axis, so it shows an empty state instead. */
export function hasAnyValue<T>(rows: readonly T[], keys: readonly (keyof T)[]): boolean {
  return rows.some((row) => keys.some((key) => Number(row[key]) !== 0 && !Number.isNaN(Number(row[key]))))
}

/** The `limit - 1` largest slices, then everything else summed into one
 *  "Other" slice, so a donut never has more than `limit` slices. With
 *  eighteen inventory categories the small ones were unreadable slivers in
 *  colours that repeat. Zero-value rows are dropped first. */
export function topWithOther<T extends { label: string; value: number }>(
  rows: readonly T[],
  limit: number,
  otherLabel: string
): { label: string; value: number; color?: string }[] {
  const positive = rows.filter((r) => r.value > 0)
  if (positive.length <= limit) return [...positive]
  const sorted = [...positive].sort((a, b) => b.value - a.value)
  const kept = sorted.slice(0, limit - 1)
  const rest = sorted.slice(limit - 1).reduce((sum, r) => sum + r.value, 0)
  return [...kept, { label: otherLabel, value: rest }]
}
