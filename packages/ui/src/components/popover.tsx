import { Direction, Popover as Radix } from 'radix-ui'
import { type ReactElement, type ReactNode, useId } from 'react'

type PopoverProps = {
  open: boolean
  onOpenChange(open: boolean): void
  /** The button it belongs to. */
  trigger: ReactElement
  title: string
  /** Under the end of its button, or after it in the direction of reading. */
  place: 'below' | 'beside'
  children: ReactNode
}

/** A list that opens at a button while the page stays as it is. Its title stays while the rest scrolls. */
export function Popover({ open, onOpenChange, trigger, title, place, children }: PopoverProps) {
  const titleId = useId()
  // Radix knows the start and the end of an edge, and for its sides only left and right.
  const after = Direction.useDirection() === 'rtl' ? 'left' : 'right'
  return (
    <Radix.Root open={open} onOpenChange={onOpenChange}>
      <Radix.Trigger asChild>{trigger}</Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          aria-labelledby={titleId}
          side={place === 'below' ? 'bottom' : after}
          align={place === 'below' ? 'end' : 'start'}
          sideOffset={place === 'below' ? 8 : 24}
          collisionPadding={16}
          className="z-40 flex max-h-(--radix-popover-content-available-height) w-104 max-w-(--radix-popover-content-available-width) flex-col overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-md outline-hidden"
        >
          <h2 id={titleId} className="shrink-0 border-b px-4 py-3 text-title font-extrabold">
            {title}
          </h2>
          {/* Relative, like every part that scrolls: hidden texts would make the whole page longer. */}
          <div className="relative min-h-0 overflow-y-auto">{children}</div>
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  )
}
