import { createFileRoute } from '@tanstack/react-router'

import { WalletDetail } from '../../../features/admin/money/wallet-detail'

export const Route = createFileRoute('/_app/admin/money/wallets/$profileId')({ component: OpenWallet })

function OpenWallet() {
  const { profileId } = Route.useParams()
  return <WalletDetail key={profileId} id={profileId} search={Route.useSearch()} />
}
