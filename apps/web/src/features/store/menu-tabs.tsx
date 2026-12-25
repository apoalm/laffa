import type { StoreCategory } from '@laffa/api'
import { formatNumber } from '@laffa/shared'
import { cn } from '@laffa/ui/lib/utils'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ownName } from '../../lib/names'

export const categoryId = (id: string) => `category-${id}`

/** Under the two bars at the top of a phone. */
const LINE = 140

/** The category in front of the reader: the last one whose title went past the bars. */
function useCurrentCategory(categories: readonly StoreCategory[]) {
  const [current, setCurrent] = useState(0)
  const ids = categories.map(({ id }) => id).join(' ')
  useEffect(() => {
    let frame = 0
    function find() {
      frame = 0
      const tops = ids.split(' ').map((id) => document.getElementById(categoryId(id))?.getBoundingClientRect().top ?? Infinity)
      // The last ones may be too short to ever get there.
      const isAtEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
      setCurrent(isAtEnd ? tops.length - 1 : Math.max(tops.findLastIndex((top) => top <= LINE), 0))
    }
    const onScroll = () => {
      frame ||= requestAnimationFrame(find)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [ids])
  return Math.min(current, categories.length - 1)
}

/** The categories: a bar that scrolls sideways on a phone, and a column on a wide screen. */
export function MenuTabs({ categories, className }: { categories: readonly StoreCategory[]; className?: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const current = useCurrentCategory(categories)
  const bar = useRef<HTMLDivElement>(null)

  // Keeps the tab in sight, without moving the page.
  useEffect(() => {
    const [box, tab] = [bar.current, bar.current?.children[current]]
    if (!box || !(tab instanceof HTMLElement)) return
    box.scrollTo({ left: tab.offsetLeft - (box.clientWidth - tab.clientWidth) / 2, behavior: 'smooth' })
  }, [current])

  return (
    <nav aria-label={t('store.menu')} className={className}>
      <div
        ref={bar}
        className="flex gap-6 overflow-x-auto border-b bg-card px-4 [scrollbar-width:none] lg:flex-col lg:gap-1 lg:rounded-xl lg:border-0 lg:p-2 lg:shadow-sm"
      >
        {categories.map((category, index) => (
          <button
            key={category.id}
            type="button"
            aria-current={index === current || undefined}
            onClick={() => document.getElementById(categoryId(category.id))?.scrollIntoView({ behavior: 'smooth' })}
            className={cn(
              'flex h-12 shrink-0 cursor-pointer items-center gap-3 border-b-3 border-transparent text-body font-semibold whitespace-nowrap text-muted-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-[current]:border-orange-500 aria-[current]:font-extrabold aria-[current]:text-foreground',
              'lg:h-11 lg:justify-between lg:rounded-lg lg:border-s-3 lg:border-b-0 lg:px-3 lg:text-start lg:whitespace-normal lg:aria-[current]:bg-navy-50',
            )}
          >
            <bdi>{ownName(locale, category)}</bdi>
            <span aria-hidden className="text-caption max-lg:hidden">
              {formatNumber(category.products.length, locale)}
            </span>
          </button>
        ))}
      </div>
    </nav>
  )
}
