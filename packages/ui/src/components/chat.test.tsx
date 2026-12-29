// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ChatBubble, ChatComposer, ChatList } from './chat'

let see: (isIntersecting: boolean) => void
let resize: () => void
const scrollIntoView = vi.fn()
beforeEach(() => {
  scrollIntoView.mockClear()
  Element.prototype.scrollIntoView = scrollIntoView
  vi.stubGlobal('IntersectionObserver', class {
    constructor(tell: (entries: { isIntersecting: boolean }[]) => void) {
      see = (isIntersecting) => act(() => tell([{ isIntersecting }]))
    }
    observe() {}
    disconnect() {}
  })
  vi.stubGlobal('ResizeObserver', class {
    constructor(tell: () => void) {
      resize = () => act(tell)
    }
    observe() {}
    disconnect() {}
  })
})
afterEach(cleanup)

describe('a list that grows at its end', () => {
  const list = (lastKey: string, isLastMine = false) => (
    <ChatList label="Chat" newLabel="New message" lastKey={lastKey} isLastMine={isLastMine}>
      <ChatBubble isMine={false} name="Mona" time="2:14 PM" dateTime="2026-12-24T12:14:00Z">
        {lastKey}
      </ChatBubble>
    </ChatList>
  )

  it('begins at the end, and follows what comes', () => {
    const { rerender } = render(list('a'))
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    rerender(list('b'))
    expect(scrollIntoView).toHaveBeenCalledTimes(2)
    // The same one again, as after every answer of the server.
    rerender(list('b'))
    expect(scrollIntoView).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('log', { name: 'Chat' })).toBeTruthy()
  })

  it('leaves somebody who reads further up where they are, and says that something came', async () => {
    const { rerender } = render(list('a'))
    see(false)
    rerender(list('b'))
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'New message' }))
    expect(scrollIntoView).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('button', { name: 'New message' })).toBeNull()
    // Their own message takes them to the end.
    see(false)
    rerender(list('c', true))
    expect(scrollIntoView).toHaveBeenCalledTimes(3)
  })
})

describe('a list whose place gets another size', () => {
  const list = (
    <ChatList label="Chat" newLabel="New message" lastKey="a" isLastMine={false}>
      <li>a</li>
    </ChatList>
  )

  it('stays at the end, as when a tablet is turned', () => {
    render(list)
    resize()
    expect(scrollIntoView).toHaveBeenCalledTimes(2)
  })

  it('moves only itself in a box that scrolls, and not the page with the form beside it', () => {
    render(<div data-testid="box" style={{ overflowY: 'auto' }}>{list}</div>)
    const box = screen.getByTestId('box')
    Object.defineProperty(box, 'scrollHeight', { value: 900 })
    resize()
    expect(box.scrollTop).toBe(900)
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it('stays where somebody reads further up', () => {
    render(list)
    see(false)
    resize()
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
  })
})

describe('the field of a message', () => {
  const onSend = vi.fn()
  const onPhoto = vi.fn()
  function Field({ isEnterSend }: { isEnterSend: boolean }) {
    const ref = useRef<HTMLTextAreaElement>(null)
    const [value, setValue] = useState('')
    return (
      <ChatComposer
        ref={ref} value={value} onChange={setValue} onSend={() => onSend(value)} onPhoto={onPhoto} canSend={value.trim() !== ''} isEnterSend={isEnterSend} maxLength={10}
        labels={{ write: 'Message', send: 'Send', photo: 'Send a photo' }}
      />
    )
  }
  const field = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Message' })
  beforeEach(() => {
    onSend.mockClear()
    onPhoto.mockClear()
  })

  it('sends with Enter on a computer, and has another line with Shift', async () => {
    render(<Field isEnterSend />)
    await userEvent.type(field(), 'a{Shift>}{Enter}{/Shift}b{Enter}')
    expect(onSend.mock.calls).toEqual([['a\nb']])
  })

  it('waits for a word that is still being composed', () => {
    render(<Field isEnterSend />)
    fireEvent.change(field(), { target: { value: 'a' } })
    fireEvent.keyDown(field(), { key: 'Enter', isComposing: true })
    expect(onSend).not.toHaveBeenCalled()
  })

  it('has another line with Enter on a phone, and sends with the button', async () => {
    render(<Field isEnterSend={false} />)
    await userEvent.type(field(), 'a{Enter}b')
    expect(onSend).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(onSend.mock.calls).toEqual([['a\nb']])
    expect(document.activeElement).toBe(field())
  })

  it('sends nothing out of nothing, and takes a photo', async () => {
    render(<Field isEnterSend />)
    await userEvent.type(field(), '   {Enter}')
    expect(onSend).not.toHaveBeenCalled()
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Send' }).disabled).toBe(true)
    const photo = new File(['x'], 'box.jpg', { type: 'image/jpeg' })
    await userEvent.upload(screen.getByLabelText('Send a photo'), photo)
    expect(onPhoto).toHaveBeenCalledWith(photo)
  })
})
