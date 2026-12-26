import { formatPhone } from '@laffa/shared'
import { cn } from '@laffa/ui/lib/utils'
import { Phone } from 'lucide-react'

type CallLinkProps = {
  phone: string
  /** Whom it calls, for screen readers. */
  label: string
  /** In the place of the number. */
  text?: string
  className?: string
  onPress?(): void
}

export function CallLink({ phone, label, text, className, onPress }: CallLinkProps) {
  return (
    <a
      href={`tel:${phone}`}
      aria-label={label}
      onClick={onPress}
      className={cn(
        'flex h-11 shrink-0 items-center gap-2 rounded-full bg-teal-50 px-4 text-small font-semibold text-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        className,
      )}
    >
      <Phone aria-hidden className="size-4" />
      {text ?? <bdi dir="ltr">{formatPhone(phone)}</bdi>}
    </a>
  )
}
