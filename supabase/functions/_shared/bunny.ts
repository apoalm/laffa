// Nothing here is specific to Deno, so Vitest can test it.

export type StorageZone = { host: string; name: string; accessKey: string }

const TIMEOUT_MS = 30_000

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
    signal: AbortSignal.timeout(TIMEOUT_MS),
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

// What create_media makes. With anything shorter, bunny.net would delete a whole folder.
const FILE_PATH = /^[a-z_]+\/[0-9a-f-]{36}\.(jpg|png|webp)$/

/** Deletes one file. A file that is gone already is fine: the last try may have been cut off after it. */
export async function deleteFile(zone: StorageZone, path: string, fetcher: typeof fetch): Promise<void> {
  if (!FILE_PATH.test(path)) throw new Error('This is not the path of a file')
  const response = await fetcher(`https://${zone.host}/${zone.name}/${path}`, {
    method: 'DELETE',
    headers: { AccessKey: zone.accessKey },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok && response.status !== 404) throw new Error(`bunny.net answered ${response.status} to a deletion`)
}
