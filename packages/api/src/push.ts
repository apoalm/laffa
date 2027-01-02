import { type LaffaClient, requireUser, send } from './client'

/** Where a browser gets its notifications, and the keys that only it can read them with. */
export type PushDevice = { endpoint: string; p256dh: string; auth: string }

/** This device wants notifications. Call it again whenever the site opens: the sign-in may be another one than before. */
export async function savePushDevice(client: LaffaClient, userId: string, device: PushDevice): Promise<void> {
  await requireUser(client, userId)
  await send(client.rpc('save_push_device', { p_endpoint: device.endpoint, p_p256dh: device.p256dh, p_auth: device.auth }))
}

export async function forgetPushDevice(client: LaffaClient, endpoint: string): Promise<void> {
  await send(client.rpc('forget_push_device', { p_endpoint: endpoint }))
}
