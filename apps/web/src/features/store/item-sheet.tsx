import { type ProductGroup, productOptionsQuery, type StorePage, type StoreProduct } from '@laffa/api'
import { formatPrice, kilosText, lineCents } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { BrandIcon } from '@laffa/ui/components/brand-icon'
import { Button } from '@laffa/ui/components/button'
import { CheckboxList } from '@laffa/ui/components/checkbox-list'
import { Notice } from '@laffa/ui/components/notice'
import { RadioGroup, RadioGroupItem } from '@laffa/ui/components/radio-group'
import { Sheet } from '@laffa/ui/components/sheet'
import { Stepper } from '@laffa/ui/components/stepper'
import { brandColors } from '@laffa/ui/lib/brand-colors'
import { cn } from '@laffa/ui/lib/utils'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { usePublicClient } from '@laffa/web-core/lib/public-client'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { FileText } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { OwnText } from '../../components/own-text'
import { imageUrl } from '../../env'
import { ownName } from '../../lib/names'
import { ClosedLine } from '../browse/store-look'
import { toLine, useAddToCart } from '../cart/use-add-to-cart'
import { OtherTown } from '../place/other-town'
import { stepOf, useAmountText } from './item-card'
import { ItemPrice } from './item-price'
import { useOrdering } from './store-status'

type Chosen = Record<string, string[]>

/** Groups with too few choices. */
const missingIn = (groups: readonly ProductGroup[], chosen: Chosen) =>
  groups.filter((group) => (chosen[group.id]?.length ?? 0) < group.minSelect).map(({ id }) => id)

type GroupProps = { group: ProductGroup; value: string[]; hasError: boolean; onChange(value: string[]): void }

function OptionGroup({ group, value, hasError, onChange }: GroupProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const title = ownName(locale, group)
  const isRequired = group.minSelect > 0
  const badge = isRequired ? t('common.required') : undefined
  const error = hasError ? t('item.missing', { group: title }) : undefined
  const extra = (cents: number) => (cents > 0 ? `+${formatPrice(cents, locale)}` : undefined)

  if (isRequired && group.maxSelect === 1) {
    return (
      <RadioGroup title={title} hint={t('item.chooseOne')} badge={badge} error={error} value={value[0] ?? ''} onValueChange={(next) => onChange([next])}>
        {group.options.map((option) => (
          <RadioGroupItem
            key={option.id}
            value={option.id}
            className="has-data-[state=checked]:font-extrabold"
            disabled={!option.isAvailable}
            extra={extra(option.priceCents)}
          >
            {ownName(locale, option)}
          </RadioGroupItem>
        ))}
      </RadioGroup>
    )
  }
  return (
    <CheckboxList
      title={title}
      hint={
        isRequired
          ? t('item.chooseSome', { min: group.minSelect, max: group.maxSelect })
          : t('item.optional', { count: group.maxSelect })
      }
      badge={badge}
      error={error}
      value={value}
      onChange={onChange}
      max={group.maxSelect}
      limitHint={t('item.limit', { count: group.maxSelect })}
      options={group.options.map((option) => ({
        value: option.id,
        label: ownName(locale, option),
        extra: extra(option.priceCents),
        disabled: !option.isAvailable,
      }))}
    />
  )
}

type ItemSheetProps = { store: StorePage; product: StoreProduct; onClose(): void }

