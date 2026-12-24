import { createServerFn } from '@tanstack/react-start'

import { readBootstrap } from './bootstrap.server'

export const getBootstrap = createServerFn({ method: 'GET' }).handler(() => readBootstrap())
