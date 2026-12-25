import { type Banner, BANNERS_KEY, deleteBanner } from '@laffa/api'
import { AppError } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { toast } from '@laffa/ui/components/toaster'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

/** The only thing in the dashboard that is really deleted. */
export function DeleteBanner({ banner }: { banner: Banner }) {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [isAsking, setIsAsking] = useState(false)
  const remove = useMutation({
    mutationFn: () => deleteBanner(client, banner.id),
    async onSuccess() {
      toast.success(t('admin.banners.deleted'))
      await navigate({ to: '/admin/banners', replace: true })
      void queryClient.invalidateQueries({ queryKey: BANNERS_KEY })
    },
  })
  const { error } = remove
  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          remove.reset()
          setIsAsking(true)
        }}
        className="text-danger"
      >
        {t('admin.banners.delete')}
      </Button>
      <ConfirmSheet
        open={isAsking}
        onOpenChange={setIsAsking}
        title={t('admin.banners.deleteTitle')}
        hint={t('admin.banners.deleteBody')}
        confirmLabel={t('admin.banners.delete')}
        cancelLabel={t('common.back')}
        danger
        pending={remove.isPending}
        error={error ? t(`errors.${error instanceof AppError ? error.code : 'unknown'}`) : undefined}
        onConfirm={() => remove.mutate()}
      />
    </>
  )
}
