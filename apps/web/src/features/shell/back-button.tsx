import { Button } from '@laffa/ui/components/button'
import { cn } from '@laffa/ui/lib/utils'
import { useCanGoBack, useRouter } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** Back to the page before, or home for somebody who came with a link. */
export function BackButton({ className }: { className?: string }) {
  const { t } = useTranslation()
  const router = useRouter()
  const canGoBack = useCanGoBack()
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={t('common.back')}
      onClick={() => (canGoBack ? router.history.back() : void router.navigate({ to: '/' }))}
      className={cn('-ms-2', className)}
    >
      <ArrowLeft aria-hidden className="rtl:-scale-x-100" />
    </Button>
  )
}
