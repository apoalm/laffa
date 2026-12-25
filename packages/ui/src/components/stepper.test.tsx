// @vitest-environment jsdom
import { kilosText } from '@laffa/shared'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import { Chip } from './chip'
import { Stepper } from './stepper'

afterEach(cleanup)

function Counter({ start, ...props }: { start: number; step?: number; max: number; removable?: boolean; kilos?: boolean }) {
  const { kilos, removable, ...rest } = props
  const [value, setValue] = useState(start)
  return (
    <Stepper
      {...rest}
      value={value}
      onChange={setValue}
      text={kilos ? `${kilosText(value)} kg` : String(value)}
      lessLabel="Less kofta"
      moreLabel="More kofta"
      removeLabel={removable ? 'Remove kofta' : undefined}
    />
  )
}
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })

describe('Stepper', () => {
  it('counts pieces, and stops at both ends', async () => {
    render(<Counter start={1} max={3} />)
    expect(button('Less kofta').disabled).toBe(true)
    await userEvent.click(button('More kofta'))
    await userEvent.click(button('More kofta'))
    expect(screen.getByRole('status').textContent).toBe('3')
    expect(button('More kofta').disabled).toBe(true)
  })

  it('goes in quarters of a kilo', async () => {
    render(<Counter start={250} step={250} max={50_000} kilos />)
    expect(screen.getByRole('status').textContent).toBe('¼ kg')
    await userEvent.click(button('More kofta'))
    expect(screen.getByRole('status').textContent).toBe('½ kg')
  })

  it('removes the last one where that is allowed', async () => {
    render(<Counter start={2} max={9} removable />)
    await userEvent.click(button('Less kofta'))
    await userEvent.click(button('Remove kofta'))
    expect(screen.getByRole('status').textContent).toBe('0')
  })
})

it('a chip says whether it is on', () => {
  render(<Chip pressed>Open now</Chip>)
  expect(button('Open now').getAttribute('aria-pressed')).toBe('true')
})
