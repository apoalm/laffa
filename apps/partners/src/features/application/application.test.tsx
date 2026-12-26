// @vitest-environment jsdom
import { createStubClient } from '@laffa/api/stub-client'
import type { AccountStatus, AppRole } from '@laffa/shared'
import type { Bootstrap } from '@laffa/web-core/lib/bootstrap'
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { getRouter } from '../../router'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))
// jsdom cannot draw. shrink-image.test.ts and e2e/application.spec.ts cover it.
vi.mock('@laffa/web-core/lib/shrink-image', () => ({ shrinkImage: async (file: Blob) => file }))

const names = (ar: string, en: string) => ({ name_ar: ar, name_en: en })
const zone = (id: number, en: string) => ({ id, ...names(en, en), delivery_fee_cents: 1500, delivery_minutes: null, is_active: true, position: id })
const center = (id: number, en: string, zones: object[], sections: number[]) => ({
  id, governorate_id: 1, ...names(en, en), status: 'active', position: id, max_order_cents: 1, max_open_orders_per_driver: 1,
  max_open_now_jobs: 1, zones, center_sections: sections.map((section_id) => ({ section_id })),
})
const section = (id: number, en: string, kind = 'products') => ({
  id, ...names(en, en), kind, color: 'teal', icon: 'pill', is_returnable: kind === 'products' ? true : null, is_active: true, position: id,
})
const TABLES: Record<string, unknown> = {
  governorates: [
    {
      id: 1, ...names('أسيوط', 'Assiut'), position: 1,
      centers: [
        center(1, 'El Qusiya', [zone(11, 'El Hamra'), zone(12, 'El Mahatta')], [1, 2, 3]),
        center(2, 'Manfalut', [zone(21, 'El Balad')], [2]),
        center(3, 'Dairut', [], [1, 2]),
      ],
    },
  ],
  sections: [section(1, 'Restaurants'), section(2, 'Supermarket'), section(3, 'Home services', 'service')],
  trades: [{ id: 4, ...names('سباك', 'Plumber'), icon: 'droplet', is_active: true, position: 1 }, { id: 5, ...names('نقاش', 'Painter'), icon: 'zap', is_active: true, position: 2 }],
}
const SENT = {
  submitted_at: '2026-12-24T10:00:00Z', reviewed_at: null, rejection_reason: null, center_id: 1, section_id: null, zone_id: null, store_name: null,
  store_phone: null, store_address: null, trade_ids: [], id_card_front_path: 'id_card/f.webp', id_card_back_path: 'id_card/b.webp',
  selfie_path: 'selfie/s.webp', photo_path: null,
}
const REJECTED = { ...SENT, reviewed_at: '2026-12-24T11:00:00Z', rejection_reason: 'The ID card photo isn’t clear.' }

type Reply = { status?: number; body?: unknown }
const refuse = (message: string): Reply => ({ status: 400, body: { code: 'P0001', message } })

/** The server, as far as this page knows it. A test changes what it needs. */
const server = { application: [] as object[], upload: (): Reply | null => null, submit: (): Reply => ({ status: 204 }), places: (): Reply => ({ body: TABLES.governorates }) }
let calls: ReturnType<typeof createStubClient>['calls']
let uploads = 0

const account = (role: AppRole, status: AccountStatus): Bootstrap => ({
  locale: 'en', supportPhone: '19000', settingsKnown: true, profileKnown: true,
  profile: { id: 'user-1', role, status, fullName: 'منى', phone: '+201012345678', locale: 'en', inviteCode: 'MONA2345' },
})

async function open(role: AppRole, status: AccountStatus = 'pending') {
  mocks.getBootstrap.mockResolvedValue(account(role, status))
  const router = getRouter()
  router.update({ ...router.options, history: createMemoryHistory({ initialEntries: [`/${status}`] }) })
  await act(async () => void render(<RouterProvider router={router} />, { container: document }))
  return router
}
const heading = (name: string) => screen.findByRole('heading', { level: 1, name })
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
async function choose(label: string, option: string) {
  await press(label)
  await userEvent.click(within(await screen.findByRole('dialog')).getByText(option))
}
/** What the browser says when the tab is seen again, also after its camera. */
const returnToTab = () => act(async () => void window.dispatchEvent(new Event('visibilitychange')))
const photo = (label: string) => screen.getByLabelText<HTMLInputElement>(new RegExp(`^${label}`))
const pick = (label: string, name = 'photo.jpg') => userEvent.upload(photo(label), new File([name], name, { type: 'image/jpeg' }))
const sent = (path: string) => calls.filter((call) => call.path === path).map((call) => call.body)
const SUBMIT = 'rpc/submit_partner_application'

