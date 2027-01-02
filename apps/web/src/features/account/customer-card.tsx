import { formatPhone, type SessionProfile } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { Copy, Gift, Share2, User } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsRow } from '@laffa/web-core/components/settings-row'
import { useShareInvite } from './use-share-invite'

export function CustomerCard({ profile }: { profile: SessionProfile }) {
  const { t } = useTranslation()
  const { copy, share } = useShareInvite(profile.inviteCode)
  return (
    <>
      <Card className="flex items-center gap-4 p-5">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-navy-50 text-navy-600">
          <User aria-hidden className="size-7" />
        </span>
        <div className="min-w-0">
          <h2 className="text-h3 wrap-anywhere">
            <bdi>{profile.fullName}</bdi>
          </h2>
          {profile.phone && (
            <p className="text-option text-muted-foreground">
              <span className="sr-only">{t('account.phone')}: </span>
              <bdi dir="ltr">{formatPhone(profile.phone)}</bdi>
            </p>
          )}
        </div>
      </Card>
      <Card className="p-0">
        <SettingsRow icon={Gift} label={t('account.invite.label')}>
          <bdi dir="ltr" className="font-extrabold">
            {profile.inviteCode}
          </bdi>
          <Button variant="secondary" size="icon-sm" aria-label={t('account.invite.copy')} onClick={() => void copy()}>
            <Copy aria-hidden />
          </Button>
          <Button variant="secondary" size="icon-sm" aria-label={t('profile.share')} onClick={() => void share()}>
            <Share2 aria-hidden />
          </Button>
        </SettingsRow>
      </Card>
    </>
  )
}
