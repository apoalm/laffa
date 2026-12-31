// @vitest-environment jsdom
import { createStubClient } from '@laffa/api/stub-client'
import { toast } from '@laffa/ui/components/toaster'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { adminBootstrap, findRow, heading, openPage, press, refuse, type Reply, row, screenSize, stubBrowser } from '../../dashboard/test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

const names = (id: number, en: string) => ({ id, name_ar: en, name_en: en })
const center = { ...names(1, 'El Qusiya'), governorate: { name_ar: 'أسيوط', name_en: 'Assiut' } }
type Role = 'merchant' | 'driver' | 'craftsman'
type Status = 'pending' | 'active' | 'rejected' | 'suspended'
/** One partner, as the database keeps them. */
type Person = {
  id: string; role: Role; status: Status; name: string; sentAt: string; reason: string | null
  zoneId?: number; commission?: number; freeUntil?: string
}
const trade = (id: number, en: string, is_active = true) => ({ ...names(id, en), icon: 'wrench', is_active, position: id })
const person = (id: string, role: Role, name: string, status: Status = 'pending'): Person => ({
  id, role, status, name, sentAt: `2026-12-24T10:00:0${id.at(-1)}.123456+00:00`, reason: null,
})
const work = ({ role, zoneId = 11, commission, freeUntil }: Person) => ({
  store: role === 'merchant'
    ? {
        id: 's-1', name: 'Grill House', phone: '0882345678', address: 'شارع الجيش', center, section: { ...names(1, 'Restaurants'), allows_prescription: server.takesPrescriptions }, zone: names(zoneId, 'El Hamra'),
        terms: commission === undefined ? null : { commission_bps: commission },
      }
    : null,
  driver: role === 'driver' ? { free_until: freeUntil ?? null, center } : null,
  craftsman: role === 'craftsman' ? { center, photo_path: 'craftsman_photo/ali.webp', completed_jobs: 128, trades: [{ trade: names(4, 'Plumber') }, { trade: names(5, 'AC repair') }], subscription: freeUntil ? { ends_at: freeUntil, status: 'active' } : null } : null,
})
const profile = (one: Person) => ({ id: one.id, role: one.role, status: one.status, full_name: one.name, phone: '+201000000003', ...work(one) })
const photos = ({ id, role }: Person) => role === 'merchant'
  ? { id_card_front_path: null, id_card_back_path: null, selfie_path: null }
  : { id_card_front_path: `id_card/${id}-front.webp`, id_card_back_path: `id_card/${id}-back.webp`, selfie_path: `selfie/${id}.webp` }

const zone = (id: number, en: string, is_active = true) => ({ ...names(id, en), delivery_fee_cents: 1500, delivery_minutes: null, is_active, position: id })
const place = (id: number, en: string, zones: object[], sections = [1]) => ({
  ...names(id, en), governorate_id: 1, status: 'active', position: id, max_order_cents: 1, max_open_orders_per_driver: 1, max_open_now_jobs: 1, zones,
  center_sections: sections.map((section_id) => ({ section_id })),
})
const PLACES = [
  {
    id: 1, name_ar: 'أسيوط', name_en: 'Assiut', position: 1,
    centers: [
      place(1, 'El Qusiya', [zone(11, 'El Hamra'), zone(12, 'El Mahatta'), zone(13, 'El Souq', false)]),
      place(2, 'Manfalut', [zone(21, 'El Balad')]),
      // Without an area, and without the section of the store.
      place(3, 'Dairut', []),
      place(4, 'Abnub', [zone(41, 'El Gharbeya')], [2]),
    ],
  },
]

/** The server, as far as these pages know it. A test changes what it needs. */
const server = {
  people: [] as Person[],
  freeMonths: 2,
  takesPrescriptions: false,
  stats: { chats: 50, orders: 38, reply_seconds: 240, attempts: 3 } as object,
  chats: [] as object[],
  review: null as null | ((body: { p_profile_id: string }) => Reply | Promise<Reply>),
  signed: (): Reply => ({ body: { url: 'https://cdn.test/signed' } }),
  list: null as null | (() => Reply),
  places: (): Reply => ({ body: PLACES }),
  terms: (): Reply => ({ status: 204 }),
  reviews: [] as Record<string, unknown>[],
  price: 10_000 as number | null,
  status: null as null | (() => Reply),
}
let calls: ReturnType<typeof createStubClient>['calls']

async function open(href: string) {
  mocks.getBootstrap.mockResolvedValue(adminBootstrap)
  return openPage(href)
}
const reviews = () => calls.filter((call) => call.path === 'rpc/review_partner').map((call) => call.body)
const MOHAMED = person('p-1', 'driver', 'Mohamed')
const MONA = person('p-2', 'merchant', 'Mona')
const ALI = person('p-3', 'craftsman', 'Ali')

