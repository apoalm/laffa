import { nameIn } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { cn } from '@laffa/ui/lib/utils'
import { LanguageButton } from '@laffa/web-core/components/language-button'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link, useCanGoBack, useRouter } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { SearchField, SearchLink } from '../browse/search-field'
import { usePlace } from '../place/use-place'
import { DeliverTo, ZoneHint } from './deliver-to'
import { BottomNav, TopNav } from './menu-links'

const WIDTH = 'mx-auto w-full max-w-320 px-4 lg:px-10'

function BackButton({ className }: { className?: string }) {
  const { t } = useTranslation()
  const router = useRouter()
  const canGoBack = useCanGoBack()
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={t('common.back')}
      onClick={() => (canGoBack ? router.history.back() : void router.navigate({ to: '/' }))}
      className={cn('-ms-2', className)}
    >
      <ArrowLeft aria-hidden className="rtl:-scale-x-100" />
    </Button>
  )
}

/** On a phone the home page has all of it, the search only its field, and every other page nothing. */
type HeaderLook = 'home' | 'search' | 'wide-only'

function ShopHeader({ look, notice }: { look: HeaderLook; notice?: ReactNode }) {
  const { t } = useTranslation()
  const isSearch = look === 'search'
  const wide = isSearch ? 'max-lg:hidden' : undefined
  return (
    <header className={cn('border-b bg-card', look === 'wide-only' && 'max-lg:hidden')}>
      <div className={cn(WIDTH, 'flex flex-wrap items-center gap-2 py-3 lg:gap-4')}>
        {isSearch && <BackButton className="lg:hidden" />}
        <Link
          to="/"
          lang="ar"
          aria-label={t('nav.home')}
          className={cn('shrink-0 rounded-lg text-wordmark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring', wide)}
        >
          {t('common.wordmark')}
        </Link>
        <DeliverTo className={wide} />
        {isSearch ? <SearchField className="flex-1" /> : <SearchLink className="max-lg:order-3 max-lg:basis-full lg:flex-1" />}
        <TopNav />
        <span className={wide}>
          <LanguageButton />
        </span>
        <ZoneHint className={cn('order-2 basis-full lg:order-3', wide)} />
        {notice && <div className="order-4 basis-full">{notice}</div>}
      </div>
    </header>
  )
}

type TitleBarProps = {
  title: ReactNode
  /** Before the title. */
  start?: ReactNode
  /** After the title, where there is room for it. */
  note?: ReactNode
  end?: ReactNode
  /** A page of the bar at the bottom has none. */
  hasBack?: boolean
}

/** The name of a page: the header of a phone, and a line above the content of a wide screen. */
export function TitleBar({ title, start, note, end, hasBack }: TitleBarProps) {
  return (
    <div className="border-b bg-card lg:border-0 lg:bg-transparent">
      <div className={cn(WIDTH, 'flex min-h-16 items-center gap-2 py-2 lg:pt-6 lg:pb-0')}>
        {hasBack && <BackButton />}
        {start}
        <h1 className="min-w-0 text-h3 wrap-anywhere lg:text-h2">{title}</h1>
        {note && <p className="ms-1 text-small text-muted-foreground max-lg:hidden">{note}</p>}
        {end && <div className="ms-auto flex shrink-0 items-center gap-2">{end}</div>}
      </div>
    </div>
  )
}

type ShopShellProps = {
  /** The home page and the search keep the header of the site on a phone too. Every other page has its own there. */
  header: 'home' | 'search' | ReactNode
  /** Under the header of the site, for something about the whole town. */
  notice?: ReactNode
  /** False for a page with its own buttons at the bottom of a phone. */
  hasNav?: boolean
  className?: string
  children: ReactNode
}

/** Around every page of the shop. */
export function ShopShell({ header, notice, hasNav = true, className, children }: ShopShellProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { governorate, center } = usePlace()
  const look = header === 'home' ? 'home' : header === 'search' ? 'search' : null
  return (
    <div className={cn('flex min-h-dvh flex-col', hasNav && 'max-lg:pb-14')}>
      <ShopHeader look={look ?? 'wide-only'} notice={notice} />
      {!look && header}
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
