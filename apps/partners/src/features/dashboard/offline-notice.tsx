import { WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** The last orders could not be read, so one may be missing. */
export function OfflineNotice({ text }: { /** What may be missing, if that is not an order. */ text?: string }) {
  const { t } = useTranslation()
  return (
    <div role="alert" className="flex items-center gap-3 rounded-xl bg-yellow-100 px-4 py-3 text-small text-yellow-900">
      <WifiOff aria-hidden className="size-5 shrink-0" />
      <p>
        <span className="font-extrabold">{t('merchant.reception.offlineTitle')}</span> {text ?? t('merchant.reception.offline')}
      </p>
    </div>
  )
}
