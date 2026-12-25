import { createFileRoute } from '@tanstack/react-router'

import { ShopShell } from '../../features/shell/shop-shell'

export const Route = createFileRoute('/_town/')({ component: Home })

function Home() {
  return <ShopShell header="home">{null}</ShopShell>
}
