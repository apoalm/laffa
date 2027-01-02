import { expect, it } from 'vitest'

import { forgetPushDevice, savePushDevice } from './push'
import { createStubClient } from './stub-client'

const DEVICE = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', p256dh: 'key', auth: 'secret' }

it('saves this device for the account that is signed in', async () => {
  const { client, calls } = createStubClient()
  await savePushDevice(client, 'user-1', DEVICE)
  expect(calls).toMatchObject([{ path: 'rpc/save_push_device', body: { p_endpoint: DEVICE.endpoint, p_p256dh: 'key', p_auth: 'secret' } }])
})

it('does not save it for somebody else who signed in meanwhile', async () => {
  const { client, calls } = createStubClient({}, 'user-2')
  await expect(savePushDevice(client, 'user-1', DEVICE)).rejects.toMatchObject({ code: 'not_authenticated' })
  expect(calls).toEqual([])
})

it('forgets this device', async () => {
  const { client, calls } = createStubClient()
  await forgetPushDevice(client, DEVICE.endpoint)
  expect(calls).toMatchObject([{ path: 'rpc/forget_push_device', body: { p_endpoint: DEVICE.endpoint } }])
})
