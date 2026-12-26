import { type Center, placesQuery, saveCenter, sectionsQuery, type Zone } from '@laffa/api'
import { nameIn } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Notice } from '@laffa/ui/components/notice'
import { Tabs } from '@laffa/ui/components/tabs'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { EditButton } from '../../dashboard/edit-button'
import { Detail, DetailPart } from '../../dashboard/detail'
import { CenterStatusField } from './center-status'
import { LimitsTab } from './limits-tab'
import { NameSheet } from './name-sheet'
import { SectionsTab } from './sections-tab'
import { ZoneSheet } from './zone-sheet'
import { ZonesTab } from './zones-tab'

export const CENTER_TABS = ['zones', 'sections', 'limits'] as const
export type CenterTab = (typeof CENTER_TABS)[number]

function OneCenter({ center, tab, onClose }: { center: Center; tab: CenterTab; onClose(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const client = useSupabase()
  const navigate = useNavigate()
  const [open, setOpen] = useState<'name' | 'new-zone' | Zone | null>(null)
  const { data: sections } = useQuery(sectionsQuery(client))
  // A section that is hidden everywhere is not open here either.
  const openSections = sections
    ? sections.filter(({ id, isActive }) => isActive && center.sectionIds.includes(id)).length
    : center.sectionIds.length
  const name = nameIn(locale, center)
  const status = <CenterStatusField center={center} openSections={openSections} />
  const close = () => setOpen(null)

  return (
    <Detail
      title={<bdi>{name}</bdi>}
      badge={<EditButton name={name} onClick={() => setOpen('name')} />}
      action={status}
      footer={
        tab === 'zones' && (
          <Button variant="secondary" block onClick={() => setOpen('new-zone')}>
            <Plus aria-hidden />
            {t('admin.places.addZone')}
          </Button>
        )
      }
      onClose={onClose}
    >
      {!isWide && status}
      {center.status !== 'hidden' && !center.zones.some((zone) => zone.isActive) && (
        <Notice tone="warning">{t('admin.places.noZonesWarning')}</Notice>
      )}
      <DetailPart>
        <Tabs
          label={name}
          value={tab}
          tabs={CENTER_TABS.map((value) => ({ value, label: t(`admin.places.${value}`) }))}
          onChange={(next) =>
            void navigate({ to: '/admin/places/$centerId', params: { centerId: String(center.id) }, search: { tab: next }, replace: true })
          }
        >
          {tab === 'zones' && <ZonesTab center={center} onEdit={setOpen} />}
          {tab === 'sections' && <SectionsTab center={center} />}
          {tab === 'limits' && <LimitsTab center={center} />}
        </Tabs>
      </DetailPart>
      {open === 'name' && (
        <NameSheet
          title={t('admin.places.editCenter')}
          submitLabel={t('common.save')}
          names={center}
          save={(names) => saveCenter(client, { ...names, id: center.id, governorateId: center.governorateId, position: center.position })}
          onClose={close}
        />
      )}
      {open === 'new-zone' && <ZoneSheet center={center} onClose={close} />}
      {open !== null && typeof open === 'object' && <ZoneSheet center={center} zone={open} onClose={close} />}
    </Detail>
  )
}

/** The center that is open in the list. */
export function CenterDetail({ id, tab }: { id: number; tab: CenterTab }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const places = useQuery(placesQuery(useSupabase()))
  const close = () => void navigate({ to: '/admin/places' })
  const center = places.data?.flatMap(({ centers }) => centers).find((one) => one.id === id)
  if (center) return <OneCenter center={center} tab={tab} onClose={close} />
  return (
    <Detail onClose={close}>
      {places.data ? (
        <p className="py-8 text-center text-muted-foreground">{t('admin.places.pick')}</p>
      ) : places.isError ? (
        <LoadFailed error={places.error} isRetrying={places.isFetching} onRetry={() => void places.refetch()} />
      ) : (
        <Loading />
      )}
    </Detail>
  )
}
