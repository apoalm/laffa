import { answer, CodeError } from '../_shared/http.ts'
import { detectImageType, type ImageType } from '../_shared/image.ts'

export type ReservedFile = { path: string; isPrivate: boolean }

export type UploadDeps = {
  /** Null without a valid session. createMedia runs with the rights of the user. */
  signIn: (request: Request) => Promise<{
    createMedia: (kind: string, contentType: ImageType, sizeBytes: number) => Promise<ReservedFile>
  } | null>
  store: (file: ReservedFile, bytes: Uint8Array<ArrayBuffer>) => Promise<void>
  confirm: (path: string) => Promise<void>
}

// The database has the same limit.
const MAX_FILE_BYTES = 5 * 1024 * 1024
// Room for the other parts of the form.
const MAX_BODY_BYTES = MAX_FILE_BYTES + 64 * 1024

export function handleUpload(request: Request, deps: UploadDeps): Promise<Response> {
  return answer(request, async () => {
    const user = await deps.signIn(request)
    if (!user) throw new CodeError('not_authenticated')

    // Before the body is read into memory.
    if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) throw new CodeError('file_too_large')

    const form = await request.formData()
    const kind = form.get('kind')
    const file = form.get('file')
    if (typeof kind !== 'string') throw new CodeError('media_not_allowed')
    if (!(file instanceof File)) throw new CodeError('file_type_not_supported')
    if (file.size > MAX_FILE_BYTES) throw new CodeError('file_too_large')

    const bytes = new Uint8Array(await file.arrayBuffer())
    const contentType = detectImageType(bytes)
    if (!contentType) throw new CodeError('file_type_not_supported')

    const reserved = await user.createMedia(kind, contentType, bytes.length)
    // If this fails, the reserved path stays unconfirmed, and nothing can be linked to it.
    await deps.store(reserved, bytes)
    await deps.confirm(reserved.path)
    return { path: reserved.path }
  })
}
