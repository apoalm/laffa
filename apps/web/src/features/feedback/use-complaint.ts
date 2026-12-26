import { zodResolver } from '@hookform/resolvers/zod'
import { MY_ORDERS_KEY, openComplaint, orderActionsQuery } from '@laffa/api'
import { AppError, type ComplaintValues, complaintSchema } from '@laffa/shared'
import { toast } from '@laffa/ui/components/toaster'
import { usePhotoUpload } from '@laffa/web-core/lib/use-photo-upload'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type Resolver, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

/** The fields as they stand, valid or not. */
type ComplaintText = { kind: ComplaintValues['kind'] | null; description: string; photos: (string | null)[] }

/**
 * A report until it is sent. It lives in the page of the order, so that nothing is lost when the form moves between
 * a page and a dialog, or is closed for a moment.
 */
export function useComplaint(orderId: string) {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const form = useForm<ComplaintText, unknown, ComplaintValues>({
    resolver: zodResolver(complaintSchema) as unknown as Resolver<ComplaintText, unknown, ComplaintValues>,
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
    queryClient.setQueryData(orderActionsQuery(client, orderId).queryKey, (actions) => actions && { ...actions, canComplain: false })
    await queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY })
  }
  const mutation = useMutation({
    async mutationFn(values: ComplaintValues) {
      try {
        await openComplaint(client, { orderId, ...values })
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
