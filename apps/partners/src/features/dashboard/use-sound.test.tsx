// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest'

import { chimes, lock, resetSound, show, sound, stubSound } from './sound-kit'
import { isSoundOn } from './sound-on'
import { useSound } from './use-sound'

beforeAll(stubSound)
beforeEach(resetSound)
afterEach(cleanup)

const open = () => renderHook(() => useSound())
const start = async ({ result }: ReturnType<typeof open>) => {
  let isAwake = false
  await act(async () => void (isAwake = await result.current.start()))
  return isAwake
}

it('is silent until somebody presses', async () => {
  const page = open()
  act(() => page.result.current.chime())
  expect(chimes()).toBe(0)
  expect(page.result.current.isOn).toBe(false)
  await expect(start(page)).resolves.toBe(true)
  expect(page.result.current.isOn).toBe(true)
})

it('says outside the page too whether it can be heard, for as long as the page is there', async () => {
  const page = open()
  expect(isSoundOn()).toBe(false)
  await start(page)
  expect(isSoundOn()).toBe(true)
  await act(async () => page.result.current.stop())
  expect(isSoundOn()).toBe(false)
  await start(page)
  page.unmount()
  expect(isSoundOn()).toBe(false)
})

it('plays one round for a chime, and never two at once', async () => {
  const page = open()
  await start(page)
  await act(async () => {
    page.result.current.chime()
    page.result.current.chime()
  })
  expect(sound.loops).toEqual([false])
  await act(async () => page.result.current.chime())
  expect(chimes()).toBe(2)
})

it('does not save a chime for later while the sound is taken away', async () => {
  const page = open()
  await start(page)
  sound.state = 'interrupted'
  act(() => page.result.current.chime())
  expect(chimes()).toBe(0)
})

it('stops when it is told to, and starts again', async () => {
  const page = open()
  await start(page)
  expect(lock.isHeld).toBe(true)
  await act(async () => page.result.current.stop())
  expect(page.result.current.isOn).toBe(false)
  expect(lock.isHeld).toBe(false)
  act(() => page.result.current.chime())
  expect(chimes()).toBe(0)
  await expect(start(page)).resolves.toBe(true)
})

it('says that it is off when the browser wants a new press', async () => {
  const page = open()
  await start(page)
  await show(true)
  Object.assign(sound, { state: 'interrupted', canResume: false })
  await show(false)
  await act(() => new Promise((resolve) => setTimeout(resolve, 1100)))
  expect(page.result.current.isOn).toBe(false)
})
