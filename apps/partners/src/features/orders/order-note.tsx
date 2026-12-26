import { MessageSquareText } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** What the customer wrote about the order. */
export function OrderNote({ text }: { text: string }) {
  const { t } = useTranslation()
  return (
    <p className="flex items-start gap-3 rounded-xl bg-yellow-100 px-4 py-3 text-small text-yellow-900">
      <MessageSquareText aria-hidden className="mt-0.5 size-5 shrink-0" />
      <span className="min-w-0 wrap-anywhere">
        <span className="font-extrabold">{t('merchant.orders.note')}</span> <bdi>{text}</bdi>
      </span>
    </p>
  )
}