/** An item with its photo and its choices. The price follows them. */
export function ItemSheet({ store, product, onClose }: ItemSheetProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const amountText = useAmountText()
  const add = useAddToCart()
  const { now, status, canOrder, isElsewhere } = useOrdering(store)
  const { step, max } = stepOf(product.unit)
  const [amount, setAmount] = useState(step)
  const [chosen, setChosen] = useState<Chosen>({})
  const [isChecked, setIsChecked] = useState(false)
  const list = useRef<HTMLDivElement>(null)

  const loaded = useQuery({ ...productOptionsQuery(usePublicClient(), product.id), enabled: product.hasOptions })
  const groups = product.hasOptions ? loaded.data : []
  // A choice that ran out while the item was open falls away, and gives its place back.
  const valid: Chosen = Object.fromEntries(
    (groups ?? []).map((group) => [group.id, group.options.filter(({ id, isAvailable }) => isAvailable && chosen[group.id]?.includes(id)).map(({ id }) => id)]),
  )
  const options = (groups ?? []).flatMap((group) => group.options.filter(({ id }) => valid[group.id]?.includes(id)))
  const missing = missingIn(groups ?? [], valid)
  const name = ownName(locale, product)
  const line = toLine(product, store.offers, now, { options, amount })
  const isWeight = product.unit === 'kg'
  const canAdd = canOrder && product.isAvailable && !product.requiresPrescription && Boolean(groups)

  function onAdd() {
    setIsChecked(true)
    if (missing.length > 0) {
      // The first group that needs an answer. Its first choice takes the focus.
      const index = groups?.findIndex(({ id }) => id === missing[0]) ?? 0
      const group = list.current?.children[index]
      group?.scrollIntoView({ block: 'center' })
      group?.querySelector<HTMLElement>('button:not(:disabled)')?.focus()
      return
    }
    if (add({ id: store.id, name: store.name, nameEn: store.nameEn, centerId: store.center.id }, line) !== 'full') onClose()
  }

  const stepper = (
    <Stepper
      value={amount}
      onChange={setAmount}
      text={amountText(product.unit, amount)}
      step={step}
      max={max}
      lessLabel={t('item.less', { name })}
      moreLabel={t('item.more', { name })}
      className={cn(isWeight && 'w-full justify-between bg-card')}
    />
  )

  return (
    <Sheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={name}
      closeLabel={t('common.close')}
      picture={
        <span className={cn('flex aspect-2/1 w-full items-center justify-center overflow-hidden', brandColors[store.section.color].cover)}>
          {product.imagePath ? (
            <img src={imageUrl(product.imagePath)} alt="" className="size-full object-cover" />
          ) : (
            <BrandIcon name={store.section.icon} strokeWidth={1.75} className="size-14 opacity-60" />
          )}
        </span>
      }
      footer={
        <div className="flex items-center gap-3">
          {!isWeight && stepper}
          <Button type="button" className="flex-1 px-3" disabled={!canAdd} onClick={onAdd}>
            {t('item.addPrice', { price: formatPrice(lineCents(line), locale) })}
          </Button>
        </div>
      }
    >
      {product.description && (
        <OwnText lines="all" className="-mt-2 text-small text-muted-foreground">
          {product.description}
        </OwnText>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <ItemPrice product={product} offers={store.offers} now={now} dim={!product.isAvailable} />
        {!product.isAvailable && <Badge variant="soldout">{t('item.soldOut')}</Badge>}
        {product.requiresPrescription && (
          <Badge variant="rx">
            <FileText aria-hidden />
            {t('item.needsRx')}
          </Badge>
        )}
      </div>
      {/* The page behind says it too, but a link can open the item at once. */}
      <ClosedLine status={status} now={now} />
      {isElsewhere && <OtherTown centerId={store.center.id} />}
      {product.requiresPrescription && (
        <Notice tone="info" title={t('store.rxTitle')}>
          {t('store.rxBody')}
        </Notice>
      )}
      {isWeight && (
        <div className="flex flex-col gap-3 rounded-xl bg-background p-4">
          <div>
            <h3 className="text-body font-extrabold">{t('item.quantity')}</h3>
            <p className="text-hint text-muted-foreground">{t('item.quantityHint')}</p>
          </div>
          {stepper}
          <p className="flex justify-between text-small text-muted-foreground">
            <span>{`${formatPrice(line.unitCents, locale)} ${t('item.perKilo')} × ${kilosText(amount)}`}</span>
            <span className="font-extrabold text-foreground">{formatPrice(lineCents(line), locale)}</span>
          </p>
        </div>
      )}
      {product.hasOptions && loaded.isPending && <Loading rows={2} />}
      {loaded.isError && !loaded.data && (
        <LoadFailed error={loaded.error} isRetrying={loaded.isFetching} onRetry={() => void loaded.refetch()} />
      )}
      {groups === null && <Notice tone="error">{t('errors.item_changed')}</Notice>}
      {groups && groups.length > 0 && (
        <div ref={list} className="flex flex-col gap-3">
          {groups.map((group) => (
            <OptionGroup
              key={group.id}
              group={group}
              value={valid[group.id] ?? []}
              hasError={isChecked && missing.includes(group.id)}
              onChange={(value) => setChosen((old) => ({ ...old, [group.id]: value }))}
            />
          ))}
        </div>
      )}
    </Sheet>
  )
}
