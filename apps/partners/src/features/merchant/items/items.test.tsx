// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { fakeBrowser, resetBrowser } from '@laffa/web-core/push/fake-browser'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { bootstrapFor, findRow, heading, openPage, press, refuse, resize, row, screenSize, stubBrowser } from '../../dashboard/test-kit'
import { createHold, createStore, ids } from '../test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

let db: ReturnType<typeof createStore>
beforeAll(stubBrowser)
beforeEach(() => {
  db = createStore()
  mocks.client.current = db.client
  mocks.getBootstrap.mockResolvedValue(bootstrapFor('merchant'))
})
afterEach(() => {
  cleanup()
  resetBrowser()
  toast.dismiss()
})

const both = [['a laptop', true], ['a phone', false]] as const
const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name)
const toggle = (name: string) => screen.getByRole<HTMLButtonElement>('switch', { name })
const main = () => within(screen.getByRole('main'))
/** The bell of a phone is a link too, and no item. */
const names = () => main().getAllByRole('link').filter((link) => link.querySelector('bdi')).map((link) => link.querySelector('bdi')?.textContent)
const lastWrite = () => db.writes().at(-1)
const saved = () => lastWrite()?.body as { p_groups: { id?: string; options: { id?: string }[] }[]; [name: string]: unknown }
const kofta = () => db.tables.products[0]!
const SIZE = {
  id: 'g1', name: 'الحجم', name_en: null, min_select: 1, max_select: 1, position: 1,
  options: [
    { id: 'o1', name: 'صغير', name_en: null, price_cents: 0, is_available: true, position: 1 },
    { id: 'o2', name: 'كبير', name_en: 'Large', price_cents: 2000, is_available: true, position: 2 },
  ],
}

