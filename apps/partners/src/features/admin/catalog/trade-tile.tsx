import { BrandIcon } from '@laffa/ui/components/brand-icon'

/** The tile of a trade, as craftsmen see it when they choose. */
export function TradeTile({ icon }: { icon: string | null }) {
  return (
    <span className="flex size-11 shrink-0 items-center justify-center rounded-t-2xl rounded-b-lg bg-purple-50 text-purple-600">
      <BrandIcon name={icon} strokeWidth={1.75} className="size-5" />
    </span>
  )
}
