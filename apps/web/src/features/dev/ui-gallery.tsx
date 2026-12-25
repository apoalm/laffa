import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { Field } from '@laffa/ui/components/field'
import { Input } from '@laffa/ui/components/input'
import { LanguageToggle } from '@laffa/ui/components/language-toggle'
import { OtpInput } from '@laffa/ui/components/otp-input'
import { PageHeader } from '@laffa/ui/components/page-header'
import { PasswordInput } from '@laffa/ui/components/password-input'
import { PhoneInput } from '@laffa/ui/components/phone-input'
import { RadioGroup, RadioGroupItem } from '@laffa/ui/components/radio-group'
import { Skeleton } from '@laffa/ui/components/skeleton'
import { toast } from '@laffa/ui/components/toaster'
import { Gift, Lock, MapPin, Phone, Search, ShoppingBag, User } from 'lucide-react'
import { type ReactNode, useState } from 'react'

import { LanguageButton } from '@laffa/web-core/components/language-button'
import { useLocale } from '@laffa/web-core/locale/use-locale'

import { FormSamples } from './ui-gallery-forms'

// Sample texts stay here, not in the translation files, so production never downloads them.
const samples = {
  ar: {
    title: 'المكوّنات',
    back: 'رجوع',
    button: 'أضف للسلة',
    link: 'لينك',
    long: 'زرار كلامه طويل لدرجة إنه بينزل على سطرين في شاشة الموبايل الصغيرة',
    badges: {
      open: 'مفتوح', closed: 'مقفول', paused: 'مقفول مؤقتًا', new: 'جديد', soldout: 'خلص',
      rx: 'يحتاج روشتة', solid: 'بالكيلو', soon: 'قريبًا',
    },
    name: 'اسمك', nameValue: 'سارة محمد', namePlaceholder: 'اكتب اسمك', hint: '8 حروف أو أرقام على الأقل',
    phone: 'رقم الموبايل', phoneError: 'اكتب رقم موبايل صح، زي 010 1234 5678',
    password: 'كلمة السر', passwordError: 'كلمة السر مش صح.', show: 'اظهر كلمة السر', hide: 'اخفي كلمة السر',
    invite: 'عندك كود دعوة؟', optional: 'اختياري',
    code: 'الكود', codeWrong: 'الكود مش صح. اتأكد منه وجرّب تاني.', codeExpired: 'الكود خلصت مدته. ابعت كود جديد.',
    size: 'الحجم', chooseOne: 'اختار واحد', required: 'مطلوب', sizeError: 'لازم تختار الحجم',
    sizes: ['صغير', 'وسط', 'كبير', 'عائلي'], extra: '+10 ج.م',
    emptyTitle: 'سلتك فاضية', emptyBody: 'اختار محل وضيف منه اللي محتاجه، وهتلاقيه هنا.',
    suspendedTitle: 'حسابك موقوف', suspendedBody: 'عشان تعرف السبب وترجّع حسابك، كلّم خدمة العملاء.',
    guestTitle: 'إنت داخل كزائر', guestBody: 'سجّل دخول عشان تطلب وتتابع طلباتك.',
    card: 'كارت أبيض بظل خفيف.',
    saved: 'أهلًا يا سارة! سلتك زي ما هي، كمّل طلبك.', failed: 'مقدرناش نحفظ. جرّب تاني.', removed: 'الصنف اتشال', undo: 'تراجع',
  },
  en: {
    title: 'Components',
    back: 'Back',
    button: 'Add to cart',
    link: 'Link',
    long: 'A button whose text is so long that it takes two lines on a small phone screen',
    badges: {
      open: 'Open', closed: 'Closed', paused: 'Paused', new: 'New', soldout: 'Sold out',
      rx: 'Needs prescription', solid: 'By the kilo', soon: 'Coming soon',
    },
    name: 'Your name', nameValue: 'سارة محمد', namePlaceholder: 'Write your name', hint: 'At least 8 letters or numbers',
    phone: 'Mobile number', phoneError: 'Enter a valid mobile number, like 010 1234 5678',
    password: 'Password', passwordError: 'Wrong password.', show: 'Show password', hide: 'Hide password',
    invite: 'Have an invite code?', optional: 'Optional',
    code: 'Code', codeWrong: 'That code isn’t right. Check it and try again.', codeExpired: 'This code has expired. Send a new one.',
    size: 'Size', chooseOne: 'Choose one', required: 'Required', sizeError: 'Choose a size',
    sizes: ['صغير', 'وسط', 'كبير', 'عائلي'], extra: '+EGP 10',
    emptyTitle: 'Your cart is empty', emptyBody: 'Pick a store and add what you need. You’ll find it here.',
    suspendedTitle: 'Your account is suspended', suspendedBody: 'To find out why and get it back, contact customer support.',
    guestTitle: 'You’re browsing as a guest', guestBody: 'Sign in to place and track orders.',
    card: 'A white card with a light shadow.',
    saved: 'Hi Sara! Your cart is just as you left it.', failed: 'We couldn’t save it. Try again.', removed: 'Item removed', undo: 'Undo',
  },
}

const buttonVariants = ['default', 'secondary', 'outline', 'ghost', 'destructive'] as const
const badgeVariants = ['open', 'closed', 'paused', 'new', 'soldout', 'rx', 'solid', 'soon'] as const

function Section({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-4" data-section={name}>
      <h2 dir="ltr" className="border-b text-title">
        {name}
      </h2>
      {children}
    </section>
  )
}

