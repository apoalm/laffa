import { nameIn } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { Field } from '@laffa/ui/components/field'
import { Notice } from '@laffa/ui/components/notice'
import { Textarea } from '@laffa/ui/components/textarea'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Lock, MapPin } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { OwnText } from '../../components/own-text'
import { PhotoErrors, PhotoTiles } from '../../components/photo-row'
import { AddressChoice } from '../address/address-choice'
import { useAddressText } from '../address/address-text'
import { GroupName, StepPanel, type StepProps } from './step-parts'
import type { ServiceForm } from './use-service-form'

function PhotosField({ photos }: Pick<ServiceForm, 'photos'>) {
  const { t } = useTranslation()
  return (
    <div role="group" aria-label={t('services.photos.title')} className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <GroupName>{t('services.photos.title')}</GroupName>
        <Badge variant="closed">{t('common.optional')}</Badge>
        <span className="ms-auto text-hint text-muted-foreground">{t('services.photos.count', { count: photos.paths.length })}</span>
      </div>
      <PhotoTiles places={photos.places} name={t('services.photos.title')} add={t('upload.pick')} />
      <PhotoErrors places={photos.places} />
    </div>
  )
}

/** Where the craftsman comes. A phone shows the address that was chosen, and the others when they are asked for. */
function PlaceField({ form: { center, checkout } }: Pick<StepProps, 'form'>) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const { zoneOf, streetOf } = useAddressText()
  const [isPicking, setIsPicking] = useState(false)
  const { address } = checkout
  // The button that was pressed is gone, so the keyboard goes on at what took its place.
  const box = useRef<HTMLDivElement>(null)
  const wasPicking = useRef(isPicking)
  useEffect(() => {
    if (wasPicking.current === isPicking) return
    wasPicking.current = isPicking
    box.current?.querySelector<HTMLElement>(isPicking ? '[role=radio][aria-checked=true]' : 'button')?.focus()
  }, [isPicking])
  if (!address || isWide || isPicking) {
    const choose = (id: string) => {
      checkout.choose(id)
      setIsPicking(false)
    }
    return (
      <div ref={box}>
        <AddressChoice checkout={{ ...checkout, choose }} title={t('order.address')} isInColumns visitor="craftsman" />
      </div>
    )
  }
  return (
    <div ref={box} className="flex flex-col gap-2">
      <GroupName>{t('order.address')}</GroupName>
      <Card className="flex items-center gap-3 py-2 pe-1">
        <MapPin aria-hidden className="size-5 shrink-0 text-purple-600" />
        <div className="min-w-0 flex-1">
          <p className="text-option font-extrabold wrap-anywhere">{[nameIn(locale, center), zoneOf(address)].filter(Boolean).join(' · ')}</p>
          <OwnText lines={2} className="text-small text-muted-foreground">
            {streetOf(address)}
          </OwnText>
        </div>
        <Button
          type="button"
          variant="ghost"
          aria-label={`${t('rx.change')} ${t('order.address')}`}
          onClick={() => setIsPicking(true)}
          className="px-3 text-small text-purple-700"
        >
          {t('rx.change')}
        </Button>
      </Card>
    </div>
  )
}

/** `isRefused`: the database found a phone number or a link in the description, as it stands. */
export function ProblemStep({ form, isAsked, isMoved, isRefused }: StepProps & { isMoved: boolean; isRefused: boolean }) {
  const { t } = useTranslation()
  const isWide = useIsWide()
  const isInvalid = isAsked && form.problemOf('description') !== undefined
  return (
    <>
      <StepPanel title={t('services.problem.title')} isMoved={isMoved}>
        <Field
          label={t('services.problem.label')}
          // The title of the card says it already.
          hideLabel={isWide}
          hint={t('services.problem.hint')}
          error={isRefused ? t('services.problem.noContact') : isInvalid ? t('errors.description_invalid') : undefined}
        >
          <Textarea maxLength={1000} value={form.text.description} onChange={(event) => form.change({ description: event.target.value })} />
        </Field>
        {form.customer ? (
          <PhotosField photos={form.photos} />
        ) : (
          <Notice tone="info" icon={Lock} title={t('services.guest.title')}>
            {t('services.guest.body')}
          </Notice>
        )}
      </StepPanel>
      {form.customer && <PlaceField form={form} />}
    </>
  )
}
