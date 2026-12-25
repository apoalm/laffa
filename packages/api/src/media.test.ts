import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'

import { createFakeClient } from './fake-client'
import { signedMediaQuery, uploadMedia } from './media'

const file = new Blob(['photo'], { type: 'image/webp' })
/** What functions-js returns for an answer that is not 2xx. */
const refused = (status: number, body: string) => ({
  data: null,
  error: { name: 'FunctionsHttpError', context: new Response(body, { status }) },
})

describe('uploadMedia', () => {
  it('sends the kind and the file, and returns the path', async () => {
    const { client, functions } = createFakeClient()
    functions.invoke.mockResolvedValue({ data: { path: 'id_card/1.webp' }, error: null })
    const { signal } = new AbortController()
    await expect(uploadMedia(client, { kind: 'id_card', file, signal })).resolves.toBe('id_card/1.webp')

    const [name, options] = functions.invoke.mock.lastCall as [string, { body: FormData; signal: AbortSignal }]
    expect(name).toBe('upload-media')
    expect(options.signal).toBe(signal)
    expect(options.body.get('kind')).toBe('id_card')
    expect((options.body.get('file') as File).size).toBe(file.size)
  })

  it.each([
    ['our own code', refused(429, '{"code":"too_many_uploads"}'), 'too_many_uploads'],
    ['a code nobody knows', refused(500, '{"code":"surprise"}'), 'unknown'],
    ['a token that Supabase refused itself', refused(401, '{"message":"Invalid JWT"}'), 'not_authenticated'],
    ['a server that is down', refused(503, '<html>'), 'network'],
    ['no connection', { data: null, error: { name: 'FunctionsFetchError', context: new TypeError() } }, 'network'],
    ['a relay that fails', { data: null, error: { name: 'FunctionsRelayError', context: new Response() } }, 'network'],
    ['an answer without a path', { data: null, error: null }, 'unknown'],
  ])('turns %s into an AppError', async (_, result, code) => {
    const { client, functions } = createFakeClient()
    functions.invoke.mockResolvedValue(result)
    await expect(uploadMedia(client, { kind: 'id_card', file })).rejects.toMatchObject({ name: 'AppError', code })
  })
})

describe('signedMediaQuery', () => {
  it('asks for the link of one path, and drops it before it ends', async () => {
    const { client, functions } = createFakeClient()
    functions.invoke.mockResolvedValue({ data: { url: 'https://cdn/x?token=1', expiresAt: 1 }, error: null })
    const query = signedMediaQuery(client, 'id_card/1.webp')
    await expect(new QueryClient().fetchQuery(query)).resolves.toBe('https://cdn/x?token=1')
    expect(functions.invoke).toHaveBeenCalledExactlyOnceWith('signed-media-url', { body: { path: 'id_card/1.webp' } })
    // A link lives for 10 minutes.
    expect(query.staleTime).toBe(9 * 60_000)
    expect(query.gcTime).toBe(9 * 60_000)
  })
})
