import { saveVisitorLocale } from '@laffa/web-core/server'
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

import { supabaseConfig } from '../env'

export const setLocale = createServerFn({ method: 'POST' })
  .validator(z.enum(['ar', 'en']))
  .handler(({ data }) => saveVisitorLocale(supabaseConfig(), data))
