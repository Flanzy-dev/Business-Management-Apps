// The text behind a Rupiah field: whole rupiah only, shown with thousands
// separators ("185.000") so a dropped zero is visible. The field's draft stays a
// plain digit string ("185000") — exactly what forms already parse on save — and
// only the display is grouped. A plain module so it is testable without a DOM.
import { formatNumber } from './numbers'

/** Longest amount a field accepts. Keeps the value inside Number's exact range. */
const MAX_DIGITS = 12

/** Digits only, no leading zeros, capped. "" stays "" (an empty field is allowed). */
export function sanitizeMoneyDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
  return digits.slice(0, MAX_DIGITS)
}

/**
 * A draft as the field should hold it. Drafts are normally digit strings, but
 * one seeded from a stored number can carry a fraction ("1500.5"): round it
 * rather than let the point be stripped into 15005.
 */
export function normalizeMoneyDraft(draft: string): string {
  if (/^\d+\.\d+$/.test(draft)) return sanitizeMoneyDigits(String(Math.round(Number(draft))))
  return sanitizeMoneyDigits(draft)
}

/** The grouped text for a draft: "185000" -> "185.000"; "" -> "". */
export function formatMoneyDigits(draft: string): string {
  const clean = normalizeMoneyDraft(draft)
  return clean === '' ? '' : formatNumber(Number(clean))
}

/**
 * A pasted amount. Typing ignores separators, but a paste can carry cents
 * ("185.50", "185,5") that must not be read as 18550; a trailing one- or
 * two-digit fraction is rounded away. Three digits after a separator is a
 * thousands group ("185.000"), not a fraction.
 */
export function pastedMoneyDigits(text: string): string {
  const fraction = /^(.*\d)[.,](\d{1,2})$/.exec(text.trim())
  if (!fraction) return sanitizeMoneyDigits(text)
  const whole = sanitizeMoneyDigits(fraction[1])
  const roundUp = fraction[2].padEnd(2, '0') >= '50'
  return roundUp ? sanitizeMoneyDigits(String(Number(whole || '0') + 1)) : whole
}

/**
 * Where the caret belongs after a field is re-grouped: just after the same
 * number of digits that sat before it, so editing the middle of "1.850.000"
 * doesn't throw the caret to the end.
 */
export function caretAfterFormat(formatted: string, digitsBeforeCaret: number): number {
  if (digitsBeforeCaret <= 0) return 0
  let seen = 0
  for (let i = 0; i < formatted.length; i++) {
    if (/\d/.test(formatted[i])) seen += 1
    if (seen === digitsBeforeCaret) return i + 1
  }
  return formatted.length
}
