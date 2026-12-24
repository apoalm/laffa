import { uploadFile } from '../_shared/bunny.ts'
import { toCodeError } from '../_shared/http.ts'
import { adminClient, env, userClient } from '../_shared/supabase.ts'
import { handleUpload } from './handler.ts'

Deno.serve((request) =>
  handleUpload(request, {
    async signIn(incoming) {
      const client = await userClient(incoming)
      return (
        client && {
          async createMedia(kind, contentType, sizeBytes) {
            const { data, error } = await client.rpc('create_media', {
              // The database refuses a kind it does not know.
              p_kind: kind as 'store_logo',
              p_content_type: contentType,
              p_size_bytes: sizeBytes,
            })
            if (error) throw toCodeError(error)
            return { path: data.path, isPrivate: data.is_private }
          },
        }
      )
    },
    store({ path, isPrivate }, bytes) {
      const zone = isPrivate ? 'PRIVATE' : 'PUBLIC'
      return uploadFile(
        {
          host: env('BUNNY_STORAGE_HOST'),
          name: env(`BUNNY_${zone}_ZONE`),
          accessKey: env(`BUNNY_${zone}_ACCESS_KEY`),
        },
        path,
        bytes,
        fetch,
      )
    },
    async confirm(path) {
      const { error } = await adminClient().rpc('confirm_media', { p_path: path })
      if (error) throw toCodeError(error)
    },
  }),
)
