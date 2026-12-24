import { describe, expect, it, vi } from 'vitest'

import { CodeError } from '../_shared/http.ts'
import { handleUpload, type UploadDeps } from './handler.ts'

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])

function upload(file: BlobPart | null, kind: string | null = 'store_logo') {
  const form = new FormData()
  if (kind !== null) form.set('kind', kind)
  // The name and the type lie on purpose: only the bytes count.
  if (file !== null) form.set('file', new File([file], 'x.pdf', { type: 'application/pdf' }))
  return new Request('https://functions.test/upload-media', { method: 'POST', body: form })
}

function setup(overrides: Partial<UploadDeps> = {}) {
  const steps: string[] = []
  const createMedia = vi.fn(async () => {
    steps.push('create')
    return { path: 'store_logo/1.jpg', isPrivate: false }
  })
  const deps: UploadDeps = {
    signIn: async () => ({ createMedia }),
    store: vi.fn(async () => void steps.push('store')),
    confirm: vi.fn(async () => void steps.push('confirm')),
    ...overrides,
  }
  return { deps, steps, createMedia }
}

const answer = async (response: Response) => ({ status: response.status, body: await response.json() })

describe('handleUpload', () => {
  it('reserves, stores and confirms, in this order', async () => {
    const { deps, steps, createMedia } = setup()
    expect(await answer(await handleUpload(upload(JPEG), deps))).toEqual({
      status: 200,
      body: { path: 'store_logo/1.jpg' },
    })
    expect(steps).toEqual(['create', 'store', 'confirm'])
    expect(createMedia).toHaveBeenCalledWith('store_logo', 'image/jpeg', JPEG.length)
    expect(deps.store).toHaveBeenCalledWith({ path: 'store_logo/1.jpg', isPrivate: false }, JPEG)
  })

  it('does not confirm a file that did not arrive', async () => {
    const { deps } = setup({ store: () => Promise.reject(new Error('bunny.net answered 500')) })
    expect(await answer(await handleUpload(upload(JPEG), deps))).toEqual({ status: 500, body: { code: 'unknown' } })
    expect(deps.confirm).not.toHaveBeenCalled()
  })

  it('refuses a request without a session before it reads the file', async () => {
    const { deps, steps } = setup({ signIn: async () => null })
    expect(await answer(await handleUpload(upload(JPEG), deps))).toEqual({
      status: 401,
      body: { code: 'not_authenticated' },
    })
    expect(steps).toEqual([])
  })

  it.each([
    ['a file that is not an image', () => upload('%PDF-1.7'), 415, 'file_type_not_supported'],
    ['an empty file', () => upload(''), 415, 'file_type_not_supported'],
    ['no file', () => upload(null), 415, 'file_type_not_supported'],
    ['a file over 5 MB', () => upload(new Uint8Array(5 * 1024 * 1024 + 1)), 413, 'file_too_large'],
    ['no kind', () => upload(JPEG, null), 403, 'media_not_allowed'],
  ])('refuses %s', async (_name, request, status, code) => {
    const { deps, steps } = setup()
    expect(await answer(await handleUpload(request(), deps))).toEqual({ status, body: { code } })
    expect(steps).toEqual([])
  })

  it('does not read a body that says it is too large', async () => {
    const { deps } = setup()
    const request = new Request('https://functions.test/upload-media', {
      method: 'POST',
      headers: { 'content-length': String(50 * 1024 * 1024), 'content-type': 'multipart/form-data; boundary=x' },
      body: 'not a form',
    })
    expect((await answer(await handleUpload(request, deps))).body).toEqual({ code: 'file_too_large' })
  })

  it('stops reading a body that does not tell its size', async () => {
    const { deps } = setup()
    let sent = 0
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1
        controller.enqueue(new Uint8Array(1024 * 1024))
      },
    })
    const request = new Request('https://functions.test/upload-media', {
      method: 'POST',
      headers: { 'content-type': 'multipart/form-data; boundary=x' },
      body,
      // Node asks for it with a stream, and its types do not know it.
      ...{ duplex: 'half' },
    })
    expect((await answer(await handleUpload(request, deps))).body).toEqual({ code: 'file_too_large' })
    expect(sent).toBeLessThan(10)
  })

  it('refuses a body that is not a form', async () => {
    const { deps } = setup()
    const request = new Request('https://functions.test/upload-media', { method: 'POST', body: '{}' })
    expect(await answer(await handleUpload(request, deps))).toEqual({
      status: 415,
      body: { code: 'file_type_not_supported' },
    })
  })

  it('passes on what the database refuses', async () => {
    const createMedia = () => Promise.reject(new CodeError('too_many_uploads'))
    const { deps } = setup({ signIn: async () => ({ createMedia }) })
    expect(await answer(await handleUpload(upload(JPEG), deps))).toEqual({
      status: 429,
      body: { code: 'too_many_uploads' },
    })
    expect(deps.store).not.toHaveBeenCalled()
  })

  it('answers browsers before the upload, and refuses other methods', async () => {
    const { deps } = setup()
    const preflight = await handleUpload(new Request('https://functions.test', { method: 'OPTIONS' }), deps)
    expect(preflight.status).toBe(204)
    expect(preflight.headers.get('access-control-allow-origin')).toBe('*')
    expect((await handleUpload(new Request('https://functions.test'), deps)).status).toBe(405)
  })
})
