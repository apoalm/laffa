import { type Center, PLACES_KEY, setZoneOpen, type Zone } from '@laffa/api'
import { formatPrice, joinList, nameIn } from '@laffa/shared'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { Switch } from '@laffa/ui/components/switch'
import { cn } from '@laffa/ui/lib/utils'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { MapPin } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { EditButton } from '../../dashboard/edit-button'
import { useChange } from '../../dashboard/use-change'

function ZoneRow({ zone, onEdit }: { zone: Zone; onEdit(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const client = useSupabase()
  const change = useChange(PLACES_KEY, (isOpen: boolean) => setZoneOpen(client, zone.id, isOpen))
  const name = nameIn(locale, zone)
  const about = zone.isActive && zone.minutes !== null && t('admin.places.about', { minutes: zone.minutes })
  const closed = !zone.isActive && t('admin.places.zoneClosed')
  // A phone has no room for the name in the other language.
  const line = [isWide && nameIn(locale === 'ar' ? 'en' : 'ar', zone), !isWide && about, closed].filter((part) => part !== false)
  return (
    <li className="flex min-h-15 items-center gap-3 border-b border-sand-200 py-2 last:border-0">
      <div className={cn('min-w-0 flex-1 wrap-anywhere', closed && 'text-muted-foreground')}>
        <p className="text-option font-extrabold">
          <bdi>{name}</bdi>
        </p>
        {line.length > 0 && <p className="text-hint text-muted-foreground">{joinList(locale, line)}</p>}
      </div>
      {isWide && about && <span className="shrink-0 text-hint text-muted-foreground">{about}</span>}
      <span className="shrink-0 text-option font-extrabold">{formatPrice(zone.feeCents, locale)}</span>
      <Switch
        checked={change.isPending ? change.variables : zone.isActive}
        onCheckedChange={(isOpen) => change.mutate(isOpen)}
        label={t('admin.places.zoneOpen', { name })}
        pending={change.isPending}
      />
      <EditButton name={name} onClick={onEdit} className="-me-2" />
    </li>
  )
}

export function ZonesTab({ center, onEdit }: { center: Center; onEdit(zone: Zone): void }) {
  const { t } = useTranslation()
  if (center.zones.length === 0) {
    return (
      <div className="py-8">
        <EmptyState icon={MapPin} tone="navy" title={t('admin.places.zonesEmpty')} description={t('admin.places.zonesEmptyBody')} />
      </div>
    )
  }
  return (
    <ul>
      {center.zones.map((zone) => (
        <ZoneRow key={zone.id} zone={zone} onEdit={() => onEdit(zone)} />
      ))}
    </ul>
  )
}
