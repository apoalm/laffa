import { zodResolver } from '@hookform/resolvers/zod'
import { MY_ORDERS_KEY } from '@laffa/api'
import { AppError } from '@laffa/shared'
import { toast } from '@laffa/ui/components/toaster'
import { usePhotoUpload } from '@laffa/web-core/lib/use-photo-upload'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type Resolver, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { type ReportAbout, type ReportKind, REPORTS, type ReportValues } from './complaint-kinds'

/** The fields as they stand, valid or not. */
type ComplaintText = { kind: ReportKind | null; description: string; photos: (string | null)[] }

/**
 * A report until it is sent, about an order or the job of a craftsman. It lives in the page of the order, so that nothing is lost when the form moves between
 * a page and a dialog, or is closed for a moment.
 */
export function useComplaint(about: ReportAbout, id: string) {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const { schema, actionsKey, send } = REPORTS[about]
  const form = useForm<ComplaintText, unknown, ReportValues>({
    resolver: zodResolver(schema) as unknown as Resolver<ComplaintText, unknown, ReportValues>,
    defaultValues: { kind: null, description: '', photos: [null, null, null] },
  })

  const placeOf = (place: 0 | 1 | 2) => ({
    kinds: ['complaint_photo' as const],
    hasPaths: false,
    onChange(paths: string[] | null) {
      form.setValue(`photos.${place}`, paths?.[0] ?? null)
      form.clearErrors('photos')
    },
  })
  const uploads = [usePhotoUpload(placeOf(0)), usePhotoUpload(placeOf(1)), usePhotoUpload(placeOf(2))]

  /** The form closes once there is nothing to report any more. */
  async function close() {
    queryClient.setQueryData(actionsKey(client, id), (actions) => actions && { ...actions, canComplain: false })
    await queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY })
  }
  const mutation = useMutation({
    async mutationFn(values: ReportValues) {
      try {
        await send(client, id, values)
      } catch (error) {
        // The answer to the first press got lost.
        if (!(error instanceof AppError && error.code === 'complaint_exists')) throw error
      }
    },
    onSuccess() {
      toast.success(t('complaint.sent'))
      form.reset()
      uploads.forEach((upload) => upload.status !== 'empty' && upload.remove())
      return close()
    },
    // The page says so when it closes the form.
    onError: (error) => (error instanceof AppError && error.code === 'complaint_closed' ? close() : undefined),
  })

  return {
    about,
    form,
    uploads,
    submit: form.handleSubmit((values) => {
      if (uploads.some(({ status }) => status === 'running')) return form.setError('photos', { message: 'photo_uploading' })
      // It says so itself. Nobody finds out later that a photo did not come along.
      if (uploads.some(({ status }) => status === 'failed')) return
      mutation.mutate(values)
    }),
    /** Somebody has put something in it. */
    isStarted: form.formState.isDirty || uploads.some(({ status }) => status !== 'empty'),
    isPending: mutation.isPending,
    error: mutation.error,
  }
}

export type ComplaintForm = ReturnType<typeof useComplaint>
