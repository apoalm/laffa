import { AppError, type AppErrorCode, type Database, isAppErrorCode } from '@laffa/shared'
import type { SupabaseClient } from '@supabase/supabase-js'

/** The app creates the client, so each platform chooses how the session is stored. */
export type LaffaClient = SupabaseClient<Database>

const AUTH_ERROR_CODES = new Map<unknown, AppErrorCode>([
  ['invalid_credentials', 'wrong_password'],
  ['over_sms_send_rate_limit', 'too_many_codes'],
  ['over_request_rate_limit', 'too_many_requests'],
  ['sms_send_failed', 'sms_failed'],
])

type ErrorFields = { name?: unknown; code?: unknown; message?: unknown }

const fieldsOf = (error: unknown): ErrorFields =>
  typeof error === 'object' && error !== null ? error : {}

/** The code Supabase or Postgres put on an error, if there is one. */
export const supabaseCodeOf = (error: unknown): unknown => fieldsOf(error).code

function appCodeOf(error: unknown): AppErrorCode {
  const { name, code, message } = fieldsOf(error)
  if (name === 'AuthRetryableFetchError' || error instanceof TypeError) return 'network'
  // Our database functions raise P0001 with the app code as the message.
  if (code === 'P0001') return isAppErrorCode(message) ? message : 'unknown'
  return AUTH_ERROR_CODES.get(code) ?? 'unknown'
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error
  return new AppError(appCodeOf(error), { cause: error })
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
  // Database requests report a request that never got an answer as status 0.
  if (result.status === 0) throw new AppError('network', { cause: result.error })
  throw toAppError(result.error)
}
