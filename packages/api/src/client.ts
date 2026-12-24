import { AppError, type AppErrorCode, type Database, isAppErrorCode } from '@laffa/shared'
import type { SupabaseClient } from '@supabase/supabase-js'

/** The app creates the client, so each platform chooses how the session is stored. */
export type LaffaClient = SupabaseClient<Database>

const AUTH_ERROR_CODES = new Map<unknown, AppErrorCode>([
  ['invalid_credentials', 'wrong_password'],
  ['over_sms_send_rate_limit', 'too_many_codes'],
  ['over_request_rate_limit', 'too_many_requests'],
  ['sms_send_failed', 'sms_failed'],
  ['weak_password', 'weak_password'],
  // The session is missing or dead, so the user has to sign in again.
  ['refresh_token_not_found', 'not_authenticated'],
  ['refresh_token_already_used', 'not_authenticated'],
  ['session_expired', 'not_authenticated'],
  ['session_not_found', 'not_authenticated'],
  ['bad_jwt', 'not_authenticated'],
  ['invalid_jwt', 'not_authenticated'],
  ['no_authorization', 'not_authenticated'],
  ['user_not_found', 'not_authenticated'],
  ['user_banned', 'not_authenticated'],
])

// How fetch words its own TypeError: Node, Chrome, Firefox, Safari and React Native.
const FETCH_FAILURE = /fetch failed|failed to fetch|networkerror|^load failed|network request failed/i

type ErrorFields = { name?: unknown; code?: unknown; message?: unknown }

const fieldsOf = (error: unknown): ErrorFields =>
  typeof error === 'object' && error !== null ? error : {}

/** The code Supabase or Postgres put on an error, if there is one. */
export const supabaseCodeOf = (error: unknown): unknown => fieldsOf(error).code

function appCodeOf(error: unknown): AppErrorCode {
  const { name, code, message } = fieldsOf(error)
  if (name === 'AuthRetryableFetchError') return 'network'
  // Any other TypeError is a bug in the code, not a network problem.
  if (error instanceof TypeError) return FETCH_FAILURE.test(error.message) ? 'network' : 'unknown'
  // auth-js gives this one no code, and also uses it for session_not_found.
  if (name === 'AuthSessionMissingError') return 'not_authenticated'
  // Our database functions raise P0001 with the app code as the message.
  if (code === 'P0001') return isAppErrorCode(message) ? message : 'unknown'
  return AUTH_ERROR_CODES.get(code) ?? 'unknown'
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error
  return new AppError(appCodeOf(error), { cause: error })
}

/** What the HTTP status of a database request says, whatever its error says. Auth results have none. */
function appCodeOfStatus(status: number | undefined): AppErrorCode | undefined {
  if (status === undefined) return undefined
  // No answer at all, or a server that is down.
  if (status === 0 || status >= 500) return 'network'
  // Without a session supabase-js sends the anon key, and the database refuses it with 401.
  if (status === 401) return 'not_authenticated'
  return undefined
}

/** Waits for a supabase-js request. A failure, returned or thrown, is thrown as an AppError. */
export async function send<T extends { error: unknown; status?: number }>(
  request: PromiseLike<T>,
): Promise<T & { error: null }> {
  let result: T
  try {
    result = await request
  } catch (error) {
    throw toAppError(error)
  }
  if (!result.error) return result as T & { error: null }
  // A code our database raised says more than the status it came with.
  if (supabaseCodeOf(result.error) === 'P0001') throw toAppError(result.error)
  const code = appCodeOfStatus(result.status)
  if (code) throw new AppError(code, { cause: result.error })
  throw toAppError(result.error)
}
