import { zodResolver } from '@hookform/resolvers/zod'
import {
  CATEGORIES_KEY, categoriesQuery, type Category, deleteCategory, MENU_KEY, productsQuery, reorderMenu, saveCategory, setCategoryHidden,
} from '@laffa/api'
import { AppError, categorySchema } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { Field } from '@laffa/ui/components/field'
import { FieldError } from '@laffa/ui/components/field-error'
import { Input } from '@laffa/ui/components/input'
import { Switch } from '@laffa/ui/components/switch'
import { toast } from '@laffa/ui/components/toaster'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { cn } from '@laffa/ui/lib/utils'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ListOrdered, Plus } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { EditButton } from '../../dashboard/edit-button'
import { FormSheet } from '../../dashboard/form-sheet'
import { OrderButtons } from '../../dashboard/order-buttons'
import { DashboardPage } from '../../dashboard/page'
import { nextPosition } from '../../dashboard/position'
import { useChange } from '../../dashboard/use-change'
import { useReorder } from '../../dashboard/use-reorder'
import { useMyStore } from '../shell/my-store'

type Values = z.output<typeof categorySchema>

function CategorySheet({ category, position, onClose }: { category?: Category; position: number; onClose(): void }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const client = useSupabase()
  const store = useMyStore()
  const { register, handleSubmit, formState } = useForm<z.input<typeof categorySchema>, unknown, Values>({
    resolver: zodResolver(categorySchema),
    defaultValues: { name: category?.name ?? '', nameEn: category?.nameEn ?? '' },
  })
  const save = useChange(MENU_KEY, (values: Values) => saveCategory(client, { ...values, id: category?.id, storeId: store.id, position }), {
    quiet: true,
  })
  const remove = useChange(MENU_KEY, () => deleteCategory(client, category?.id ?? ''), { quiet: true })
  const submit = handleSubmit((values) => save.mutate(values, { onSuccess: onClose }))
  return (
    <FormSheet
      title={t(category ? 'merchant.categories.edit' : 'merchant.categories.new')}
      submitLabel={t(category ? 'common.save' : 'merchant.categories.add')}
      pending={save.isPending}
      error={save.error}
      isDirty={formState.isDirty}
      onSubmit={(event) => void submit(event)}
      onClose={onClose}
    >
      <Field label={t('merchant.items.name')} error={fieldError(formState.errors.name)}>
        <Input autoComplete="off" {...register('name')} />
      </Field>
      <Field label={t('merchant.items.nameEn')} optionalLabel={t('common.optional')} error={fieldError(formState.errors.nameEn)}>
        <Input autoComplete="off" {...register('nameEn')} />
      </Field>
      {category && (
        <div>
          <Button
            type="button"
            variant="outline"
            block
            loading={remove.isPending}
            onClick={() =>
              remove.mutate(undefined, {
                onSuccess() {
                  toast.success(t('merchant.categories.deleted'))
                  onClose()
                },
              })
            }
            className="text-danger"
          >
            {t('merchant.categories.delete')}
          </Button>
          {remove.error && (
            <FieldError id="delete-error">
              {t(`errors.${remove.error instanceof AppError ? remove.error.code : 'unknown'}`)}
            </FieldError>
          )}
        </div>
      )}
    </FormSheet>
  )
}

function CategoryRow({ category, index, count, items, onEdit, onMove }: {
  category: Category
  index: number
  count: number
  items: number
  onEdit(): void
  onMove(step: -1 | 1): void
}) {
  const { t } = useTranslation()
  const client = useSupabase()
  const { name, isHidden } = category
  const hide = useChange(MENU_KEY, (next: boolean) => setCategoryHidden(client, category.id, next))
  return (
    <li className="flex items-center gap-1 py-2">
      <div className={cn('min-w-0 flex-1', isHidden && 'text-muted-foreground')}>
        <p className="text-option font-extrabold wrap-anywhere">
          <bdi>{name}</bdi>
        </p>
        <p className="text-hint text-muted-foreground">
          {items > 0 ? t('merchant.orders.items', { count: items }) : t('merchant.categories.noItems')}
          {isHidden && ` · ${t('merchant.categories.hiddenNote')}`}
        </p>
      </div>
      <OrderButtons name={name} index={index} count={count} onMove={onMove} />
      <Switch
        checked={!isHidden}
        onCheckedChange={(isShown) => hide.mutate(!isShown)}
        label={t('merchant.categories.visible', { name })}
        pending={hide.isPending}
      />
      <EditButton name={name} onClick={onEdit} />
    </li>
  )
}

/** The parts of the menu, in the order in which customers see them. */
export function CategoriesPage() {
  const { t } = useTranslation()
  const client = useSupabase()
  const navigate = useNavigate()
  const store = useMyStore()
  const categories = useQuery(categoriesQuery(client, store.id))
  const { data: products = [] } = useQuery(productsQuery(client, store.id))
  const [open, setOpen] = useState<Category | 'new' | null>(null)
  const move = useReorder<string>('categories', CATEGORIES_KEY, (ids) => reorderMenu(client, 'categories', ids))
  const list = categories.data
  return (
    <DashboardPage
      title={t('merchant.categories.title')}
      onBack={() => void navigate({ to: '/merchant/items' })}
      action={
        <Button variant="secondary" onClick={() => setOpen('new')} className="max-lg:mt-auto max-lg:w-full">
          <Plus aria-hidden />
          {t('merchant.categories.add')}
        </Button>
      }
    >
      {!list ? (
        categories.isError ? (
          <LoadFailed error={categories.error} isRetrying={categories.isFetching} onRetry={() => void categories.refetch()} />
        ) : (
          <Loading />
        )
      ) : list.length === 0 ? (
        <div className="py-8 lg:max-w-3xl">
          <EmptyState icon={ListOrdered} title={t('merchant.categories.first')} description={t('merchant.categories.firstHint')} />
        </div>
      ) : (
        <div className="flex flex-col gap-3 lg:max-w-3xl">
          <Card className="py-1">
            <ul className="divide-y divide-sand-200">
              {list.map((category, index) => (
                <CategoryRow
                  key={category.id}
                  category={category}
                  index={index}
                  count={list.length}
                  items={products.filter((product) => product.categoryId === category.id).length}
                  onEdit={() => setOpen(category)}
                  onMove={(step) => move(category.id, step)}
                />
              ))}
            </ul>
          </Card>
          <p className="text-hint text-muted-foreground">{t('merchant.categories.hint')}</p>
        </div>
      )}
      {open && (
        <CategorySheet category={open === 'new' ? undefined : open} position={nextPosition(list ?? [])} onClose={() => setOpen(null)} />
      )}
    </DashboardPage>
  )
}
