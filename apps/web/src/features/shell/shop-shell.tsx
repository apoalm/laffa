import { nameIn } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { cn } from '@laffa/ui/lib/utils'
import { LanguageButton } from '@laffa/web-core/components/language-button'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link, useCanGoBack, useRouter } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { usePlace } from '../place/use-place'
import { DeliverTo, ZoneHint } from './deliver-to'
import { BottomNav, TopNav } from './menu-links'

const WIDTH = 'mx-auto w-full max-w-320 px-4 lg:px-10'

function ShopHeader({ isHome, children }: { isHome: boolean; children?: ReactNode }) {
  const { t } = useTranslation()
  return (
    <header className={cn('border-b bg-card', !isHome && 'max-lg:hidden')}>
      <div className={cn(WIDTH, 'flex flex-col gap-3 py-3')}>
        <div className="flex items-center gap-2 lg:gap-4">
          <Link
            to="/"
            lang="ar"
            aria-label={t('nav.home')}
            className="shrink-0 rounded-lg text-wordmark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t('common.wordmark')}
          </Link>
          <DeliverTo />
          <span className="flex-1 max-lg:hidden" />
          <TopNav />
          <LanguageButton />
        </div>
        <ZoneHint />
        {children}
      </div>
    </header>
  )
}

type TitleBarProps = {
  title: ReactNode
  /** Beside the title. */
  start?: ReactNode
  end?: ReactNode
  /** A page of the bar at the bottom has none. */
  hasBack?: boolean
}

/** The name of a page: the header of a phone, and a line above the content of a wide screen. */
export function TitleBar({ title, start, end, hasBack }: TitleBarProps) {
  const { t } = useTranslation()
  const router = useRouter()
  const canGoBack = useCanGoBack()
  return (
    <div className="border-b bg-card lg:border-0 lg:bg-transparent">
      <div className={cn(WIDTH, 'flex min-h-16 items-center gap-2 py-2 lg:pt-6 lg:pb-0')}>
        {hasBack && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('common.back')}
            onClick={() => (canGoBack ? router.history.back() : void router.navigate({ to: '/' }))}
            className="-ms-2"
          >
            <ArrowLeft aria-hidden className="rtl:-scale-x-100" />
          </Button>
        )}
        {start}
        <h1 className="min-w-0 text-h3 wrap-anywhere lg:text-h2">{title}</h1>
        {end && <div className="ms-auto flex shrink-0 items-center gap-2">{end}</div>}
      </div>
    </div>
  )
}

type ShopShellProps = {
  /** The home page keeps the header of the site on a phone too. Every other page has its own there. */
  header: 'home' | ReactNode
  /** False for a page with its own buttons at the bottom of a phone. */
  hasNav?: boolean
  className?: string
  children: ReactNode
}

/** Around every page of the shop. */
export function ShopShell({ header, hasNav = true, className, children }: ShopShellProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { governorate, center } = usePlace()
  const isHome = header === 'home'
  return (
    <div className={cn('flex min-h-dvh flex-col', hasNav && 'max-lg:pb-14')}>
      <ShopHeader isHome={isHome} />
      {!isHome && header}
      <main className={cn(WIDTH, 'flex-1 py-4 lg:py-6', className)}>{children}</main>
      <footer className="border-t bg-card max-lg:hidden">
        <div className={cn(WIDTH, 'flex justify-between py-5 text-small text-muted-foreground')}>
          <p>{t('nav.footer')}</p>
          {governorate && center && <p>{`${nameIn(locale, center)} · ${nameIn(locale, governorate)}`}</p>}
        </div>
      </footer>
      {hasNav && <BottomNav />}
    </div>
  )
}
