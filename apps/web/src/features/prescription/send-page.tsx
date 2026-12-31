import { myPrescriptionQuery } from '@laffa/api'
import type { SessionProfile } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { Textarea } from '@laffa/ui/components/textarea'
import { ConnectionProblem } from '@laffa/web-core/components/connection-problem'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { FileText, User } from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { BottomBar } from '../../components/bottom-bar'
import { Problem } from '../../components/problem'
import { usePhotos } from '../../lib/use-photos'
import { useCustomer } from '../account/use-customer'
import { AddressChoice } from '../address/address-choice'
import { useCheckout } from '../cart/use-checkout'
import { usePlace } from '../place/use-place'
import { ShopShell, TitleBar } from '../shell/shop-shell'
import { ChosenPharmacy, type Pharmacies, PharmacyList, usePharmacies } from './pharmacy-choice'
import { PhotosCard } from './photos-card'
import { useSend } from './use-send'

const Shell = ({ className, children }: { className?: string; children: ReactNode }) => {
  const { t } = useTranslation()
  return (
    <ShopShell header={<TitleBar hasBack title={t('rx.title')} />} hasNav={false} hasCart={false} className={className ?? 'flex flex-col gap-3'}>
      {children}
    </ShopShell>
  )
}

/** An upload needs an account. The pharmacy they chose waits for them. */
function GuestView({ pharmacies }: { pharmacies: Pharmacies }) {
  const { t } = useTranslation()
  const { chosen, isPicking } = pharmacies
  return (
    <Shell>
      {isPicking ? <PharmacyList pharmacies={pharmacies} /> : <ChosenPharmacy pharmacies={pharmacies} />}
      <div className="flex flex-1 flex-col justify-center">
        <EmptyState icon={FileText} title={t('rx.guestTitle')} description={t('rx.guestBody')} />
      </div>
      <BottomBar className="lg:mx-auto lg:w-80">
        <Button asChild block>
          <Link to="/login" search={{ redirect: chosen ? `/prescription?store=${chosen.id}` : '/prescription' }}>
            <User aria-hidden />
            {t('rx.signIn')}
          </Link>
        </Button>
      </BottomBar>
    </Shell>
  )
}

function NoteCard({ note, onChange }: { note: string; onChange(note: string): void }) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="text-title font-extrabold">
          {t('rx.note')}
        </label>
        <Badge variant="closed">{t('common.optional')}</Badge>
      </div>
      <Textarea id={id} value={note} maxLength={500} placeholder={t('rx.noteExample')} onChange={(event) => onChange(event.target.value)} />
    </Card>
  )
}

/** What an old prescription brings along. */
type Again = { photos: readonly string[]; note: string }

type SendFormProps = { customer: SessionProfile; centerId: number; pharmacies: Pharmacies; again: Again }

function SendForm({ customer, centerId, pharmacies, again }: SendFormProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const photos = usePhotos('prescription', again.photos)
  const [note, setNote] = useState(again.note)
  const checkout = useCheckout({ centerId })
  const { address, form, addresses, mustChoose } = checkout
  const { send, isPending, error } = useSend({
    // The form is not a place to come back to: it would send the same again.
    onSent: (orderId) => void navigate({ to: '/orders/$orderId', params: { orderId }, replace: true }),
    onAddressSaved: checkout.choose,
  })
  const { chosen, isPicking } = pharmacies

  function submit() {
    if (!chosen) return
    const request = { userId: customer.id, storeId: chosen.id, photos: photos.paths, note: note.trim() }
    if (address) send({ ...request, address: address.id })
    else void form.handleSubmit((values) => send({ ...request, address: values }))()
  }

  const isWaiting = photos.isUploading || addresses.isPending
  const isBlocked = !chosen || photos.paths.length === 0 || photos.hasFailed || mustChoose || !addresses.data
  return (
    <Shell className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-6">
      {/* On a phone everything is one column, or the button could not stay at its bottom. */}
      <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-3">
        {!isPicking && <ChosenPharmacy pharmacies={pharmacies} />}
        <PhotosCard {...photos} />
        {isPicking && <PharmacyList pharmacies={pharmacies} />}
      </div>
      <div className="contents lg:flex lg:flex-col lg:gap-3">
        <NoteCard note={note} onChange={setNote} />
        <AddressChoice checkout={checkout} />
        <BottomBar>
          {error && <Problem error={error} />}
          <p className="text-center text-small text-muted-foreground">{t('rx.noPayYet')}</p>
          <Button type="button" block loading={isPending || isWaiting} disabled={!isWaiting && isBlocked} onClick={submit}>
            {t('rx.send')}
          </Button>
        </BottomBar>
      </div>
    </Shell>
  )
}

/** Photos of a prescription, and the pharmacy that is to price them. */
export function SendPage({ storeId, againId }: { storeId: string | null; againId: string | null }) {
  const { customer, isUnknown } = useCustomer()
  const { center } = usePlace()
  const old = useQuery({ ...myPrescriptionQuery(useSupabase(), againId ?? ''), enabled: againId !== null && customer !== null })
  const isLoadingOld = againId !== null && customer !== null && old.data === undefined
  // Somebody who sends it again without a pharmacy wants another one.
  const pharmacies = usePharmacies(storeId, isLoadingOld ? undefined : (old.data?.storeId ?? null))
  if (isUnknown) return <ConnectionProblem />
  const failure = pharmacies.failure ?? (isLoadingOld && old.isError ? { error: old.error, isRetrying: old.isFetching, onRetry: () => void old.refetch() } : null)
  if (failure) {
    return (
      <Shell>
        <LoadFailed {...failure} />
      </Shell>
    )
  }
  if (!pharmacies.open || !center || isLoadingOld) {
    return (
      <Shell>
        <Loading />
      </Shell>
    )
  }
  if (!customer) return <GuestView pharmacies={pharmacies} />
  const again = { photos: old.data?.photos ?? [], note: old.data?.note ?? '' }
  // Nobody finds what somebody else wrote.
  return <SendForm key={customer.id} customer={customer} centerId={center.id} pharmacies={pharmacies} again={again} />
}
