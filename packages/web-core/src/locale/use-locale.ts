import type { Locale } from '@laffa/shared'
import { getRouteApi } from '@tanstack/react-router'

const root = getRouteApi('__root__')

/** Arabic if the page data itself failed to load, which only the error page can meet. */
export const useLocale = (): Locale =>
  root.useRouteContext({ select: (context) => context.bootstrap?.locale }) ?? 'ar'
