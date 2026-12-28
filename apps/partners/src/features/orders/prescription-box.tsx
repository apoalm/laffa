import { signedMediaQuery } from '@laffa/api'
import { Skeleton } from '@laffa/ui/components/skeleton'
import { ZoomPhoto } from '@laffa/ui/components/zoom-photo'
import { cn } from '@laffa/ui/lib/utils'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PrivatePhoto } from '../../components/photo'
import { Box } from './box'

type GalleryProps = { paths: readonly string[] }

function Thumb({ path, label, isShown, onShow }: { path: string; label: string; isShown: boolean; onShow(): void }) {
  const { data: src } = useQuery(signedMediaQuery(useSupabase(), path))
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isShown}
      onClick={onShow}
      className="size-14 cursor-pointer overflow-hidden rounded-lg border-2 border-transparent bg-navy-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:border-navy-800"
    >
      {src && <img src={src} alt="" className="size-full object-cover" />}
    </button>
  )
}

/** One photo that is large enough to read, and the others under it. */
export function PrescriptionPhotos({ paths }: GalleryProps) {
  const { t } = useTranslation()
  const [index, setIndex] = useState(0)
  const path = paths[index] ?? paths[0]
  if (path === undefined) return null
  const photo = t('merchant.rx.photo')
  const nameOf = (place: number) => (paths.length > 1 ? `${photo} ${place + 1}` : photo)
  return (
    <div className="flex flex-col gap-2">
      <PrivatePhoto key={path} path={path} label={nameOf(index)} caption={t('merchant.rx.zoom')} className="h-62 object-contain" />
      {paths.length > 1 && (
        <div className="flex gap-2">
          {paths.map((one, place) => (
            <Thumb key={one} path={one} label={nameOf(place)} isShown={place === index} onShow={() => setIndex(place)} />
          ))}
        </div>
      )}
    </div>
  )
}

function SmallPhoto({ path, label }: { path: string; label: string }) {
  const { t } = useTranslation()
  const link = useQuery(signedMediaQuery(useSupabase(), path))
  if (!link.data) return <Skeleton className="size-11 rounded-lg" />
  return (
    <div className="size-11 shrink-0">
      <ZoomPhoto label={label} src={link.data} openLabel={t('upload.open', { name: label })} closeLabel={t('common.close')} onError={() => link.isStale && void link.refetch()} className="h-11" />
    </div>
  )
}

/** All of them in a corner, to look something up while writing. */
export function SmallPrescription({ paths }: GalleryProps) {
  const { t } = useTranslation()
  return (
    <div className="flex gap-1.5">
      {paths.map((path, place) => (
        <SmallPhoto key={path} path={path} label={paths.length > 1 ? `${t('merchant.rx.photo')} ${place + 1}` : t('merchant.rx.photo')} />
      ))}
    </div>
  )
}

type PrescriptionBoxProps = GalleryProps & {
  /** What whoever reads it has to do with it. */
  hint?: string
}

/** The prescription of an order, for the pharmacy and for admins. */
export function PrescriptionBox({ paths, hint }: PrescriptionBoxProps) {
  const { t } = useTranslation()
  return (
    <Box>
      <h3 className="text-option font-extrabold">{t('merchant.rx.photo')}</h3>
      {hint && <p className="text-hint text-muted-foreground">{hint}</p>}
      <div className="pt-3">
        <PrescriptionPhotos paths={paths} />
      </div>
    </Box>
  )
}

/** The prescription after the quote: a row that opens on a phone, and all of it where there is room. */
export function PrescriptionRow({ paths }: GalleryProps) {
  const { t } = useTranslation()
  const id = useId()
  const isWide = useIsWide()
  const [isOpen, setIsOpen] = useState(false)
  const [first = ''] = paths
  const { data: src } = useQuery({ ...signedMediaQuery(useSupabase(), first), enabled: first !== '' })
  if (first === '') return null
  return (
    <Box>
      <h3 className="text-option font-extrabold">
        {isWide ? (
          t('merchant.rx.photo')
        ) : (
          <button
            type="button"
            aria-expanded={isOpen}
            aria-controls={id}
            onClick={() => setIsOpen(!isOpen)}
            className="flex w-full cursor-pointer items-center gap-3 rounded-lg text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span className="size-14 shrink-0 overflow-hidden rounded-lg bg-navy-50">{src && <img src={src} alt="" className="size-full object-cover" />}</span>
            <span className="min-w-0 flex-1">
              <span className="block">{t('merchant.rx.photo')}</span>{' '}
              <span className="block text-hint font-normal text-muted-foreground">{t('merchant.rx.photos', { count: paths.length })}</span>
            </span>
            <ChevronRight aria-hidden className={cn('size-5 shrink-0', isOpen ? 'rotate-90' : 'rtl:-scale-x-100')} />
          </button>
        )}
      </h3>
      {/* It is there at every width, so the photo they are at stays when the screen is turned. */}
      <div id={id} hidden={!isWide && !isOpen} className="pt-3">
        <PrescriptionPhotos paths={paths} />
      </div>
    </Box>
  )
}
