import { formatPrice, nameIn } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { OptionSheet } from '@laffa/ui/components/option-sheet'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link, useLocation } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { townSearch } from './place'
import { usePlace } from './use-place'

/** The areas of the town, with what delivery costs in each. */
export function ZoneSheet({ open, onOpenChange }: { open: boolean; onOpenChange(open: boolean): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const href = useLocation({ select: (location) => location.href })
  const { center, zone, choose } = usePlace()
  if (!center) return null
  return (
    <OptionSheet
      open={open}
      onOpenChange={onOpenChange}
      value={zone?.id}
      onChange={(zoneId) => void choose({ centerId: center.id, zoneId })}
      options={center.zones
        .filter(({ isActive }) => isActive)
        .map((one) => ({ value: one.id, label: nameIn(locale, one), extra: formatPrice(one.feeCents, locale) }))}
      title={t('place.pickZone')}
      hint={t('place.feeHint')}
      closeLabel={t('common.close')}
    >
      <Button asChild variant="ghost" block>
        <Link to="/town" search={townSearch(href)}>
          {t('place.other')}
        </Link>
      </Button>
    </OptionSheet>
  )
}
