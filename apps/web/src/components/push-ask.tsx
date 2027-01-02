import { PushAskCard } from '@laffa/web-core/push/ask-card'
import { usePush } from '@laffa/web-core/push/use-push'
import { useTranslation } from 'react-i18next'

/**
 * Offers to tell a customer what becomes of what they have just sent. Only while nobody has answered: that is
 * what it asks about. `isNarrow` is for a column at the side.
 */
export function PushAsk({ about, isNarrow }: { about: 'order' | 'craft' | 'rx'; isNarrow?: boolean }) {
  const { t } = useTranslation()
  const { isComputer } = usePush()
  const hint = t(`push.ask.${about}Hint`)
  return <PushAskCard title={t(`push.ask.${about}`)} hint={isComputer ? `${hint} ${t('push.ask.wide')}` : hint} isNarrow={isNarrow} />
}
