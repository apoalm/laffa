import { type Center, type Governorate, placesQuery, saveCenter, saveGovernorate } from '@laffa/api'
import { nameIn } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { MapPin, Plus } from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { EditButton } from '../../dashboard/edit-button'
import { nextPosition } from '../../dashboard/position'
import { Split } from '../../dashboard/split'
import { NameSheet } from './name-sheet'
import { StatusBadge } from './status-badge'

function CenterRow({ center }: { center: Center }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const openZones = center.zones.filter((zone) => zone.isActive).length
  return (
    <li>
      <Link
        to="/admin/places/$centerId"
        params={{ centerId: String(center.id) }}
        // The tab of the center does not matter.
        activeOptions={{ includeSearch: false }}
        className="flex items-center gap-3 rounded-xl border-2 border-transparent bg-card p-3 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-[current=page]:border-navy-800"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-navy-50 text-navy-600">
          <MapPin aria-hidden className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block leading-6 font-extrabold wrap-anywhere">
            <bdi>{nameIn(locale, center)}</bdi>
          </span>{' '}
          <span className="block text-hint text-muted-foreground">
            {openZones > 0 ? t('admin.places.zoneCount', { count: openZones }) : t('admin.places.noZones')}
          </span>
        </span>{' '}
        <StatusBadge status={center.status} />
      </Link>
    </li>
  )
}

function GovernoratePart({ governorate, onEdit, onAdd }: { governorate: Governorate; onEdit(): void; onAdd(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const titleId = useId()
  const name = nameIn(locale, governorate)
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <div className="flex items-center gap-1">
        <h2 id={titleId} className="min-w-0 text-small font-semibold text-muted-foreground wrap-anywhere">
          {t('admin.places.governorate', { name })}
        </h2>
        <EditButton name={name} onClick={onEdit} />
        <Button
          type="button"
          variant="ghost"
          aria-label={t('admin.places.addCenterIn', { name })}
          onClick={onAdd}
          className="ms-auto min-h-11 px-2 text-small text-orange-700"
        >
          <Plus aria-hidden className="size-4" />
          {t('admin.places.addCenter')}
        </Button>
      </div>
      {governorate.centers.length > 0 && (
        <ul className="flex flex-col gap-3">
          {governorate.centers.map((center) => (
            <CenterRow key={center.id} center={center} />
          ))}
        </ul>
      )}
    </section>
  )
}

type Open = { what: 'new-governorate' } | { what: 'governorate' | 'new-center'; governorate: Governorate }

/** Every place where Laffa works or will work. `detail` is the center that is open, if any. */
export function PlacesPage({ detail }: { detail: ReactNode }) {
  const { t } = useTranslation()
  const isWide = useIsWide()
  const client = useSupabase()
  const navigate = useNavigate()
  const places = useQuery(placesQuery(client))
  const [open, setOpen] = useState<Open | null>(null)
  const close = () => setOpen(null)

  const list = places.data ? (
    <div className="flex flex-col gap-5">
      {places.data.map((governorate) => (
        <GovernoratePart
          key={governorate.id}
          governorate={governorate}
          onEdit={() => setOpen({ what: 'governorate', governorate })}
          onAdd={() => setOpen({ what: 'new-center', governorate })}
        />
      ))}
    </div>
  ) : places.isError ? (
    <LoadFailed error={places.error} isRetrying={places.isFetching} onRetry={() => void places.refetch()} />
  ) : (
    <Loading />
  )

  return (
    <>
      <Split
        title={t('admin.nav.places')}
        action={
          places.data && (
            <Button variant="secondary" onClick={() => setOpen({ what: 'new-governorate' })} className="max-lg:w-full">
              <Plus aria-hidden />
              {t('admin.places.addGovernorate')}
            </Button>
          )
        }
        list={list}
        // Next to the list, it would only say once more that nothing has loaded.
        detail={isWide && !places.data ? null : detail}
        empty={places.data && t('admin.places.pick')}
      />
      {open?.what === 'new-governorate' && (
        <NameSheet
          title={t('admin.places.newGovernorate')}
          submitLabel={t('admin.places.addGovernorate')}
          save={(names) => saveGovernorate(client, { ...names, position: nextPosition(places.data ?? []) })}
          onClose={close}
        />
      )}
      {open?.what === 'governorate' && (
        <NameSheet
          title={t('admin.places.editGovernorate')}
          submitLabel={t('common.save')}
          names={open.governorate}
          save={(names) => saveGovernorate(client, { ...names, id: open.governorate.id, position: open.governorate.position })}
          onClose={close}
        />
      )}
      {open?.what === 'new-center' && (
        <NameSheet
          title={t('admin.places.newCenter')}
          submitLabel={t('admin.places.addCenter')}
          save={(names) =>
            saveCenter(client, { ...names, governorateId: open.governorate.id, position: nextPosition(open.governorate.centers) })
          }
          // Its areas come next.
          onSaved={(id) => void navigate({ to: '/admin/places/$centerId', params: { centerId: String(id) }, ignoreBlocker: true })}
          onClose={close}
        />
      )}
    </>
  )
}
