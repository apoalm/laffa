import { Button } from '@laffa/ui/components/button'
import { useTranslation } from 'react-i18next'

/** The button of a form that is a page of its own: always in sight on a phone, and at the end of the form on a wide screen. */
export function SaveBar({ pending }: { pending: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="sticky bottom-0 z-10 -mx-5 mt-auto -mb-6 border-t bg-card px-5 py-3 lg:static lg:m-0 lg:border-0 lg:bg-transparent lg:p-0">
      <Button type="submit" block loading={pending}>
        {t('common.save')}
      </Button>
    </div>
  )
}

/** The fields scroll between the header and that button. */
export const SAVE_FORM = 'flex flex-1 flex-col gap-3 lg:flex-none lg:gap-4 [&_button]:scroll-mb-32 [&_input]:scroll-mb-32'
