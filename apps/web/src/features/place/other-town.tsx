import { nameIn } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useMutation } from '@tanstack/react-query'
import { MapPin } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Banner } from '../../components/banner'
import { findPlace } from './place'
import { usePlace } from './use-place'

/** For a store of another town than the visitor chose: they can look, and change the town to order. */
export function OtherTown({ centerId }: { centerId: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { center, towns, choose } = usePlace()
  const change = useMutation({ mutationFn: () => choose({ centerId, zoneId: null }) })
  const own = findPlace(towns.data, { centerId, zoneId: null }).center
  // Without a name there is nothing to say yet.
  if (!own || center?.id === centerId) return null
  const town = nameIn(locale, own)
  return (
    <Banner icon={<MapPin aria-hidden />} title={t('place.otherTownStore', { town })}>
      {center && <p>{t('place.otherTownBody', { current: nameIn(locale, center) })}</p>}
      <Button type="button" variant="secondary" loading={change.isPending} onClick={() => change.mutate()} className="mt-2">
        {t('place.switchTown', { town })}
      </Button>
    </Banner>
  )
}
