import type { StorePage } from '@laffa/api'
import { cairoWeekday, spokenTime, WEEK } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { Sheet } from '@laffa/ui/components/sheet'
import { cn } from '@laffa/ui/lib/utils'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { MapPin, Phone } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { OwnText } from '../../components/own-text'
import { useNow } from '../shell/use-now'

/** The whole week, the address and the phone of a store. */
export function InfoSheet({ store, open, onOpenChange }: { store: StorePage; open: boolean; onOpenChange(open: boolean): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const today = cairoWeekday(useNow())
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t('store.hours')} closeLabel={t('common.close')}>
      <table className="w-full border-separate border-spacing-0 rounded-xl bg-background text-small">
        <tbody>
          {WEEK.map((weekday) => {
            const day = store.hours.find((one) => one.weekday === weekday)
            const isToday = weekday === today
            return (
              <tr key={weekday} data-today={isToday || undefined} className={cn(isToday && 'font-extrabold')}>
                <th scope="row" className="px-4 py-2 text-start font-normal in-data-today:font-extrabold">
                  <span className="inline-flex items-center gap-2">
                    {t(`days.${weekday}`)}
                    {isToday && (
                      <Badge variant="open" className="h-5 bg-teal-500 text-white">
                        {t('store.today')}
                      </Badge>
                    )}
                  </span>
                </th>
                <td className="px-4 py-2 text-end">
                  {!day
                    ? t('store.dayOff')
                    : day.opensAt === day.closesAt
                      ? t('store.allDay')
                      : `${spokenTime(t, day.opensAt, locale)} – ${spokenTime(t, day.closesAt, locale)}`}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="flex items-start gap-3">
        <MapPin aria-hidden className="mt-1 size-5 shrink-0 text-orange-600" />
        <div className="min-w-0">
          <h3 className="text-small font-extrabold">{t('store.address')}</h3>
          <OwnText lines="all" className="text-small text-muted-foreground">
            {store.address}
          </OwnText>
        </div>
      </div>
      {/* A pharmacy talks in the chat of a prescription, where a price is agreed and nothing gets lost. */}
      {!store.section.allowsPrescription && (
      <div className="flex items-center gap-3">
        <Phone aria-hidden className="size-5 shrink-0 text-orange-600" />
        <div className="min-w-0 flex-1">
          <h3 className="text-small font-extrabold">{t('store.phone')}</h3>
          <bdi dir="ltr" className="text-small">
            {store.phone}
          </bdi>
        </div>
        <Button asChild variant="secondary">
          <a href={`tel:${store.phone}`}>{t('store.call')}</a>
        </Button>
      </div>
      )}
    </Sheet>
  )
}
