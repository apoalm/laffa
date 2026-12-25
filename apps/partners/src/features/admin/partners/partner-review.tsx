import type { Partner } from '@laffa/api'
import { AppError } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Notice } from '@laffa/ui/components/notice'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PartnerDetail, PartnerFacts, partnerName, PartnerPhotos } from './partner-detail'
import { RejectSheet } from './reject-sheet'
import { isOutdated, useReview } from './use-review'

/** A registration: what the partner sent, and what the admin decides. */
export function PartnerReview({ partner, seenAt, onClose }: { partner: Partner; seenAt: number; onClose(): void }) {
  const { t } = useTranslation()
  const [isRejecting, setIsRejecting] = useState(false)
  const { role, status, rejectionReason } = partner
  const review = useReview(partner, partnerName(partner))
  const isWaiting = status === 'pending'
  const isSending = (approve: boolean) => review.isPending && (review.variables.reason === undefined) === approve
  const { error } = review

  return (
    <PartnerDetail
      partner={partner}
      onClose={onClose}
      footer={
        isWaiting && (
          <div className="grid grid-cols-2 gap-3">
            <Button loading={isSending(true)} disabled={isSending(false)} onClick={() => review.mutate({})}>
              {t('admin.partners.approve')}
            </Button>
            <Button
              variant="outline"
              disabled={isSending(true)}
              onClick={() => {
                review.reset()
                setIsRejecting(true)
              }}
              className="text-danger"
            >
              {t('admin.partners.reject')}
            </Button>
          </div>
        )
      }
    >
      {status === 'rejected' && rejectionReason && (
        <Notice tone="error" title={t('admin.partners.rejectedBecause')}>
          <bdi>{rejectionReason}</bdi>
        </Notice>
      )}
      <PartnerPhotos partner={partner} />
      <PartnerFacts partner={partner} seenAt={seenAt} />
      <RejectSheet
        role={role}
        open={isRejecting && isWaiting}
        onOpenChange={setIsRejecting}
        pending={isSending(false)}
        error={error ? t(`errors.${error instanceof AppError ? error.code : 'unknown'}`) : undefined}
        onReject={(reason) => review.mutate({ reason }, { onError: (failure) => isOutdated(failure) && setIsRejecting(false) })}
      />
    </PartnerDetail>
  )
}
