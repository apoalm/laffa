import { signUrl } from '../_shared/bunny.ts'
import { toCodeError } from '../_shared/http.ts'
import { env, userClient } from '../_shared/supabase.ts'
import { handleSignedUrl } from './handler.ts'

Deno.serve((request) =>
  handleSignedUrl(request, {
    async signIn(incoming) {
      const client = await userClient(incoming)
      return (
        client && {
          async canRead(path) {
            const { data, error } = await client.rpc('can_read_media', { p_path: path })
            if (error) throw toCodeError(error)
            return data
          },
        }
      )
    },
    sign: (path, expiresAt) =>
      signUrl({ host: env('BUNNY_PRIVATE_CDN_HOST'), path, tokenKey: env('BUNNY_PRIVATE_TOKEN_KEY'), expiresAt }),
    now: Date.now,
  }),
)
