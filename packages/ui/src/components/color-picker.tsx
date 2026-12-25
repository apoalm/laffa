import { Check } from 'lucide-react'
import { RadioGroup as Radix } from 'radix-ui'

import { type BrandColor, brandColors } from '../lib/brand-colors'
import { cn } from '../lib/utils'

type ColorPickerProps<T extends BrandColor> = {
  label: string
  value: T
  onChange(value: T): void
  colors: readonly { value: T; label: string }[]
}

export function ColorPicker<T extends BrandColor>({ label, value, onChange, colors }: ColorPickerProps<T>) {
  return (
    <Radix.Root aria-label={label} orientation="horizontal" value={value} onValueChange={(next) => onChange(next as T)} className="flex flex-wrap gap-3 p-1">
      {colors.map((color) => (
        <Radix.Item
          key={color.value}
          value={color.value}
          aria-label={color.label}
          className={cn(
            'flex size-11 cursor-pointer items-center justify-center rounded-full ring-offset-2 ring-offset-card focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring aria-checked:ring-2 aria-checked:ring-navy-800',
            brandColors[color.value].solid,
            brandColors[color.value].ink,
          )}
        >
          <Radix.Indicator>
            <Check aria-hidden className="size-5" />
          </Radix.Indicator>
        </Radix.Item>
      ))}
    </Radix.Root>
  )
}
