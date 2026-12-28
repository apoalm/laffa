import { zodResolver } from '@hookform/resolvers/zod'
import { type Banner, BANNERS_KEY, bannersQuery, bannerStoresQuery, couponsQuery, couponState, placesQuery, reorder, saveBanner, sectionsQuery } from '@laffa/api'
import {
  BANNER_COLORS,
  bannerSchema,
  cairoDayOf,
  cairoLastDayOf,
  directionOf,
  joinList,
  type Locale,
  nameIn,
} from '@laffa/shared'
import { BannerSlide } from '@laffa/ui/components/banner-slide'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { ColorPicker } from '@laffa/ui/components/color-picker'
import { Field } from '@laffa/ui/components/field'
import { IconPicker } from '@laffa/ui/components/icon-picker'
import { Input } from '@laffa/ui/components/input'
import { Notice } from '@laffa/ui/components/notice'
import { SelectField } from '@laffa/ui/components/select-field'
import { Switch } from '@laffa/ui/components/switch'
import { Tabs } from '@laffa/ui/components/tabs'
import { toast } from '@laffa/ui/components/toaster'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ImagePlus } from 'lucide-react'
import { useId, useState } from 'react'
import { flushSync } from 'react-dom'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { UploadPhotoField } from '@laffa/web-core/components/upload-photo-field'
import { usePhotoUpload } from '@laffa/web-core/lib/use-photo-upload'
import { imageUrl } from '../../../env'
import { showFirstError } from '../../../lib/show-first-error'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { Labelled, SwitchRow } from '../../dashboard/form-parts'
import { ListItem } from '../../dashboard/list-item'
import { OrderButtons } from '../../dashboard/order-buttons'
import { nextPosition } from '../../dashboard/position'
import { Detail, DetailPart } from '../../dashboard/detail'
import { useChange } from '../../dashboard/use-change'
import { useReorder } from '../../dashboard/use-reorder'
import { DeleteBanner } from './delete-banner'

type Fields = z.input<typeof bannerSchema>
type Values = z.output<typeof bannerSchema>

const PARTS = [
  { part: 'title', label: 'titleField' },
  { part: 'subtitle', label: 'subtitle' },
  { part: 'badge', label: 'badge' },
  { part: 'button', label: 'button' },
] as const
const ENDINGS = { ar: 'Ar', en: 'En' } as const
const LANGUAGES = [
  { value: 'ar', label: 'arabic' },
  { value: 'en', label: 'english' },
] as const
/** For "every center" in the list of centers, whose numbers start at 1. */
const EVERYWHERE = 0

function valuesOf(banner: Banner | undefined, now: number): Partial<Fields> {
  if (!banner) {
    const today = cairoDayOf(new Date(now).toISOString())
    return { color: 'yellow', inside: 'icon', target: 'store', centerId: null, from: today, to: '', isActive: true }
  }
  return {
    titleAr: banner.title_ar,
    titleEn: banner.title_en,
    subtitleAr: banner.subtitle_ar ?? '',
    subtitleEn: banner.subtitle_en ?? '',
    badgeAr: banner.badge_ar ?? '',
    badgeEn: banner.badge_en ?? '',
    buttonAr: banner.button_ar ?? '',
    buttonEn: banner.button_en ?? '',
    color: banner.color,
    inside: banner.image_path ? 'image' : 'icon',
    icon: (banner.icon ?? undefined) as Fields['icon'],
    imagePath: banner.image_path ?? undefined,
    target: banner.target,
    storeId: banner.store_id ?? undefined,
    sectionId: banner.section_id ?? undefined,
    couponId: banner.coupon_id ?? undefined,
    centerId: banner.center_id,
    from: cairoDayOf(banner.starts_at),
    to: banner.ends_at ? cairoLastDayOf(banner.ends_at) : '',
    isActive: banner.is_active,
  }
}

