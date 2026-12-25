import { Button } from '@laffa/ui/components/button'
import { Link } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { BottomBar } from '../../components/bottom-bar'
import { ShopShell, TitleBar } from '../shell/shop-shell'
import { AddressList } from './address-list'

export function AddressesPage({ userId }: { userId: string }) {
  const { t } = useTranslation()
  return (
    <ShopShell header={<TitleBar hasBack title={t('address.mine')} />} hasNav={false} hasCart={false} className="flex flex-col">
      <div className="flex flex-1 flex-col gap-4 lg:max-w-160">
        <AddressList userId={userId} />
        <BottomBar>
          <Button asChild block>
            <Link to="/account/addresses/$addressId" params={{ addressId: 'new' }}>
              <Plus aria-hidden />
              {t('address.new')}
            </Link>
          </Button>
        </BottomBar>
      </div>
    </ShopShell>
  )
}