export function UiGallery() {
  const locale = useLocale()
  const s = samples[locale]
  const [code, setCode] = useState('48')
  const radios = (idPrefix: string) =>
    s.sizes.map((size, index) => (
      <RadioGroupItem key={size} id={`${idPrefix}-${index}`} value={size} disabled={index === 3} extra={index > 1 && s.extra}>
        {size}
      </RadioGroupItem>
    ))

  return (
    <main className="mx-auto grid w-full max-w-phone gap-8 p-4 lg:max-w-none lg:grid-cols-3">
      <Section name="PageHeader">
        <PageHeader title={s.title} backLabel={s.back} onBack={() => {}} end={<LanguageButton />} />
        <PageHeader
          title={s.title}
          backLabel={s.back}
          end={
            <Button variant="ghost" size="icon" aria-label={s.link}>
              <Search aria-hidden />
            </Button>
          }
        />
        <PageHeader backLabel={s.back} onBack={() => {}} end={<LanguageButton />} />
        <PageHeader backLabel={s.back} end={<LanguageToggle locale={locale} onChange={() => {}} pending />} />
      </Section>

      <Section name="Button">
        {buttonVariants.map((variant) => (
          <div key={variant} className="flex flex-wrap items-center gap-2">
            <Button variant={variant}>{s.button}</Button>
            <Button variant={variant} disabled>
              {s.button}
            </Button>
            <Button variant={variant} loading>
              {s.button}
            </Button>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          <Button size="icon" aria-label={s.link}>
            <ShoppingBag aria-hidden />
          </Button>
          <Button size="icon-sm" variant="secondary" aria-label={s.link}>
            <ShoppingBag aria-hidden />
          </Button>
          <Button asChild variant="outline">
            <a href="#link">{s.link}</a>
          </Button>
          <Button asChild disabled>
            <a href="#link">{s.link}</a>
          </Button>
        </div>
        <Button block>
          <Phone aria-hidden />
          {s.button}
        </Button>
        <Button block variant="secondary">
          {s.long}
        </Button>
      </Section>

      <Section name="Badge">
        <div className="flex flex-wrap gap-2">
          {badgeVariants.map((variant) => (
            <Badge key={variant} variant={variant}>
              {s.badges[variant]}
            </Badge>
          ))}
        </div>
      </Section>

      <Section name="Field and Input">
        <Field label={s.name} hint={s.hint}>
          <Input placeholder={s.namePlaceholder} />
        </Field>
        <Field label={s.name}>
          <Input defaultValue={s.nameValue} />
        </Field>
        <Field label={s.name} error={s.sizeError}>
          <Input defaultValue="A" />
        </Field>
        <Field label={s.name}>
          <Input disabled defaultValue={s.nameValue} />
        </Field>
        <Field label={s.invite} labelIcon={<Gift />} optionalLabel={s.optional}>
          <Input dir="ltr" placeholder="SARA25" />
        </Field>
      </Section>

      <Section name="PhoneInput">
        <Field label={s.phone}>
          <PhoneInput defaultValue="10 1234 5678" />
        </Field>
        <Field label={s.phone} error={s.phoneError}>
          <PhoneInput defaultValue="10 1234 56" />
        </Field>
        <Field label={s.phone}>
          <PhoneInput disabled defaultValue="10 1234 5678" />
        </Field>
      </Section>

      <Section name="PasswordInput">
        <Field label={s.password} hint={s.hint}>
          <PasswordInput showLabel={s.show} hideLabel={s.hide} defaultValue="secret123" />
        </Field>
        <Field label={s.password} error={s.passwordError}>
          <PasswordInput showLabel={s.show} hideLabel={s.hide} defaultValue="secret123" />
        </Field>
        <Field label={s.password}>
          <PasswordInput showLabel={s.show} hideLabel={s.hide} disabled defaultValue="secret123" />
        </Field>
      </Section>

      <Section name="OtpInput">
        <OtpInput aria-label={s.code} value={code} onChange={setCode} />
        <Field label={s.code} hideLabel error={s.codeWrong}>
          <OtpInput aria-label={s.code} value="482193" onChange={() => {}} />
        </Field>
        <Field label={s.code} hideLabel error={s.codeExpired}>
          <OtpInput aria-label={s.code} value="482193" onChange={() => {}} disabled />
        </Field>
      </Section>

      <Section name="RadioGroup">
        <RadioGroup title={s.size} hint={s.chooseOne} badge={s.required} defaultValue={s.sizes[1]}>
          {radios('ok')}
        </RadioGroup>
        <RadioGroup title={s.size} badge={s.required} error={s.sizeError}>
          {radios('error')}
        </RadioGroup>
      </Section>

      <Section name="EmptyState">
        <EmptyState
          icon={ShoppingBag}
          title={s.emptyTitle}
          description={s.emptyBody}
          action={<Button>{s.button}</Button>}
        />
        <EmptyState icon={User} tone="navy" shape="circle" size="card" title={s.guestTitle} description={s.guestBody} />
        <EmptyState icon={Lock} tone="red" size="page" title={s.suspendedTitle} description={s.suspendedBody} />
      </Section>

      <Section name="Card and Skeleton">
        <Card className="flex items-center gap-2">
          <MapPin aria-hidden className="size-5" />
          {s.card}
        </Card>
        <Card className="flex flex-col gap-2" aria-busy>
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </Card>
      </Section>

      <Section name="Toast">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => toast.success(s.saved)}>
            success
          </Button>
          <Button variant="outline" onClick={() => toast.error(s.failed)}>
            error
          </Button>
          <Button
            variant="outline"
            onClick={() => toast(s.removed, { action: { label: s.undo, onClick: () => {} } })}
          >
            action
          </Button>
        </div>
      </Section>

      <Section name="Forms and dashboard">
        <FormSamples />
      </Section>
    </main>
  )
}
