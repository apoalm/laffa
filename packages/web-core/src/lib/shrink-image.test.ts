// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { shrinkImage } from './shrink-image'

// jsdom draws nothing, so the canvas is a stand-in. e2e/application.spec.ts shrinks a real photo.
const context = { fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn() }
const close = vi.fn()
const toBlob = vi.fn<(done: (blob: Blob | null) => void, type: string, quality: number) => void>()
const getContext = vi.fn<(this: HTMLCanvasElement) => unknown>()
const size = () => getContext.mock.contexts.map(({ width, height }) => [width, height])

const photo = new Blob(['photo'])
const pictureOf = (width: number, height: number) =>
  vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width, height, close }))

beforeEach(() => {
  vi.resetAllMocks()
  getContext.mockReturnValue(context)
  HTMLCanvasElement.prototype.getContext = getContext as never
  HTMLCanvasElement.prototype.toBlob = toBlob as never
  toBlob.mockImplementation((done, type) => done(new Blob(['small'], { type })))
})
afterEach(() => void vi.unstubAllGlobals())

describe('shrinkImage', () => {
  it.each([
    [4000, 3000, 1600, 1200],
    [3000, 4000, 1200, 1600],
    [800, 600, 800, 600],
    [5000, 1, 1600, 1],
  ])('draws %d by %d as %d by %d', async (width, height, newWidth, newHeight) => {
    pictureOf(width, height)
    const small = await shrinkImage(photo)
    expect(size()).toEqual([[newWidth, newHeight]])
    expect(context.drawImage).toHaveBeenCalledExactlyOnceWith(expect.anything(), 0, 0, newWidth, newHeight)
    expect(small.type).toBe('image/webp')
    expect(toBlob).toHaveBeenCalledExactlyOnceWith(expect.any(Function), 'image/webp', 0.82)
    expect(close).toHaveBeenCalledOnce()
  })

  it('makes a JPEG on white where the browser cannot write WebP', async () => {
    pictureOf(800, 600)
    // The browser writes a PNG instead of a type it does not know.
    toBlob.mockImplementation((done, type) =>
      done(new Blob(['small'], { type: type === 'image/webp' ? 'image/png' : type })),
    )
    expect((await shrinkImage(photo)).type).toBe('image/jpeg')
    expect(toBlob).toHaveBeenLastCalledWith(expect.any(Function), 'image/jpeg', 0.85)
    expect(context.fillStyle).toBe('#ffffff')
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 800, 600)
  })

  it('refuses a file that the browser cannot open', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new DOMException('', 'InvalidStateError')))
    await expect(shrinkImage(photo)).rejects.toMatchObject({ code: 'file_type_not_supported' })
  })

  it('refuses a picture that is still over 5 MB', async () => {
    pictureOf(1600, 1600)
    toBlob.mockImplementation((done, type) => done(new Blob([new Uint8Array(5_242_881)], { type })))
    await expect(shrinkImage(photo)).rejects.toMatchObject({ code: 'file_too_large' })
  })

  it('says so when the browser gives nothing back', async () => {
    pictureOf(1600, 1600)
    toBlob.mockImplementation((done) => done(null))
    await expect(shrinkImage(photo)).rejects.toMatchObject({ code: 'file_type_not_supported' })
    expect(close).toHaveBeenCalledOnce()
  })
})
