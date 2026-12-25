import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { ShopShell, TitleBar } from '../features/shell/shop-shell'

export const Route = createFileRoute('/cart')({ component: CartPage })

function CartPage() {
  const { t } = useTranslation()
  return <ShopShell header={<TitleBar title={t('nav.cart')} hasBack />}>{null}</ShopShell>
}
