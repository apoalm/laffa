import { answer, CodeError } from '../_shared/http.ts'

type UnusedFile = { path: string; isPrivate: boolean }

export type CleanupDeps = {
  /** Only the daily job of the database knows it. */
  secret: string
  /** The database has already forgotten these files, so nothing can point to them any more. */
  take: () => Promise<UnusedFile[]>
  remove: (file: UnusedFile) => Promise<void>
  finish: (paths: string[]) => Promise<void>
}

/** Takes the same time wherever the two differ, so the answer says nothing about the secret. */
async function isSame(given: string, secret: string) {
  const digest = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  const [a, b] = await Promise.all([digest(given), digest(secret)])
  return a.reduce((difference, byte, index) => difference | (byte ^ b[index]!), 0) === 0
}

export function handleCleanup(request: Request, deps: CleanupDeps): Promise<Response> {
  return answer(request, async () => {
    if (!(await isSame(request.headers.get('x-cleanup-secret') ?? '', deps.secret))) throw new CodeError('not_authenticated')

    const files = await deps.take()
    const deleted: string[] = []
    // One after another: nobody waits for it, and bunny.net limits how many run at once.
    for (const file of files) {
      try {
        await deps.remove(file)
        deleted.push(file.path)
      } catch (error) {
        // It stays on the list of the database for the next day.
        console.error(error)
      }
    }
    if (deleted.length > 0) await deps.finish(deleted)
    return { deleted: deleted.length, failed: files.length - deleted.length }
  })
}
