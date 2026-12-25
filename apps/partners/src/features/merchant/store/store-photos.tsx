import type { MyStore } from '@laffa/api'
import { Button } from '@laffa/ui/components/button'
import { brandColors } from '@laffa/ui/lib/brand-colors'
import { BrandIcon } from '@laffa/ui/components/brand-icon'
import { cn } from '@laffa/ui/lib/utils'
import { Camera, LoaderCircle, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { canRetry, type PhotoUpload } from '../../../components/use-photo-upload'
import { imageUrl } from '../../../env'

type PhotoButtonProps = { label: string; upload: PhotoUpload; className?: string }

/** Opens the camera or the photos. While an upload runs, its icon turns. */
function PhotoButton({ label, upload, className }: PhotoButtonProps) {
  const isRunning = upload.status === 'running'
  const Icon = isRunning ? LoaderCircle : Camera
  return (
    <label
      className={cn(
        'flex h-11 cursor-pointer items-center gap-2 rounded-full bg-card px-4 text-small font-semibold text-foreground shadow-md has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
        className,
      )}
    >
      <Icon aria-hidden className={cn('size-4', isRunning && 'animate-spin')} />
      {label}
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0]
          // Otherwise choosing the same photo again would change nothing.
          event.target.value = ''
          if (file) upload.pick(file)
        }}
      />
    </label>
  )
}

function Problem({ name, upload }: { name: string; upload: PhotoUpload }) {
  const { t } = useTranslation()
  if (upload.status !== 'failed') return null
  const text = upload.error && upload.error !== 'network' ? t(`errors.${upload.error}`) : t('upload.failed')
  return (
    <p role="alert" className="text-hint font-semibold text-danger">
      {name}:{' '}
      {canRetry(upload) ? (
        <button type="button" onClick={upload.retry} className="min-h-11 cursor-pointer underline focus-visible:outline-2 focus-visible:outline-ring">
          {text}
        </button>
      ) : (
        text
      )}
    </p>
  )
}

type StorePhotosProps = {
  store: Pick<MyStore, 'section' | 'name'>
  cover: { path: string | null; upload: PhotoUpload }
  logo: { path: string | null; upload: PhotoUpload }
  error?: ReactNode
}

/** The top of the store as customers see it. Without a cover it has the color of its section. */
export function StorePhotos({ store, cover, logo, error }: StorePhotosProps) {
  const { t } = useTranslation()
  const colors = brandColors[store.section?.color ?? 'navy']
  const coverUrl = cover.path && (cover.upload.previewUrl ?? imageUrl(cover.path))
  const logoUrl = logo.path && (logo.upload.previewUrl ?? imageUrl(logo.path))
  const remove = (name: string, upload: PhotoUpload) => (
    <Button
      type="button"
      variant="outline"
      size="icon-sm"
      aria-label={t('upload.remove', { name })}
      onClick={upload.remove}
      className="border-0 text-muted-foreground shadow-md"
    >
      <Trash2 aria-hidden />
    </Button>
  )
  return (
    <div className="flex flex-col gap-2">
      <div className={cn('relative flex aspect-16/7 items-center justify-center rounded-xl lg:aspect-16/4', colors.cover)}>
        {coverUrl ? (
          <img src={coverUrl} alt="" className="size-full rounded-xl object-cover" />
        ) : (
          <BrandIcon name={store.section?.icon ?? 'store'} strokeWidth={1.75} className="size-12" />
        )}
        <div className="absolute end-2 top-2 flex gap-2">
          {cover.path && remove(t('merchant.store.cover'), cover.upload)}
          <PhotoButton label={t('merchant.store.changeCover')} upload={cover.upload} />
        </div>
        <span
          className={cn(
            'absolute start-4 -bottom-6 flex size-16 items-center justify-center overflow-hidden rounded-full border-3 border-white text-h3',
            colors.solid,
            colors.ink,
          )}
        >
          {logoUrl ? <img src={logoUrl} alt="" className="size-full object-cover" /> : <bdi aria-hidden>{store.name.trim().charAt(0)}</bdi>}
        </span>
      </div>
      <div className="flex items-center gap-2 ps-23">
        <PhotoButton label={t('merchant.store.changeLogo')} upload={logo.upload} className="px-2 text-orange-700 shadow-none" />
        {logo.path && remove(t('merchant.store.logo'), logo.upload)}
      </div>
      <Problem name={t('merchant.store.cover')} upload={cover.upload} />
      <Problem name={t('merchant.store.logo')} upload={logo.upload} />
      {error}
    </div>
  )
}
