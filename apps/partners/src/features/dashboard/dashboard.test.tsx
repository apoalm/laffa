// @vitest-environment jsdom
import { createAppI18n } from '../../lib/i18n'
import { Button } from '@laffa/ui/components/button'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Detail, DetailPart } from './detail'
import { Split } from './split'
import { useReorder } from './use-reorder'
import { useUnsaved } from './use-unsaved'

vi.mock('@laffa/web-core/components/language-button', () => ({ LanguageButton: () => null }))

const screenWidth = { isWide: true, listeners: new Set<() => void>() }
/** What happens when a laptop window is made smaller, or a tablet is turned. */
const resize = (isWide: boolean) =>
  act(() => {
    screenWidth.isWide = isWide
    screenWidth.listeners.forEach((listener) => listener())
  })

beforeEach(() => {
  screenWidth.isWide = true
  window.scrollTo = () => {}
  window.matchMedia = (() => ({
    get matches() {
      return screenWidth.isWide
    },
    addEventListener: (_: string, listener: () => void) => screenWidth.listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => screenWidth.listeners.delete(listener),
  })) as never
})
afterEach(cleanup)

const i18n = createAppI18n('en')

async function show(page: () => ReactNode, queryClient = new QueryClient()) {
  const root = createRootRoute({ component: Outlet })
  const router = createRouter({
    routeTree: root.addChildren([
      createRoute({ getParentRoute: () => root, path: '/', component: page }),
      createRoute({ getParentRoute: () => root, path: '/other', component: () => <p>Another page</p> }),
    ]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  await act(async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <I18nextProvider i18n={i18n}>
          <RouterProvider router={router as never} />
        </I18nextProvider>
      </QueryClientProvider>,
    )
  })
  return { go: (to: string) => act(async () => void router.navigate({ to: to as never })), path: () => router.state.location.pathname }
}

const page = (isOpen = true) =>
  function Page() {
    return (
      <Split
        title="Items"
        toolbar={<p>Tabs</p>}
        list={<p>The list</p>}
        detail={
          isOpen && (
            <Detail title="One item" badge={<p>Badge</p>} footer={<Button>Save</Button>} onClose={() => {}}>
              <DetailPart>
                <input aria-label="Name" />
              </DetailPart>
            </Detail>
          )
        }
      />
    )
  }

describe('a list with what is open in it', () => {
  it('keeps what is typed when the width changes', async () => {
    await show(page())
    const field = screen.getByLabelText('Name')
    await userEvent.type(field, 'Kofta')
    resize(false)
    expect(screen.getByLabelText('Name')).toBe(field)
    expect(field).toHaveProperty('value', 'Kofta')
    resize(true)
    expect(screen.getByLabelText('Name')).toBe(field)
    expect(field).toHaveProperty('value', 'Kofta')
  })

  it('shows both parts on a wide screen', async () => {
    await show(page())
    expect(screen.getByText('The list')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Items', level: 1 })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'One item', level: 2 })).toBeTruthy()
    expect(screen.getAllByRole('main')).toHaveLength(1)
  })

  it('shows one part on a phone', async () => {
    screenWidth.isWide = false
    await show(page())
    expect(screen.queryByText('The list')).toBeNull()
    expect(screen.queryByText('Tabs')).toBeNull()
    expect(screen.getByRole('heading', { name: 'One item', level: 1 })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy()
    expect(screen.getAllByRole('main')).toHaveLength(1)
    cleanup()
    await show(page(false))
    expect(screen.getByText('The list')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Items', level: 1 })).toBeTruthy()
  })
})

describe('leaving a form', () => {
  function form(isDirty: boolean) {
    return function Form() {
      const unsaved = useUnsaved(isDirty)
      return (
        <>
          <p>The form</p>
          <Button onClick={unsaved.release}>Saved</Button>
          {unsaved.sheet}
        </>
      )
    }
  }

  it('asks first if something is not saved', async () => {
    const { go, path } = await show(form(true))
    await go('/other')
    expect(await screen.findByRole('dialog', { name: 'Leave without saving?' })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Keep editing' }))
    expect(path()).toBe('/')
    expect(screen.getByText('The form')).toBeTruthy()

    await go('/other')
    await userEvent.click(await screen.findByRole('button', { name: 'Leave without saving' }))
    expect(await screen.findByText('Another page')).toBeTruthy()
  })

  it.each([['nothing changed', false], ['it was just saved', true]])('does not ask if %s', async (_, isDirty) => {
    const { go } = await show(form(isDirty))
    if (isDirty) await userEvent.click(screen.getByRole('button', { name: 'Saved' }))
    await go('/other')
    expect(await screen.findByText('Another page')).toBeTruthy()
  })
})

describe('useReorder', () => {
  it('moves at once and saves each order after the one before it', async () => {
    const queryClient = new QueryClient()
    queryClient.setQueryData(['menu'], [{ id: 'a' }, { id: 'b' }, { id: 'c' }])
    const answers: (() => void)[] = []
    const save = vi.fn<(ids: string[]) => Promise<void>>(() => new Promise((resolve) => answers.push(resolve)))
    let move: ReturnType<typeof useReorder<string>>
    await show(function List() {
      move = useReorder<string>('menu', ['menu'], save)
      return null
    }, queryClient)

    act(() => {
      move('c', -1)
      move('c', -1)
    })
    expect(queryClient.getQueryData(['menu'])).toEqual([{ id: 'c' }, { id: 'a' }, { id: 'b' }])
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    expect(save.mock.calls[0]?.[0]).toEqual(['a', 'c', 'b'])
    await act(async () => answers[0]?.())
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2))
    expect(save.mock.calls[1]?.[0]).toEqual(['c', 'a', 'b'])
  })
})
