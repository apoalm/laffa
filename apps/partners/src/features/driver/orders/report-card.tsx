import type { DriverReport } from '@laffa/api'
import { Badge } from '@laffa/ui/components/badge'
import { useTranslation } from 'react-i18next'

import { Box } from '../../orders/box'

const LOOKS = { open: 'paused', resolved: 'open', rejected: 'closed' } as const

/** That a store did not repay the driver, and what Laffa said about it. */
export function ReportCard({ report }: { report: DriverReport }) {
  const { t } = useTranslation()
  return (
    <Box>
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-extrabold">{t('driver.orders.report')}</h3>
        <Badge variant={LOOKS[report.status]}>{t(report.status === 'open' ? 'driver.orders.reviewing' : `driver.orders.${report.status}`)}</Badge>
      </div>
      <p className="mt-1 text-small whitespace-pre-line text-muted-foreground wrap-anywhere">
        <bdi>{report.description}</bdi>
      </p>
      {report.answer && (
        <div className="mt-3 rounded-xl bg-teal-50 p-3 text-small">
          <h4 className="text-hint font-normal text-teal-700">{t('driver.orders.answer')}</h4>
          <p className="whitespace-pre-line wrap-anywhere">
            <bdi>{report.answer}</bdi>
          </p>
        </div>
      )}
    </Box>
  )
}
