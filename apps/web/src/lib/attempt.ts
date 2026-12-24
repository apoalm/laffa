/** Error messages can hold phone numbers or ids, so only the codes along the cause chain are logged. */
function codesOf(error: unknown): string {
  const codes: unknown[] = []
  let current = error
  for (let depth = 0; depth < 4 && typeof current === 'object' && current !== null; depth++) {
    const { name, code, status, cause } = current as Record<string, unknown>
    codes.push(code || name, status)
    current = cause
  }
  return codes.filter(Boolean).join(' < ') || 'unknown'
}

const timeoutAfter = (ms: number) => Object.assign(new Error('timeout'), { code: `timeout after ${ms} ms` })

/**
 * Runs a request that a page can live without. If it fails, or takes longer than `ms`, the cause is
 * logged and the result is null. A failure that comes after the limit is ignored.
 */
export async function attempt<T>(label: string, run: () => Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      run(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(timeoutAfter(ms)), ms)
      }),
    ])
  } catch (error) {
    console.error(`[${label}] failed:`, codesOf(error))
    return null
  } finally {
    clearTimeout(timer)
  }
}
