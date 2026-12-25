import { type Center, PLACES_KEY, type Section, sectionsQuery, setCenterSection } from '@laffa/api'
import { nameIn } from '@laffa/shared'
import { SectionTile } from '@laffa/ui/components/section-tile'
import { Switch } from '@laffa/ui/components/switch'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useChange } from '../../dashboard/use-change'

function SectionRow({ center, section }: { center: Center; section: Section }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const client = useSupabase()
  const change = useChange(PLACES_KEY, (isOpen: boolean) =>
    setCenterSection(client, { centerId: center.id, sectionId: section.id, isOpen }),
  )
  const name = nameIn(locale, section)
  return (
    <li className="flex min-h-15 items-center gap-3 border-b border-sand-200 py-2 last:border-0">
      <SectionTile size="sm" color={section.color} icon={section.icon} />
      <span className="min-w-0 flex-1 text-option font-extrabold wrap-anywhere">
        <bdi>{name}</bdi>
      </span>
      <Switch
        checked={change.isPending ? change.variables : center.sectionIds.includes(section.id)}
        onCheckedChange={(isOpen) => change.mutate(isOpen)}
        label={t('admin.places.sectionOpen', { name })}
        pending={change.isPending}
      />
    </li>
  )
}

/** The sections that work in this center. One that is hidden everywhere is left out. */
export function SectionsTab({ center }: { center: Center }) {
  const sections = useQuery(sectionsQuery(useSupabase()))
  if (!sections.data) {
    if (!sections.isError) return <Loading rows={2} />
    return <LoadFailed error={sections.error} isRetrying={sections.isFetching} onRetry={() => void sections.refetch()} />
  }
  return (
    <ul>
      {sections.data
        .filter(({ isActive }) => isActive)
        .map((section) => (
          <SectionRow key={section.id} center={center} section={section} />
        ))}
    </ul>
  )
}
