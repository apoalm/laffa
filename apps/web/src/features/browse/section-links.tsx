import type { Section, StoreSummary } from '@laffa/api'
import { nameIn } from '@laffa/shared'
import { SectionTile } from '@laffa/ui/components/section-tile'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { isCrafts, isShown } from './use-town-shop'

type SectionLinksProps = { sections: readonly Section[]; stores: readonly StoreSummary[]; hasCrafts: boolean }

/** The sections that have a store or a craftsman in this town, in the order of the admin. */
export function SectionLinks({ sections, stores, hasCrafts }: SectionLinksProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const id = useId()
  const used = new Set(stores.map(({ sectionId }) => sectionId))
  const shown = sections.filter((section) => (isShown(section) && used.has(section.id)) || (isCrafts(section) && hasCrafts))
  if (shown.length === 0) return null
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="text-h3 lg:text-h2">
        {t('browse.need')}
      </h2>
      <div className="grid grid-cols-5 gap-x-1 gap-y-3 lg:grid-cols-10">
        {shown.map((section, index) => (
          <Link
            key={section.id}
            {...(isCrafts(section) ? { to: '/services' } : { to: '/sections/$slug', params: { slug: section.slug } })}
            className="flex min-w-0 flex-col items-center gap-2 rounded-xl py-1 text-center text-hint font-semibold focus-visible:outline-2 focus-visible:outline-ring"
          >
            <SectionTile color={section.color} icon={section.icon} flip={index % 2 === 1} />
            {/* One long word may lean over the edge of its column, and is not cut in two. */}
            <span className="-mx-0.5 max-w-[calc(100%+0.25rem)] wrap-break-word max-[380px]:text-caption">{nameIn(locale, section)}</span>
          </Link>
        ))}
      </div>
    </section>
  )
}
