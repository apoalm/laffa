import { Badge } from '@laffa/ui/components/badge'
import { FileText } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** On an item that is only ordered with a prescription. */
export function RxBadge() {
  const { t } = useTranslation()
  return (
    <Badge variant="rx">
      <FileText aria-hidden />
      {t('item.needsRx')}
    </Badge>
  )
}
