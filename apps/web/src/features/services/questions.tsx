import type { MyService } from '@laffa/api'
import { formatPrice } from '@laffa/shared'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

import type { Answer } from './use-answer'

/** The second look before an answer that nobody can take back. */
export function Questions({ service, answer }: { service: MyService; answer: Answer }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { question, beforeCents, failure } = answer
  const price = formatPrice(service.quote?.cents ?? 0, locale)
  const common = {
    onOpenChange: (open: boolean) => !open && answer.close(),
    cancelLabel: t('common.back'),
    pending: answer.isPending,
    error: failure ? t(`errors.${failure}`) : undefined,
    onConfirm: answer.confirm,
  }
  // Each price has buttons of its own: a press that began on the one before agrees to nothing.
  const name = service.quote?.at
  return (
    <>
      {beforeCents === null ? (
        <ConfirmSheet
          key={name}
          {...common}
          open={question === 'yes'}
          title={t('service.quote.yesTitle', { price })}
          hint={t('service.quote.yesBody')}
          confirmLabel={t('service.quote.yesConfirm')}
        />
      ) : (
        <ConfirmSheet
          key={name}
          {...common}
          open={question === 'yes'}
          title={t('service.quote.changedTitle')}
          hint={t('service.quote.changedBody', { before: formatPrice(beforeCents, locale), price })}
          confirmLabel={t('service.quote.changedConfirm', { price })}
        />
      )}
      <ConfirmSheet {...common} danger open={question === 'no'} title={t('service.quote.noTitle')} hint={t('service.quote.noBody')} confirmLabel={t('service.quote.noConfirm')} />
      <ConfirmSheet
        {...common}
        danger
        open={question === 'cancel'}
        title={t('service.cancelTitle')}
        hint={t(service.status === 'accepted' ? 'service.cancelBodyAccepted' : 'service.cancelBody')}
        confirmLabel={t('service.cancel')}
      />
    </>
  )
}
