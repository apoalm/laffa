import { zodResolver } from '@hookform/resolvers/zod'
import {
  categoriesQuery, type Category, MENU_KEY, offersQuery, type Product, productQuery, PRODUCTS_KEY, productsQuery, reorderMenu, saveProduct,
} from '@laffa/api'
import { productSchema, type ProductValues } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { Field } from '@laffa/ui/components/field'
import { FieldError } from '@laffa/ui/components/field-error'
import { Input } from '@laffa/ui/components/input'
import { SelectField } from '@laffa/ui/components/select-field'
import { Switch } from '@laffa/ui/components/switch'
import { Textarea } from '@laffa/ui/components/textarea'
import { toast } from '@laffa/ui/components/toaster'
import { UnitInput } from '@laffa/ui/components/unit-input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ImagePlus, Plus } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { UploadPhotoField } from '@laffa/web-core/components/upload-photo-field'
import { usePhotoUpload } from '@laffa/web-core/lib/use-photo-upload'
import { imageUrl } from '../../../env'
import { showFirstError } from '../../../lib/show-first-error'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useNow } from '../../../lib/use-now'
import { Detail, DetailPart } from '../../dashboard/detail'
import { Labelled, SwitchRow } from '../../dashboard/form-parts'
import { OrderButtons } from '../../dashboard/order-buttons'
import { useChange } from '../../dashboard/use-change'
import { useReorder } from '../../dashboard/use-reorder'
import { useUnsaved } from '../../dashboard/use-unsaved'
import { discountText } from '../../offers/offer-text'
import { useMyStore } from '../shell/my-store'
import { DeleteItem } from './delete-item'
import { GroupSheet } from './group-sheet'
import { offerOn } from './item-parts'
import { contentOf, contentOfProduct, type ItemFields, newGroup, valuesOf } from './item-values'
import { AvailableSwitch, FirstCategory, type ItemFilter } from './items-page'
import { OptionGroup } from './option-group'

type ItemFormProps = { product?: Product; categories: Category[]; filter: ItemFilter; onClose(): void }

