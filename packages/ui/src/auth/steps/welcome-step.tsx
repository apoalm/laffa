import type { Surface } from '@laffa/shared'
import { useTranslation } from 'react-i18next'

import { Button } from '../../components/button'
import { StepTitle } from '../step-form'

type WelcomeStepProps = {
  surface: Surface
  logoSrc: string
  onSignIn(): void
  onBrowseAsGuest?: () => void
}

export function WelcomeStep({ surface, logoSrc, onSignIn, onBrowseAsGuest }: WelcomeStepProps) {
  const { t } = useTranslation('shared')
  return (
    <>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <img src={logoSrc} alt="" width={176} height={176} />
        <StepTitle className="mt-6 text-h1">{t('auth.welcome.title')}</StepTitle>
        <p className="mt-1 max-w-76 text-muted-foreground">
          {t(surface === 'partners' ? 'auth.welcome.partnersBody' : 'auth.welcome.body')}
        </p>
      </div>
      <div className="flex flex-col gap-3">
        <Button type="button" block onClick={onSignIn}>
          {t('auth.welcome.signIn')}
        </Button>
        {onBrowseAsGuest && (
          <>
            <Button type="button" variant="secondary" block onClick={onBrowseAsGuest}>
              {t('auth.welcome.guest')}
            </Button>
            <p className="text-center text-hint text-muted-foreground">{t('auth.welcome.hint')}</p>
          </>
        )}
      </div>
    </>
  )
}