beforeAll(() => {
  window.scrollTo = () => {}
  Element.prototype.scrollIntoView = () => {}
  URL.createObjectURL = () => 'blob:preview'
  URL.revokeObjectURL = () => {}
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  })
  vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'key')
  vi.stubEnv('VITE_WEB_URL', 'https://laffa.test')
  vi.stubEnv('VITE_MEDIA_HOST', 'cdn.laffa.test')
})
beforeEach(() => {
  uploads = 0
  Object.assign(server, { application: [], upload: () => null, submit: () => ({ status: 204 }), places: () => ({ body: TABLES.governorates }) })
  const stub = createStubClient(({ path, body }) => {
    if (path === 'rpc/my_partner_application') return { body: server.application }
    if (path === SUBMIT) return server.submit()
    if (path === '/functions/v1/upload-media') {
      const { kind } = body as { kind: string }
      return server.upload() ?? { body: { path: `${kind}/${(uploads += 1)}.webp` }, headers: { 'content-type': 'application/json' } }
    }
    if (path === '/functions/v1/signed-media-url') return { body: { url: 'https://cdn.test/signed' }, headers: { 'content-type': 'application/json' } }
    if (path === 'governorates') return server.places()
    return path in TABLES ? { body: TABLES[path] } : { status: 204 }
  })
  stub.client.auth.signOut = async () => ({ error: null })
  mocks.client.current = stub.client
  calls = stub.calls
})
afterEach(() => {
  cleanup()
  sessionStorage.clear()
})

describe('which page a partner gets', () => {
  it('is the form until something was sent', async () => {
    await open('driver')
    await heading('Your work details')
    // The title is there before the form.
    expect(await screen.findByRole('button', { name: 'Send for review' })).toBeTruthy()
  })

  it('is the waiting page afterwards', async () => {
    server.application = [SENT]
    await open('driver')
    await heading('Your account is under review')
  })

  it('stays the waiting page until the dashboard, when the approval comes while the tab was away', async () => {
    server.application = [SENT]
    await open('driver')
    await heading('Your account is under review')
    // An active account has no application to read any more.
    server.application = []
    mocks.getBootstrap.mockResolvedValue(account('driver', 'active'))
    const form = vi.fn()
    const watch = new MutationObserver(() => screen.queryByRole('button', { name: 'Send for review' }) && form())
    watch.observe(document, { childList: true, subtree: true })
    await returnToTab()
    await screen.findByRole('navigation', { name: 'Driver dashboard' })
    watch.disconnect()
    expect(form).not.toHaveBeenCalled()
  })

  it('is the filled form with the reason after a rejection', async () => {
    server.application = [{ ...REJECTED, store_name: 'مشويات', store_phone: '0882345678', store_address: 'شارع الجيش', section_id: 1, zone_id: 12 }]
    await open('merchant', 'rejected')
    await heading('Your store details')
    expect(await screen.findByText('The ID card photo isn’t clear.')).toBeTruthy()
    expect(screen.getByLabelText<HTMLInputElement>('Store name').value).toBe('مشويات')
    expect(screen.getByText('El Mahatta')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Send again' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Chose the wrong work?' })).toBeNull()
  })

  it('says so when the data does not load, and never shows an empty form instead', async () => {
    // supabase-js itself tries again after a 503.
    server.places = () => ({ status: 500, body: {} })
    await open('driver')
    await screen.findByText('We couldn’t load this.')
    expect(screen.queryByRole('button', { name: 'Send for review' })).toBeNull()
    server.places = () => ({ body: TABLES.governorates })
    await press('Try again')
    await screen.findByRole('button', { name: 'Send for review' })
  })
})

