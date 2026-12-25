import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePlace } from '../place/use-place'
import { ZoneSheet } from '../place/zone-sheet'

const LINK = '-my-3 flex h-11 cursor-pointer items-center rounded-lg font-extrabold text-orange-600 focus-visible:outline-2 focus-visible:outline-ring'

/** Beside the price of the delivery, which depends on the area. */
export function PickZone({ centerId, isChange }: { centerId: number; isChange: boolean }) {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const { center, towns } = usePlace()
  if (!center && towns.isError) {
    return (
      <button type="button" onClick={() => void towns.refetch()} className={LINK}>
        {t('common.retry')}
      </button>
    )
  }
  // The areas of another town are of no use.
  if (center?.id !== centerId) return '—'
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => setIsOpen(true)} className={LINK}>
        {t(isChange ? 'place.change' : 'place.pickZone')}
      </button>
      <ZoneSheet open={isOpen} onOpenChange={setIsOpen} />
    </>
  )
}
