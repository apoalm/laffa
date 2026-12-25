import { categoriesQuery, productsQuery } from '@laffa/api'
import { Card } from '@laffa/ui/components/card'
import { cn } from '@laffa/ui/lib/utils'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useMyStore } from './my-store'

/** What a new store still needs before customers can order from it, or null while that is not known. */
export function useSetup() {
  const client = useSupabase()
  const store = useMyStore()
  const { data: categories } = useQuery(categoriesQuery(client, store.id))
  const { data: products } = useQuery(productsQuery(client, store.id))
  if (!categories || !products) return null
  const steps = [
    { name: 'details', to: '/merchant/store/details', isDone: true },
    { name: 'hours', to: '/merchant/store/hours', isDone: store.hours.length > 0 },
    { name: 'category', to: '/merchant/categories', isDone: categories.length > 0 },
    { name: 'item', to: '/merchant/items/$productId', isDone: products.length > 0 },
  ] as const
  return { steps, isDone: steps.every((step) => step.isDone) }
}

export function SetupCard({ steps }: Pick<NonNullable<ReturnType<typeof useSetup>>, 'steps'>) {
  const { t } = useTranslation()
  return (
    <Card>
      <h2 className="text-title font-extrabold">{t('merchant.store.setup.title')}</h2>
      <p className="text-hint text-muted-foreground">{t('merchant.store.setup.hint')}</p>
      <ul className="mt-2 divide-y divide-sand-200">
        {steps.map(({ name, to, isDone }) => {
          const label = t(`merchant.store.setup.${name}`)
          return (
            <li key={name} className="flex min-h-12 items-center gap-3">
              <span
                className={cn('flex size-7 shrink-0 items-center justify-center rounded-full', isDone ? 'bg-teal-500 text-white' : 'bg-sand-200')}
              >
                {isDone && <Check aria-hidden className="size-4" />}
              </span>
              <span className={cn('flex-1 font-semibold', isDone && 'font-normal text-muted-foreground')}>{label}</span>
              {!isDone && (
                <Link
                  to={to}
                  params={{ productId: 'new' }}
                  aria-label={`${label}: ${t('common.add')}`}
                  className="flex min-h-11 items-center px-2 text-small font-extrabold text-orange-700 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {t('common.add')}
                </Link>
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
