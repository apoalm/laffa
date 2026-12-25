import { cn } from '@laffa/ui/lib/utils'

const LINES = { 1: 'truncate', 2: 'line-clamp-2', all: 'whitespace-pre-line' }

/**
 * What a merchant or a customer wrote. It reads and is cut in its own direction, or an Arabic text in an English
 * page would lose its beginning, but it stands on the side where the page starts.
 */
export const OwnText = ({ children, lines = 1, className }: { children: string; lines?: keyof typeof LINES; className?: string }) => (
  <span className={cn('flex', className)}>
    <span dir="auto" className={cn('min-w-0 wrap-anywhere', LINES[lines])}>
      {children}
    </span>
  </span>
)
