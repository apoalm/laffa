import { formatPhone, type SessionProfile } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { toast } from '@laffa/ui/components/toaster'
import { Copy, Gift, Share2, User } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsRow } from './settings-row'

export function CustomerCard({ profile }: { profile: SessionProfile }) {
  const { t } = useTranslation()

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(t('account.invite.copied'))
    } catch {
      toast.error(t('account.invite.copyFailed'))
    }
  }

  async function share() {
    const text = t('profile.shareText', { code: profile.inviteCode })
    // Not every browser can, and most computers cannot.
    if (!navigator.share) return copy(`${text}\n${location.origin}`)
    // Closing the list of apps is no failure.
    await navigator.share({ text, url: location.origin }).catch(() => {})
  }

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
          <Button variant="secondary" size="icon-sm" aria-label={t('account.invite.copy')} onClick={() => void copy(profile.inviteCode)}>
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