beforeAll(stubBrowser)
beforeEach(() => {
  screenSize.isWide = true
  Object.assign(server, {
    people: [MOHAMED, MONA, ALI].map((one) => ({ ...one })), freeMonths: 2, price: 10_000, takesPrescriptions: false, chats: [], stats: { chats: 50, orders: 38, reply_seconds: 240, attempts: 3 }, review: null, list: null, status: null, places: () => ({ body: PLACES }), terms: () => ({ status: 204 }), signed: () => ({ body: { url: 'https://cdn.test/signed' } }),
  })
  const json = { 'content-type': 'application/json' }
  const stub = createStubClient(({ method, path, query, body }) => {
    if (path === 'rpc/admin_prescription_stats') return { body: server.stats }
    if (path === 'prescription_requests') return { body: server.chats }
    if (path === 'topup_requests') return { headers: { 'content-range': '*/0' } }
    if (path === 'partner_applications') {
      const status = query['profile.status']?.replace('eq.', '')
      const found = server.people.filter((one) => one.status === status)
      if (method === 'HEAD') return { headers: { 'content-range': `*/${found.length}` } }
      return server.list?.() ?? { body: found.map((one) => ({ submitted_at: one.sentAt, profile: profile(one) })) }
    }
    if (path === 'profiles') {
      const one = server.people.find(({ id }) => query.id === `eq.${id}`)
      if (!one) return { status: 406, body: { code: 'PGRST116', message: 'no rows' } }
      return { body: { ...profile(one), application: { submitted_at: one.sentAt, rejection_reason: one.reason, ...photos(one) } } }
    }
    if (path === 'platform_settings') return { body: { free_months: server.freeMonths, default_commission_bps: 1000, subscription_cents: server.price } }
    if (path === 'governorates') return server.places()
    if (path === 'store_reviews' || path === 'craftsman_reviews') return { body: server.reviews }
    if (path === 'rpc/set_review_hidden') {
      const { p_id, p_hidden } = body as { p_id: string; p_hidden: boolean }
      Object.assign(server.reviews.find(({ order_id, request_id }) => (order_id ?? request_id) === p_id)!, { is_hidden: p_hidden })
      return { status: 204 }
    }
    if (path === 'rpc/set_partner_terms' || path === 'rpc/set_craftsman_terms') return server.terms()
    if (path === 'trades') return { body: [trade(3, 'Carpenter'), trade(4, 'Plumber'), trade(5, 'AC repair', false), trade(6, 'Old trade', false)] }
    if (path === 'complaints' && query['request.craftsman_id']) return { headers: { 'content-range': '*/2' } }
    if (path === 'rpc/set_account_status') {
      const change = body as { p_profile_id: string; p_status: Status }
      const answer = server.status?.()
      if (answer) return answer
      server.people.find(({ id }) => id === change.p_profile_id)!.status = change.p_status
    }
    if (path === '/functions/v1/signed-media-url') return { ...server.signed(), headers: json }
    if (path === 'rpc/review_partner') {
      const decision = body as { p_profile_id: string; p_approve: boolean; p_reason?: string }
      const answer = server.review?.(decision)
      if (answer) return answer as Reply
      const one = server.people.find(({ id }) => id === decision.p_profile_id)!
      Object.assign(one, { status: decision.p_approve ? 'active' : 'rejected', reason: decision.p_reason ?? null })
    }
    return { status: 204 }
  })
  mocks.client.current = stub.client
  calls = stub.calls
})
afterEach(() => {
  cleanup()
  toast.dismiss()
})

