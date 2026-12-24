import { Button } from '@laffa/ui/components/button'
import { LanguageButton } from '@laffa/web-core/components/language-button'
import { Page } from '@laffa/web-core/components/page'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

export const Route = createFileRoute('/')({ component: HomePage })

/** Holds the place of the real home page. */
function HomePage() {
  const { t } = useTranslation()
  return (
    <Page>
      <header className="flex items-center justify-between">
        <h1 lang="ar" className="text-wordmark">
          {t('common.wordmark')}
        </h1>
        <LanguageButton />
      </header>
      <Button asChild variant="secondary" block>
        <Link to="/account">{t('account.title')}</Link>
      </Button>
    </Page>
  )
}
