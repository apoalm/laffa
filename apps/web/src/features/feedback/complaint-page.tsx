import { Button } from '@laffa/ui/components/button'
import { Sheet } from '@laffa/ui/components/sheet'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { BottomBar } from '../../components/bottom-bar'
import { ShopShell, TitleBar } from '../shell/shop-shell'
import { ComplaintFields } from './complaint-form'
import { REPORTS } from './complaint-kinds'
import type { ComplaintForm } from './use-complaint'

type Props = { complaint: ComplaintForm; onClose(): void }

function SendButton({ complaint }: { complaint: ComplaintForm }) {
  const { t } = useTranslation()
  return (
    <Button type="submit" block loading={complaint.isPending}>
      {t('complaint.send')}
    </Button>
  )
}

/** On a phone. */
export function ComplaintPage({ complaint, onClose, subtitle }: Props & { /** What it is about. */ subtitle: ReactNode }) {
  const { t } = useTranslation()
  return (
    <ShopShell
      header={
        <TitleBar
          hasBack
          onBack={onClose}
          title={t(REPORTS[complaint.about].ask)}
          subtitle={subtitle}
        />
      }
      hasNav={false}
      hasCart={false}
      className="flex flex-col"
    >
      <form noValidate onSubmit={complaint.submit} className="flex flex-1 flex-col gap-4">
        <div className="rounded-2xl bg-card p-4 shadow-sm">
          <ComplaintFields complaint={complaint} />
        </div>
        <BottomBar>
          <SendButton complaint={complaint} />
        </BottomBar>
      </form>
    </ShopShell>
  )
}

/** Over the order, on a wide screen. */
export function ComplaintDialog({ complaint, onClose }: Props) {
  const { t } = useTranslation()
  return (
    <Sheet open isRoomy onOpenChange={(open) => !open && !complaint.isPending && onClose()} title={t(REPORTS[complaint.about].ask)} closeLabel={t('common.close')}>
      <form noValidate onSubmit={complaint.submit} className="flex flex-col gap-4">
        <ComplaintFields complaint={complaint} />
        <SendButton complaint={complaint} />
      </form>
    </Sheet>
  )
}
