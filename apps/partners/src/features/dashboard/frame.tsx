import { formatNumber } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { cn } from '@laffa/ui/lib/utils'
import { useSignOut } from '@laffa/web-core/auth/use-sign-out'
import { LanguageButton } from '@laffa/web-core/components/language-button'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link, type LinkProps, useLocation } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

export type NavItem = {
  to: LinkProps['to']
  /** Other paths that belong to it. */
  also?: readonly string[]
  label: string
  /** For a phone, if the label is long. */
  shortLabel?: string
  icon: LucideIcon
  /** A phone has room for four. */
  only?: 'phone' | 'wide'
  /** What waits there. Zero shows nothing. */
  count?: number
  /** The same in words. */
  countLabel?: string
}

function NavLink({ to, also = [], label, shortLabel, icon: Icon, only, count = 0, countLabel }: NavItem) {
  const locale = useLocale()
  const isAlso = useLocation({ select: ({ pathname }) => also.some((path) => pathname.startsWith(path)) })
  return (
    <li className={cn(only === 'phone' && 'lg:hidden', only === 'wide' && 'max-lg:hidden')}>
      <Link
        to={to}
        activeOptions={{ includeSearch: false }}
        aria-current={isAlso ? 'page' : undefined}
        className={cn(
          'group relative flex h-14 flex-col items-center justify-center gap-0.5 text-caption text-muted-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-[current=page]:font-extrabold aria-[current=page]:text-foreground',
          'lg:h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-3 lg:text-body lg:font-semibold lg:aria-[current=page]:bg-navy-50',
        )}
      >
        <span
          aria-hidden
          className="absolute inset-y-3 start-0 hidden w-0.75 rounded-full bg-orange-500 lg:group-aria-[current=page]:block"
        />
        <Icon aria-hidden className="size-6 shrink-0 group-aria-[current=page]:fill-navy-100 lg:size-5 lg:group-aria-[current=page]:fill-none" />
        {shortLabel ? (
          <>
            <span className="lg:hidden">{shortLabel}</span>
            <span className="max-lg:hidden">{label}</span>
          </>
        ) : (
          label
        )}
        {count > 0 && (
          <span className="absolute start-1/2 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full border border-white bg-primary px-1 text-caption text-white lg:static lg:ms-auto lg:h-6 lg:min-w-6">
            <span aria-hidden>{formatNumber(count, locale)}</span>
            <span className="sr-only">{countLabel}</span>
          </span>
        )}
      </Link>
    </li>
  )
}

type DashboardFrameProps = {
  /** Whose dashboard it is, for screen readers. */
  label: string
  items: readonly NavItem[]
  person: { name: string | null | undefined; icon: LucideIcon }
  /** Above the name on a wide screen. */
  status?: ReactNode
  /** On a phone, what is open in a list takes the whole screen, with its own buttons at the bottom. */
  isDetail: boolean
  children: ReactNode
}

/** The bar at the bottom of a phone is the column at the side of a wide screen. */
export function DashboardFrame({ label, items, person, status, isDetail, children }: DashboardFrameProps) {
  const { t } = useTranslation()
  const signOut = useSignOut({ goHome: true })
  const Icon = person.icon
  return (
    <div className="lg:flex">
      <div
        className={cn(
          'fixed inset-x-0 bottom-0 z-30 border-t bg-card lg:static lg:flex lg:h-dvh lg:w-58 lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:border-e lg:border-t-0 lg:px-3 lg:py-5',
          isDetail && 'max-lg:hidden',
        )}
      >
        <p className="hidden px-3 pb-3 text-wordmark lg:block">{t('common.wordmark')}</p>
        <nav aria-label={label}>
          <ul className="mx-auto grid max-w-phone grid-cols-4 lg:flex lg:flex-col lg:gap-1">
            {items.map((item) => (
              <NavLink key={item.to} {...item} />
            ))}
          </ul>
        </nav>
        <div className="mt-auto hidden flex-col gap-2 border-t border-sand-200 pt-3 lg:flex">
          {status}
          <div className="flex items-center gap-2 px-1">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-navy-50 text-navy-600">
              <Icon aria-hidden className="size-5" />
            </span>
            <span className="min-w-0 flex-1 text-small font-extrabold wrap-anywhere">
              <bdi>{person.name}</bdi>
            </span>
            <LanguageButton />
          </div>
          <Button variant="ghost" block loading={signOut.isPending} onClick={() => signOut.mutate()}>
            {t('account.signOut')}
          </Button>
        </div>
      </div>
      <div className={cn('min-w-0 flex-1 lg:h-dvh', !isDetail && 'max-lg:pb-14')}>{children}</div>
    </div>
  )
}
