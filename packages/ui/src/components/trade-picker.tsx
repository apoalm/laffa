import { Check } from 'lucide-react'
import { Checkbox as Radix, RadioGroup } from 'radix-ui'

import { cn } from '../lib/utils'
import { BrandIcon } from './brand-icon'

type Trade = { id: number; label: string; icon: string }

type TradePickerProps = {
  label: string
  trades: readonly Trade[]
  value: readonly number[]
  onChange(value: number[]): void
  'aria-describedby'?: string
}

/** The trades as tiles, of which a craftsman can take several. */
export function TradePicker({ label, trades, value, onChange, ...props }: TradePickerProps) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-2" {...props}>
      {trades.map((trade) => {
        const isChosen = value.includes(trade.id)
        return (
          <Radix.Root
            key={trade.id}
            checked={isChosen}
            onCheckedChange={() => onChange(isChosen ? value.filter((id) => id !== trade.id) : [...value, trade.id])}
            className="group relative flex cursor-pointer flex-col items-center gap-1 rounded-xl border-[1.5px] bg-card px-1 py-2.5 text-center text-caption focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-checked:border-purple-600 aria-checked:bg-purple-50"
          >
            <span
              className={cn(
                'flex size-10 items-center justify-center rounded-t-2xl rounded-b-lg bg-purple-50 text-purple-600',
                isChosen && '-rotate-4 bg-purple-600 text-white',
              )}
            >
              <BrandIcon name={trade.icon} strokeWidth={1.75} className="size-5" />
            </span>
            <bdi>{trade.label}</bdi>
            <Radix.Indicator className="absolute end-1 top-1 flex size-4.5 items-center justify-center rounded-full bg-purple-600 text-white">
              <Check aria-hidden className="size-3" />
            </Radix.Indicator>
          </Radix.Root>
        )
      })}
    </div>
  )
}

type TradeChoiceProps = {
  labelledBy: string
  trades: readonly Trade[]
  /** Null until somebody chooses. */
  value: number | null
  onChange(value: number): void
}

/** The same tiles for a customer, who needs one of them. */
export function TradeChoice({ labelledBy, trades, value, onChange }: TradeChoiceProps) {
  return (
    <RadioGroup.Root
      aria-labelledby={labelledBy}
      value={value === null ? '' : String(value)}
      onValueChange={(next) => onChange(Number(next))}
      className="grid grid-cols-3 gap-3 lg:grid-cols-4"
    >
      {trades.map((trade) => (
        <RadioGroup.Item
          key={trade.id}
          value={String(trade.id)}
          aria-label={trade.label}
          className="group relative flex cursor-pointer flex-col items-center gap-2 rounded-xl border-[1.5px] bg-card px-1 py-3 text-center text-small font-extrabold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-checked:border-purple-600 aria-checked:bg-purple-50 lg:py-5 lg:text-body lg:font-semibold"
        >
          <span className="flex size-13 items-center justify-center rounded-t-2xl rounded-b-lg bg-purple-50 text-purple-600 group-aria-checked:-rotate-4 group-aria-checked:bg-purple-600 group-aria-checked:text-white">
            <BrandIcon name={trade.icon} strokeWidth={1.75} className="size-6" />
          </span>
          <bdi className="wrap-anywhere">{trade.label}</bdi>
          <RadioGroup.Indicator className="absolute end-2 top-2 flex size-5.5 items-center justify-center rounded-full bg-purple-600 text-white">
            <Check aria-hidden className="size-3.5" />
          </RadioGroup.Indicator>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  )
}
