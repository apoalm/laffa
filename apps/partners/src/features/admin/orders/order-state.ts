import type { AdminOrder } from '@laffa/api'
import type { OrderStatus } from '@laffa/shared'

export const ADMIN_ORDER_TABS = ['help', 'active', 'done'] as const
export type AdminOrderTab = (typeof ADMIN_ORDER_TABS)[number]

export type Look = 'open' | 'closed' | 'paused' | 'soldout'
export const LOOKS: Record<OrderStatus, Look> = {
  pending: 'paused',
  accepted: 'paused',
  driver_assigned: 'open',
  picked_up: 'open',
  delivered: 'open',
  rejected: 'soldout',
  cancelled: 'closed',
  failed: 'closed',
}

export type Action = 'assign' | 'release' | 'move' | 'cancel' | 'deliver' | 'fail'
/** What an admin may do, the likeliest first. After the store is paid, an order can only be closed. */
export const ACTIONS: Partial<Record<OrderStatus, readonly Action[]>> = {
  pending: ['cancel'],
  accepted: ['assign', 'cancel'],
  driver_assigned: ['release', 'move', 'cancel'],
  picked_up: ['deliver', 'fail'],
}

/** A question, with what the admin saw when it was asked. */
export type Asked = { action: Action; status: OrderStatus; driverId: string | null }

/** The question still makes sense: a driver may have taken the order, or picked it up, while the admin was on the phone. */
export const isStillAsked = (asked: Asked, order: Pick<AdminOrder, 'status' | 'driver'>) =>
  asked.status === order.status && asked.driverId === (order.driver?.id ?? null)
