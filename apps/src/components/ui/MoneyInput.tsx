import { ComponentProps, forwardRef, useLayoutEffect, useRef } from 'react'
import { Input } from './Input'
import { caretAfterFormat, formatMoneyDigits, pastedMoneyDigits, sanitizeMoneyDigits } from '../../lib/format/moneyInput'

type InputProps = ComponentProps<typeof Input>

interface MoneyInputProps extends Omit<InputProps, 'type' | 'value' | 'onChange' | 'inputMode' | 'mono' | 'step' | 'min' | 'onPaste'> {
  /** The draft: a plain digit string ("185000"), exactly what forms parse on save. */
  value: string
  /** Receives the digit string, never the grouped text. */
  onValueChange: (digits: string) => void
}

/**
 * A whole-rupiah field. Shows the amount grouped ("185.000") so a dropped zero
 * is visible, takes digits only (no decimals, no wheel-nudging like a
 * type="number" field), and brings up the numeric keypad on a tablet. Use it for
 * every Rupiah amount; quantities, percentages and odometer readings stay plain
 * number inputs.
 */
export const MoneyInput = forwardRef<HTMLInputElement, MoneyInputProps>(
  ({ value, onValueChange, ...props }, forwardedRef) => {
    const inputRef = useRef<HTMLInputElement | null>(null)
    // Digits that sat before the caret when the user typed; used after the
    // re-grouped text renders to put the caret back in the same place.
    const pendingDigitsBeforeCaret = useRef<number | null>(null)

    useLayoutEffect(() => {
      const el = inputRef.current
      const digitsBefore = pendingDigitsBeforeCaret.current
      pendingDigitsBeforeCaret.current = null
      if (!el || digitsBefore === null || document.activeElement !== el) return
      const caret = caretAfterFormat(el.value, digitsBefore)
      el.setSelectionRange(caret, caret)
    })

    const setRefs = (el: HTMLInputElement | null) => {
      inputRef.current = el
      if (typeof forwardedRef === 'function') forwardedRef(el)
      else if (forwardedRef) forwardedRef.current = el
    }

    return (
      <Input
        {...props}
        ref={setRefs}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        mono
        value={formatMoneyDigits(value)}
        onChange={(e) => {
          const el = e.target
          const caret = el.selectionStart ?? el.value.length
          pendingDigitsBeforeCaret.current = el.value.slice(0, caret).replace(/\D/g, '').length
          onValueChange(sanitizeMoneyDigits(el.value))
        }}
        onPaste={(e) => {
          e.preventDefault()
          pendingDigitsBeforeCaret.current = null
          onValueChange(pastedMoneyDigits(e.clipboardData.getData('text')))
        }}
      />
    )
  }
)

MoneyInput.displayName = 'MoneyInput'
