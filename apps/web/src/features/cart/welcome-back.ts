import type { SessionProfile } from '@laffa/shared'
import { toast } from '@laffa/ui/components/toaster'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

const KEY = 'laffa-back-to-cart'

/** Somebody leaves the cart to sign in. */
export function leaveToSignIn() {
  try {
    sessionStorage.setItem(KEY, '1')
  } catch {
    // Storage can be blocked. Then nobody is greeted.
  }
}

function isBack() {
  try {
    const value = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    return value !== null
  } catch {
    return false
  }
}

/** Says once that nothing was lost. */
export function useWelcomeBack(customer: SessionProfile | null) {
  const { t } = useTranslation()
  const name = customer?.fullName
  useEffect(() => {
    if (name && isBack()) toast.success(t('cart.welcomeBack', { name }))
  }, [name, t])
}
