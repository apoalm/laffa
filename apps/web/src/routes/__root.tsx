import { directionOf } from '@laffa/shared'
import { DirectionProvider } from '@laffa/ui/components/direction'
import { Toaster } from '@laffa/ui/components/toaster'
import globalsCss from '@laffa/ui/globals.css?url'
import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, HeadContent, Outlet, Scripts } from '@tanstack/react-router'
import { type ReactNode, useMemo } from 'react'
import { I18nextProvider } from 'react-i18next'

import { useFollowSession } from '../features/auth/use-follow-session'
import { useLocale } from '../features/locale/use-locale'
import { bootstrapQuery } from '../lib/bootstrap-client'
import { THEME_COLOR, translator } from '../lib/head'
import { createAppI18n } from '../lib/i18n'
import { useBootstrapRecovery } from '../lib/use-bootstrap-recovery'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  beforeLoad: async ({ context }) => ({
    bootstrap: await context.queryClient.ensureQueryData(bootstrapQuery),
  }),
  head: ({ match }) => {
    const t = translator(match.context.bootstrap?.locale ?? 'ar')
    return {
      meta: [
        { charSet: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'theme-color', content: THEME_COLOR },
        { title: t('meta.title') },
        { name: 'description', content: t('meta.description') },
      ],
      links: [
        { rel: 'stylesheet', href: globalsCss },
        { rel: 'icon', type: 'image/png', href: '/favicon.png' },
        { rel: 'apple-touch-icon', href: '/favicon.png' },
      ],
    }
  },
  shellComponent: Document,
  component: Root,
})

function Root() {
  useBootstrapRecovery()
  useFollowSession()
  return <Outlet />
}

/** Also wraps the error and not-found pages, so they are translated too. */
function Document({ children }: { children: ReactNode }) {
  const locale = useLocale()
  const i18n = useMemo(() => createAppI18n(locale), [locale])
  const dir = directionOf(locale)
  return (
    <html lang={locale} dir={dir}>
      <head>
        <HeadContent />
      </head>
      <body>
        <I18nextProvider i18n={i18n}>
          <DirectionProvider dir={dir}>
            {children}
            <Toaster dir={dir} containerAriaLabel={i18n.t('common.notifications')} />
          </DirectionProvider>
        </I18nextProvider>
        <Scripts />
      </body>
    </html>
  )
}
