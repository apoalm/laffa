import { Switch as Radix } from 'radix-ui'

type SwitchProps = {
  checked: boolean
  onCheckedChange(checked: boolean): void
  /** What is on or off. Say it for the row, such as "El Hamra is open". */
  label: string
  /** Ignores presses while the last one is being saved. */
  pending?: boolean
}

export function Switch({ checked, onCheckedChange, label, pending }: SwitchProps) {
  return (
    <Radix.Root
      checked={checked}
      onCheckedChange={(next) => {
        if (!pending) onCheckedChange(next)
      }}
      aria-label={label}
      aria-busy={pending || undefined}
      // The square around it is what a thumb needs.
      className="relative inline-flex h-8 w-13 shrink-0 cursor-pointer items-center rounded-full bg-sand-300 p-1 transition-colors after:absolute after:-inset-x-1 after:-inset-y-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-busy:cursor-default aria-busy:opacity-60 data-[state=checked]:bg-teal-500 motion-reduce:transition-none"
    >
      <Radix.Thumb className="size-6 rounded-full bg-white shadow-xs transition-transform data-[state=checked]:translate-x-5 motion-reduce:transition-none rtl:data-[state=checked]:-translate-x-5" />
    </Radix.Root>
  )
}