describe('the dashboard', () => {
  it('says how many wait', async () => {
    const page = await open('/admin/partners')
    await heading('Registrations', 1)
    expect(page.path()).toBe('/admin/partners')
    const nav = screen.getByRole('navigation', { name: 'Admin dashboard' })
    const current = within(nav).getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page')
    expect(current.map((link) => link.textContent)).toEqual([expect.stringContaining('Registrations')])
    expect(await within(nav).findByText('3 waiting')).toBeTruthy()
    expect(screen.getByText('Hoda').tagName).toBe('BDI')
  })

  it('leads to every page', async () => {
    const page = await open('/admin')
    await heading('Orders', 1)
    for (const [name, path] of [['Money', '/admin/money/topups'], ['Places', '/admin/places'], ['Sections and trades', '/admin/sections'], ['Banners', '/admin/banners'], ['Settings', '/admin/settings'], ['More', '/admin/more']] as const) {
      await userEvent.click(within(screen.getByRole('navigation')).getByRole('link', { name }))
      await heading(name, 1)
      expect(page.path()).toBe(path)
    }
  })

  it('has the rest of the pages, the language and the way out under "More"', async () => {
    screenSize.isWide = false
    await open('/admin/more')
    await heading('More', 1)
    const main = within(screen.getByRole('main'))
    // The arrows stand at the end of their rows.
    expect(main.getByText('Places').className).toContain('flex-1')
    expect(main.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/admin/complaints', '/admin/coupons', '/admin/rewards', '/admin/places', '/admin/sections', '/admin/subscriptions', '/admin/offers', '/admin/banners', '/admin/settings'])
    expect(main.getByRole('button', { name: 'العربية' })).toBeTruthy()
    expect(main.getByRole('button', { name: 'Sign out' })).toBeTruthy()
  })
})

describe('the list', () => {
  it('shows who waits, with their work, their place and how long', async () => {
    await open('/admin/partners')
    await findRow('Mohamed')
    expect(row('Mohamed').textContent).toContain('Driver, El Qusiya')
    // A store is known by its name.
    expect(row('Grill House').textContent).toContain('Merchant, El Qusiya')
    expect(row('Ali').textContent).toContain('Craftsman, El Qusiya')
    expect(screen.getByRole('radio', { name: 'Waiting 3' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('Choose a registration from the list.')).toBeTruthy()
  })

  it('opens the tab of the address, and a wrong one is those who wait', async () => {
    server.people.push(person('p-4', 'driver', 'Sami', 'suspended'))
    await open('/admin/partners?tab=suspended')
    await findRow('Sami')
    expect(screen.queryByText('Mohamed')).toBeNull()
    cleanup()
    await open('/admin/partners?tab=nothing')
    await findRow('Mohamed')
  })

  it('keeps the tab in the address, and closes what was open', async () => {
    server.people.push(person('p-4', 'driver', 'Sami', 'active'))
    const page = await open('/admin/partners/p-1')
    await heading('Mohamed', 2)
    await userEvent.click(screen.getByRole('radio', { name: 'Approved' }))
    await userEvent.click(await findRow('Sami'))
    await heading('Sami', 2)
    expect(page.href()).toBe('/admin/partners/p-4?tab=active')
    // They were decided about already.
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
  })

  it('says that nobody waits', async () => {
    server.people = []
    await open('/admin/partners')
    await screen.findByText('No registrations are waiting')
    expect(screen.queryByText('Choose a registration from the list.')).toBeNull()
    await userEvent.click(screen.getByRole('radio', { name: 'Rejected' }))
    await screen.findByText('Nobody is here')
  })

  it('says so when it does not load, and tries again', async () => {
    server.list = () => ({ status: 500, body: {} })
    await open('/admin/partners')
    await screen.findByText('We couldn’t load this.')
    expect(screen.queryByText('No registrations are waiting')).toBeNull()
    server.list = null
    await press('Try again')
    await findRow('Mohamed')
  })

  it('goes on after 30', async () => {
    const many = Array.from({ length: 30 }, (_, index) => person(`p-${index + 10}`, 'driver', `Driver ${index}`))
    server.list = () => ({ body: many.map((one) => ({ submitted_at: one.sentAt, profile: profile(one) })) })
    await open('/admin/partners')
    await findRow('Driver 0')
    server.list = () => ({ body: [{ submitted_at: ALI.sentAt, profile: profile(ALI) }] })
    await press('Load more')
    await findRow('Ali')
    expect(row('Driver 29')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
  })
})

const facts = () =>
  Object.fromEntries(
    screen.getAllByRole('term').map((term) => [term.textContent, term.nextElementSibling?.textContent]),
  )

describe('one registration', () => {
  it('of a merchant has the store, and no photos', async () => {
    await open('/admin/partners/p-2')
    await heading('Grill House', 2)
    expect(facts()).toMatchObject({
      'Store owner': 'Mona', Section: 'Restaurants', 'Store phone': '0882345678', Center: 'El Qusiya, Assiut', Area: 'El Hamra', Address: 'شارع الجيش',
      Sent: '24 Dec 2026, 12:00 PM',
    })
    expect(facts()).not.toHaveProperty('If you approve, free until')
    expect(screen.queryByRole('img')).toBeNull()
    // Beside the name, so not among the facts.
    expect(screen.getByRole('link', { name: /Call Grill House/ }).getAttribute('href')).toBe('tel:+201000000003')
    expect(facts()).not.toHaveProperty('Mobile')
  })

  it('of a craftsman has the trades and three photos, one of them for customers', async () => {
    await open('/admin/partners/p-3')
    await heading('Ali', 2)
    expect(facts()).toMatchObject({ Trades: 'Plumber, AC repair', Center: 'El Qusiya, Assiut' })
    for (const name of ['Front of the ID card', 'Back of the ID card', 'Personal photo']) {
      expect(await screen.findByRole('button', { name: `Enlarge ${name}` })).toBeTruthy()
    }
    expect(screen.getByText(/Customers see it after approval/)).toBeTruthy()
    const asked = calls.filter((call) => call.path.endsWith('signed-media-url')).map((call) => (call.body as { path: string }).path)
    // The third one is what customers will see, and not the private copy.
    expect(asked.sort()).toEqual(['id_card/p-3-back.webp', 'id_card/p-3-front.webp'])
    const shown = screen.getByRole('button', { name: 'Enlarge Personal photo' }).querySelector('img')!
    expect(shown.src).toBe('https://cdn.laffa.test/craftsman_photo/ali.webp')
    fireEvent.error(shown)
    await press('The photo didn’t open. Try again')
    expect(await screen.findByRole('button', { name: 'Enlarge Personal photo' })).toBeTruthy()
  })

  it('of a driver says until when they are free', async () => {
    await open('/admin/partners/p-1')
    await heading('Mohamed', 2)
    await waitFor(() => expect(facts()).toHaveProperty('If you approve, free until'))
    expect(screen.queryByText(/Customers see it after approval/)).toBeNull()
    cleanup()
    server.freeMonths = 0
    const reads = () => calls.filter((call) => call.path === 'platform_settings').length
    const before = reads()
    await open('/admin/partners/p-1')
    await heading('Mohamed', 2)
    await waitFor(() => expect(reads()).toBeGreaterThan(before))
    expect(facts()).not.toHaveProperty('If you approve, free until')
  })

  it('that was rejected says why', async () => {
    Object.assign(server.people[0]!, { status: 'rejected', reason: 'الصورة مش واضحة' })
    await open('/admin/partners/p-1?tab=rejected')
    await heading('Mohamed', 2)
    expect(screen.getByText('Rejected because')).toBeTruthy()
    expect(screen.getByText('الصورة مش واضحة').tagName).toBe('BDI')
    for (const name of ['Approve', 'Reject', 'Save', 'Suspend account', 'Bring back account']) expect(screen.queryByRole('button', { name })).toBeNull()
  })

  it('that is not there says so', async () => {
    await open('/admin/partners/p-9')
    await screen.findByText('This partner doesn’t exist.')
    expect(await findRow('Mohamed')).toBeTruthy()
  })

  it('is a page of its own on a phone, with a way back', async () => {
    screenSize.isWide = false
    const page = await open('/admin/partners')
    await userEvent.click(await findRow('Mohamed'))
    await heading('Mohamed', 1)
    expect(screen.queryByRole('radio')).toBeNull()
    expect(screen.getByRole('link', { name: '+20 10 0000 0003' }).getAttribute('href')).toBe('tel:+201000000003')
    await press('Back')
    await heading('Registrations', 1)
    expect(page.path()).toBe('/admin/partners')
  })
})

describe('a photo', () => {
  const NAME = 'Front of the ID card'
  it('opens large', async () => {
    await open('/admin/partners/p-1')
    await userEvent.click(await screen.findByRole('button', { name: `Enlarge ${NAME}` }))
    const dialog = await screen.findByRole('dialog', { name: NAME })
    expect(within(dialog).getByRole('img', { name: NAME }).getAttribute('src')).toBe('https://cdn.test/signed')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('gets a new link when there was none, or when it has expired', async () => {
    server.signed = () => ({ status: 500, body: { code: 'unknown' } })
    await open('/admin/partners/p-1')
    const failed = () => screen.queryAllByRole('button', { name: /The photo didn’t open/ })
    await waitFor(() => expect(failed()).toHaveLength(3))
    server.signed = () => ({ body: { url: 'https://cdn.test/old' } })
    await userEvent.click(failed()[0]!)
    const button = await screen.findByRole('button', { name: `Enlarge ${NAME}` })
    fireEvent.error(button.querySelector('img')!)
    expect(failed()).toHaveLength(3)
    server.signed = () => ({ body: { url: 'https://cdn.test/new' } })
    await userEvent.click(failed()[0]!)
    const again = await screen.findByRole('button', { name: `Enlarge ${NAME}` })
    expect(again.querySelector('img')?.getAttribute('src')).toBe('https://cdn.test/new')
  })
})

describe('approving', () => {
  it('goes on to the next one, and one less waits', async () => {
    const page = await open('/admin/partners/p-1')
    await heading('Mohamed', 2)
    await press('Approve')
    await screen.findByText('You approved Mohamed.')
    // At the bottom it would cover the buttons for the next one.
    expect(document.querySelector('[data-sonner-toaster]')?.getAttribute('data-y-position')).toBe('top')
    await heading('Grill House', 2)
    expect(page.path()).toBe('/admin/partners/p-2')
    await screen.findByRole('radio', { name: 'Waiting 2' })
    expect(screen.queryByText('Mohamed')).toBeNull()
    // To the last digit, or the database would say that it has changed.
    expect(reviews()).toEqual([{ p_profile_id: 'p-1', p_submitted_at: MOHAMED.sentAt, p_approve: true }])
  })

  it('goes from the last one of the list to the first', async () => {
    const page = await open('/admin/partners/p-3')
    await heading('Ali', 2)
    await press('Approve')
    await heading('Mohamed', 2)
    expect(page.path()).toBe('/admin/partners/p-1')
  })

  it('ends with an empty list', async () => {
    server.people = [{ ...MOHAMED }]
    const page = await open('/admin/partners/p-1')
    await heading('Mohamed', 2)
    await press('Approve')
    await screen.findByText('No registrations are waiting')
    expect(page.path()).toBe('/admin/partners')
  })

  it('goes back to the list on a phone', async () => {
    screenSize.isWide = false
    const page = await open('/admin/partners/p-1')
    await heading('Mohamed', 1)
    await press('Approve')
    await heading('Registrations', 1)
    expect(page.path()).toBe('/admin/partners')
    await waitFor(() => expect(screen.queryByRole('link', { name: /^Mohamed/ })).toBeNull())
  })

  it('is sent once, and nothing else can be decided meanwhile', async () => {
    let answer: (reply: unknown) => void = () => {}
    const client = mocks.client.current as { rpc: unknown }
    const rpc = vi.fn((name: string) => new Promise((resolve) => void (name === 'review_partner' && (answer = resolve))))
    client.rpc = rpc
    await open('/admin/partners/p-1')
    await heading('Mohamed', 2)
    await press('Approve')
    await press('Approve')
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Reject' }).disabled).toBe(true)
    expect(rpc.mock.calls.filter(([name]) => name === 'review_partner')).toHaveLength(1)
    await act(async () => answer({ data: null, error: null, status: 204 }))
    await heading('Grill House', 2)
  })

  it('never takes the admin away from somebody they opened meanwhile', async () => {
    let answer: (reply: unknown) => void = () => {}
    const client = mocks.client.current as { rpc: unknown }
    client.rpc = () => new Promise((resolve) => (answer = resolve))
    const page = await open('/admin/partners/p-1')
    await heading('Mohamed', 2)
    await press('Approve')
    await userEvent.click(row('Ali'))
    await heading('Ali', 2)
    await press('Reject')
    await userEvent.type(await screen.findByLabelText('Reason'), 'A reason')
    await act(async () => answer({ data: null, error: null, status: 204 }))
    await screen.findByText('You approved Mohamed.')
    expect(page.path()).toBe('/admin/partners/p-3')
    expect(screen.getByLabelText<HTMLTextAreaElement>('Reason').value).toBe('A reason')
  })

  it('shows what somebody else has decided meanwhile', async () => {
    server.review = () => {
      server.people[0]!.status = 'active'
      return refuse('application_changed')
    }
    await open('/admin/partners/p-1')
    await heading('Mohamed', 2)
    await press('Approve')
    await screen.findByText('This application has changed or was already reviewed. Open it again.')
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull())
    await heading('Mohamed', 2)
  })

  it('says so when it fails, and stays', async () => {
    server.review = () => ({ status: 500, body: {} })
    await open('/admin/partners/p-1')
    await heading('Mohamed', 2)
    await press('Approve')
    await screen.findByText('We couldn’t connect. Check your connection and try again.')
    expect(screen.getByRole('button', { name: 'Approve' })).toBeTruthy()
  })
})

describe('rejecting', () => {
  const reason = () => screen.getByLabelText<HTMLTextAreaElement>('Reason')
  const choices = () => within(screen.getByRole('dialog')).getAllByRole('radio').map((radio) => radio.textContent)
  async function start(id: string, name: string) {
    await open(`/admin/partners/${id}`)
    await heading(name, 2)
    await press('Reject')
    await screen.findByRole('dialog', { name: 'Reason for rejecting' })
  }

  it('needs a reason', async () => {
    await start('p-1', 'Mohamed')
    await press('Reject the registration')
    await screen.findByText('Write a reason, 3 to 300 letters.')
    expect(reviews()).toEqual([])
  })

  it('takes a ready reason, which can be changed', async () => {
    await start('p-1', 'Mohamed')
    await userEvent.click(screen.getByRole('radio', { name: 'The ID card photo isn’t clear' }))
    expect(reason().value).toBe('The ID card photo isn’t clear. Take it again in good light.')
    await userEvent.type(reason(), ' Thanks')
    expect(within(screen.getByRole('dialog')).queryAllByRole('radio', { checked: true })).toEqual([])
    await press('Reject the registration')
    await screen.findByText('You rejected Mohamed.')
    await heading('Grill House', 2)
    expect(reviews()).toEqual([
      {
        p_profile_id: 'p-1', p_submitted_at: MOHAMED.sentAt, p_approve: false,
        p_reason: 'The ID card photo isn’t clear. Take it again in good light. Thanks',
      },
    ])
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('offers the reasons that fit the work', async () => {
    await start('p-1', 'Mohamed')
    expect(choices()).toEqual(['The ID card photo isn’t clear', 'The ID card has expired', 'Your photo isn’t clear'])
    cleanup()
    await start('p-2', 'Grill House')
    expect(choices()).toEqual(['The store address isn’t clear', 'Nobody answers the store phone'])
  })

  it('keeps what was typed when the connection fails', async () => {
    server.review = () => ({ status: 500, body: {} })
    await start('p-1', 'Mohamed')
    await userEvent.type(reason(), 'A reason')
    await press('Reject the registration')
    await screen.findByText('We couldn’t connect. Check your connection and try again.')
    expect(reason().value).toBe('A reason')
  })

  it('closes when the registration has changed meanwhile', async () => {
    server.review = () => {
      server.people[0]!.sentAt = '2026-12-24T11:00:00.000001+00:00'
      return refuse('application_changed')
    }
    await start('p-1', 'Mohamed')
    await userEvent.type(reason(), 'A reason')
    await press('Reject the registration')
    await screen.findByText('This application has changed or was already reviewed. Open it again.')
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(facts().Sent).toBe('24 Dec 2026, 1:00 PM'))
    // The new one can be decided about.
    server.review = null
    await press('Approve')
    await screen.findByText('You approved Mohamed.')
    expect(reviews().at(-1)).toMatchObject({ p_submitted_at: '2026-12-24T11:00:00.000001+00:00' })
  })
})

const sent = (name: string) => calls.filter((call) => call.path === `rpc/${name}`).map((call) => call.body)

describe('the terms of a partner', () => {
  const value = (label: string) => {
    const field = screen.getByRole('button', { name: label })
    return document.getElementById(field.getAttribute('aria-describedby')!.split(' ')[0]!)?.textContent
  }
  const options = () => within(screen.getByRole('dialog')).getAllByRole('radio').map((radio) => radio.closest('label')?.textContent)
  async function choose(label: string, option: string) {
    await press(label)
    await userEvent.click(within(await screen.findByRole('dialog')).getByText(option))
  }
  const freeUntil = () => screen.findByLabelText<HTMLInputElement>('Free until')
  async function openOne(one: Partial<Person>, name: string) {
    server.people = [{ ...(one.role === 'merchant' ? MONA : one.role === 'craftsman' ? ALI : MOHAMED), status: 'active', ...one }]
    await open(`/admin/partners/${server.people[0]!.id}?tab=active`)
    await heading(name, 2)
    await screen.findByRole('button', { name: 'Center' })
  }
  const openStore = (one: Partial<Person> = {}) => openOne({ role: 'merchant', ...one }, 'Grill House')

  it('of a store are the center, the area and the commission', async () => {
    await openStore()
    expect([value('Center'), value('Area')]).toEqual(['El Qusiya, Assiut', 'El Hamra'])
    expect(facts()).toMatchObject({ 'Store owner': 'Mona', Section: 'Restaurants', Address: 'شارع الجيش' })
    expect(facts()).not.toHaveProperty('Center')
    expect(screen.getByRole('radio', { name: 'Default, 10%' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.queryByLabelText('Rate')).toBeNull()
    await userEvent.click(screen.getByRole('radio', { name: 'A rate for this store' }))
    await userEvent.type(screen.getByLabelText('Rate'), '12.5')
    await choose('Area', 'El Mahatta')
    await press('Save')
    await screen.findByText('Saved.')
    expect(sent('set_partner_terms')).toEqual([{ p_profile_id: 'p-2', p_center_id: 1, p_zone_id: 12, p_commission_bps: 1250 }])
  })

  it('go back to the default commission', async () => {
    await openStore({ commission: 1250 })
    expect(screen.getByLabelText<HTMLInputElement>('Rate').value).toBe('12.5')
    await userEvent.click(screen.getByRole('radio', { name: 'Default, 10%' }))
    await press('Save')
    await screen.findByText('Saved.')
    // Nothing about the commission is the default one.
    expect(sent('set_partner_terms')).toEqual([{ p_profile_id: 'p-2', p_center_id: 1, p_zone_id: 11 }])
  })

  it('need a commission up to 100', async () => {
    await openStore({ commission: 1250 })
    await userEvent.type(screen.getByLabelText('Rate'), '{Control>}a{/Control}150')
    await press('Save')
    await screen.findByText('Enter a percentage from 0 to 100.')
    expect(sent('set_partner_terms')).toEqual([])
  })

  it('move a store only to a center that can take it, and to an area there', async () => {
    await openStore()
    await press('Center')
    expect(options()).toEqual(['El Qusiya, Assiut', 'Manfalut, Assiut'])
    await userEvent.click(screen.getByText('Manfalut, Assiut'))
    expect(value('Area')).not.toBe('El Hamra')
    await press('Save')
    await screen.findByText('Choose an area from the list.')
    expect(sent('set_partner_terms')).toEqual([])
    await choose('Area', 'El Balad')
    await press('Save')
    await screen.findByText('Saved.')
    expect(sent('set_partner_terms')).toEqual([{ p_profile_id: 'p-2', p_center_id: 2, p_zone_id: 21 }])
  })

  it('keep the area of a store that has closed since', async () => {
    await openStore({ zoneId: 13 })
    expect(value('Area')).toBe('El Souq')
    await press('Area')
    expect(options()).toEqual(['El Hamra', 'El Mahatta', 'El Souq'])
  })

  it('of a driver are any center, and the last free day', async () => {
    await openOne({ role: 'driver' }, 'Mohamed')
    expect((await freeUntil()).value).toBe('')
    fireEvent.change(await freeUntil(), { target: { value: '2027-02-24' } })
    await choose('Center', 'Dairut, Assiut')
    await press('Save')
    await screen.findByText('Saved.')
    expect(sent('set_partner_terms')).toEqual([{ p_profile_id: 'p-1', p_center_id: 3, p_free_until: '2027-02-24T22:00:00.000Z' }])
  })

  it('leave a date alone that was not changed', async () => {
    // Not at the end of a day.
    await openOne({ role: 'driver', freeUntil: '2027-03-10T15:30:00.123456+00:00' }, 'Mohamed')
    expect((await freeUntil()).value).toBe('2027-03-10')
    await press('Save')
    await screen.findByText('Saved.')
    expect(sent('set_partner_terms')).toEqual([{ p_profile_id: 'p-1', p_center_id: 1, p_free_until: '2027-03-10T15:30:00.123456+00:00' }])
  })

  it('end the free period of a driver', async () => {
    await openOne({ role: 'driver', freeUntil: '2027-02-24T22:00:00+00:00' }, 'Mohamed')
    expect(screen.getByText(/the driver pays the fee from the first order/)).toBeTruthy()
    fireEvent.change(await freeUntil(), { target: { value: '' } })
    await press('Save')
    await screen.findByText('Saved.')
    expect(sent('set_partner_terms')).toEqual([{ p_profile_id: 'p-1', p_center_id: 1 }])
  })

  it('of a craftsman say that nothing ends while there is no price', async () => {
    server.price = null
    server.people = [{ ...ALI, status: 'active', freeUntil: '2026-02-24T22:00:00+00:00' }]
    await open('/admin/partners/p-3?tab=active')
    expect((await screen.findByRole('link', { name: 'Free, no price yet' })).getAttribute('href')).toBe('/admin/subscriptions/p-3')
  })

  it('of a craftsman are the center and the trades, and the subscription is somewhere else', async () => {
    await openOne({ role: 'craftsman', freeUntil: '2027-02-24T22:00:00+00:00' }, 'Ali')
    // A hidden trade is there only for whoever has it already.
    const trades = within(await screen.findByRole('group', { name: 'Trades' }))
    expect(trades.getAllByRole('checkbox').map((one) => [one.textContent, one.getAttribute('aria-checked')])).toEqual([['Carpenter', 'false'], ['Plumber', 'true'], ['AC repair', 'true']])
    expect(screen.getByText('A request they already have goes on.')).toBeTruthy()
    expect(screen.queryByLabelText('Free until')).toBeNull()
    await waitFor(() => expect(facts()).toMatchObject({ 'Complaints about them': '2', 'Finished jobs': '128' }))
    expect(screen.getByRole('link', { name: /24 Feb/ }).getAttribute('href')).toBe('/admin/subscriptions/p-3')
    await userEvent.click(trades.getByRole('checkbox', { name: 'AC repair' }))
    await userEvent.click(trades.getByRole('checkbox', { name: 'Plumber' }))
    await press('Save')
    await screen.findByText('Choose at least one trade.')
    expect(sent('set_craftsman_terms')).toEqual([])
    await userEvent.click(trades.getByRole('checkbox', { name: 'Carpenter' }))
    await choose('Center', 'Dairut, Assiut')
    await press('Save')
    await screen.findByText('Saved.')
    expect(sent('set_craftsman_terms')).toEqual([{ p_profile_id: 'p-3', p_center_id: 3, p_trade_ids: [3] }])
    expect(sent('set_partner_terms')).toEqual([])
  })

  it('say what the database refused, at its field', async () => {
    server.terms = () => refuse('zone_not_available')
    await openStore()
    await press('Save')
    await screen.findByText('Choose an area from the list.')
    expect(screen.getByRole('button', { name: 'Area' }).getAttribute('aria-invalid')).toBe('true')
    server.terms = () => ({ status: 500, body: {} })
    await press('Save')
    await screen.findByText('We couldn’t connect. Check your connection and try again.')
    expect(screen.queryByText('Saved.')).toBeNull()
  })
})

describe.each([['a laptop', true], ['a phone', false]] as const)('the reviews of a partner on %s', (_, isWide) => {
  const review = (id: string, name: string, more: object = {}) => ({
    order_id: id, request_id: id, reviewer_name: name, stars: 1, comment: `Words of ${name}`, reply: null, is_hidden: false, created_at: '2026-12-24T10:00:00Z', ...more,
  })
  const one = async (name: string) => within(await screen.findByRole('article', { name }))
  beforeEach(() => {
    screenSize.isWide = isWide
    server.reviews = [review('a', 'Mahmoud'), review('b', 'Sara', { stars: 5, reply: 'Welcome' }), review('c', 'Ali K', { is_hidden: true })]
  })

  it.each([['a craftsman', 'craftsman', 'p-3', 'Ali'], ['a store', 'store', 'p-2', 'Grill House']] as const)('of %s can be hidden and brought back', async (_, kind, id, name) => {
    server.people = [{ ...(kind === 'store' ? MONA : ALI), status: 'active' }]
    const page = await open(`/admin/partners/${id}?tab=active`)
    await heading(name, isWide ? 2 : 1)
    await userEvent.click(await screen.findByRole('tab', { name: 'Reviews' }))
    expect(page.href()).toContain('reviews=true')
    expect((await one('Sara')).getByText('Reply')).toBeTruthy()
    expect((await one('Ali K')).getByText('Hidden')).toBeTruthy()
    // An admin does not speak for them.
    expect(screen.queryByText('Your reply')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    await userEvent.click((await one('Mahmoud')).getByRole('button', { name: 'Hide comment' }))
    const sheet = await screen.findByRole('dialog', { name: 'Hide this comment?' })
    expect(within(sheet).getByText('No customer sees it. Its stars still count in the average. You can bring it back.')).toBeTruthy()
    expect(sent('set_review_hidden')).toEqual([])
    await userEvent.click(within(sheet).getByRole('button', { name: 'Yes, hide it' }))
    await waitFor(async () => expect((await one('Mahmoud')).getByText('Hidden')).toBeTruthy())
    await userEvent.click((await one('Ali K')).getByRole('button', { name: 'Show again' }))
    await waitFor(async () => expect((await one('Ali K')).queryByText('Hidden')).toBeNull())
    expect(sent('set_review_hidden')).toEqual([{ p_kind: kind, p_id: 'a', p_hidden: true }, { p_kind: kind, p_id: 'c', p_hidden: false }])
    await userEvent.click(screen.getByRole('tab', { name: 'Details' }))
    expect(await screen.findByRole('button', { name: 'Save' })).toBeTruthy()
  })

  it('are not there for a driver, or before somebody is approved', async () => {
    server.people = [{ ...MOHAMED, status: 'active' }, { ...ALI }]
    await open('/admin/partners/p-1?tab=active')
    await screen.findByRole('button', { name: 'Save' })
    expect(screen.queryByRole('tab')).toBeNull()
    cleanup()
    await open('/admin/partners/p-3')
    await screen.findByRole('button', { name: 'Approve' })
    expect(screen.queryByRole('tab')).toBeNull()
  })
})

describe('suspending', () => {
  beforeEach(() => {
    server.people = [{ ...MOHAMED, status: 'active' }, { ...ALI, status: 'suspended', freeUntil: '2027-02-24T22:00:00+00:00' }]
  })

  it('asks first, then moves the partner to the other tab', async () => {
    const page = await open('/admin/partners/p-1?tab=active')
    await heading('Mohamed', 2)
    await press('Suspend account')
    const dialog = await screen.findByRole('dialog', { name: 'Suspend Mohamed?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Back' }))
    expect(sent('set_account_status')).toEqual([])

    await press('Suspend account')
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Suspend account' }))
    await screen.findByText('You suspended Mohamed.')
    await screen.findByRole('button', { name: 'Bring back account' })
    expect(sent('set_account_status')).toEqual([{ p_profile_id: 'p-1', p_status: 'suspended' }])
    expect(page.href()).toBe('/admin/partners/p-1?tab=suspended')
    expect((await findRow('Mohamed')).getAttribute('aria-current')).toBe('page')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('ends with bringing the account back', async () => {
    const page = await open('/admin/partners/p-3?tab=suspended')
    await heading('Ali', 2)
    expect(screen.queryByRole('button', { name: 'Suspend account' })).toBeNull()
    await press('Bring back account')
    await screen.findByText('You brought back Ali.')
    await screen.findByRole('button', { name: 'Suspend account' })
    expect(sent('set_account_status')).toEqual([{ p_profile_id: 'p-3', p_status: 'active' }])
    expect(page.href()).toBe('/admin/partners/p-3?tab=active')
  })

  it('of a craftsman counts their subscription again, as only active ones count', async () => {
    await open('/admin/partners/p-3?tab=suspended')
    await heading('Ali', 2)
    const counts = () => calls.filter(({ path }) => path === 'rpc/subscription_counts').length
    const before = counts()
    await press('Bring back account')
    await waitFor(() => expect(counts()).toBeGreaterThan(before))
  })

  it('says so when it fails, and the account stays as it was', async () => {
    server.status = () => ({ status: 500, body: {} })
    await open('/admin/partners/p-1?tab=active')
    await heading('Mohamed', 2)
    await press('Suspend account')
    const dialog = within(await screen.findByRole('dialog'))
    await userEvent.click(dialog.getByRole('button', { name: 'Suspend account' }))
    await dialog.findByText('We couldn’t connect. Check your connection and try again.')
  })

  it('works on a phone, and while the places do not load', async () => {
    screenSize.isWide = false
    server.places = () => ({ status: 500, body: {} })
    await open('/admin/partners/p-1?tab=active')
    await heading('Mohamed', 1)
    await screen.findByText('We couldn’t load this.')
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    await press('Suspend account')
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Suspend account' }))
    await screen.findByText('You suspended Mohamed.')
  })
})

describe.each([['a laptop', true], ['a phone', false]] as const)('the prescription chats of a pharmacy on %s', (_, isWide) => {
  const PHARMACY = { ...person('p-2', 'merchant', 'Mona', 'active') }
  const chat = (number: number, more: object = {}) => ({
    id: `00000000-0000-4000-a000-00000000${number}`, number, status: 'accepted', quoted_at: 'x', customer_name: 'منى أحمد', created_at: '2026-12-24T10:00:00Z', order: { status: 'delivered' }, blocked: [], ...more,
  })
  const asked = () => calls.filter(({ path }) => path === 'prescription_requests').at(-1)?.query
  beforeEach(() => {
    screenSize.isWide = isWide
    server.people = [{ ...PHARMACY }]
    server.takesPrescriptions = true
    server.chats = [
      chat(1042, { blocked: [{ author: 'pharmacy' }] }), chat(1027, { status: 'expired', quoted_at: null, order: null, blocked: [{ author: 'customer' }] }), chat(1030, { order: { status: 'picked_up' } }),
    ]
  })

  it('counts them, and lists those that the admin wants to see', async () => {
    const page = await open('/admin/partners/p-2?tab=active')
    await userEvent.click(await screen.findByRole('tab', { name: 'Prescription chats' }))
    await screen.findByText('Chats')
    const figures = screen.getAllByRole('definition').map((one) => one.textContent)
    expect(figures).toEqual(['50', '38 (76%)', '4 min', '3'])
    expect(calls.find(({ path }) => path === 'rpc/admin_prescription_stats')?.body).toEqual({ p_store_id: 's-1' })
    expect(asked()).toMatchObject({ store_id: 'eq.s-1' })
    const rows = (await screen.findAllByRole('link', { name: /^#10/ })).map((one) => one.textContent)
    expect(rows[0]).toMatch(/^#1042 Pharmacy tried a number.*منى أحمد.*Delivered$/)
    expect(rows[1]).toMatch(/^#1027 Customer tried a number.*Stopped, no quote$/)
    await userEvent.click(screen.getByRole('radio', { name: 'With attempts 3' }))
    await waitFor(() => expect(asked()?.select).toContain('!inner'))
    expect(page.href()).toContain('chats=attempts')
    expect(screen.getByRole('radio', { name: 'No order 12' })).toBeTruthy()
    const href = (await screen.findByRole('link', { name: /^#1030/ })).getAttribute('href')
    expect(href).toMatch(/^\/admin\/orders\/.*1030\?tab=active&view=chat$/)
  })

  it('keeps the terms that were being changed', async () => {
    await open('/admin/partners/p-2?tab=active')
    await userEvent.click(await screen.findByRole('radio', { name: 'A rate for this store' }))
    await userEvent.type(await screen.findByRole('textbox'), '7')
    await userEvent.click(screen.getByRole('tab', { name: 'Prescription chats' }))
    await screen.findByText('Became orders')
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    await userEvent.click(screen.getByRole('tab', { name: 'Details' }))
    expect((await screen.findByRole<HTMLInputElement>('textbox')).value).toBe('7')
  })

  it('says when there is none', async () => {
    server.stats = { chats: 0, orders: 0, reply_seconds: null, attempts: 0 }
    await open('/admin/partners/p-2?tab=active&chats=all')
    await screen.findByText('No chats in the last 30 days')
  })

  it('is not there for a store without prescriptions', async () => {
    server.takesPrescriptions = false
    await open('/admin/partners/p-2?tab=active&chats=all')
    await screen.findByRole('button', { name: 'Save' })
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent?.trim())).toEqual(['Details', 'Reviews'])
  })
})
