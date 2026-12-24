import { errorCodes } from './log'

/**
 * Runs a request that a page can live without. If it fails, or takes longer than `ms`, the cause is
 * logged and the result is undefined. At the limit the signal aborts, so `run` can stop its work.
 */
export async function attempt<T>(
  label: string,
  run: (signal: AbortSignal) => Promise<T>,
  ms: number,
): Promise<T | undefined> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      run(controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(Object.assign(new Error(), { code: `timeout after ${ms} ms` }))
          controller.abort()
        }, ms)
      }),
    ])
  } catch (error) {
    console.error(`[${label}] failed:`, errorCodes(error))
    return undefined
  } finally {
    clearTimeout(timer)
  }
}
