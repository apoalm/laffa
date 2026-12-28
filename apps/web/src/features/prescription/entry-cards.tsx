import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { Link } from '@tanstack/react-router'
import { Camera, ChevronRight, FilePlus2, ShieldCheck } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

const TILE = 'flex shrink-0 -rotate-4 items-center justify-center rounded-t-2xl rounded-b-lg bg-teal-500 text-white'

/** Above the pharmacies of a town. */
export function SectionCard() {
  const { t } = useTranslation()
  const titleId = useId()
  return (
    <section aria-labelledby={titleId}>
      <Card className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className={`${TILE} size-14`}>
            <FilePlus2 aria-hidden className="size-6" />
          </span>
          <div className="min-w-0">
            <h2 id={titleId} className="text-title font-extrabold">
              {t('rx.title')}
            </h2>
            <p className="text-small text-muted-foreground">{t('rx.cardBody')}</p>
          </div>
        </div>
        <Button asChild className="max-lg:w-full">
          <Link to="/prescription">
            <Camera aria-hidden />
            {t('rx.cardButton')}
          </Link>
        </Button>
        <p className="flex items-start gap-2 text-hint text-teal-700 lg:basis-full">
          <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t('rx.cardPrivate')}
        </p>
      </Card>
    </section>
  )
}

/** On the page of a pharmacy that is open. */
export function StoreCard({ storeId }: { storeId: string }) {
  const { t } = useTranslation()
  return (
    <Link
      to="/prescription"
      search={{ store: storeId }}
      className="flex items-center gap-3 rounded-xl border-[1.5px] border-teal-200 bg-teal-50 p-3 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <span className={`${TILE} size-11`}>
        <Camera aria-hidden className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-body font-extrabold">{t('rx.title')}</span>
        <span className="block text-small text-muted-foreground">{t('rx.cardBody')}</span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 rtl:-scale-x-100" />
    </Link>
  )
}
