import { Badge } from '@laffa/ui/components/badge'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { Field } from '@laffa/ui/components/field'
import { FieldError } from '@laffa/ui/components/field-error'
import { PhotoTile } from '@laffa/ui/components/photo-tile'
import { Textarea } from '@laffa/ui/components/textarea'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { canRetry } from '@laffa/web-core/lib/use-photo-upload'
import { ShieldCheck } from 'lucide-react'
import { useId } from 'react'
import { type FieldError as FormError, useController } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Problem } from '../../components/problem'
import { kindText, REPORTS } from './complaint-kinds'
import type { ComplaintForm } from './use-complaint'

function KindField({ about, form }: Pick<ComplaintForm, 'about' | 'form'>) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const errorId = useId()
  const { field, fieldState } = useController({ control: form.control, name: 'kind' })
  const error = fieldError(fieldState.error)
  return (
    <div className="flex flex-col gap-2">
      <span aria-hidden className="text-small font-semibold">
        {t('complaint.kind')}
      </span>
      <ChoiceRow
        look="chips"
        label={t('complaint.kind')}
        value={field.value}
        onChange={(kind) => {
          field.onChange(kind)
          form.clearErrors('kind')
        }}
        options={REPORTS[about].kinds.map((value) => ({ value, label: t(kindText(about, value)) }))}
        className="flex-wrap"
      />
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  )
}

function PhotosField({ form, uploads }: Pick<ComplaintForm, 'form' | 'uploads'>) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const errorId = useId()
  // One free place at a time.
  const free = uploads.findIndex(({ status }) => status === 'empty')
  const error = fieldError(form.formState.errors.photos as FormError | undefined)
  return (
    <div role="group" aria-label={t('complaint.photos')} className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <span aria-hidden className="text-small font-semibold">
          {t('complaint.photos')}
        </span>
        <Badge variant="closed">{t('complaint.photosHint')}</Badge>
      </div>
      <div className="flex gap-4 pt-1">
        {uploads.map(
          (upload, place) =>
            (upload.status !== 'empty' || place === free) && (
              <PhotoTile
                key={place}
                state={{ status: upload.status, previewUrl: upload.previewUrl, canRetry: canRetry(upload) }}
                onPick={upload.pick}
                onRetry={upload.retry}
                onRemove={upload.remove}
                texts={{
                  add: t('complaint.photos'),
                  running: t('upload.running'),
                  done: t('upload.done'),
                  failed: t('upload.failed'),
                  remove: t('upload.remove', { name: `${t('complaint.photos')} ${place + 1}` }),
                }}
              />
            ),
        )}
      </div>
      {uploads.map(
        ({ status, error: code }, place) =>
          status === 'failed' && (
            <FieldError key={place} id={`${errorId}-${place}`}>
              {code && code !== 'network' ? t(`errors.${code}`) : t('upload.failed')}
            </FieldError>
          ),
      )}
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  )
}

/** The same on the page of a phone and in the dialog of a wide screen. The button is theirs. */
export function ComplaintFields({ complaint }: { complaint: ComplaintForm }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const { about, form, uploads, error, isPending } = complaint
  return (
    <div className="flex flex-col gap-4">
      <KindField about={about} form={form} />
      <Field label={t('complaint.description')} error={fieldError(form.formState.errors.description)}>
        <Textarea maxLength={1000} {...form.register('description')} />
      </Field>
      <PhotosField form={form} uploads={uploads} />
      <p className="flex items-center gap-2 text-hint text-success">
        <ShieldCheck aria-hidden className="size-4 shrink-0" />
        {t(REPORTS[about].privacy)}
      </p>
      {error !== null && !isPending && <Problem error={error} />}
    </div>
  )
}
