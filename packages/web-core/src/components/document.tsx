import { directionOf, type Locale } from '@laffa/shared'
import { DirectionProvider } from '@laffa/ui/components/direction'
import { Toaster } from '@laffa/ui/components/toaster'
import { HeadContent, Scripts } from '@tanstack/react-router'
import type { i18n } from 'i18next'
import { type ComponentProps, type ReactNode, useMemo } from 'react'
import { I18nextProvider } from 'react-i18next'

import { useLocale } from '../locale/use-locale'

type DocumentProps = {
  createI18n(locale: Locale): i18n
  /** Where the notifications show up. At the bottom by default. */
  toasts?: ComponentProps<typeof Toaster>['position']
  /** How far they stay from the edges of a phone. */
  toastOffset?: ComponentProps<typeof Toaster>['mobileOffset']
  children: ReactNode
}

/** The HTML around every page. Also wraps the error and not-found pages, so they are translated too. */
export function Document({ createI18n, toasts, toastOffset, children }: DocumentProps) {
  const locale = useLocale()
  const texts = useMemo(() => createI18n(locale), [createI18n, locale])
  const dir = directionOf(locale)
  return (
    <html lang={locale} dir={dir}>
      <head>
        <HeadContent />
      </head>
      <body>
        <I18nextProvider i18n={texts}>
          <DirectionProvider dir={dir}>
            {children}
            <Toaster
              dir={dir}
              position={toasts ?? 'bottom-center'}
              {...(toastOffset && { mobileOffset: toastOffset })}
              containerAriaLabel={texts.t('common.notifications')}
            />
          </DirectionProvider>
        </I18nextProvider>
        <Scripts />
      </body>
    </html>
  )
}