function BannerForm({ banner, banners, onClose }: { banner?: Banner; banners: Banner[]; onClose(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const fieldError = useFieldError()
  const client = useSupabase()
  const navigate = useNavigate()
  const formId = useId()
  const move = useReorder<number>('banners', BANNERS_KEY, (ids) => reorder(client, 'banners', ids))
  const [tab, setTab] = useState<Locale>('ar')
  const [isWaiting, setIsWaiting] = useState(false)
  const { data: stores } = useQuery(bannerStoresQuery(client))
  const { data: sections = [] } = useQuery(sectionsQuery(client))
  const { data: places = [] } = useQuery(placesQuery(client))

  const { data: coupons = [] } = useQuery(couponsQuery(client))

  const [now] = useState(() => Date.now())
  const [defaultValues] = useState(() => valuesOf(banner, now))
  const { control, register, setValue, setFocus, handleSubmit, formState } = useForm<Fields, unknown, Values>({
    resolver: zodResolver(bannerSchema),
    shouldFocusError: false,
    defaultValues,
  })
  const { errors } = formState
  const values = useWatch({ control })
  const { color = 'yellow', inside = 'icon', icon, imagePath, target = 'store', storeId, sectionId, couponId, centerId, isActive = true } = values
  const set = <Name extends keyof Fields>(name: Name, value: Fields[Name]) =>
    setValue(name, value as never, { shouldValidate: formState.isSubmitted })

  const upload = usePhotoUpload({
    kinds: ['banner_image'],
    hasPaths: Boolean(defaultValues.imagePath),
    onChange(paths) {
      setIsWaiting(false)
      set('imagePath', paths?.[0])
    },
  })
  const storedUrl = imagePath && imageUrl(imagePath)

  const save = useChange(BANNERS_KEY, (next: Values) =>
    saveBanner(client, { id: banner?.id, values: next, position: banner?.position ?? nextPosition(banners) }),
  )
  const submit = handleSubmit(
    (next) =>
      save.mutate(next, {
        onSuccess(id) {
          toast.success(t('common.saved'))
          if (banner) return
          void (isWide
            ? navigate({ to: '/admin/banners/$bannerId', params: { bannerId: String(id) }, replace: true })
            : navigate({ to: '/admin/banners', replace: true }))
        },
      }),
    (invalid, event) => {
      // What is missing may be in the language that is not open.
      const wrong = (language: Locale) => PARTS.map(({ part }) => `${part}${ENDINGS[language]}` as const).find((name) => invalid[name])
      const other = tab === 'ar' ? 'en' : 'ar'
      const hidden = !wrong(tab) && wrong(other)
      if (!hidden) return showFirstError(invalid, event)
      flushSync(() => setTab(other))
      setFocus(hidden)
    },
  )

  const slide = (part: (typeof PARTS)[number]['part']) => values[`${part}${ENDINGS[tab]}`]?.trim()
  const centerOptions = places.flatMap((governorate) =>
    governorate.centers.map((center) => ({ value: center.id, label: joinList(locale, [nameIn(locale, center), nameIn(locale, governorate)]) })),
  )
  const index = banners.findIndex(({ id }) => id === banner?.id)

  const preview = (
    <div className="flex flex-col gap-2">
      <div data-testid="banner-preview" dir={directionOf(tab)} lang={tab}>
        <BannerSlide
          color={color}
          title={slide('title') || t('admin.banners.titleField')}
          subtitle={slide('subtitle')}
          badge={slide('badge')}
          button={slide('button')}
          icon={icon ?? null}
          imageUrl={inside === 'image' ? (upload.previewUrl ?? storedUrl) : undefined}
        />
      </div>
      <div aria-hidden className="flex justify-center gap-1.5">
        <span className="size-2 rounded-full bg-navy-200" />
        <span className="h-2 w-6 rounded-full bg-orange-500" />
        <span className="size-2 rounded-full bg-navy-200" />
      </div>
    </div>
  )
  const order = banner && (
    <div className="flex items-center justify-between py-1">
      <p className="text-option font-extrabold">{t('admin.banners.order')}</p>
      <OrderButtons name={nameIn(locale, { nameAr: banner.title_ar, nameEn: banner.title_en })} index={index} count={banners.length} onMove={(step) => move(banner.id, step)} />
    </div>
  )
  const saveButton = (
    <Button type="submit" form={formId} loading={save.isPending} className="flex-1">
      {t('common.save')}
    </Button>
  )
  const pair = 'grid gap-4 lg:grid-cols-2'

  return (
    <Detail
      title={t(banner ? 'admin.banners.one' : 'admin.banners.new')}
      hideTitle
      badge={<Switch checked={isActive} onCheckedChange={(next) => set('isActive', next)} label={t('admin.banners.active')} />}
      footer={
        <div className="flex gap-3">
          {saveButton}
          {isWide && banner && <DeleteBanner banner={banner} />}
        </div>
      }
      onClose={onClose}
    >
      {isWide ? (
        <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-center gap-5">
          {preview}
          <div>
            <SwitchRow
              label={t('admin.banners.active')}
              hint={t('admin.banners.activeHint')}
              checked={isActive}
              onChange={(next) => set('isActive', next)}
            />
            {order}
          </div>
        </div>
      ) : (
        // It stays in sight while the fields below it change.
        <div className="sticky top-0 z-10 -mx-5 bg-background px-5 py-2">{preview}</div>
      )}
      <DetailPart>
        <form
          id={formId}
          method="post"
          noValidate
          // A focused field must stay between the preview and the bar at the bottom of a phone.
          className="flex flex-col gap-4 [&_button]:scroll-mb-32 [&_input]:scroll-mb-32 max-lg:[&_button]:scroll-mt-60 max-lg:[&_input]:scroll-mt-60"
          onSubmit={(event) => {
            event.preventDefault()
            const isUploading = inside === 'image' && upload.status === 'running'
            setIsWaiting(isUploading)
            if (!isUploading && !save.isPending) void submit(event)
          }}
        >
          <Tabs<Locale>
            label={t('common.language')}
            value={tab}
            onChange={setTab}
            tabs={LANGUAGES.map(({ value, label }) => ({ value, label: t(`admin.banners.${label}`) }))}
          >
            <div className={`${pair} pt-4`}>
              {PARTS.map(({ part, label }) => {
                const name = `${part}${ENDINGS[tab]}` as const
                return (
                  <Field key={name} label={t(`admin.banners.${label}`)} error={fieldError(errors[name])}>
                    <Input autoComplete="off" {...register(name)} />
                  </Field>
                )
              })}
            </div>
          </Tabs>
          <div className={pair}>
            <Labelled label={t('admin.sections.color')}>
              <ColorPicker
                label={t('admin.sections.color')}
                value={color}
                colors={BANNER_COLORS.map((value) => ({ value, label: t(`admin.sections.colors.${value}`) }))}
                onChange={(next) => set('color', next)}
              />
            </Labelled>
            <Labelled label={t('admin.banners.inside')}>
              <ChoiceRow
                look="segmented"
                label={t('admin.banners.inside')}
                value={inside}
                options={[
                  { value: 'icon', label: t('admin.banners.insideIcon') },
                  { value: 'image', label: t('admin.banners.insideImage') },
                ]}
                onChange={(next) => set('inside', next)}
              />
            </Labelled>
          </div>
          {inside === 'icon' ? (
            <Labelled label={t('admin.sections.icon')} error={fieldError(errors.icon)}>
              <IconPicker
                label={t('admin.sections.icon')}
                value={icon}
                onChange={(next) => set('icon', next)}
                aria-describedby={errors.icon && 'choice-error'}
              />
            </Labelled>
          ) : (
            <UploadPhotoField
              label={t('admin.banners.image')}
              hint={t('upload.pick')}
              icon={ImagePlus}
              upload={upload}
              storedUrl={storedUrl}
              error={isWaiting ? t('errors.photo_uploading') : fieldError(errors.imagePath)}
            />
          )}
          <div className={pair}>
            <Labelled label={t('admin.banners.opens')}>
              <ChoiceRow
                look="segmented"
                label={t('admin.banners.opens')}
                value={target}
                options={[
                  { value: 'store', label: t('admin.banners.opensStore') },
                  { value: 'section', label: t('admin.banners.opensSection') },
                  { value: 'coupon', label: t('admin.banners.opensCoupon') },
                ]}
                onChange={(next) => set('target', next)}
              />
            </Labelled>
            {target === 'section' ? (
              <Field label={t('admin.banners.section')} error={fieldError(errors.sectionId)}>
                <SelectField
                  value={sectionId}
                  onChange={(next) => set('sectionId', next)}
                  options={sections
                    .filter((section) => section.isActive || section.id === sectionId)
                    .map((section) => ({ value: section.id, label: nameIn(locale, section) }))}
                  placeholder={t('application.store.sectionPick')}
                  title={t('admin.banners.section')}
                  closeLabel={t('common.close')}
                />
              </Field>
            ) : target === 'coupon' ? (
              <Field label={t('admin.banners.coupon')} hint={t('admin.banners.couponHint')} error={fieldError(errors.couponId)}>
                <SelectField
                  value={couponId}
                  onChange={(next) => {
                    set('couponId', next)
                    // Customers of another center could not use it.
                    const coupon = coupons.find(({ id }) => id === next)
                    if (coupon?.center_id) set('centerId', coupon.center_id)
                  }}
                  options={coupons
                    .filter((coupon) => couponState(coupon, now) !== 'ended' || coupon.id === couponId)
                    .map((coupon) => ({ value: coupon.id, label: coupon.code }))}
                  placeholder={t('errors.choice_required')}
                  title={t('admin.banners.coupon')}
                  closeLabel={t('common.close')}
                />
              </Field>
            ) : stores?.length === 0 ? (
              <Notice tone="info">{t('admin.banners.noStores')}</Notice>
            ) : (
              <Field label={t('admin.banners.store')} error={fieldError(errors.storeId)}>
                <SelectField
                  value={storeId}
                  onChange={(next) => {
                    set('storeId', next)
                    // Customers of another center could not order from it.
                    const store = stores?.find(({ id }) => id === next)
                    if (store) set('centerId', store.centerId)
                  }}
                  options={(stores ?? []).map((store) => ({ value: store.id, label: store.name }))}
                  placeholder={t('errors.choice_required')}
                  title={t('admin.banners.store')}
                  closeLabel={t('common.close')}
                />
              </Field>
            )}
          </div>
          <Field label={t('admin.banners.where')}>
            <SelectField
              value={centerId ?? EVERYWHERE}
              onChange={(next) => set('centerId', next === EVERYWHERE ? null : next)}
              options={[{ value: EVERYWHERE, label: t('admin.banners.everywhere') }, ...centerOptions]}
              placeholder={t('admin.banners.everywhere')}
              title={t('admin.banners.where')}
              closeLabel={t('common.close')}
            />
          </Field>
          <div className={pair}>
            <Field label={t('admin.banners.from')} error={fieldError(errors.from)}>
              <Input type="date" dir="ltr" {...register('from')} />
            </Field>
            <Field label={t('admin.banners.to')} optionalLabel={t('common.optional')} error={fieldError(errors.to)}>
              <Input type="date" dir="ltr" {...register('to')} />
            </Field>
          </div>
          {!isWide && order}
        </form>
      </DetailPart>
      {!isWide && banner && (
        <div className="flex flex-col">
          <DeleteBanner banner={banner} />
        </div>
      )}
    </Detail>
  )
}

/** The banner that is open in the list, or an empty form for "new". */
export function BannerDetail({ id }: { id: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const close = () => void navigate({ to: '/admin/banners' })
  return (
    <ListItem id={id} query={bannersQuery(useSupabase())} pick={t('admin.banners.pick')} onClose={close}>
      {(banner, banners) => <BannerForm banner={banner} banners={banners} onClose={close} />}
    </ListItem>
  )
}