describe('a merchant', () => {
  it('sends the store, and no photo', async () => {
    await open('merchant')
    await heading('Your store details')
    expect(document.querySelector('input[type=file]')).toBeNull()
    await userEvent.type(screen.getByLabelText('Store name'), 'مشويات')
    await userEvent.type(screen.getByLabelText('Store phone'), '٠٨٨ ٢٣٤ ٥٦٧٨')
    await userEvent.type(screen.getByLabelText('Address'), 'شارع الجيش')
    await choose('Center', 'El Qusiya, Assiut')
    await choose('Section', 'Restaurants')
    await choose('Area', 'El Hamra')
    server.application = [SENT]
    await press('Send for review')
    await heading('Your account is under review')
    expect(sent(SUBMIT)).toEqual([
      { p_center_id: 1, p_section_id: 1, p_zone_id: 11, p_store_name: 'مشويات', p_store_phone: '0882345678', p_store_address: 'شارع الجيش' },
    ])
  })

  it('sees only centers with areas, and only product sections of the center', async () => {
    await open('merchant')
    await heading('Your store details')
    await press('Center')
    expect(screen.getAllByRole('radio').map((radio) => radio.closest('label')?.textContent)).toEqual(['El Qusiya, Assiut', 'Manfalut, Assiut'])
    await userEvent.click(screen.getByText('El Qusiya, Assiut'))
    await press('Section')
    expect(screen.getAllByRole('radio').map((radio) => radio.closest('label')?.textContent)).toEqual(['Restaurants', 'Supermarket'])
  })

  it('loses the area and the section that the new center does not have', async () => {
    await open('merchant')
    await heading('Your store details')
    await choose('Center', 'El Qusiya, Assiut')
    await choose('Section', 'Supermarket')
    await choose('Area', 'El Hamra')
    await choose('Center', 'Manfalut, Assiut')
    expect(screen.getByText('Supermarket')).toBeTruthy()
    expect(screen.getByText('Choose an area')).toBeTruthy()
  })

  it('is told what is missing, field by field', async () => {
    await open('merchant')
    await heading('Your store details')
    await press('Send for review')
    await screen.findByText('Enter the store name, 2 to 80 letters.')
    for (const text of ['Choose a center from the list.', 'Choose a section that is open in this center.', 'Enter a valid phone number.']) {
      expect(screen.getByText(text)).toBeTruthy()
    }
    expect(sent(SUBMIT)).toEqual([])
  })
})

/** Fills in everything of a driver but the photos. */
async function openDriver() {
  await open('driver')
  await heading('Your work details')
  await choose('Center', 'Dairut, Assiut')
}

describe('photos', () => {
  it('of a driver are sent with the center', async () => {
    await openDriver()
    for (const label of ['Front of the ID card', 'Back of the ID card', 'Your photo']) await pick(label)
    await waitFor(() => expect(screen.getAllByText('Uploaded')).toHaveLength(3))
    server.application = [SENT]
    await press('Send for review')
    await heading('Your account is under review')
    expect(sent(SUBMIT)).toEqual([
      { p_center_id: 3, p_id_card_front_path: 'id_card/1.webp', p_id_card_back_path: 'id_card/2.webp', p_selfie_path: 'selfie/3.webp' },
    ])
  })

  it('of a craftsman are stored twice from one choice, for us and for customers', async () => {
    await open('craftsman')
    await heading('Your work details')
    expect(screen.getByText(/Customers see it when you accept their request/)).toBeTruthy()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Plumber' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Painter' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Plumber' }))
    await choose('Center', 'El Qusiya, Assiut')
    for (const label of ['Front of the ID card', 'Back of the ID card', 'Your photo']) await pick(label)
    await waitFor(() => expect(screen.getAllByText('Uploaded')).toHaveLength(3))
    await press('Send for review')
    await waitFor(() => expect(sent(SUBMIT)).toHaveLength(1))
    expect(sent(SUBMIT)[0]).toMatchObject({ p_trade_ids: [5], p_selfie_path: 'selfie/3.webp', p_photo_path: 'craftsman_photo/4.webp' })
  })

  it('that are missing are named, and one that is on its way has to arrive first', async () => {
    await openDriver()
    await press('Send for review')
    await waitFor(() => expect(screen.getAllByText('Upload the required photos.')).toHaveLength(3))
    let arrive!: () => void
    const functions = { invoke: () => new Promise((resolve) => (arrive = () => resolve({ data: { path: 'id_card/9.webp' }, error: null }))) }
    Object.defineProperty(mocks.client.current, 'functions', { configurable: true, get: () => functions })
    await pick('Front of the ID card')
    await press('Send for review')
    await screen.findByText('Wait until the photos finish uploading.')
    expect(sent(SUBMIT)).toEqual([])
    await act(async () => arrive())
    await screen.findByText('Uploaded')
  })

  it('that did not arrive are sent again without choosing them again', async () => {
    await openDriver()
    server.upload = () => ({ status: 503, body: {} })
    await pick('Front of the ID card')
    const retry = await screen.findByRole('button', { name: /The upload stopped/ })
    server.upload = () => null
    await userEvent.click(retry)
    await screen.findByText('Uploaded')
  })

  it('that are refused have to be another one', async () => {
    await openDriver()
    server.upload = () => ({ status: 413, body: { code: 'file_too_large' }, headers: { 'content-type': 'application/json' } }) as Reply
    await pick('Front of the ID card')
    await screen.findByText('This photo is too large. The limit is 5 MB.')
    expect(photo('Front of the ID card').type).toBe('file')
  })
})

