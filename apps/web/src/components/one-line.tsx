import { cn } from '@laffa/ui/lib/utils'

/**
 * What a merchant wrote, cut where it ends. In its own direction, or an Arabic text in an English page would lose
 * its beginning, but on the side of the page.
 */
export const OneLine = ({ children, className }: { children: string; className?: string }) => (
  <span dir="auto" className={cn('block truncate [text-align:match-parent]', className)}>
    {children}
  </span>
)
