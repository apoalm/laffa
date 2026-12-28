import { useTranslation } from 'react-i18next'

/** On a page that changes without a press. */
export function LiveBadge() {
  const { t } = useTranslation()
  return (
    <span className="flex h-8 items-center gap-2 rounded-full bg-teal-50 px-3 text-caption text-teal-700">
      <span aria-hidden className="size-2 animate-pulse rounded-full bg-teal-500 motion-reduce:animate-none" />
      {t('order.live')}
    </span>
  )
}
