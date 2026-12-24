import { LOGIN_STEPS } from '@laffa/shared'
import { PageHeader } from '@laffa/ui/components/page-header'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import logo from '../assets/logo.webp'
import { Page } from '../features/layout/page'
import { LanguageButton } from '../features/locale/language-button'
import { pageTitle } from '../lib/head'

// A value that does not belong is dropped, so an old or edited link still opens the page.
const searchSchema = z.object({
  step: z.enum(LOGIN_STEPS).optional().catch(undefined),
  redirect: z.string().optional().catch(undefined),
})

export const Route = createFileRoute('/login')({
  validateSearch: searchSchema,
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('account.guest.signIn')),
  component: LoginPage,
})

/** Holds the place of the sign-in flow. */
function LoginPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return (
    <Page>
      <PageHeader backLabel={t('common.back')} onBack={() => navigate({ to: '/' })} end={<LanguageButton />} />
      <div className="flex flex-1 flex-col items-center justify-center gap-4">
        <img src={logo} alt="" width={160} height={160} />
        <h1 className="text-h1">{t('account.guest.signIn')}</h1>
      </div>
    </Page>
  )
}
