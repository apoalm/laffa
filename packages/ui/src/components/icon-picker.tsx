import { ICON_NAMES, type IconName } from '@laffa/shared'
import { RadioGroup as Radix } from 'radix-ui'
import { useLayoutEffect, useRef } from 'react'

import { BrandIcon } from './brand-icon'

type IconPickerProps = { label: string; value: string | null | undefined; onChange(value: IconName): void; 'aria-describedby'?: string }

export function IconPicker({ label, value, onChange, ...props }: IconPickerProps) {
  const root = useRef<HTMLDivElement>(null)
  // There are more icons than fit, so the list opens at the one that is chosen.
  useLayoutEffect(() => {
    const chosen = root.current?.querySelector<HTMLElement>('[aria-checked=true]')
    if (root.current && chosen) root.current.scrollTop = chosen.offsetTop - chosen.offsetHeight
  }, [])
  return (
    <Radix.Root
      ref={root}
      aria-label={label}
      value={value ?? ''}
      onValueChange={(next) => onChange(next as IconName)}
      className="relative grid max-h-58 grid-cols-[repeat(auto-fill,minmax(48px,1fr))] gap-2 overflow-y-auto p-1"
      {...props}
    >
      {ICON_NAMES.map((name) => (
        <Radix.Item
          key={name}
          value={name}
          aria-label={name}
          className="flex h-12 cursor-pointer items-center justify-center rounded-xl border-[1.5px] bg-card text-navy-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-checked:border-navy-800 aria-checked:bg-navy-50 aria-checked:text-navy-800"
        >
          <BrandIcon name={name} className="size-5" />
        </Radix.Item>
      ))}
    </Radix.Root>
  )
}
