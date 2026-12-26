import { joinList, type Named, nameIn } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

type AddressLinesProps = { zone: Named; address: { street: string; landmark: string | null; floor: string | null } }

/** Where the customer lives, as they wrote it. */
export function AddressLines({ zone, address: { street, landmark, floor } }: AddressLinesProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <>
      <p className="text-small text-muted-foreground wrap-anywhere">
        {joinList(locale, [nameIn(locale, zone), ''])}
        <bdi>{street}</bdi>
        {floor && joinList(locale, ['', t('driver.orders.floor', { floor: `\u2068${floor}\u2069` })])}
      </p>
      {landmark && <p className="text-small text-muted-foreground wrap-anywhere">{t('driver.orders.landmark', { landmark: `\u2068${landmark}\u2069` })}</p>}
    </>
  )
}
