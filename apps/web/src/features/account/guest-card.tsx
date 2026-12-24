import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { Link } from '@tanstack/react-router'
import { User } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export function GuestCard() {
  const { t } = useTranslation()
  return (
    <Card className="p-5 pt-6">
      <EmptyState
        icon={User}
        tone="navy"
        shape="circle"
        size="card"
        title={t('account.guest.title')}
        description={t('account.guest.body')}
        action={
          <Button asChild block>
            <Link to="/login" search={{ redirect: '/account' }}>
              {t('account.guest.signIn')}
            </Link>
          </Button>
        }
      />
    </Card>
  )
}
