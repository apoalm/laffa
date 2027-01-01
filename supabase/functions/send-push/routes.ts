/** What a path and a tag are made of: a row of take_push_messages. */
type Push = { kind: string; role: string; subject_id: string | null; details: object }

const WALLETS: Record<string, string> = { merchant: '/merchant/store/wallet', driver: '/driver/wallet', craftsman: '/craftsman/wallet' }
const ABOUT_ORDER = /^(order_(?!offer)|rx_|job_(?!offer)|price_)/

/** The page that a press on a notification opens. Each role has one site, so a path is enough. */
export function pathOf({ kind, role, subject_id: id }: Push): string {
  if (kind.startsWith('subscription_') || kind.startsWith('topup_')) return WALLETS[role] ?? '/'
  if (kind === 'reward') return '/account/wallet'
  if (kind === 'order_offer') return '/driver/orders?tab=offers'
  if (kind === 'order_gone') return '/driver/orders?tab=mine'
  if (kind === 'job_offer') return '/craftsman/requests?tab=available'
  if (kind === 'job_gone') return '/craftsman/requests?tab=mine'
  if (!id) return '/'
  if (kind.startsWith('stuck_')) return `/admin/orders/${id}`
  if (!ABOUT_ORDER.test(kind) && kind !== 'complaint_answered') return '/'
  if (role === 'customer') return `/orders/${id}`
  if (role === 'driver') return kind === 'order_given' ? `/driver/orders/${id}?tab=mine` : `/driver/orders/${id}`
  if (role === 'craftsman') return `/craftsman/requests/${id}?tab=${kind === 'job_given' || kind === 'price_agreed' ? 'mine' : 'done'}`
  if (role !== 'merchant') return '/'
  const tab = { order_new: 'new', rx_new: 'new', rx_accepted: 'active', order_called_off: 'done' }[kind]
  return tab ? `/merchant/orders/${id}?tab=${tab}` : `/merchant/orders/${id}`
}

/** A notification takes the place of an older one with the same tag. */
export function tagOf({ kind, subject_id: id }: Push): string {
  return ABOUT_ORDER.test(kind) ? `order-${id}` : [kind.split('_')[0] === 'order' || kind === 'job_offer' ? 'offer' : kind.split('_')[0], id].filter(Boolean).join('-')
}
