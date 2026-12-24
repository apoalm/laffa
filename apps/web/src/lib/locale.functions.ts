import { updateProfileLocale } from '@laffa/api'
import { createServerFn } from '@tanstack/react-start'
import { setCookie } from '@tanstack/react-start/server'
import { z } from 'zod'

import { LOCALE_COOKIE, saveLocale } from './locale'
import { createRequestClient, getUserId } from './supabase.server'

const ONE_YEAR = 60 * 60 * 24 * 365

/** Call it only when the visitor picks a language, so the admin's default still reaches the others. */
export const setLocale = createServerFn({ method: 'POST' })
  .validator(z.enum(['ar', 'en']))
  .handler(({ data }) =>
    saveLocale(data, {
      writeCookie: (locale) =>
        setCookie(LOCALE_COOKIE, locale, { path: '/', maxAge: ONE_YEAR, sameSite: 'lax' }),
      async updateProfile(locale, signal) {
        const client = createRequestClient(signal)
        const userId = await getUserId(client)
        if (userId) await updateProfileLocale(client, userId, locale)
      },
    }),
  )
