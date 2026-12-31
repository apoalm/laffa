import { nameIn } from '@laffa/shared'
import { TradeChoice } from '@laffa/ui/components/trade-picker'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { StepError, StepPanel, type StepProps } from './step-parts'

export function TradeStep({ form, isAsked, isMoved, onTrade }: StepProps & { isMoved: boolean; onTrade(id: number): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const titleId = useId()
  return (
    <StepPanel title={t('services.trade.title')} titleId={titleId} isMoved={isMoved}>
      <p className="-mt-2 text-option text-muted-foreground lg:text-small">{t('services.trade.body', { center: nameIn(locale, form.center) })}</p>
      <TradeChoice
        labelledBy={titleId}
        trades={form.trades.map((trade) => ({ id: trade.id, label: nameIn(locale, trade), icon: trade.icon }))}
        value={form.trade?.id ?? null}
        onChange={onTrade}
      />
      <StepError code={form.isTradeGone ? 'trade_not_available' : isAsked ? form.problemOf('tradeId') : undefined} />
    </StepPanel>
  )
}
