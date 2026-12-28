import { formatPrice, type OrderQuote } from '@laffa/shared'
import { Card } from '@laffa/ui/components/card'
import { Switch } from '@laffa/ui/components/switch'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Wallet } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** Off until the customer turns it on: it is their money. */
export function WalletSwitch({ quote, isOn, onChange }: { quote: OrderQuote; isOn: boolean; onChange(isOn: boolean): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  // The same amount on and off, also while the new numbers are on their way.
  const cents = Math.min(quote.walletBalanceCents, quote.cashDueCents + quote.walletCents)
  if (cents <= 0) return null
  const label = t('cart.useWallet', { amount: formatPrice(cents, locale) })
  return (
    <Card className="flex items-center gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-yellow-100 text-yellow-800">
        <Wallet aria-hidden className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-option font-extrabold">{label}</h2>
        <p className="text-small text-muted-foreground">{t('cart.walletBalance', { amount: formatPrice(quote.walletBalanceCents, locale) })}</p>
      </div>
      <Switch checked={isOn} onCheckedChange={onChange} label={label} />
    </Card>
  )
}
