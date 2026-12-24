import { z } from 'zod'

export const envUrl = z.url({ protocol: /^https?$/ })

/** The values that every site needs. A site adds its own to these. */
export const siteEnv = {
  VITE_SUPABASE_URL: envUrl,
  VITE_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
}

/** Returns the values of the schema. `example` is the file that lists them. */
export function parseEnv<T extends z.ZodRawShape>(shape: T, source: Record<string, unknown>, example: string) {
  const result = z.object(shape).safeParse(source)
  if (result.success) return result.data
  const names = [...new Set(result.error.issues.map((issue) => issue.path.join('.')))]
  // The server log prints codes, not messages.
  throw Object.assign(new Error(`Missing or invalid environment variables: ${names.join(', ')}. See ${example}.`), {
    code: `invalid env: ${names.join(', ')}`,
  })
}
