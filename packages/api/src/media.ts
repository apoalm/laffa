import { AppError, type AppErrorCode, isAppErrorCode, type MediaKind } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

import type { LaffaClient } from './client'

/** The answer that an Edge Function gave with an error, as fetch returned it. */
type Answer = { status: number; json(): Promise<unknown> }

async function codeOf(error: { name: string; context: unknown }): Promise<AppErrorCode> {
  // The request was stopped, or it never reached the function.
  if (error.name !== 'FunctionsHttpError') return 'network'
  const { status, json } = error.context as Answer
  const body = await json.call(error.context).catch(() => null)
  const code = typeof body === 'object' && body !== null && 'code' in body ? body.code : undefined
  if (isAppErrorCode(code)) return code
  // Supabase refuses a dead token itself, before our function runs.
  if (status === 401) return 'not_authenticated'
  return code === undefined && status >= 500 ? 'network' : 'unknown'
}

async function invoke(client: LaffaClient, name: string, options: { body: FormData | { path: string }; signal?: AbortSignal }) {
  const { data, error } = await client.functions.invoke<Record<string, unknown>>(name, options)
  if (error) throw new AppError(await codeOf(error), { cause: error })
  return data
}

/**
 * Uploads a photo and returns its path, which a row can then point to. Shrink the photo first.
 * A stopped upload rejects with "network".
 */
export async function uploadMedia(
  client: LaffaClient,
  { kind, file, signal }: { kind: MediaKind; file: Blob; signal?: AbortSignal },
): Promise<string> {
  const body = new FormData()
  body.append('kind', kind)
  body.append('file', file, 'photo')
  const data = await invoke(client, 'upload-media', { body, signal })
  if (typeof data?.path !== 'string') throw new AppError('unknown')
  return data.path
}

// The function signs a link for 10 minutes.
const LINK_LIFE_MS = 9 * 60_000

/** A link to a private photo. The database decides who gets one. */
export function signedMediaQuery(client: LaffaClient, path: string) {
  return queryOptions({
    queryKey: ['signed-media', path],
    async queryFn() {
      const data = await invoke(client, 'signed-media-url', { body: { path } })
      if (typeof data?.url !== 'string') throw new AppError('unknown')
      return data.url
    },
    staleTime: LINK_LIFE_MS,
    gcTime: LINK_LIFE_MS,
  })
}
