import type { AdminCoupon } from '@laffa/api'
import { formatNumber } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

export const STATE_LOOKS = { running: 'open', scheduled: 'rx', ended: 'closed', off: 'closed' } as const

/** How often customers used it, and out of how many times. */
export function useUsedText() {
  const { t } = useTranslation()
  const locale = useLocale()
  return ({ uses, max_uses: max }: Pick<AdminCoupon, 'uses' | 'max_uses'>) =>
    max === null
      ? t('admin.coupons.used', { count: uses })
      : t('admin.coupons.usedOf', { used: formatNumber(uses, locale), max: formatNumber(max, locale) })
}
