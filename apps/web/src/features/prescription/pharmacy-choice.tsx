import { type Section, sortStores, statusOf, type StoreSummary } from '@laffa/api'
import { spokenTime } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { ChoiceList } from '@laffa/ui/components/choice-list'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ownName } from '../../lib/names'
import { StoreLogo } from '../browse/store-look'
import { isShown, useTownShop } from '../browse/use-town-shop'
import { useNow } from '../shell/use-now'

/**
 * Which pharmacy gets it. `storeId` is the one whose page this came from. Without one, the best open one is chosen at
 * first, but never `except`, which had the prescription already. Undefined while nobody knows which that is.
 */
export function usePharmacies(storeId: string | null, except: string | null | undefined) {
  const now = useNow()
  const { stores, sectionOf, failure } = useTownShop()
  const [picked, setPicked] = useState(storeId)
  const [isPicking, setIsPicking] = useState(storeId === null)
  const isPharmacy = (store: StoreSummary) => {
    const section = sectionOf(store)
    return section !== undefined && isShown(section) && section.allowsPrescription
  }
  const open = stores && sortStores(stores.filter(isPharmacy), now).open
  const first = except === undefined ? undefined : open?.find(({ id }) => id !== except)
  // The first one stays the choice, also when another one comes before it later.
  if (picked === null && first) setPicked(first.id)
  // The one they chose may have closed. It never goes to another one in silence.
  const chosen = open?.find(({ id }) => id === picked)
  return { open, chosen, sectionOf, failure, now, pick: setPicked, isPicking: isPicking || (open !== undefined && !chosen), startPicking: () => setIsPicking(true) }
}

export type Pharmacies = ReturnType<typeof usePharmacies>

function useOpenText(now: number) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (store: StoreSummary) => {
    const status = statusOf(store, now)
    return status.state === 'open' && status.closesAt ? t('rx.openUntil', { time: spokenTime(t, status.closesAt, locale) }) : t('store.open')
  }
}

type Look = { store: StoreSummary; section: Section | undefined }
const Logo = ({ store, section }: Look) => <StoreLogo store={store} section={section} size="sm" />

/** The pharmacy that was chosen already. */
export function ChosenPharmacy({ pharmacies }: { pharmacies: Pharmacies }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const openText = useOpenText(pharmacies.now)
  const { chosen, sectionOf, startPicking } = pharmacies
  if (!chosen) return null
  return (
    <Card className="flex items-center gap-3 py-3">
      <Logo store={chosen} section={sectionOf(chosen)} />
      <div className="min-w-0 flex-1">
        <h2 className="text-option font-extrabold wrap-anywhere">
          <bdi>{ownName(locale, chosen)}</bdi>
        </h2>
        <p className="text-small text-muted-foreground">{openText(chosen)}</p>
      </div>
      <Button type="button" variant="ghost" aria-label={`${t('rx.change')} ${t('rx.pharmacy')}`} onClick={startPicking} className="shrink-0 px-3 text-small text-orange-700">
        {t('rx.change')}
      </Button>
    </Card>
  )
}

export function PharmacyList({ pharmacies }: { pharmacies: Pharmacies }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const titleId = useId()
  const openText = useOpenText(pharmacies.now)
  const { open = [], chosen, sectionOf, pick } = pharmacies
  return (
    <section aria-labelledby={titleId}>
      <Card>
        <h2 id={titleId} className="text-title font-extrabold">
          {t('rx.pharmacy')}
        </h2>
        {open.length === 0 ? (
          <p className="pt-2 text-small text-muted-foreground">{t('rx.noneOpen')}</p>
        ) : (
          <ChoiceList
            labelledBy={titleId}
            value={chosen?.id ?? null}
            onChange={pick}
            options={open.map((store) => ({
              value: store.id,
              label: ownName(locale, store),
              hint: `${store.rating === null ? t('store.new') : `${store.rating.toFixed(1)} (${t('store.reviewCount', { count: store.ratingCount })})`} · ${openText(store)}`,
              icon: <Logo store={store} section={sectionOf(store)} />,
            }))}
            rowClassName="py-2.5"
          />
        )}
      </Card>
    </section>
  )
}
