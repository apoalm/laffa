import { manifestResponse } from '@laffa/web-core/push/files'
import { createFileRoute } from '@tanstack/react-router'

import { createAppI18n } from '../lib/i18n'

/** What an iPhone asks for when the site goes on its home screen. */
export const Route = createFileRoute('/manifest.webmanifest')({
  server: { handlers: { GET: ({ request }) => manifestResponse(request, (locale) => createAppI18n(locale).t('meta.title')) } },
})
