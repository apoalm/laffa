import { Button } from '@laffa/ui/components/button'
import { Phone } from 'lucide-react'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

/** Shows nothing until the admin has set a support phone. */
export function SupportButton({ phone, variant }: { phone: string | null; variant?: ComponentProps<typeof Button>['variant'] }) {
  const { t } = useTranslation()
  if (!phone) return null
  return (
    <Button asChild block variant={variant}>
      <a href={`tel:${phone}`}>
        <Phone aria-hidden />
        {t('account.suspended.call')}
      </a>
    </Button>
  )
}
