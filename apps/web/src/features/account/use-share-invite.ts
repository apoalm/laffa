import { toast } from '@laffa/ui/components/toaster'
import { useTranslation } from 'react-i18next'

/** Copies the invite code of a customer, or hands it to an app of their phone. */
export function useShareInvite(code: string) {
  const { t } = useTranslation()

  async function copy(text = code) {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(t('account.invite.copied'))
    } catch {
      toast.error(t('account.invite.copyFailed'))
    }
  }

  async function share() {
    const text = t('profile.shareText', { code })
    // Not every browser can, and most computers cannot.
    if (!navigator.share) return copy(`${text}\n${location.origin}`)
    // Closing the list of apps is no failure.
    await navigator.share({ text, url: location.origin }).catch(() => {})
  }

  return { copy, share }
}
