// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Bike, House, Send, X } from 'lucide-react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DirectionProvider } from './direction'
import { Disclosure } from './disclosure'
import { PhotoTile } from './photo-tile'
import { StarsInput } from './stars-input'
import { Timeline } from './timeline'

afterEach(cleanup)

describe('Timeline', () => {
  it('lists the steps in their order, and says which one it is at', () => {
    render(
      <Timeline
        label="Steps"
        steps={[
          { key: 'sent', icon: Send, title: 'Sent', detail: '2:14 PM', state: 'done' },
          { key: 'driver', icon: Bike, title: 'Courier', state: 'now' },
          { key: 'delivered', icon: House, title: 'Delivered', state: 'todo' },
        ]}
      />,
    )
    expect(screen.getByRole('list', { name: 'Steps' })).toBeTruthy()
    const steps = screen.getAllByRole('listitem')
    expect(steps.map((step) => step.textContent)).toEqual(['Sent2:14 PM', 'Courier', 'Delivered'])
    expect(steps.map((step) => step.getAttribute('aria-current'))).toEqual([null, 'step', null])
  })

  it('ends at what went wrong', () => {
    render(<Timeline label="Steps" steps={[{ key: 'cancelled', icon: X, title: 'Cancelled', state: 'fail' }]} />)
    expect(screen.getByRole('listitem').getAttribute('aria-current')).toBe('step')
  })
})

describe('StarsInput', () => {
  function Rate({ dir = 'ltr', isOptional }: { dir?: 'ltr' | 'rtl'; isOptional?: boolean }) {
    const [value, setValue] = useState<number | null>(null)
    return (
      <DirectionProvider dir={dir}>
        <StarsInput label="Grills" value={value} onChange={setValue} onClear={isOptional ? () => setValue(null) : undefined} nameOf={(stars) => `${stars} stars`} />
        <output>{value}</output>
      </DirectionProvider>
    )
  }
  const value = () => screen.getByRole('status').textContent
  // Radix moves the focus a moment after the key went down, as long as it is down.
  const press = async (key: string, stars: string) => {
    const user = userEvent.setup()
    await user.keyboard(`{${key}>}`)
    await waitFor(() => expect(value()).toBe(stars))
    await user.keyboard(`{/${key}}`)
  }
  const star = (n: number) => screen.getByRole('radio', { name: `${n} stars` })

  it('has a name for each star, and none is chosen at first', () => {
    render(<Rate />)
    expect(screen.getByRole('radiogroup', { name: 'Grills' })).toBeTruthy()
    expect(screen.getAllByRole('radio').map((one) => [one.getAttribute('aria-label'), one.getAttribute('aria-checked')])).toEqual(
      [1, 2, 3, 4, 5].map((n) => [`${n} stars`, 'false']),
    )
  })

  it.each([['ltr', 'ArrowRight', 'ArrowLeft'], ['rtl', 'ArrowLeft', 'ArrowRight']] as const)('gives more in the direction of reading: %s', async (dir, more, less) => {
    render(<Rate dir={dir} />)
    await userEvent.click(star(3))
    await press(more, '4')
    await press(less, '3')
    await press(less, '2')
    // The best is the end, and not one step from the worst.
    await userEvent.click(star(5))
    const user = userEvent.setup()
    await user.keyboard(`{${more}>}`)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(value()).toBe('5')
  })

  it('takes back stars that are optional', async () => {
    render(<Rate isOptional />)
    await userEvent.click(star(2))
    await userEvent.click(star(4))
    expect(value()).toBe('4')
    await userEvent.click(star(4))
    expect(value()).toBe('')
  })
})

describe('PhotoTile', () => {
  const texts = { add: 'Add a photo', running: 'Uploading', done: 'Uploaded', failed: 'It stopped. Press to try again', remove: 'Remove photo' }
  const props = { texts, onPick: vi.fn(), onRetry: vi.fn(), onRemove: vi.fn() }

  it('picks a photo', () => {
    render(<PhotoTile {...props} state={{ status: 'empty' }} />)
    const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByLabelText('Add a photo'), { target: { files: [file] } })
    expect(props.onPick).toHaveBeenCalledWith(file)
  })

  it('shows the photo while it uploads, and takes it away', async () => {
    const { rerender, container } = render(<PhotoTile {...props} state={{ status: 'running', previewUrl: 'blob:a' }} />)
    expect(container.querySelector('img')?.getAttribute('src')).toBe('blob:a')
    expect(screen.getByRole('status').textContent).toBe('Uploading')
    rerender(<PhotoTile {...props} state={{ status: 'done', previewUrl: 'blob:a' }} />)
    expect(screen.getByRole('status').textContent).toBe('Uploaded')
    await userEvent.click(screen.getByRole('button', { name: 'Remove photo' }))
    expect(props.onRemove).toHaveBeenCalled()
  })

  it('tries again when only the connection was bad', async () => {
    const { rerender } = render(<PhotoTile {...props} state={{ status: 'failed', previewUrl: 'blob:a', canRetry: true }} />)
    await userEvent.click(screen.getByRole('button', { name: texts.failed }))
    expect(props.onRetry).toHaveBeenCalled()
    rerender(<PhotoTile {...props} state={{ status: 'failed', previewUrl: 'blob:a', error: 'Too large' }} />)
    expect(screen.queryByRole('button', { name: texts.failed })).toBeNull()
    expect(screen.getByRole('button', { name: 'Remove photo' })).toBeTruthy()
  })
})

describe('Disclosure', () => {
  it('opens and closes, and keeps what is in it', async () => {
    render(
      <Disclosure title="Details">
        <input aria-label="Note" />
      </Disclosure>,
    )
    const button = screen.getByRole('button', { name: 'Details' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    await userEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    await userEvent.type(screen.getByRole('textbox', { name: 'Note' }), 'hello')
    await userEvent.click(button)
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Note' }).value).toBe('hello')
    expect(document.getElementById(button.getAttribute('aria-controls') ?? '')).toBeTruthy()
  })
})
