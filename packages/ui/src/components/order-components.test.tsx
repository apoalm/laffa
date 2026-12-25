// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Bike, House, Send, X } from 'lucide-react'
import { afterEach, describe, expect, it } from 'vitest'

import { Disclosure } from './disclosure'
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
