import { cartCount, formatNumber } from '@laffa/shared'
import { cn } from '@laffa/ui/lib/utils'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link, type LinkProps, useLocation } from '@tanstack/react-router'
import { ClipboardList, House, type LucideIcon, ShoppingBag, User } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useCart } from '../cart/cart-store'
import { useUnreadChats } from '../prescription/use-unread-chats'

type MenuLinkProps = {
  to: LinkProps['to']
  label: string
  /** What is written, if the name says more. */
  text?: string
  icon: LucideIcon
  look: 'bottom' | 'top' | 'top-icon'
  /** Other pages that belong to it. */
  also?: string
  count?: number
}

const looks = {
  bottom: 'h-14 flex-col justify-center gap-0.5 text-caption text-muted-foreground aria-[current]:font-extrabold aria-[current]:text-foreground',
  top: 'h-12 gap-2 rounded-full px-3 text-small font-semibold aria-[current]:font-extrabold',
  'top-icon': 'size-12 justify-center rounded-full',
}

function MenuLink({ to, label, text = label, icon: Icon, look, also, count = 0 }: MenuLinkProps) {
  const locale = useLocale()
  const isAlso = useLocation({ select: ({ pathname }) => also !== undefined && pathname.startsWith(also) })
  return (
    <Link
      to={to}
      activeOptions={{ includeSearch: false, exact: to === '/' }}
      aria-current={isAlso ? 'true' : undefined}
      aria-label={label}
      className={cn(
        'group relative flex items-center focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
        looks[look],
      )}
    >
      <Icon aria-hidden className={cn('shrink-0 group-aria-[current]:fill-navy-300/30', look === 'bottom' ? 'size-6' : 'size-5')} />
      {count > 0 && (
        <span
          aria-hidden
          className={cn(
            'absolute flex h-5 min-w-5 items-center justify-center rounded-full border border-white bg-primary px-1 text-caption text-white',
            look === 'bottom' ? 'start-1/2 top-0.5' : 'start-6 top-1',
          )}
        >
          {formatNumber(count, locale)}
        </span>
      )}
      {look !== 'top-icon' && <span aria-hidden>{text}</span>}
    </Link>
  )
}

/** The number of things in the cart is in its name too. */
function useCartLink() {
  const { t } = useTranslation()
  const count = cartCount(useCart().cart)
  return { count, label: count > 0 ? t('nav.cartCount', { count }) : t('nav.cart') }
}

/** The same for what pharmacies wrote. */
function useOrdersLink() {
  const { t } = useTranslation()
  const count = useUnreadChats()
  return { count, label: count > 0 ? t('nav.ordersUnread', { count }) : t('nav.orders'), text: t('nav.orders') }
}

/** The bar at the bottom of a phone. */
export function BottomNav() {
  const { t } = useTranslation()
  const cart = useCartLink()
  const orders = useOrdersLink()
  return (
    <nav aria-label={t('nav.label')} className="fixed inset-x-0 bottom-0 z-30 border-t bg-card lg:hidden">
      <div className="mx-auto grid max-w-120 grid-cols-4">
        <MenuLink look="bottom" to="/" also="/sections/" label={t('nav.home')} icon={House} />
        <MenuLink look="bottom" to="/orders" {...orders} icon={ClipboardList} />
        <MenuLink look="bottom" to="/cart" {...cart} text={t('nav.cart')} icon={ShoppingBag} />
        <MenuLink look="bottom" to="/account" label={t('nav.account')} icon={User} />
      </div>
    </nav>
  )
}

/** The same in the header of a wide screen, where the name of the site leads home. */
export function TopNav() {
  const { t } = useTranslation()
  const cart = useCartLink()
  const orders = useOrdersLink()
  return (
    <nav aria-label={t('nav.label')} className="flex items-center gap-1 max-lg:hidden">
      <MenuLink look="top" to="/orders" {...orders} icon={ClipboardList} />
      <MenuLink look="top-icon" to="/cart" {...cart} icon={ShoppingBag} />
      <MenuLink look="top-icon" to="/account" label={t('nav.account')} icon={User} />
    </nav>
  )
}
