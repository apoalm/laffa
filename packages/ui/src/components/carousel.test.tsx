// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Carousel } from './carousel'

const scrollTo = vi.fn<(options: { left: number }) => void>()
let isCalm = false
beforeEach(() => {
  vi.useFakeTimers()
  isCalm = false
  scrollTo.mockReset()
  Element.prototype.scrollTo = scrollTo as never
  window.matchMedia = ((query: string) => ({ matches: isCalm && query.includes('reduce'), addEventListener() {}, removeEventListener() {} })) as never
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const show = (count: number) =>
  render(
    <Carousel label="Highlights" slideLabel={(index) => `Slide ${index}`} previousLabel="Previous" nextLabel="Next">
      {Array.from({ length: count }, (_, index) => (
        <p key={index}>{index}</p>
      ))}
    </Carousel>,
  )
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

describe('Carousel', () => {
  it('moves every five seconds', () => {
    show(3)
    wait(4_900)
    expect(scrollTo).not.toHaveBeenCalled()
    wait(200)
    expect(scrollTo).toHaveBeenCalledTimes(1)
  })

  it('stands still while somebody touches it, and goes on after', () => {
    show(3)
    const region = screen.getByRole('region', { name: 'Highlights' })
    fireEvent.pointerEnter(region)
    wait(20_000)
    expect(scrollTo).not.toHaveBeenCalled()
    fireEvent.pointerLeave(region)
    wait(5_100)
    expect(scrollTo).toHaveBeenCalledTimes(1)
  })

  it('never moves by itself for somebody who wants less motion', () => {
    isCalm = true
    show(3)
    wait(20_000)
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('is a picture when there is one slide', () => {
    show(1)
    wait(20_000)
    expect(scrollTo).not.toHaveBeenCalled()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
