import { zodResolver } from '@hookform/resolvers/zod'
import { saveSection, type Section, SECTIONS_KEY, sectionsQuery } from '@laffa/api'
import { nameIn, SECTION_COLORS, sectionSchema } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { ColorPicker } from '@laffa/ui/components/color-picker'
import { IconPicker } from '@laffa/ui/components/icon-picker'
import { SectionTile } from '@laffa/ui/components/section-tile'
import { toast } from '@laffa/ui/components/toaster'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useNavigate } from '@tanstack/react-router'
import { useId } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { showFirstError } from '../../../lib/show-first-error'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { Labelled, SwitchRow } from '../../dashboard/form-parts'
import { ListItem } from '../../dashboard/list-item'
import { NameFields } from '../../dashboard/name-fields'
import { nextPosition } from '../../dashboard/position'
import { Detail, DetailPart } from '../../dashboard/detail'
import { useChange } from '../../dashboard/use-change'

type Values = z.output<typeof sectionSchema>
type Fields = z.input<typeof sectionSchema>

const KINDS = ['products', 'service'] as const

type SectionFormProps = { section?: Section; sections: Section[]; onClose(): void }

function SectionForm({ section, sections, onClose }: SectionFormProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const fieldError = useFieldError()
  const client = useSupabase()
  const navigate = useNavigate()
  const formId = useId()
  const { control, register, setValue, handleSubmit, formState } = useForm<Fields, unknown, Values>({
    shouldFocusError: false,
    resolver: zodResolver(sectionSchema),
    defaultValues: {
      nameAr: section?.nameAr ?? '',
      nameEn: section?.nameEn ?? '',
      kind: section?.kind ?? 'products',
      color: section && section.color !== 'navy' ? section.color : 'yellow',
      // One that is no longer offered has to be chosen again.
      icon: section?.icon as Fields['icon'] | undefined,
      isReturnable: section?.isReturnable ?? true,
      allowsPrescription: section?.allowsPrescription ?? false,
      isActive: section?.isActive ?? true,
    },
  })
  const { errors } = formState
  const values = useWatch({ control })
  const { nameAr = '', nameEn = '', kind = 'products', color = 'yellow', icon } = values
  const { isReturnable = true, allowsPrescription = false, isActive = true } = values
  const set = <Name extends keyof Fields>(name: Name, value: Fields[Name]) =>
    setValue(name, value as never, { shouldValidate: formState.isSubmitted })

  const save = useChange(SECTIONS_KEY, (next: Values) =>
    saveSection(client, { ...next, id: section?.id, position: section?.position ?? nextPosition(sections) }),
  )
  const submit = handleSubmit((next) => {
    save.mutate(next, {
      onSuccess(id) {
        toast.success(t('common.saved'))
        if (section) return
        void (isWide
          ? navigate({ to: '/admin/sections/$sectionId', params: { sectionId: String(id) }, replace: true })
          : navigate({ to: '/admin/sections', replace: true }))
      },
    })
  }, showFirstError)

  const kindBadge = section && <Badge variant="rx">{t(`admin.sections.kind.${section.kind}`)}</Badge>
  return (
    <Detail
      title={<bdi>{nameIn(locale, { nameAr, nameEn }).trim() || t('admin.sections.newSection')}</bdi>}
      subtitle={t('admin.sections.preview')}
      icon={<SectionTile color={color} icon={icon ?? ''} />}
      badge={!isWide && kindBadge}
      action={kindBadge}
      footer={
        <Button type="submit" form={formId} block loading={save.isPending}>
          {t('common.save')}
        </Button>
      }
      onClose={onClose}
    >
      <DetailPart>
        <form
          id={formId}
          method="post"
          noValidate
          className="flex flex-col gap-4 [&_button]:scroll-mb-32 [&_input]:scroll-mb-32"
          onSubmit={(event) => void submit(event)}
        >
          <NameFields nameAr={register('nameAr')} nameEn={register('nameEn')} errors={errors} />
          {!section && (
            <Labelled label={t('admin.sections.kind.label')} hint={t('admin.sections.kind.hint')}>
              <ChoiceRow
                look="segmented"
                label={t('admin.sections.kind.label')}
                value={kind}
                options={KINDS.map((value) => ({ value, label: t(`admin.sections.kind.${value}`) }))}
                onChange={(next) => set('kind', next)}
              />
            </Labelled>
          )}
          <Labelled label={t('admin.sections.color')}>
            <ColorPicker
              label={t('admin.sections.color')}
              value={color}
              colors={SECTION_COLORS.map((value) => ({ value, label: t(`admin.sections.colors.${value}`) }))}
              onChange={(next) => set('color', next)}
            />
          </Labelled>
          <Labelled label={t('admin.sections.icon')} error={fieldError(errors.icon)}>
            <IconPicker label={t('admin.sections.icon')} value={icon} onChange={(next) => set('icon', next)} aria-describedby={errors.icon && 'choice-error'} />
          </Labelled>
          <div>
            {kind === 'products' && (
              <>
                <SwitchRow
                  label={t('admin.sections.returnable')}
                  hint={t('admin.sections.returnableHint')}
                  checked={isReturnable}
                  onChange={(next) => set('isReturnable', next)}
                />
                <SwitchRow
                  label={t('admin.sections.prescription')}
                  hint={t('admin.sections.prescriptionHint')}
                  checked={allowsPrescription}
                  onChange={(next) => set('allowsPrescription', next)}
                />
              </>
            )}
            <SwitchRow
              label={t('admin.sections.visible')}
              hint={t('admin.sections.visibleHint')}
              checked={isActive}
              onChange={(next) => set('isActive', next)}
            />
          </div>
        </form>
      </DetailPart>
    </Detail>
  )
}

/** The section that is open in the list, or an empty form for "new". */
export function SectionDetail({ id }: { id: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const close = () => void navigate({ to: '/admin/sections' })
  return (
    <ListItem id={id} query={sectionsQuery(useSupabase())} pick={t('admin.sections.pick')} onClose={close}>
      {(section, sections) => <SectionForm section={section} sections={sections} onClose={close} />}
    </ListItem>
  )
}
