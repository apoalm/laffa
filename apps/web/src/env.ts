import { z } from 'zod'

const url = z.url({ protocol: /^https?$/ })

const envSchema = z.object({
  VITE_SUPABASE_URL: url,
  VITE_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  VITE_PARTNERS_URL: url,
})

/** Checked when a value is first needed, so the build and the tests run without any. */
export function readEnv(source: Record<string, unknown> = import.meta.env): z.infer<typeof envSchema> {
  const result = envSchema.safeParse(source)
  if (result.success) return result.data
  const names = [...new Set(result.error.issues.map((issue) => issue.path.join('.')))]
  // The server log prints codes, not messages.
  throw Object.assign(
    new Error(`Missing or invalid environment variables: ${names.join(', ')}. See apps/web/.env.example.`),
    { code: `invalid env: ${names.join(', ')}` },
  )
}
