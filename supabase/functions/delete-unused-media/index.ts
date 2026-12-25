import { deleteFile } from '../_shared/bunny.ts'
import { toCodeError } from '../_shared/http.ts'
import { adminClient, env } from '../_shared/supabase.ts'
import { handleCleanup } from './handler.ts'

// private.start_media_cleanup() calls it once a day.
Deno.serve((request) =>
  handleCleanup(request, {
    secret: env('MEDIA_CLEANUP_SECRET'),
    async take() {
      const { data, error } = await adminClient().rpc('take_unused_media')
      if (error) throw toCodeError(error)
      return data.map((file) => ({ path: file.path, isPrivate: file.is_private }))
    },
    remove({ path, isPrivate }) {
      const zone = isPrivate ? 'PRIVATE' : 'PUBLIC'
      return deleteFile(
        { host: env('BUNNY_STORAGE_HOST'), name: env(`BUNNY_${zone}_ZONE`), accessKey: env(`BUNNY_${zone}_ACCESS_KEY`) },
        path,
        fetch,
      )
    },
    async finish(paths) {
      const { error } = await adminClient().rpc('finish_media_deletions', { p_paths: paths })
      if (error) throw toCodeError(error)
    },
  }),
)
