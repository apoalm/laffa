import { Button } from '@laffa/ui/components/button'
import { Phone } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** Shows nothing until the admin has set a support phone. */
export function SupportButton({ phone }: { phone: string | null }) {
  const { t } = useTranslation()
  if (!phone) return null
  return (
    <Button asChild block>
      <a href={`tel:${phone}`}>
        <Phone aria-hidden />
        {t('account.suspended.call')}
      </a>
    </Button>
  )
}