describe.each(both)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  describe('the list', () => {
    it('has the items under their categories, and says which are sold out', async () => {
      await openPage('/merchant/items')
      await heading('Items', 1)
      await findRow('كفتة')
      expect(names()).toEqual(['كفتة', 'ليمون'])
      expect(main().getAllByRole('heading', { level: 2 }).map((title) => title.textContent)).toEqual(['مشويات', 'مشروبات'])
      expect(row('كفتة').textContent).toContain('EGP\u00A0120')
      expect(row('ليمون').textContent).toContain('Sold out')
    })

    it('starts with a category, and then with an item', async () => {
      db.tables.products.length = 0
      await openPage('/merchant/items')
      await screen.findByText('No items yet')
      cleanup()
      db.tables.store_categories.length = 0
      db = createStore()
      db.tables.products.length = 0
      db.tables.store_categories.length = 0
      mocks.client.current = db.client
      await openPage('/merchant/items')
      await screen.findByText('Start with a category')
      expect(screen.queryByRole('button', { name: 'Add item' })).toBeNull()
    })

    it('finds an item however it is written, and keeps the search in the address', async () => {
      const page = await openPage('/merchant/items')
      await findRow('كفتة')
      await userEvent.type(field('Search items'), 'كفته')
      await waitFor(() => expect(names()).toEqual(['كفتة']))
      expect(page.href()).toContain('q=')
      await userEvent.clear(field('Search items'))
      await userEvent.type(field('Search items'), 'بيتزا')
      await screen.findByText('No item has this name')
      expect(field('Search items').value).toBe('بيتزا')
    })

    it('empties the search box when the search is dropped elsewhere', async () => {
      const page = await openPage('/merchant/items')
      await findRow('كفتة')
      await userEvent.type(field('Search items'), 'كفته')
      await waitFor(() => expect(page.href()).toContain('q='))
      await userEvent.click(screen.getByRole('link', { name: 'Items' }))
      await waitFor(() => expect(names()).toHaveLength(2))
      expect(field('Search items').value).toBe('')
    })

    it('shows one category', async () => {
      await openPage('/merchant/items?category=c2')
      await findRow('ليمون')
      expect(names()).toEqual(['ليمون'])
      await userEvent.click(screen.getByRole('radio', { name: /^All/ }))
      await waitFor(() => expect(names()).toHaveLength(2))
    })

    it('marks an item as sold out without opening it', async () => {
      const page = await openPage('/merchant/items')
      await findRow('كفتة')
      await userEvent.click(toggle('كفتة is available'))
      await waitFor(() => expect(toggle('كفتة is available').getAttribute('aria-checked')).toBe('false'))
      expect(db.writes()).toMatchObject([{ method: 'PATCH', path: 'products', query: { id: 'eq.p1' }, body: { is_available: false } }])
      expect(page.path()).toBe('/merchant/items')
    })

    it('shows the old and the new price of an offer', async () => {
      db.tables.offers.push({
        id: 'of', target: 'category', category_id: ids.grills, product_id: null, discount_type: 'percent', percent: 20, amount_cents: null,
        min_order_cents: null, starts_at: '2026-01-01T00:00:00Z', ends_at: '2099-01-01T00:00:00Z', weekdays: null, daily_from: null, daily_to: null,
        is_active: true, stopped_at: null,
      })
      await openPage('/merchant/items')
      await findRow('كفتة')
      await waitFor(() => expect(row('كفتة').textContent).toContain('EGP\u00A096'))
      expect(row('كفتة').querySelector('del')?.textContent).toBe('EGP\u00A0120')
      expect(row('ليمون').querySelector('del')).toBeNull()
    })
  })

  describe('an item', () => {
    it('is saved with its options in one call, which keep their ids', async () => {
      kofta().groups = [SIZE]
      await openPage('/merchant/items/p1')
      await waitFor(() => expect(field('Price').value).toBe('120'))
      await userEvent.clear(field('Price'))
      await userEvent.type(field('Price'), '١٣٠')
      await userEvent.clear(screen.getAllByLabelText('Extra price')[1]!)
      await userEvent.type(screen.getAllByLabelText('Extra price')[1]!, '25')
      await press('Add a choice')
      await userEvent.type(screen.getAllByLabelText('Choice name')[2]!, 'وسط')
      await press('Save')
      await screen.findByText('Saved.')
      expect(db.writes()).toHaveLength(1)
      expect(lastWrite()?.path).toBe('rpc/save_product')
      expect(saved()).toMatchObject({
        p_id: 'p1', p_updated_at: '2026-12-24T10:00:00.123456+00:00', p_category_id: 'c1', p_price_cents: 13000, p_is_available: true,
        p_groups: [{
          id: 'g1', min_select: 1, max_select: 1,
          options: [{ id: 'o1', price_cents: 0 }, { id: 'o2', name_en: 'Large', price_cents: 2500 }, { name: 'وسط', price_cents: 0, is_available: true }],
        }],
      })
      expect(saved().p_groups[0]?.options[2]).not.toHaveProperty('id')
    })

    it('shows what is wrong down to the option, and saves nothing', async () => {
      kofta().groups = [SIZE]
      await openPage('/merchant/items/p1')
      await waitFor(() => expect(field('Price').value).toBe('120'))
      await userEvent.clear(screen.getAllByLabelText('Choice name')[0]!)
      await press('Save')
      await screen.findByText('Enter a name, up to 60 letters.')
      await waitFor(() => expect(document.activeElement).toBe(screen.getAllByLabelText('Choice name')[0]))
      expect(db.writes()).toEqual([])
    })

    it('gets a new group of options', async () => {
      await openPage('/merchant/items/p1')
      await waitFor(() => expect(field('Price').value).toBe('120'))
      await press('Add a group')
      const sheet = within(await screen.findByRole('dialog', { name: 'Group of choices' }))
      await userEvent.type(sheet.getByLabelText('Name'), 'إضافات')
      await userEvent.click(sheet.getByRole('radio', { name: 'Optional' }))
      await userEvent.clear(sheet.getByLabelText('Choose up to'))
      await userEvent.type(sheet.getByLabelText('Choose up to'), '3')
      await userEvent.click(sheet.getByRole('button', { name: 'Done' }))
      await screen.findByText('إضافات, up to 3')
      await press('Save')
      await screen.findByText('Enter a name, up to 60 letters.')
      await userEvent.type(field('Choice name'), 'طحينة')
      await press('Save')
      await screen.findByText('Saved.')
      expect(saved().p_groups).toEqual([
        { name: 'إضافات', name_en: null, min_select: 0, max_select: 1, options: [{ name: 'طحينة', name_en: null, price_cents: 0, is_available: true }] },
      ])
    })

    it('asks before a notification leads away from something typed, and keeps it', async () => {
      const browser = fakeBrowser()
      const { path } = await openPage('/merchant/items/p1')
      await waitFor(() => expect(field('Price').value).toBe('120'))
      await userEvent.type(field('Price'), '5')
      act(() => void browser.say({ type: 'laffa-open', path: '/merchant/orders' }))
      await screen.findByRole('dialog', { name: 'Leave without saving?' })
      await press('Keep editing')
      expect(path()).toBe('/merchant/items/p1')
      expect(field('Price').value).toBe('1205')
      act(() => void browser.say({ type: 'laffa-open', path: '/merchant/orders' }))
      await screen.findByRole('dialog', { name: 'Leave without saving?' })
      await press('Leave without saving')
      await waitFor(() => expect(path()).toBe('/merchant/orders'))
    })

    it.each([['', false], [', once if the item has a change too', true]])('asks before a notification leads away from a group that is being written%s', async (_, hasMore) => {
      const browser = fakeBrowser()
      const { path } = await openPage('/merchant/items/p1')
      await waitFor(() => expect(field('Price').value).toBe('120'))
      if (hasMore) await userEvent.type(field('Price'), '5')
      await press('Add a group')
      const sheet = within(await screen.findByRole('dialog', { name: 'Group of choices' }))
      await userEvent.type(sheet.getByLabelText('Name'), 'إضافات')
      act(() => void browser.say({ type: 'laffa-open', path: '/merchant/orders' }))
      await screen.findByRole('dialog', { name: 'Leave without saving?' })
      await press('Keep editing')
      expect(path()).toBe('/merchant/items/p1')
      expect(sheet.getByLabelText<HTMLInputElement>('Name').value).toBe('إضافات')
      act(() => void browser.say({ type: 'laffa-open', path: '/merchant/orders' }))
      await screen.findByRole('dialog', { name: 'Leave without saving?' })
      await press('Leave without saving')
      await waitFor(() => expect(path()).toBe('/merchant/orders'))
    })

    it('asks before a group is closed with something typed', async () => {
      await openPage('/merchant/items/p1')
      await waitFor(() => expect(field('Price').value).toBe('120'))
      const open = async () => {
        await press('Add a group')
        return within(await screen.findByRole('dialog', { name: 'Group of choices' }))
      }
      const isGone = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      // Nothing is typed, so there is nothing to ask.
      await open()
      await userEvent.keyboard('{Escape}')
      await isGone()

      const sheet = await open()
      await userEvent.type(sheet.getByLabelText('Name'), 'إضافات')
      await userEvent.keyboard('{Escape}')
      await screen.findByRole('dialog', { name: 'Leave without saving?' })
      await press('Keep editing')
      const again = within(await screen.findByRole('dialog', { name: 'Group of choices' }))
      expect(again.getByLabelText<HTMLInputElement>('Name').value).toBe('إضافات')
      await userEvent.click(again.getByRole('button', { name: 'Back' }))
      await screen.findByRole('dialog', { name: 'Leave without saving?' })
      await press('Leave without saving')
      await isGone()
      expect(screen.queryByText(/إضافات/)).toBeNull()
    })

    it('by weight has a price for a kilo, and so have its options', async () => {
      kofta().groups = [SIZE]
      await openPage('/merchant/items/p1')
      await waitFor(() => expect(field('Price').value).toBe('120'))
      expect(screen.queryByText('EGP per kg')).toBeNull()
      await userEvent.click(screen.getByRole('radio', { name: 'Kilo' }))
      expect(screen.getAllByText('EGP per kg').length).toBeGreaterThan(0)
      expect(screen.getByText('The price is multiplied by the amount: EGP 10 on 2 kg adds EGP 20.')).toBeTruthy()
      await press('Save')
      await screen.findByText('Saved.')
      expect(saved().p_sale_unit).toBe('kg')
    })

    it('needs a prescription only where the section allows it', async () => {
      kofta().requires_prescription = true
      await openPage('/merchant/items/p1')
      await waitFor(() => expect(field('Price').value).toBe('120'))
      expect(screen.queryByRole('switch', { name: 'Needs a prescription' })).toBeNull()
      await press('Save')
      await screen.findByText('Saved.')
      // The admin turned it off for the section, and the item can still be saved.
      expect(saved().p_requires_prescription).toBe(false)
      cleanup()
      Object.assign(db.store.section!, { allows_prescription: true })
      await openPage('/merchant/items/p1')
      expect((await screen.findByRole('switch', { name: 'Needs a prescription' })).getAttribute('aria-checked')).toBe('true')
    })

    it('that is new goes into the category that was open', async () => {
      const page = await openPage('/merchant/items?category=c2')
      await findRow('ليمون')
      await press('Add item')
      await heading('New item', isWide ? 2 : 1)
      await press('Save')
      await screen.findByText('Enter the item name, up to 100 letters.')
      await waitFor(() => expect(document.activeElement).toBe(field('Name')))
      await userEvent.type(field('Name'), 'مانجو')
      await userEvent.type(field('Price'), '30')
      await press('Save')
      await screen.findByText('Saved.')
      expect(saved()).toMatchObject({ p_id: null, p_updated_at: null, p_category_id: 'c2', p_name: 'مانجو', p_price_cents: 3000, p_groups: [] })
      await waitFor(() => expect(page.path()).toBe(isWide ? '/merchant/items/new-product' : '/merchant/items'))
    })

    it('goes on being saved after it was marked as sold out meanwhile', async () => {
      await openPage('/merchant/items/p1')
      await waitFor(() => expect(field('Price').value).toBe('120'))
      await userEvent.type(field('Price'), '5')
      db.state.answer = (path) => {
        if (path !== 'products') return undefined
        Object.assign(kofta(), { is_available: false, updated_at: 'later' })
        return { body: { id: 'p1' } }
      }
      await userEvent.click(screen.getAllByRole('switch', { name: 'كفتة is available' }).at(-1)!)
      await waitFor(() => expect(screen.getAllByRole('switch', { name: 'كفتة is available' }).at(-1)!.getAttribute('aria-checked')).toBe('false'))
      expect(field('Price').value).toBe('1205')
      await press('Save')
      await screen.findByText('Saved.')
      expect(saved()).toMatchObject({ p_updated_at: 'later', p_is_available: false, p_price_cents: 120500 })
    })

    it('does not undo what another device saved', async () => {
      await openPage('/merchant/items/p1')
      await waitFor(() => expect(field('Price').value).toBe('120'))
      await userEvent.type(field('Price'), '5')
      db.state.answer = () => refuse('item_changed')
      await press('Save')
      await screen.findByText('This item was changed somewhere else. Open it again.')
      expect(field('Price').value).toBe('1205')
    })

    it.each([['with an offer on it', true], ['without offers', false]])('is deleted %s', async (_name, hasOffer) => {
      if (hasOffer) db.tables.offers.push({ id: 'of', target: 'product', product_id: 'p1', category_id: null, starts_at: '', ends_at: '', is_active: false })
      const page = await openPage('/merchant/items/p1')
      await waitFor(() => expect(field('Price').value).toBe('120'))
      await press('Delete item')
      const sheet = within(await screen.findByRole('dialog', { name: 'Delete كفتة?' }))
      await sheet.findByText(
        hasOffer
          ? 'It leaves your store at once, with the offers on it. Old orders don’t change.'
          : 'It leaves your store at once. Old orders don’t change.',
      )
      await userEvent.click(sheet.getByRole('button', { name: 'Delete item' }))
      await screen.findByText('Item deleted.')
      expect(page.path()).toBe('/merchant/items')
      expect(lastWrite()).toMatchObject({ method: 'DELETE', path: 'products', query: { id: 'eq.p1' } })
    })

    it('takes nothing more while it is being saved, and keeps what was saved if it cannot be read again', async () => {
      await openPage('/merchant/items/p1')
      await waitFor(() => expect(field('Price').value).toBe('120'))
      await userEvent.type(field('Price'), '5')
      db.state.answer = () => {
        // The connection is gone right after the item was saved.
        db.state.isDown = true
        return { body: 'p1' }
      }
      const { hold, release } = createHold()
      db.state.hold = hold
      await press('Save')
      await waitFor(() => expect(field('Price').matches(':disabled')).toBe(true))
      release()
      await screen.findByText('Saved.', undefined, { timeout: 9000 })
      expect(field('Price').value).toBe('1205')
      expect(field('Price').matches(':disabled')).toBe(false)
      // Saving again works once the connection is back, although the form never saw the new version.
      Object.assign(kofta(), { price_cents: 120500, updated_at: 'saved' })
      db.state.isDown = false
      db.state.answer = null
      await userEvent.type(field('Name'), ' حلوة')
      await press('Save')
      await waitFor(() => expect(db.writes()).toHaveLength(2))
      expect(saved()).toMatchObject({ p_updated_at: 'saved', p_price_cents: 120500, p_name: 'كفتة حلوة' })
    }, 20_000)

    it('needs a category first', async () => {
      db.tables.products.length = 0
      db.tables.store_categories.length = 0
      await openPage('/merchant/items/new')
      await screen.findByText('Start with a category')
      expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    })

    it('moves within its category', async () => {
      db.tables.products.push({ ...kofta(), id: 'p3', name: 'كباب', position: 2 })
      kofta().position = 1
      await openPage('/merchant/items/p3')
      await waitFor(() => expect(field('Name').value).toBe('كباب'))
      await press('Move كباب up')
      await waitFor(() => expect(lastWrite()).toMatchObject({ path: 'rpc/reorder_menu', body: { p_list: 'products', p_ids: ['p3', 'p1'] } }))
      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Move كباب up' }).disabled).toBe(true)
      // The database notes the time of that change too, and the form can still be saved.
      db.tables.products.find(({ id }) => id === 'p3')!.updated_at = 'after the move'
      await userEvent.type(field('Price'), '5')
      await press('Save')
      await screen.findByText('Saved.')
      expect(saved().p_updated_at).toBe('after the move')
    })

    it('asks before it is left with something unsaved', async () => {
      const page = await openPage('/merchant/items/p1')
      await waitFor(() => expect(field('Price').value).toBe('120'))
      await userEvent.type(field('Price'), '5')
      await userEvent.click(isWide ? row('ليمون') : screen.getByRole('button', { name: 'Back' }))
      await screen.findByRole('dialog', { name: 'Leave without saving?' })
      expect(page.path()).toBe('/merchant/items/p1')
    })
  })

  describe('the categories', () => {
    it('ask before a notification leads away from a name that is being written', async () => {
      const browser = fakeBrowser()
      const { path } = await openPage('/merchant/categories')
      await screen.findByText('مشويات')
      const write = async () => {
        await press('Add category')
        return within(await screen.findByRole('dialog', { name: 'New category' }))
      }
      const sheet = await write()
      await userEvent.type(sheet.getByLabelText('Name'), 'سندوتشات')
      act(() => void browser.say({ type: 'laffa-open', path: '/merchant/orders' }))
      await screen.findByRole('dialog', { name: 'Leave without saving?' })
      await press('Keep editing')
      expect(path()).toBe('/merchant/categories')
      // Closed again, there is nothing left to ask about.
      await userEvent.click(sheet.getByRole('button', { name: 'Back' }))
      await write()
      act(() => void browser.say({ type: 'laffa-open', path: '/merchant/orders' }))
      await waitFor(() => expect(path()).toBe('/merchant/orders'))
    })

    it('are added, named, hidden and ordered', async () => {
      await openPage('/merchant/categories')
      await heading('Categories', 1)
      await screen.findByText('مشويات')
      expect(screen.getAllByText('1 item')).toHaveLength(2)
      await press('Move مشويات down')
      await waitFor(() => expect(lastWrite()?.body).toEqual({ p_list: 'categories', p_ids: ['c2', 'c1'] }))
      await userEvent.click(toggle('مشويات is visible'))
      await waitFor(() => expect(toggle('مشويات is visible').getAttribute('aria-checked')).toBe('false'))
      expect(lastWrite()).toMatchObject({ path: 'store_categories', body: { is_hidden: true } })

      await press('Add category')
      const sheet = within(await screen.findByRole('dialog', { name: 'New category' }))
      await userEvent.type(sheet.getByLabelText('Name'), 'سندوتشات')
      await userEvent.click(sheet.getByRole('button', { name: 'Add category' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(lastWrite()).toMatchObject({ method: 'POST', body: { name: 'سندوتشات', name_en: null, store_id: 's', position: 3 } })
      expect(await screen.findByText('سندوتشات')).toBeTruthy()
    })

    it('stay while they have items', async () => {
      await openPage('/merchant/categories')
      await screen.findByText('مشويات')
      await press('Edit مشويات')
      const sheet = within(await screen.findByRole('dialog', { name: 'Edit category' }))
      db.state.answer = () => ({ status: 409, body: { code: '23503', message: 'still referenced' } })
      await userEvent.click(sheet.getByRole('button', { name: 'Delete category' }))
      await sheet.findByText('This category has items. Move them first, or hide the category.')
    })
  })
})

it('keeps what is typed when the width changes', async () => {
  screenSize.isWide = true
  await openPage('/merchant/items/p1')
  await waitFor(() => expect(field('Price').value).toBe('120'))
  await userEvent.type(field('Price'), '5')
  resize(false)
  expect(field('Price').value).toBe('1205')
})
