// Nothing here is specific to Deno, so Vitest can test it.

export type StorageZone = { host: string; name: string; accessKey: string }

const UPLOAD_TIMEOUT_MS = 30_000

/** Stores a file. Throws unless bunny.net confirms it. The access key never enters an error message. */
export async function uploadFile(
  zone: StorageZone,
  path: string,
  body: Uint8Array<ArrayBuffer>,
  fetcher: typeof fetch,
): Promise<void> {
  const checksum = new Uint8Array(await crypto.subtle.digest('SHA-256', body))
  const response = await fetcher(`https://${zone.host}/${zone.name}/${path}`, {
    method: 'PUT',
    headers: {
      AccessKey: zone.accessKey,
      // bunny.net refuses the file if the bytes changed on the way.
      Checksum: Array.from(checksum, (byte) => byte.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase(),
    },
    body,
    signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
  })
  if (response.status !== 201) throw new Error(`bunny.net answered ${response.status} to an upload`)
}

type SignOptions = { host: string; path: string; tokenKey: string; expiresAt: number }

/**
 * Makes a link to a file of a pull zone with token authentication. expiresAt is in seconds.
 * https://docs.bunny.net/cdn/security/token-authentication/advanced
 */
export async function signUrl({ host, path, tokenKey, expiresAt }: SignOptions): Promise<string> {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(tokenKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(`/${path}${expiresAt}`))
  const token = btoa(String.fromCharCode(...new Uint8Array(signature)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
  return `https://${host}/${path}?token=HS256-${token}&expires=${expiresAt}`
}
