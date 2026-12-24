type ClaimsResult = {
  data: { claims: { sub?: string } } | null
  error: (Error & { status?: number | undefined }) | null
}

/**
 * Reads the result of getClaims. Auth refuses a bad token with a 4xx status, and that means no session.
 * Any other error means Auth could not answer: a signed-in person must not be told to sign in again.
 */
export function hasSession({ data, error }: ClaimsResult): boolean {
  if (error) {
    const status = error.status ?? 0
    if (status < 400 || status >= 500 || status === 429) throw error
    return false
  }
  return Boolean(data?.claims.sub)
}
