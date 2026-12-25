import { amountOf, type CartLine, GRAMS_STEP, MAX_GRAMS, MAX_PIECES } from '@laffa/shared'
import { Stepper } from '@laffa/ui/components/stepper'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

import { ownName } from '../../lib/names'
import { useAmountText } from '../store/item-card'
import { cartActions } from './cart-store'

/** The amount of a line. Where nothing else removes it, the last step does. */
export function LineStepper({ line, canRemove }: { line: CartLine; canRemove?: boolean }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const amountText = useAmountText()
  const name = ownName(locale, line)
  const isWeight = line.grams !== undefined
  return (
    <Stepper
      size="sm"
      value={amountOf(line)}
      onChange={(amount) => cartActions.setAmount(line.key, amount)}
      text={amountText(isWeight ? 'kg' : 'piece', amountOf(line))}
      step={isWeight ? GRAMS_STEP : 1}
      max={isWeight ? MAX_GRAMS : MAX_PIECES}
      lessLabel={t('item.less', { name })}
      moreLabel={t('item.more', { name })}
      removeLabel={canRemove ? `${t('common.remove')} ${name}` : undefined}
    />
  )
}
