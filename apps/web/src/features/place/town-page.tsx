import type { Governorate } from '@laffa/api'
import { nameIn } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ChoiceList } from '@laffa/ui/components/choice-list'
import { LanguageButton } from '@laffa/web-core/components/language-button'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { logo } from '@laffa/web-core/lib/logo'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useMutation } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { type ReactNode, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { Place } from './place'
import { usePlace } from './use-place'

function Step({ number, title, children }: { number: number; title: string; children(titleId: string): ReactNode }) {
  const titleId = useId()
  return (
    <section>
      <h2 id={titleId} className="flex items-center gap-3 text-body font-extrabold">
        <span aria-hidden className="flex size-7 items-center justify-center rounded-full bg-navy-800 text-small font-extrabold text-white">
          {number}
        </span>
        {title}
      </h2>
      <div className="mt-2 rounded-xl bg-card px-4 shadow-xs md:rounded-none md:px-0 md:shadow-none">{children(titleId)}</div>
    </section>
  )
}

const ROW = 'min-h-14 has-data-[state=checked]:font-extrabold'

type TownFormProps = { governorates: Governorate[]; place: Place | null; onChoose(centerId: number): Promise<void> }

function TownForm({ governorates, place, onChoose }: TownFormProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const hintId = useId()
  const [centerId, setCenterId] = useState(place?.centerId ?? null)
  const [picked, setPicked] = useState<number | null>(null)
  const only = governorates.length === 1 ? governorates[0] : undefined
  const current = governorates.find(({ id }) => id === picked) ?? governorates.find(({ centers }) => centers.some(({ id }) => id === centerId)) ?? only
  const center = current?.centers.find(({ id }) => id === centerId)
  const go = useMutation({ mutationFn: onChoose })
  return (
    <form
      className="flex flex-1 flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        if (center) go.mutate(center.id)
      }}
    >
      <Step number={1} title={t('place.governorate')}>
        {(titleId) => (
          <ChoiceList
            labelledBy={titleId}
            rowClassName={ROW}
            value={current?.id ?? null}
            onChange={setPicked}
            options={governorates.map((governorate) => ({ value: governorate.id, label: nameIn(locale, governorate) }))}
          />
        )}
      </Step>
      {current && (
        <Step number={2} title={t('place.town')}>
          {(titleId) => (
            <ChoiceList
              labelledBy={titleId}
              rowClassName={ROW}
              value={center?.id ?? null}
              onChange={setCenterId}
              options={current.centers.map((town) => ({
                value: town.id,
                label: nameIn(locale, town),
                extra: town.status === 'coming_soon' && <Badge variant="soon">{t('place.soon')}</Badge>,
              }))}
            />
          )}
        </Step>
      )}
      <div className="mt-auto flex flex-col gap-2 pt-2">
        {!center && (
          <p id={hintId} className="text-center text-small text-muted-foreground">
            {t('place.townFirst')}
          </p>
        )}
        <Button type="submit" block disabled={!center} loading={go.isPending} aria-describedby={center ? undefined : hintId}>
          {t('place.go')}
        </Button>
      </div>
    </form>
  )
}

/** The first page of somebody new. On a wide screen it is a card in the middle. */
export function TownPage({ to }: { to: string }) {
  const { t } = useTranslation()
  const router = useRouter()
  const { place, towns, choose } = usePlace()
  const governorates = towns.data?.filter(({ centers }) => centers.length > 0)

  async function go(centerId: number) {
    // The area belongs to its town.
    await choose({ centerId, zoneId: place?.centerId === centerId ? place.zoneId : null })
    await router.navigate({ href: to })
  }

  return (
    <div className="flex min-h-dvh flex-col md:items-center md:justify-center md:p-6">
      <main className="mx-auto flex w-full max-w-phone flex-1 flex-col gap-5 px-5 pt-4 pb-6 md:max-w-120 md:flex-none md:rounded-2xl md:bg-card md:p-7 md:shadow-sm">
        <div className="flex justify-end">
          <LanguageButton />
        </div>
        <div className="flex flex-col items-center text-center">
          <img src={logo} alt="" width={128} height={128} className="md:rounded-2xl" />
          <h1 className="mt-3 text-h1">{t('auth.welcome.title')}</h1>
          <p className="mt-1 text-muted-foreground">{t('auth.welcome.body')}</p>
        </div>
        {governorates ? (
          <TownForm governorates={governorates} place={place} onChoose={go} />
        ) : towns.isError ? (
          <LoadFailed error={towns.error} isRetrying={towns.isFetching} onRetry={() => void towns.refetch()} />
        ) : (
          <Loading />
        )}
      </main>
    </div>
  )
}