describe('a phone that closes the page', () => {
  it('gives everything back, uploaded photos too', async () => {
    await openDriver()
    await pick('Front of the ID card')
    await screen.findByText('Uploaded')
    cleanup()
    await open('driver')
    await heading('Your work details')
    expect(screen.getByText('Dairut, Assiut')).toBeTruthy()
    expect(screen.getAllByText('Uploaded')).toHaveLength(1)
  })

  it('keeps the form and the running upload when a refresh behind it fails', async () => {
    await openDriver()
    let arrive!: () => void
    const functions = { invoke: () => new Promise((resolve) => (arrive = () => resolve({ data: { path: 'id_card/9.webp' }, error: null }))) }
    Object.defineProperty(mocks.client.current, 'functions', { configurable: true, get: () => functions })
    await pick('Front of the ID card')
    server.places = () => ({ status: 500, body: {} })
    const before = calls.length
    await returnToTab()
    await waitFor(() => expect(calls.filter((call) => call.path === 'governorates').length).toBeGreaterThan(1))
    expect(calls.length).toBeGreaterThan(before)
    await act(async () => arrive())
    await screen.findByText('Uploaded')
    expect(screen.queryByText('We couldn’t load this.')).toBeNull()
  })

  it('does not bring back a photo that was taken away after a rejection', async () => {
    server.application = [REJECTED]
    await open('driver', 'rejected')
    await heading('Your work details')
    expect(screen.getAllByText('Uploaded')).toHaveLength(3)
    await press('Remove Front of the ID card')
    await waitFor(() => expect(screen.getAllByText('Uploaded')).toHaveLength(2))
    cleanup()
    await open('driver', 'rejected')
    await heading('Your work details')
    expect(screen.getAllByText('Uploaded')).toHaveLength(2)
    await press('Send again')
    await screen.findByText('Upload the required photos.')
    expect(sent(SUBMIT)).toEqual([])
  })

  it('keeps nothing after sending or signing out', async () => {
    await open('merchant')
    await heading('Your store details')
    await userEvent.type(screen.getByLabelText('Address'), 'شارع الجيش')
    expect(JSON.stringify({ ...sessionStorage })).toContain('شارع الجيش')
    await press('Sign out')
    await waitFor(() => expect(JSON.stringify({ ...sessionStorage })).not.toContain('شارع الجيش'))
  })

  it('never shows the draft of another account', async () => {
    sessionStorage.setItem('laffa-application:user-2', JSON.stringify({ role: 'merchant', values: { storeAddress: 'سر' } }))
    await open('merchant')
    await heading('Your store details')
    expect(screen.getByLabelText<HTMLInputElement>('Address').value).toBe('')
    expect(sessionStorage.getItem('laffa-application:user-2')).toBeNull()
  })
})

describe('sending', () => {
  async function send(answer: Reply) {
    server.application = [{ ...REJECTED }]
    await open('driver', 'rejected')
    await heading('Your work details')
    server.submit = () => answer
    await press('Send again')
  }

  it('leads to the waiting page, also when the first answer was lost', async () => {
    await send(refuse('application_under_review'))
    await heading('Your account is under review')
  })

  it('puts what the database refuses beside its field', async () => {
    await send(refuse('center_not_available'))
    await screen.findByText('Choose a center from the list.')
    expect(screen.getByRole('button', { name: 'Center' }).getAttribute('aria-invalid')).toBe('true')
  })

  it('keeps the form after a lost connection', async () => {
    await send({ status: 503, body: {} })
    await screen.findByText('We couldn’t connect. Check your connection and try again.')
    expect(screen.getByText('El Qusiya, Assiut')).toBeTruthy()
  })
})

it('lets somebody who chose the wrong work change it before sending', async () => {
  await open('merchant')
  await heading('Your store details')
  await press('Chose the wrong work?')
  await userEvent.click(screen.getByText('Delivery driver'))
  mocks.getBootstrap.mockResolvedValue(account('driver', 'pending'))
  await press('Change')
  await heading('Your work details')
  expect(sent('rpc/change_partner_role')).toEqual([{ p_role: 'driver' }])
  expect(screen.queryByLabelText('Store name')).toBeNull()
})

describe('a craftsman', () => {
  it('who was rejected can send again after one of the trades is gone', async () => {
    server.application = [{ ...REJECTED, trade_ids: [4, 99], photo_path: 'craftsman_photo/p.webp' }]
    await open('craftsman', 'rejected')
    await heading('Your work details')
    await press('Send again')
    await waitFor(() => expect(sent(SUBMIT)).toHaveLength(1))
    expect(sent(SUBMIT)[0]).toMatchObject({ p_trade_ids: [4] })
  })

  it('who forgot the trade is taken to it, and not left at the button', async () => {
    const seen: string[] = []
    Element.prototype.scrollIntoView = function (this: Element) {
      seen.push(this.textContent ?? '')
    }
    await open('craftsman')
    await heading('Your work details')
    await press('Send for review')
    await waitFor(() => expect(seen).toEqual(['Choose at least one trade.']))
  })
})
