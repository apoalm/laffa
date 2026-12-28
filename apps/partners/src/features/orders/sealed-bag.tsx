import { PackageCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** In the place of the items of an order with a prescription. The database does not even tell a driver how many there are. */
export function SealedBag() {
  const { t } = useTranslation()
  return (
    <div className="flex shrink-0 items-start gap-3 rounded-xl bg-teal-50 px-4 py-3 text-teal-700">
      <PackageCheck aria-hidden className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0">
        <p className="text-option font-extrabold">{t('driver.orders.bag')}</p>
        <p className="text-hint">{t('driver.orders.bagHint')}</p>
      </div>
    </div>
  )
}
