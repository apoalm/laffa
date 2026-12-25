// Tells the database where the function delete-unused-media of its project is, and the secret that lets it in:
//   pnpm media:setup
// Reads SUPABASE_URL and SUPABASE_SECRET_KEY from .env.admin, and MEDIA_CLEANUP_SECRET from supabase/functions/.env.
// Never print any of them.

try {
  const url = URL.parse(process.env.SUPABASE_URL ?? '')
  // The secrets must not cross a network in the clear.
  if (url?.protocol !== 'https:') throw new Error('SUPABASE_URL in .env.admin must be the https URL of the project.')
  const key = process.env.SUPABASE_SECRET_KEY ?? ''
  // Checked here because fetch repeats an invalid header value in its error message.
  if (!/^sb_secret_[\w-]+$/.test(key)) throw new Error('SUPABASE_SECRET_KEY in .env.admin must be a secret key (sb_secret_...).')
  const secret = process.env.MEDIA_CLEANUP_SECRET ?? ''
  if (!/^[\w-]{32,}$/.test(secret)) throw new Error('MEDIA_CLEANUP_SECRET in supabase/functions/.env must have 32 letters or digits, or more.')

  const response = await fetch(new URL('/rest/v1/rpc/configure_media_cleanup', url), {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_url: url.origin, p_secret: secret }),
    // A redirect would send the key to another host.
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  }).catch((error) => {
    throw new Error(`Could not reach ${url.host}: ${error.cause?.code ?? error.name}`)
  })
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.json().catch(() => null))?.message ?? 'no details'}`)
  console.log(`${url.host} deletes unused photos every night.`)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
