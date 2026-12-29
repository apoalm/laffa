import { Card } from '@laffa/ui/components/card'
import { PageHeader } from '@laffa/ui/components/page-header'
import { cn } from '@laffa/ui/lib/utils'
import { Fragment, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useIsWide } from '@laffa/web-core/lib/use-is-wide'

type DetailProps = {
  /** Missing while the data loads. */
  title?: ReactNode
  /** Leaves the title of a panel to screen readers, if the content shows what it is. */
  hideTitle?: boolean
  /** Under the title. Only on a wide screen, like the icon. */
  subtitle?: string
  /** Under the title of the page on a phone, for a step that has a title of its own. */
  pageSubtitle?: ReactNode
  icon?: ReactNode
  badge?: ReactNode
  /** Beside the title. Only on a wide screen, so the content has to offer the same. */
  action?: ReactNode
  /** The buttons, which are always in sight. */
  footer?: ReactNode
  /** The children scroll by themselves in a wide panel, and fill it. */
  isFilled?: boolean
  /** Back to the list, on a phone. */
  onClose(): void
  children: ReactNode
}

/**
 * What is open in a list: a panel beside it, or a page of its own on a phone. It belongs in a Split.
 *
 * Both widths render the same elements around the children, so a form keeps what is typed when the width changes.
 */
export function Detail({ title, hideTitle, subtitle, pageSubtitle, icon, badge, action, footer, isFilled, onClose, children }: DetailProps) {
  const { t } = useTranslation()
  const isWide = useIsWide()
  return (
    <section
      className={
        isWide
          ? 'flex min-h-0 flex-col self-stretch overflow-hidden rounded-xl bg-card shadow-sm'
          : cn('flex flex-1 flex-col gap-3', footer && '-mb-6')
      }
    >
      <div className={isWide ? cn('relative flex min-h-0 flex-1 flex-col gap-4 p-5', isFilled ? 'overflow-hidden' : 'overflow-y-auto') : 'contents'}>
        {!isWide ? (
          <PageHeader title={title} subtitle={pageSubtitle} onBack={onClose} backLabel={t('common.back')} end={badge} />
        ) : hideTitle ? (
          <h2 className="sr-only">{title}</h2>
        ) : title ? (
          <header className="flex flex-wrap items-center gap-3">
            {/* The action goes to the next line before the title gets too narrow. */}
            <div className="flex min-w-0 flex-1 basis-64 items-center gap-3">
              {icon}
              <div className="min-w-0">
                <h2 className="text-h3 wrap-anywhere">{title}</h2>
                {subtitle && <p className="text-hint text-muted-foreground">{subtitle}</p>}
              </div>
              {badge}
            </div>
            {action}
          </header>
        ) : null}
        <Fragment key="content">{children}</Fragment>
      </div>
      {footer && (
        <div className={isWide ? 'border-t px-5 py-4' : 'sticky bottom-0 z-10 -mx-5 mt-auto border-t bg-card px-5 py-3'}>{footer}</div>
      )}
    </section>
  )
}

/** A part of a detail. The panel is one card already. */
export function DetailPart({ children }: { children: ReactNode }) {
  return <Card className={cn(useIsWide() && 'rounded-none bg-transparent p-0 shadow-none')}>{children}</Card>
}

/** A part with names and their values. Those without a value are left out. */
export function Facts({ facts }: { facts: readonly (readonly [name: string, value: ReactNode])[] }) {
  const known = facts.filter(([, value]) => value)
  if (known.length === 0) return null
  return (
    <DetailPart>
      <dl className="-my-2.5">
        {known.map(([name, value]) => (
          <div key={name} className="flex justify-between gap-4 border-b border-sand-200 py-2.5 last:border-0">
            <dt className="shrink-0 text-muted-foreground">{name}</dt>
            <dd className="min-w-0 text-end font-semibold wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
    </DetailPart>
  )
}
