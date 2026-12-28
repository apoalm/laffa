import { signedMediaQuery } from '@laffa/api'
import { AppError, type Cart } from '@laffa/shared'
import { usePhotoUpload } from '@laffa/web-core/lib/use-photo-upload'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'

import { cartActions } from './cart-store'

/**
 * The photo of the prescription of a cart. It lives in the page and not in its card, which comes and goes with the
 * items that need it. `isNeeded` is what the database says about the cart.
 */
export function usePrescription({ prescriptionPath: path }: NonNullable<Cart>, { isNeeded, isCustomer }: { isNeeded: boolean; isCustomer: boolean }) {
  /** Somebody tried to order without it. */
  const [isMissing, setIsMissing] = useState(false)
  /** It was there, and the database has forgotten it since. */
  const [isDeleted, setIsDeleted] = useState(false)
  const box = useRef<HTMLElement>(null)
  const upload = usePhotoUpload({
    kinds: ['prescription'],
    hasPaths: path !== null,
    onChange(paths) {
      setIsMissing(false)
      setIsDeleted(false)
      cartActions.setPrescription(paths?.[0] ?? null)
    },
  })

  const stored = useQuery({
    ...signedMediaQuery(useSupabase(), path ?? ''),
    enabled: isNeeded && isCustomer && path !== null && upload.previewUrl === undefined,
  })
  const { remove } = upload
  const latestRemove = useRef(remove)
  useEffect(() => {
    latestRemove.current = remove
  })
  const forget = useCallback(() => {
    latestRemove.current()
    setIsDeleted(true)
  }, [])
  // A cart may wait for longer than its photo does. Any other error says nothing about the photo.
  const isGone = path !== null && stored.error instanceof AppError && stored.error.code === 'media_not_found'
  useEffect(() => {
    if (isGone) forget()
  }, [isGone, forget])

  // Another tab may have changed it. What the cart holds is what will be sent.
  const status = upload.status === 'done' && path === null ? 'empty' : upload.status === 'empty' && path !== null ? 'done' : upload.status
  /** Shows what is missing, and leads the keyboard there. */
  const ask = useCallback(() => {
    setIsMissing(true)
    void box.current?.scrollIntoView({ block: 'center' })
    box.current?.querySelector<HTMLElement>('input, button')?.focus({ preventScroll: true })
  }, [])

  return {
    box,
    upload: { ...upload, status },
    storedUrl: stored.data,
    isNeeded,
    isMissing,
    isDeleted,
    isUploading: isNeeded && status === 'running',
    /** True if the order may go. Otherwise the card says what it waits for. */
    check() {
      if (!isNeeded || status === 'done') return true
      ask()
      return false
    },
    ask,
    forget,
  }
}

export type Prescription = ReturnType<typeof usePrescription>
