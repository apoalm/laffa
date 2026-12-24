import { readBootstrap } from '@laffa/web-core/server'
import { createServerFn } from '@tanstack/react-start'

import { supabaseConfig } from '../env'

export const getBootstrap = createServerFn({ method: 'GET' }).handler(() => readBootstrap(supabaseConfig))
