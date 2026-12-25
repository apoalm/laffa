import { Button } from '@laffa/ui/components/button'
import { Pencil } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** The pencil beside something that has a name. */
export function EditButton({ name, onClick, className }: { name: string; onClick(): void; className?: string }) {
  const { t } = useTranslation()
  return (
    <Button type="button" variant="ghost" size="icon-sm" aria-label={`${t('common.edit')} ${name}`} onClick={onClick} className={className}>
      <Pencil aria-hidden className="text-navy-600" />
    </Button>
  )
}
