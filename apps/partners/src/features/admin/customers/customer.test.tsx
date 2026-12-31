// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { createDesk, CUSTOMER, uuid } from '../complaints/test-kit'
import { adminBootstrap, heading, openPage, press, refuse, screenSize, stubBrowser } from '../../dashboard/test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

let desk: ReturnType<typeof createDesk>
beforeAll(stubBrowser)
beforeEach(() => {
  desk = createDesk()
  mocks.client.current = desk.client
  mocks.getBootstrap.mockResolvedValue(adminBootstrap)
})
afterEach(() => {
  cleanup()
  toast.dismiss()
})
const plain = (element: Element | null | undefined) => element?.textContent?.replaceAll('\u00A0', ' ').replace(/[\u2066-\u2069]/g, '')

describe.each([['a laptop', true], ['a phone', false]] as const)('a customer on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it('has what they did so far', async () => {
    await openPage(`/admin/customers/${CUSTOMER}`)
    await heading('منى أحمد', 1)
    await waitFor(() => expect(plain(document.body)).toContain('Wallet balanceEGP 25'))
    const text = plain(document.body)
    for (const part of ['Active', 'Customer since 3 Nov 2026, El Qusiya', 'Delivered orders14', 'Not received3', 'Finished craft requests5', 'Cancelled after accepting1', 'Complaints2']) expect(text).toContain(part)
    expect(screen.getByRole('link', { name: 'Call منى أحمد' }).getAttribute('href')).toBe('tel:+201000000001')
    expect(plain(screen.getByRole('link', { name: /Wallet balance|EGP/ }))).toContain('EGP 25')
  })

  it('goes back to where the admin came from', async () => {
    const page = await openPage(`/admin/customers/${CUSTOMER}`)
    await heading('منى أحمد', 1)
    await press('Back')
    await waitFor(() => expect(page.path()).toBe('/admin/orders'))
  })

  it('is suspended after a question, and comes back', async () => {
    await openPage(`/admin/customers/${CUSTOMER}`)
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Suspend account' })).toBeTruthy())
    await press('Suspend account')
    const sheet = await screen.findByRole('dialog', { name: /^Suspend .*منى أحمد/ })
    expect(within(sheet).getByText('They can’t order. Their open orders go on.')).toBeTruthy()
    expect(desk.writes()).toEqual([])
    await userEvent.click(within(sheet).getByRole('button', { name: 'Suspend account' }))
    await screen.findByText('Account suspended.')
    await screen.findByText('Suspended')
    await press('Bring back account')
    await screen.findByText('Account is back.')
    expect(desk.writes().map(({ body }) => body)).toEqual([
      { p_profile_id: CUSTOMER, p_status: 'suspended' }, { p_profile_id: CUSTOMER, p_status: 'active' },
    ])
  })
})

it('says why it was not suspended', async () => {
  desk.db.answer = () => refuse('not_allowed')
  await openPage(`/admin/customers/${CUSTOMER}`)
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Suspend account' })).toBeTruthy())
  await press('Suspend account')
  await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Suspend account' }))
  await screen.findByText('You’re not allowed to do this.')
})

it('is not there', async () => {
  await openPage(`/admin/customers/${uuid(5)}`)
  await screen.findByText('This customer doesn’t exist.')
})