function ItemForm({ product, categories, filter, onClose }: ItemFormProps) {
  const { t } = useTranslation()
  const isWide = useIsWide()
  const fieldError = useFieldError()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const formId = useId()
  const store = useMyStore()
  const now = useNow()
  const locale = useLocale()
  const { data: products = [] } = useQuery(productsQuery(client, store.id))
  const { data: offers = [] } = useQuery(offersQuery(client, store.id))
  const [isWaiting, setIsWaiting] = useState(false)
  const [isAddingGroup, setIsAddingGroup] = useState(false)
  const canNeedPrescription = Boolean(store.section?.allowsPrescription)

  /** The version that the form started from. The database refuses to save if somebody changed it since. */
  const base = useRef(product && { product, updatedAt: product.updatedAt, content: contentOfProduct(product) })
  const firstCategory = categories.find(({ id }) => id === filter.category) ?? categories[0]
  const { control, register, setValue, getValues, reset, handleSubmit, formState } = useForm<ItemFields, unknown, ProductValues>({
    resolver: zodResolver(productSchema),
    shouldFocusError: false,
    defaultValues: valuesOf(product, firstCategory?.id ?? ''),
  })
  const { errors, isDirty, isSubmitted } = formState
  const { unit = 'piece', categoryId, imagePath, isAvailable = true, requiresPrescription = false } = useWatch({ control })
  const groups = useFieldArray({ control, name: 'groups', keyName: 'key' })
  const set = <Name extends keyof ItemFields>(name: Name, value: ItemFields[Name]) =>
    setValue(name, value as never, { shouldDirty: true, shouldValidate: isSubmitted })

  const upload = usePhotoUpload({
    kinds: ['product_image'],
    hasPaths: Boolean(product?.imagePath),
    onChange(paths) {
      setIsWaiting(false)
      set('imagePath', paths?.[0] ?? null)
    },
  })
  const isUploading = upload.status === 'running'
  const unsaved = useUnsaved(isDirty || isUploading)

  const startFrom = useCallback(
    (next: Product) => {
      base.current = { product: next, updatedAt: next.updatedAt, content: contentOfProduct(next) }
      reset(valuesOf(next, ''))
    },
    [reset],
  )
  // The item was read again. What is typed stays, and saving finds out whether it still fits.
  useEffect(() => {
    if (product && !isDirty && base.current && base.current.product !== product) startFrom(product)
  }, [product, isDirty, startFrom])

  const save = useChange(MENU_KEY, async (typed: ProductValues) => {
    const values = { ...typed, requiresPrescription: canNeedPrescription && typed.requiresPrescription }
    if (!base.current) return saveProduct(client, { values })
    // Moving an item, or marking it as sold out, makes a new version too. Neither is a conflict with this form.
    const { id } = base.current.product
    const now = await queryClient.fetchQuery({ ...productQuery(client, id), staleTime: 0 })
    const updatedAt = contentOfProduct(now) === base.current.content ? now.updatedAt : base.current.updatedAt
    await saveProduct(client, { old: { id, updatedAt }, values: { ...values, isAvailable: now.isAvailable } })
    base.current = { ...base.current, updatedAt, content: contentOf(values) }
    return id
  })
  const submit = handleSubmit(
    (values) =>
      save.mutate(values, {
        onSuccess(id) {
          toast.success(t('common.saved'))
          if (product) {
            const fresh = queryClient.getQueryData(productQuery(client, id).queryKey)
            // If the item could not be read again, the form keeps what was saved.
            if (fresh && contentOfProduct(fresh) === base.current?.content) startFrom(fresh)
            else reset(getValues())
            return
          }
          unsaved.release()
          void (isWide
            ? navigate({ to: '/merchant/items/$productId', params: { productId: id }, search: filter, replace: true })
            : navigate({ to: '/merchant/items', search: filter, replace: true }))
        },
      }),
    showFirstError,
  )

  const siblings = products.filter((one) => one.categoryId === product?.categoryId)
  const move = useReorder<string>('products', PRODUCTS_KEY, (ids) =>
    reorderMenu(client, 'products', ids.filter((id) => siblings.some((one) => one.id === id))),
  )
  const tooMany = fieldError(errors.groups?.root)
  const best = product && offerOn(product, offers, now)
  const pair = 'grid gap-4 lg:grid-cols-2'
  const available = product ? (
    <AvailableSwitch product={product} />
  ) : (
    <Switch checked={isAvailable} onCheckedChange={(next) => set('isAvailable', next)} label={t('merchant.items.available')} />
  )

  return (
    <Detail
      title={product ? <bdi>{product.name}</bdi> : t('merchant.items.new')}
      badge={!isWide && available}
      action={
        <div className="flex items-center gap-3">
          <span aria-hidden className="font-extrabold">
            {t('merchant.items.available')}
          </span>
          {available}
        </div>
      }
      footer={
        <div className="flex gap-3">
          <Button type="submit" form={formId} loading={save.isPending} className="flex-1">
            {t('common.save')}
          </Button>
          {product && (
            <DeleteItem
              product={product}
              onDeleted={() => {
                unsaved.release()
                return navigate({ to: '/merchant/items', search: filter, replace: true })
              }}
            />
          )}
        </div>
      }
      onClose={onClose}
    >
      <form
        id={formId}
        method="post"
        noValidate
        className="flex flex-col gap-3 lg:gap-4 [&_button]:scroll-mb-32 [&_input]:scroll-mb-32"
        onSubmit={(event) => {
          event.preventDefault()
          setIsWaiting(isUploading)
          if (!isUploading && !save.isPending) void submit(event)
        }}
      >
        <fieldset disabled={save.isPending} className="contents">
          <DetailPart>
            <div className="flex flex-col gap-4">
              <UploadPhotoField
                label={t('merchant.items.photo')}
                hint={t('upload.pick')}
                icon={ImagePlus}
                upload={upload}
                storedUrl={imagePath ? imageUrl(imagePath) : undefined}
                error={isWaiting ? t('errors.photo_uploading') : undefined}
              />
              <div className={pair}>
                <Field label={t('merchant.items.name')} error={fieldError(errors.name)}>
                  <Input autoComplete="off" {...register('name')} />
                </Field>
                <Field label={t('merchant.items.nameEn')} optionalLabel={t('common.optional')} error={fieldError(errors.nameEn)}>
                  <Input autoComplete="off" {...register('nameEn')} />
                </Field>
              </div>
              <Field label={t('merchant.items.description')} optionalLabel={t('common.optional')} error={fieldError(errors.description)}>
                <Textarea {...register('description')} />
              </Field>
            </div>
          </DetailPart>
          <DetailPart>
            <div className="flex flex-col gap-4">
              <div className="grid gap-4 lg:grid-cols-3">
                <Field label={t('merchant.items.category')} error={fieldError(errors.categoryId)}>
                  <SelectField
                    value={categoryId}
                    onChange={(next) => set('categoryId', next)}
                    options={categories.map((category) => ({ value: category.id, label: category.name }))}
                    placeholder={t('merchant.items.categoryPick')}
                    title={t('merchant.items.category')}
                    closeLabel={t('common.close')}
                  />
                </Field>
                <Labelled label={t('merchant.items.soldBy')}>
                  <ChoiceRow
                    look="segmented"
                    label={t('merchant.items.soldBy')}
                    value={unit}
                    options={[
                      { value: 'piece', label: t('merchant.items.piece') },
                      { value: 'kg', label: t('merchant.items.kg') },
                    ]}
                    onChange={(next) => set('unit', next)}
                  />
                </Labelled>
                <Field label={t('merchant.items.price')} error={fieldError(errors.price)}>
                  <UnitInput unit={t(unit === 'kg' ? 'merchant.items.priceUnitKg' : 'common.currency')} {...register('price')} />
                </Field>
              </div>
              {best && (
                <div>
                  <Badge variant="new">{t('merchant.offers.off', { value: discountText(locale, best.offer) })}</Badge>
                </div>
              )}
              {canNeedPrescription && (
                <SwitchRow
                  label={t('merchant.items.prescription')}
                  hint={t('merchant.items.prescriptionHint')}
                  checked={requiresPrescription}
                  onChange={(next) => set('requiresPrescription', next)}
                />
              )}
              {product && (
                <div className="flex items-center justify-between">
                  <p className="text-option font-extrabold">{t('merchant.items.order')}</p>
                  <OrderButtons
                    name={product.name}
                    index={siblings.findIndex(({ id }) => id === product.id)}
                    count={siblings.length}
                    onMove={(step) => move(product.id, step)}
                  />
                </div>
              )}
            </div>
          </DetailPart>
          <section aria-label={t('merchant.items.options')} className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-extrabold">{t('merchant.items.options')}</h3>
              <Button type="button" variant="ghost" onClick={() => setIsAddingGroup(true)} className="min-h-11 px-0 text-small text-orange-700">
                <Plus aria-hidden className="size-4" />
                {t('merchant.items.addGroup')}
              </Button>
            </div>
            {groups.fields.map((group, index) => (
              <OptionGroup
                key={group.key}
                index={index}
                control={control as never}
                register={register}
                onChange={(next) => groups.update(index, next)}
                onDelete={() => groups.remove(index)}
              />
            ))}
            {unit === 'kg' && groups.fields.length > 0 && (
              <p className="text-hint text-muted-foreground">{t('merchant.items.optionKgHint')}</p>
            )}
            {tooMany && <FieldError id="groups-error">{tooMany}</FieldError>}
          </section>
        </fieldset>
      </form>
      {isAddingGroup && (
        <GroupSheet
          group={newGroup()}
          onDone={(group) => {
            groups.append(group, { shouldFocus: false })
            setIsAddingGroup(false)
          }}
          onClose={() => setIsAddingGroup(false)}
        />
      )}
      {unsaved.sheet}
    </Detail>
  )
}

/** The item that is open in the list, or an empty form for "new". */
export function ItemDetail({ id, filter }: { id: string; filter: ItemFilter }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const client = useSupabase()
  const store = useMyStore()
  const isNew = id === 'new'
  const categories = useQuery(categoriesQuery(client, store.id))
  const product = useQuery({ ...productQuery(client, id), enabled: !isNew })
  const close = () => void navigate({ to: '/merchant/items', search: filter })
  if (isNew && categories.data?.length === 0) {
    return (
      <Detail title={t('merchant.items.new')} onClose={close}>
        <FirstCategory />
      </Detail>
    )
  }
  if (categories.data && (isNew || product.data)) {
    return <ItemForm product={isNew ? undefined : product.data} categories={categories.data} filter={filter} onClose={close} />
  }
  const failed = [categories, product].find((query) => query.isError)
  return (
    <Detail onClose={close}>
      {failed ? (
        <LoadFailed error={failed.error} isRetrying={failed.isFetching} onRetry={() => void failed.refetch()} />
      ) : (
        <Loading />
      )}
    </Detail>
  )
}
