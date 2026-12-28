import { useTranslation } from 'react-i18next'

import { PrivatePhoto } from '../../components/photo'
import { Box } from './box'

type PrescriptionBoxProps = {
  path: string
  /** What whoever reads it has to do with it. */
  hint?: string
}

/** The photo of the prescription of an order, for the pharmacy and for admins. */
export function PrescriptionBox({ path, hint }: PrescriptionBoxProps) {
  const { t } = useTranslation()
  return (
    <Box>
      <h3 className="text-option font-extrabold">{t('merchant.rx.photo')}</h3>
      {hint && <p className="text-hint text-muted-foreground">{hint}</p>}
      <div className="pt-3">
        <PrivatePhoto path={path} label={t('merchant.rx.photo')} caption={t('merchant.rx.zoom')} className="h-62 object-contain" />
      </div>
    </Box>
  )
}
