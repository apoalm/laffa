import type { CenterStatus } from '@laffa/api'
import { Badge } from '@laffa/ui/components/badge'
import { useTranslation } from 'react-i18next'

const LOOKS = { hidden: 'closed', coming_soon: 'soon', active: 'open' } as const

export function StatusBadge({ status }: { status: CenterStatus }) {
  const { t } = useTranslation()
  return <Badge variant={LOOKS[status]}>{t(`admin.places.status.${status}`)}</Badge>
}
