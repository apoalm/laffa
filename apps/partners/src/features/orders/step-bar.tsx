import { cn } from '@laffa/ui/lib/utils'

/** The steps of somebody's work, and which one is now. */
export const StepBar = ({ steps, at }: { steps: readonly string[]; at: number }) => (
  <ol className="flex shrink-0 gap-1.5">
    {steps.map((label, index) => (
      <li
        key={label}
        aria-current={index === at ? 'step' : undefined}
        className={cn('min-w-0 flex-1 text-hint text-muted-foreground', index === at && 'font-extrabold text-foreground')}
      >
        <span aria-hidden className={cn('mb-1.5 block h-1 rounded-full bg-navy-100', index <= at && 'bg-navy-800')} />
        {label}
      </li>
    ))}
  </ol>
)
