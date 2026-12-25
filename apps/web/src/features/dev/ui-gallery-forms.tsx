import { BannerSlide } from '@laffa/ui/components/banner-slide'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { ColorPicker } from '@laffa/ui/components/color-picker'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { Field } from '@laffa/ui/components/field'
import { IconPicker } from '@laffa/ui/components/icon-picker'
import { Notice } from '@laffa/ui/components/notice'
import { SectionTile } from '@laffa/ui/components/section-tile'
import { SelectField } from '@laffa/ui/components/select-field'
import { Switch } from '@laffa/ui/components/switch'
import { Tabs } from '@laffa/ui/components/tabs'
import { Textarea } from '@laffa/ui/components/textarea'
import { UnitInput } from '@laffa/ui/components/unit-input'
import { UploadField, type UploadState } from '@laffa/ui/components/upload-field'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Camera } from 'lucide-react'
import { useState } from 'react'

const samples = {
  ar: {
    zone: 'المنطقة', pick: 'اختار المنطقة', close: 'اقفل', zones: ['الحمراء', 'حي الجمهورية', 'المحطة'], fee: '15 ج.م', error: 'اختار المنطقة من القايمة.',
    price: 'سعر التوصيل', unit: 'ج.م', reason: 'السبب', on: 'الحمراء مفتوحة',
    photo: 'وش البطاقة', hint: 'صوّرها أو اختارها من الموبايل', large: 'الصورة كبيرة. أقصى حجم 5 ميجا.',
    upload: { running: 'بنرفع الصورة', done: 'اترفعت', failed: 'الرفع وقف. دوس عشان تجرّب تاني', cancel: 'وقّف', remove: 'شيل' },
    chips: ['مستنية', 'متوافق عليها', 'مرفوضة', 'موقوفة'], segments: ['مخفي', 'قريبًا', 'شغال'],
    noticeTitle: 'محتاجين تصلّح حاجة', notice: 'صورة وش البطاقة مش واضحة. صوّرها تاني في نور كويس.',
    suspend: 'وقّف الحساب', suspendTitle: 'توقف مندوب تجربة؟', suspendHint: 'تقدر ترجّعه في أي وقت.', back: 'رجوع',
    banner: { badge: 'جديد على لفه', title: 'مشويات التجربة بقت على لفه', subtitle: 'اطلبها سخنة لحد البيت', button: 'اطلب دلوقتي' },
  },
  en: {
    zone: 'Area', pick: 'Choose an area', close: 'Close', zones: ['El Hamra', 'El Gomhoreya', 'El Mahatta'], fee: 'EGP 15', error: 'Choose an area from the list.',
    price: 'Delivery fee', unit: 'EGP', reason: 'Reason', on: 'El Hamra is open',
    photo: 'Front of the ID card', hint: 'Take a photo or choose one', large: 'This photo is too large. The limit is 5 MB.',
    upload: { running: 'Uploading the photo', done: 'Uploaded', failed: 'The upload stopped. Tap to try again', cancel: 'Stop', remove: 'Remove' },
    chips: ['Waiting', 'Approved', 'Rejected', 'Suspended'], segments: ['Hidden', 'Coming soon', 'Open'],
    noticeTitle: 'Something needs fixing', notice: 'The ID card photo isn’t clear. Take it again in good light.',
    suspend: 'Suspend account', suspendTitle: 'Suspend Test Driver?', suspendHint: 'You can bring them back at any time.', back: 'Back',
    banner: { badge: 'New on Laffa', title: 'Test Grill is now on Laffa', subtitle: 'Order it hot, right to your door', button: 'Order now' },
  },
}

const COLORS = ['yellow', 'orange', 'purple', 'teal', 'navy'] as const
const PHOTO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><path fill="teal" d="M0 0h4v3H0z"/></svg>')}`
const uploads: UploadState[] = [
  { status: 'empty' }, { status: 'running', previewUrl: PHOTO }, { status: 'done', previewUrl: PHOTO }, { status: 'failed', canRetry: true },
]

/** The components of forms and of the admin dashboard. */
export function FormSamples() {
  const s = samples[useLocale()]
  const [zone, setZone] = useState<number | null>(null)
  const [isOn, setIsOn] = useState(true)
  const [chip, setChip] = useState('0')
  const [icon, setIcon] = useState('pill')
  const [color, setColor] = useState<(typeof COLORS)[number]>('teal')
  const [isAsking, setIsAsking] = useState(false)
  const nothing = () => {}
  const numbered = (labels: string[]) => labels.map((label, index) => ({ value: String(index), label }))
  const select = (error?: string) => (
    <Field label={s.zone} error={error}>
      <SelectField
        value={zone}
        onChange={setZone}
        options={s.zones.map((label, index) => ({ value: index, label, extra: s.fee }))}
        placeholder={s.pick}
        title={s.zone}
        closeLabel={s.close}
      />
    </Field>
  )
  return (
    <>
      {select()}
      {select(s.error)}
      <Field label={s.price}>
        <UnitInput unit={s.unit} defaultValue="15" />
      </Field>
      <Field label={s.reason}>
        <Textarea />
      </Field>
      {uploads.map((state) => (
        <UploadField key={state.status} label={s.photo} hint={s.hint} icon={Camera} state={state} texts={s.upload} onPick={nothing} onRetry={nothing} onRemove={nothing} />
      ))}
      <UploadField label={s.photo} hint={s.hint} icon={Camera} state={{ status: 'failed', error: s.large }} texts={s.upload} onPick={nothing} onRetry={nothing} onRemove={nothing} />
      <div className="flex gap-4">
        <Switch label={s.on} checked={isOn} onCheckedChange={setIsOn} />
        <Switch label={s.on} checked pending onCheckedChange={nothing} />
      </div>
      <ChoiceRow look="chips" label={s.chips.join()} value={chip} onChange={setChip} options={numbered(s.chips)} />
      <ChoiceRow look="segmented" label={s.segments.join()} value={chip} onChange={setChip} options={numbered(s.segments)} />
      <Tabs label={s.segments.join()} value={chip} onChange={setChip} tabs={numbered(s.segments)}>
        <p className="py-3">{s.segments[Number(chip)]}</p>
      </Tabs>
      <Notice tone="error" title={s.noticeTitle}>
        {s.notice}
      </Notice>
      <Notice tone="warning">{s.notice}</Notice>
      <Notice tone="info">{s.notice}</Notice>
      <div className="flex items-end gap-4">
        <SectionTile color={color} icon={icon} />
        <SectionTile color="orange" icon="shopping-cart" size="sm" />
      </div>
      <ColorPicker label="Color" value={color} onChange={setColor} colors={COLORS.map((value) => ({ value, label: value }))} />
      <IconPicker label="Icon" value={icon} onChange={setIcon} />
      {COLORS.map((name) => (
        <BannerSlide key={name} color={name} icon="soup" {...s.banner} />
      ))}
      <Button variant="outline" onClick={() => setIsAsking(true)}>
        {s.suspend}
      </Button>
      <ConfirmSheet
        open={isAsking}
        onOpenChange={setIsAsking}
        title={s.suspendTitle}
        hint={s.suspendHint}
        confirmLabel={s.suspend}
        cancelLabel={s.back}
        danger
        onConfirm={() => setIsAsking(false)}
      />
    </>
  )
}
