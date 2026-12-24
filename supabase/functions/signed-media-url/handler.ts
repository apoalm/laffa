import { answer, CodeError } from '../_shared/http.ts'

export type SignedUrlDeps = {
  /** Null without a valid session. canRead runs with the rights of the user. */
  signIn: (request: Request) => Promise<{ canRead: (path: string) => Promise<boolean> } | null>
  sign: (path: string, expiresAt: number) => Promise<string>
  now: () => number
}

const LIFETIME_SECONDS = 10 * 60
// The private kinds of media_kind, and the names that create_media makes. Nothing else is ever signed.
const PRIVATE_PATH =
  /^(id_card|selfie|prescription|topup_receipt|complaint_photo|service_photo)\/[0-9a-f-]{36}\.(jpg|png|webp)$/

export function handleSignedUrl(request: Request, deps: SignedUrlDeps): Promise<Response> {
  return answer(request, async () => {
    const user = await deps.signIn(request)
    if (!user) throw new CodeError('not_authenticated')

    const body: unknown = await request.json().catch(() => null)
    const path = typeof body === 'object' && body !== null && 'path' in body ? body.path : null
    // One answer for a missing file and a forbidden one, so nobody learns which files exist.
    if (typeof path !== 'string' || !PRIVATE_PATH.test(path) || !(await user.canRead(path))) {
      throw new CodeError('media_not_found')
    }

    const expiresAt = Math.floor(deps.now() / 1000) + LIFETIME_SECONDS
    return { url: await deps.sign(path, expiresAt), expiresAt }
  })
}
