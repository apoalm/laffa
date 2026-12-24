# المرحلة 1 (الأساس) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** موقعين شغالين (`apps/web` و`apps/partners`) بالعربي والإنجليزي وبستايل لفه، يقدر المستخدم يسجّل فيهم ويدخل برقم الموبايل بدوره الصح، فوق داتابيز محمية بـ RLS و CI أخضر.

**Architecture:** Monorepo فيه 3 packages (`shared` منطق نقي، و`ui` للويب، و`api` بياخد Supabase client من بره) وموقعين TanStack Start رفيعين فوقهم. قواعد التسجيل والأدوار في Postgres functions، والموقع بيعرض ويوجّه بس. الـ RLS بيقرا الدور والحالة من `profiles` مباشرة.

**Tech Stack:** pnpm + Turborepo، TanStack Start/Router/Query، React 19، TypeScript 6، Tailwind 4 + shadcn (Radix)، i18next، Zod، React Hook Form، Zustand، Supabase، Vitest، pgTAP، Playwright، GitHub Actions.

**Spec:** `docs/ARCHITECTURE.md` (أقسام 2 و12 و13 و14 و15 و"ترتيب البناء" بند 1)، و`CLAUDE.md`، و`docs/design/design-system/design-tokens.md`، و`docs/design/screens/customer-login-phone.png`.

---

## قراراتك (24 ديسمبر 2026)

| الموضوع | القرار |
|---|---|
| أول شاشة للزائر | اختيار المركز (مرحلة 5). شاشة "سجّل دخول / اتصفح كزائر" هي بداية `/login` |
| تسجيل الشركاء | مرحلة 1: حساب + اختيار الدور + "تحت المراجعة". مرحلة 2: bunny.net وجدول `media`. أول مرحلة 3: فورم البيانات والبطاقة |
| شريك دخل موقع العميل | يتمنع برسالة ولينك لموقع الشركاء |
| اللوجو | `docs/design/logo/logo.jpeg` موجود. اللوجو بكتابته الحالية، والنصوص "لفه". خلفيته كريمي مش شفافة، فيتستخدم على خلفية الصفحة الكريمي بس لحد ما توصل نسخة SVG أو PNG شفافة |

## قرارات أخدتها ومحتاجة مراجعتك

| # | القرار | السبب |
|---|---|---|
| 1 | **الدور ميتحطش في الـ JWT.** الـ RLS والموقع يقروه من `profiles` | الـ JWT بيعيش ساعة، فالحساب الموقوف كان هيفضل شغال لحد ساعة. ARCHITECTURE سايبها "قرار البنّاء" |
| 2 | `profiles.id` = رقم حساب الدخول، **من غير foreign key** على `auth.users` | حذف الحساب لازم يمسح رقم الدخول ويسيب الأوردرات والحركات (قسم 12) |
| 3 | `formatPrice` يطلّع `150 ج.م` و`EGP 150`، والكسور `33.75 ج.م` | الكود اللي في ARCHITECTURE بيطلّع `150.00 ج.م.` وده عكس التصميم |
| 4 | TypeScript **6.0.3** مش 7 | `typescript-eslint` 8.77 بيدعم أقل من 6.1 بس |
| 5 | الكود صالح **5 دقايق**، وإعادة الإرسال بعد **45 ثانية** | الافتراضي 60 ثانية، قليل على رسايل الشبكات. والـ 45 من التصميم |
| 6 | التجربة بأرقام اختبار بكود ثابت، **من غير مزود SMS** | مفيش تكلفة دلوقتي. المزود يتحدد قبل التجربة الهادية |
| 7 | مفيش نشر على استضافة في المرحلة دي. الـ CI بيبني ويختبر بس | الاستضافة لسه متحددتش، ومفيش حاجة تتعرض للناس |
| 8 | نعمل مكونات الـ UI اللي شاشات المرحلة محتاجاها بس | الباقي (Store Card، Stepper، Bottom Nav...) يتعمل مع شاشته |
| 9 | كود الدعوة **يتسجل من دلوقتي**، والمكافأة في مرحلة 7 | الكود بيتكتب وقت التسجيل بس، فلو اتأجل البيانات تضيع |

## أثر المرحلة 1 على المراحل اللي بعدها

| القرار | بيأثر على |
|---|---|
| حساب واحد = دور واحد (`profiles.role`) | المحافظ (7): محفظة لكل حساب من غير خلط شريك وعميل. تغييره بعدين مكلّف |
| `profiles.status` هو بوابة الشغل | الأدمن (3): الموافقة = `pending` ← `active`، وساعتها يتحسب `free_until` |
| كل سياسة RLS تستخدم `(select private.has_role('…'))` | كل جداول مرحلة 2 وما بعدها |
| كل جدول جديد محتاج `grant` صريح + RLS + اختبار | مرحلة 2. الاختبارات العامة في Task 5 بتوقع أي جدول ناسي RLS |
| أخطاء الداتابيز أكواد (`invite_code_not_found`) والواجهة بتترجمها | `place_order` وكل الـ functions، والموبايل |
| `app_settings` **بيقراه الزائر** | العمولات والرسوم والمهل (2) لازم جدول تاني للأدمن بس |
| الـ theme بيلغي ألوان Tailwind الافتراضية | أي شاشة: لون بره الـ Design System مبيطلعش أصلًا |
| منطق الدخول في `packages/api` و`packages/shared` | الموبايل (11) يستخدمه زي ما هو |
| أرقام الاختبار في `config.jsonc` | **قبل `laffa-prod`:** تتشال، ويتظبط مزود SMS، ويترفع حد 30 رسالة/ساعة وحدود الدخول لكل IP (شبكات الموبايل بتشارك IP) |

### نواقص لقيتها في مراحل تانية (مش بتوقف المرحلة 1)

- **قبل 2:** البانرات في تصميم الرئيسية، ومفيش ليها جدول ولا مكان في لوحة الأدمن.
- **قبل 2:** التقييمات، والشكاوى، وحذف الحساب موجودين في التصميم، ومش مذكورين في أي مرحلة.
- **قبل 5:** غلاف محل الفاكهة teal في الرئيسية، وyellow في `design-tokens.md`.
- **قبل 9:** التصميم فيه "الغي الطلب" بعد ما الصنايعي يقبل، وARCHITECTURE مش محدد مين يلغي وإمتى.

---

## Global Constraints

- ممنوع `apps/mobile` أو Expo أو React Native. وممنوع Docker أو `supabase start` على الجهاز.
- الداتابيز بـ migration + `pnpm supabase db push --remote` بس. migration اتطبقت متتعدلش. و`db reset --remote` بعد سؤال المستخدم كل مرة.
- `packages/shared` و`packages/api` من غير `@tanstack/react-start` أو `react-dom` أو `window` أو `document` أو `localStorage`.
- Tailwind logical properties بس. ممنوع `ml- mr- pl- pr- left- right- text-left text-right`.
- كل النصوص في i18next، والـ key يتضاف في `ar.json` و`en.json` مع بعض.
- TypeScript strict، ومفيش `any`. الكود والـ commits بالإنجليزي.
- RLS على كل جدول. `security definer` معاها `set search_path = ''` وتحقق من `auth.uid()`.
- على السيرفر `getClaims()` أو `getUser()`، ومش `getSession()`.
- `service_role`/secret key ميدخلش أي frontend ولا git.
- الخط Cairo بأوزان 400 و600 و800. الأرقام لاتيني في اللغتين.
- إصدارات مثبتة: TypeScript 6.0.3، Vite 8، `@tanstack/react-start` 1.170.1 و`@tanstack/react-router` 1.171.0 (pnpm بيرفض أي إصدار عمره أقل من 24 ساعة، والأحدث منهم كان لسه نازل)، Tailwind 4.3، Zod 4، Vitest 5، ESLint 10. والـ lockfile بيتعمله commit.
- الفحص قبل أي commit: `pnpm lint && pnpm typecheck && pnpm test`.
- 🔒 = خطوة بتغيّر `laffa-dev`: اعرض الفرق الأول، واستنى موافقة المستخدم.

## Review Focus

1. **كود دعوة غلط بعد ما كلمة السر اتحفظت:** المستخدم يصلّح الكود ويكمّل، ومياخدش خطأ `same_password` (Task 7).
2. **قفل الصفحة بعد الـ OTP وقبل الاسم:** لما يرجع يكمّل من خطوة الاسم، ومش يتطلب منه كلمة سر معملهاش (Task 6 وTask 10).
3. **الرقم بأشكال مختلفة:** `٠١٠١٢٣٤٥٦٧٨` و`0020 10…` و`+20 10…` كلهم نفس الحساب (Task 2).
4. **رجوع وكمّل تاني قبل 45 ثانية:** يروح لخطوة الكود من غير رسالة تانية ومن غير خطأ (Task 9).
5. **`app_settings` وقعت أو Supabase بطيء:** الموقع يفتح بالعربي ومش صفحة خطأ (Task 8).

---

## خريطة الملفات

```
package.json, pnpm-workspace.yaml, turbo.json, tsconfig.base.json, eslint.config.js
tooling/eslint/                    # rtl-classes.js + rtl-classes.test.ts
.github/workflows/ci.yml
scripts/grant-admin.mjs
packages/shared/src/
  money.ts  phone.ts  locale.ts  access.ts  login-steps.ts  redirect.ts  errors.ts
  schemas/auth.ts   i18n/{ar,en}.json   i18n/create-i18n.ts   database.types.ts
packages/ui/src/
  styles/globals.css   lib/utils.ts   components/*.tsx   auth/{login-flow,steps/*}.tsx
packages/api/src/
  client.ts  auth.ts  profile.ts  settings.ts
apps/{web,partners}/src/
  env.ts  router.tsx  i18n/{ar,en}.json  routes/
  lib/supabase.server.ts  lib/supabase.browser.ts  lib/bootstrap.ts  lib/locale.ts
supabase/config.jsonc  supabase/migrations/  supabase/tests/
e2e/
```

كود الـ `lib/` كان هيتكرر في الموقعين (حوالي 100 سطر)، بس كبر، فاتنقل لـ package مشتركة للويب: `packages/web-core`. وكل app فيه الـ routes، والـ wrappers بتاعة الـ server functions، والـ env، والنصوص.

---

### Task 1: الـ Monorepo والقواعد الآلية

**Files:**
- Create: `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `eslint.config.js`, `.nvmrc`, `.github/workflows/ci.yml`
- Create: `tooling/eslint/rtl-classes.js`, وhيكل `packages/{shared,ui,api}` بـ `package.json` و`tsconfig.json`
- Modify: `package.json`
- Test: `tooling/eslint/rtl-classes.test.ts`

**Interfaces:**
- Produces: `@laffa/shared` و`@laffa/ui` و`@laffa/api` بيصدّروا TypeScript source مباشرة (من غير build). وscripts في الـ root: `dev`, `dev:web`, `dev:partners`, `build`, `lint`, `typecheck`, `test`, `db:types`.
- Produces: `restrictedPhysicalClasses: { pattern: string; message: string }[]`، و`isRestricted(className: string): boolean`.

- [ ] **Step 1:** اعمل branch باسم `feat/phase-1-foundation` من `chore/supabase-setup`.
- [ ] **Step 2:** ملفات الـ workspace والـ `tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`, `moduleResolution: Bundler`). و`packages/shared` بـ `lib: ["ES2023"]` من غير `DOM`.
- [ ] **Step 3: اكتب الاختبار اللي بيفشل**

```ts
const banned = ['ml-2', '-mr-4', 'md:pl-3', 'left-0', 'hover:right-2', 'text-left',
  'rounded-l-xl', 'rounded-tr-lg', 'border-r', 'border-l-2', 'float-right']
const allowed = ['ms-2', 'pe-4', 'start-0', 'text-start', 'rounded-s-xl', 'rounded-t-3xl',
  'border-red-600', 'inset-x-0', 'place-items-center', 'slide-in-from-left-2']
test.each(banned)('bans %s', (c) => expect(isRestricted(c)).toBe(true))
test.each(allowed)('allows %s', (c) => expect(isRestricted(c)).toBe(false))
```

- [ ] **Step 4:** شغّل `pnpm test`. المتوقع: FAIL، الـ module مش موجود.
- [ ] **Step 5:** نفّذ بالـ patterns دي، ووصّلها بـ `better-tailwindcss/no-restricted-classes`:

```js
'^(.*:)?-?(m[lr]|p[lr]|left|right|scroll-[mp][lr]|rounded-(l|r|tl|tr|bl|br)|border-[lr])(-.*)?$'
'^(.*:)?(text|float|clear)-(left|right)$'
```

- [ ] **Step 6:** في `eslint.config.js` كمان: `no-explicit-any: error`، و`no-restricted-imports` + `no-restricted-globals` على `packages/shared` و`packages/api` للممنوعات اللي في Global Constraints.
- [ ] **Step 7:** `ci.yml` فيه job اسمه `quality` على `pull_request` وعلى push لـ `main`: `pnpm install --frozen-lockfile`، وبعده `lint` و`typecheck` و`test` و`build` كخطوات منفصلة.
- [ ] **Step 8:** شغّل `pnpm lint && pnpm typecheck && pnpm test`. المتوقع: PASS.
- [ ] **Step 9:** Commit: `Set up monorepo, lint rules and CI`.

---

### Task 2: `packages/shared`، المنطق النقي

**Files:**
- Create: `packages/shared/src/{money,phone,locale,access,login-steps,redirect,errors}.ts`, `schemas/auth.ts`
- Test: ملف `*.test.ts` جنب كل واحد

**Interfaces:**
- Produces:

```ts
type Locale = 'ar' | 'en'
type Direction = 'rtl' | 'ltr'
type AppRole = 'customer' | 'merchant' | 'driver' | 'craftsman' | 'admin'
type AccountStatus = 'incomplete' | 'pending' | 'active' | 'rejected' | 'suspended'
type SessionProfile = { id: string; role: AppRole; status: AccountStatus;
  fullName: string | null; phone: string | null; locale: Locale | null; inviteCode: string }
type Surface = 'customer' | 'partners'
type AccessDecision = 'guest' | 'incomplete' | 'wrong_app' | 'suspended' | 'pending' | 'rejected' | 'ok'
type LoginStep = 'welcome' | 'phone' | 'password' | 'code' | 'profile' | 'forgot' | 'new-password'

formatPrice(cents: number, locale: Locale): string
formatNumber(value: number, locale: Locale): string
normalizeEgyptPhone(input: string): string | null      // '+201012345678'
formatPhone(e164: string): string                      // '+20 10 1234 5678'
directionOf(locale: Locale): Direction
resolveLocale(s: { cookie?: string | null; profile?: string | null; fallback?: string | null }): Locale
getAccessDecision(surface: Surface, profile: SessionProfile | null): AccessDecision
roleHome(role: AppRole): '/merchant' | '/driver' | '/craftsman' | '/admin' | '/'
resolveLoginStep(requested: LoginStep, ctx: { phone: string | null; profile: SessionProfile | null }): LoginStep
safeRedirect(path: string | undefined): string         // '/' لو مش آمن
class AppError extends Error { code: AppErrorCode }
```

- `AppErrorCode`: `invalid_phone`, `wrong_password`, `code_invalid`, `code_expired`, `invite_code_not_found`, `weak_password`, `name_invalid`, `too_many_requests`, `too_many_codes`, `sms_failed`, `already_registered`, `role_not_allowed`, `not_authenticated`, `network`, `unknown`.
- Zod: `phoneSchema`, `passwordSchema` (8 على الأقل)، `otpSchema` (6 أرقام)، `fullNameSchema` (trim، من 2 لـ 80)، `inviteCodeSchema` (اختياري، uppercase).

- [ ] **Step 1: اكتب الاختبارات** (`NB = '\u00A0'`)

```ts
// money
expect(formatPrice(15000, 'ar')).toBe(`150${NB}ج.م`)
expect(formatPrice(15000, 'en')).toBe(`EGP${NB}150`)
expect(formatPrice(3375, 'ar')).toBe(`33.75${NB}ج.م`)
expect(formatPrice(3350, 'en')).toBe(`EGP${NB}33.50`)
expect(formatPrice(117000, 'ar')).toBe(`1,170${NB}ج.م`)
expect(() => formatPrice(10.5, 'ar')).toThrow(RangeError)
expect(formatNumber(1234, 'ar')).toBe('1,234')
// phone
test.each(['01012345678', '1012345678', '+20 10 1234 5678', '0020 1012345678',
  '٠١٠١٢٣٤٥٦٧٨', '010-1234-5678'])('%s', (v) => expect(normalizeEgyptPhone(v)).toBe('+201012345678'))
test.each(['', '010123456', '01312345678', '0212345678', '010123456789', '+966512345678'])(
  '%s', (v) => expect(normalizeEgyptPhone(v)).toBeNull())
expect(formatPhone('+201012345678')).toBe('+20 10 1234 5678')
// locale
expect(resolveLocale({ cookie: 'en', profile: 'ar', fallback: 'ar' })).toBe('en')
expect(resolveLocale({ cookie: null, profile: 'en', fallback: 'ar' })).toBe('en')
expect(resolveLocale({ cookie: 'fr', profile: null, fallback: 'en' })).toBe('en')
expect(resolveLocale({})).toBe('ar')
// redirect
expect(safeRedirect('/account?tab=1')).toBe('/account?tab=1')
test.each([undefined, 'https://evil.com', '//evil.com', '/\\evil.com', 'javascript:alert(1)', '/login'])(
  '%s', (v) => expect(safeRedirect(v)).toBe('/'))
```

`access.test.ts` جدول:

| surface | profile | المتوقع |
|---|---|---|
| أي واحد | `null` | `guest` |
| أي واحد | incomplete | `incomplete` |
| customer | customer · active | `ok` |
| customer | merchant · active، وadmin · active | `wrong_app` |
| partners | customer · active | `wrong_app` |
| partners | driver · pending / rejected | `pending` / `rejected` |
| partners | admin · active | `ok` |
| أي واحد | suspended | `suspended` |

`login-steps.test.ts`: profile ناقص ← `profile` مهما كان المطلوب. و`password` أو `code` أو `forgot` من غير رقم ← `phone`. و`new-password` من غير session ← `phone`، وبـ session ← `new-password`. و`welcome` و`phone` زي ما هم.

- [ ] **Step 2:** شغّل `pnpm --filter @laffa/shared test`. المتوقع: FAIL.
- [ ] **Step 3:** نفّذ. `formatPrice` بيقسم على 100 ويستخدم `Intl.NumberFormat('en-EG')` للرقم بس (0 كسور لو مفيش قروش، وإلا 2)، ويركّب العملة بإيده. أرقام الموبايل المقبولة: `^1[0125]\d{8}$` بعد التنضيف.
- [ ] **Step 4:** شغّل نفس الأمر. المتوقع: PASS.
- [ ] **Step 5:** عدّل مثال `formatPrice` في قسم 14 من `docs/ARCHITECTURE.md` للشكل ده.
- [ ] **Step 6:** Commit: `Add shared formatters, phone, locale and access rules`.

---

### Task 3: الـ Design tokens

**Files:**
- Create: `packages/ui/src/styles/globals.css`, `packages/ui/src/lib/utils.ts`, `packages/ui/components.json`
- Test: `packages/ui/src/styles/tokens.test.ts`, `packages/ui/src/lib/utils.test.ts`

**Interfaces:**
- Produces: `cn(...inputs: ClassValue[]): string`، و`@laffa/ui/globals.css`.
- Produces: classes `text-{display,h1,h2,h3,title,body,small,caption,hint,option,otp,wordmark}`، و`shadow-{xs,sm,md,sheet}`، و`rounded-{lg,xl,2xl,dialog,3xl,full}`، و`max-w-phone` (390px).

- [ ] **Step 1: اكتب الاختبارات**
  - `tokens.test.ts` بيقرا جدول السلالم من `design-tokens.md` (7 × 10)، ويتأكد إن كل `--color-<scale>-<step>` في `globals.css` بنفس القيمة. ونفس الشيء للـ 13 لون الوظيفي.
  - `utils.test.ts`:

```ts
expect(cn('text-h3', 'text-primary')).toBe('text-h3 text-primary')
expect(cn('text-h3', 'text-body')).toBe('text-body')
expect(cn('shadow-sm', 'shadow-sheet')).toBe('shadow-sheet')
```

- [ ] **Step 2:** شغّل `pnpm --filter @laffa/ui test`. المتوقع: FAIL.
- [ ] **Step 3:** اكتب `globals.css` بـ Tailwind 4 `@theme` (مش `tailwind.config.ts` اللي في ملف الـ tokens، نفس القيم):
  - ابدأ بـ `--color-*: initial; --text-*: initial; --radius-*: initial; --shadow-*: initial; --font-weight-*: initial;` عشان مفيش قيمة بره الـ Design System تشتغل. وزوّد `white` و`transparent` و`current`.
  - متغيرات shadcn: `--primary: #D43F0C`، و`--primary-hover: #AE330A`، و`--accent: #F1EFF8`، و`--destructive: #B71E36`، والباقي من جدول semantic.
  - الأحجام الإضافية من "أحجام شائعة": `hint` 13/20، و`option` 15/24، و`otp` 22/32، و`wordmark` 30/40.
  - الأوزان: `normal` 400، و`semibold` 600، و`extrabold` 800.
  - Cairo من `@fontsource/cairo` بالـ 3 أوزان، `arabic` و`latin` بس.
- [ ] **Step 4:** `cn` بـ `extendTailwindMerge` فيها أحجام الخط والظلال المخصصة. وفعّل `better-tailwindcss/no-unknown-classes` على `globals.css`.
- [ ] **Step 5:** `components.json` بـ `"rtl": true` وstyle بتاع Radix (`radix-nova`) و`"config": ""`.
- [ ] **Step 6:** شغّل الاختبارات. المتوقع: PASS.
- [ ] **Step 7:** Commit: `Add Laffa design tokens`.

---

### Task 4: مكونات الـ UI للمرحلة

**Files:**
- Create: `packages/ui/src/components/{button,badge,card,input,field,phone-input,password-input,otp-input,radio-group,toaster,skeleton,empty-state,page-header,language-toggle,direction}.tsx`
- Test: `packages/ui/src/components/components.test.tsx`

**Interfaces:**
- Consumes: `cn`, و`Locale`, `Direction` من `@laffa/shared`.
- Produces (الأهم):

```ts
Button: { variant?: 'default'|'secondary'|'outline'|'ghost'|'destructive'; size?: 'default'|'icon'|'icon-sm'; block?: boolean; loading?: boolean; asChild?: boolean }
Field: { label: string; hint?: string; error?: string; labelIcon?: ReactNode; optionalLabel?: string; children: ReactElement }
PhoneInput / PasswordInput: InputHTMLAttributes & { invalid?: boolean }
OtpInput: { value: string; onChange(v: string): void; onComplete?(v: string): void; invalid?: boolean; disabled?: boolean }
EmptyState: { icon: LucideIcon; tone?: 'orange'|'red'|'navy'; title: string; description?: string; action?: ReactNode }
LanguageToggle: { locale: Locale; onChange(next: Locale): void }
PageHeader: { title?: string; onBack?: () => void; backLabel: string; end?: ReactNode }
```

- [ ] **Step 1: اكتب الاختبارات** (Testing Library + jsdom)
  - `Button loading` ← `disabled` و`aria-busy="true"`، والضغط مش بينادي `onClick`.
  - `Field error` ← الحقل `aria-invalid="true"` و`aria-describedby` بيشاور على الرسالة.
  - `PhoneInput` و`PasswordInput` و`OtpInput` ← `dir="ltr"` جوه `DirectionProvider` بـ `rtl`.
  - `OtpInput` ← لصق `٤٨٢١٩٣` ينادي `onComplete('482193')`.
  - `PasswordInput` ← زرار العين بيبدّل `type`، وليه اسم مقروء.
  - `LanguageToggle locale="ar"` ← مكتوب `EN`، و`en` ← `ع`، والضغط ينادي `onChange` باللغة التانية.
- [ ] **Step 2:** شغّل الاختبارات. المتوقع: FAIL.
- [ ] **Step 3:** ضيف المكونات بـ `pnpm dlx shadcn@latest add` جوه `packages/ui`، وظبط كل واحد على مواصفات قسم 8 في `design-tokens.md` (المقاسات والحالات والألوان بالحرف). سهم الرجوع `rtl:-scale-x-100`.
- [ ] **Step 4:** شغّل الاختبارات و`pnpm lint`. المتوقع: PASS.
- [ ] **Step 5:** Commit: `Add base UI components`.

---

### Task 5: الداتابيز، `profiles` و`app_settings`

**Files:**
- Create: `supabase/migrations/<ts>_foundation.sql` (بـ `pnpm supabase migration new foundation`)
- Create: `supabase/tests/00_guards.test.sql`, `01_profiles_rls.test.sql`, `02_app_settings.test.sql`
- Modify: `.github/workflows/ci.yml`

**Interfaces:**
- Produces: enums `public.app_role`, `public.account_status`, `public.app_locale` بقيم Task 2.
- Produces: `private.has_role(required public.app_role) returns boolean`: صح لو صاحب الجلسة عنده الدور **وحالته `active`**.
- Produces الجداول:

```
profiles:     id uuid pk (من غير FK) · phone text unique null check E.164 · full_name text null (2–80)
              role app_role default 'customer' · status account_status default 'incomplete'
              locale app_locale null · invite_code text unique not null · invited_by uuid → profiles(id)
              created_at, updated_at timestamptz
app_settings: id boolean pk default true check (id) · default_locale app_locale default 'ar'
              support_phone text null · updated_at timestamptz
```

- [ ] **Step 1: اكتب اختبارات pgTAP**
  - `00_guards` (عامة، بتحمي كل المراحل): مفيش جدول في `public` أو `private` من غير RLS. ومفيش `security definer` من غير `search_path=""`. والـ functions اللي `anon` يقدر ينفذها في `public` = قايمة مكتوبة في الاختبار (فاضية دلوقتي).
  - `01_profiles_rls`: إضافة صف في `auth.users` برقم `201000000001` تعمل profile برقم `+201000000001` وحالة `incomplete` وكود دعوة 6 حروف. وتغيير الرقم في `auth.users` يتنقل للـ profile. والمستخدم يشوف صفه بس. و`anon` ميشوفش حاجة. والمستخدم يغيّر `full_name` و`locale`، ومحاولة تغيير `role` أو `status` أو `invited_by` ترجع `42501`. والأدمن `active` يشوف الكل، والأدمن `suspended` يشوف صفه بس. ومسح صف `auth.users` بيسيب الـ profile.
  - `02_app_settings`: الزائر يقرا. والعميل ميعدلش (0 صفوف). والأدمن يعدّل. وصف تاني يترفض.
- [ ] **Step 2:** اكتب الـ migration:
  - schema `private`، و`grant usage` عليه لـ `authenticated`، و`grant execute` على `has_role` لـ `authenticated` (الـ policy بتتنفذ بصلاحيات المستخدم).
  - إقفال الافتراضي. الـ revoke بتاع `public` لازم من غير `in schema`، وإلا مبيعملش حاجة:

```sql
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
```

  - `grant select` و`grant update (full_name, locale)` على `profiles` لـ `authenticated`. وسياسة select واحدة: `(select auth.uid()) = id or (select private.has_role('admin'))`. وسياسة update بـ `using` و`with check` على صاحب الصف. و`grant select, update` لـ `service_role` (الجداول الجديدة مبقتش بتتفتح لوحدها).
  - `app_settings`: `grant select` لـ `anon, authenticated`، و`grant update (default_locale, support_phone)` لـ `authenticated` بسياسة أدمن. وصف واحد متضاف. و`comment` إن الجدول ده عام وميتحطش فيه أرقام داخلية.
  - trigger على `auth.users` بعد `insert or update of phone`. كود الدعوة من `ABCDEFGHJKMNPQRSTUVWXYZ23456789`، ويعيد المحاولة لو اتكرر. وtrigger لـ `updated_at`. و`comment` على `profiles.id` بسبب غياب الـ FK.
- [ ] **Step 3:** زوّد job اسمه `database` في `ci.yml`: `pnpm supabase start` (من غير studio والخدمات اللي مش محتاجينها)، وبعده `pnpm supabase test db`، و`pnpm supabase db lint --fail-on error`، ومقارنة `gen types` المحلي بـ `database.types.ts` (من غير بلوك `__InternalSupabase`، لأنه بيختلف بين المحلي والأونلاين).
- [ ] **Step 4:** Commit وpush وافتح PR. المتوقع: اختبارات `database` PASS، ومقارنة الـ types FAIL لأن الملف لسه متعملش.
- [ ] **Step 5: 🔒** `pnpm supabase db push --remote --dry-run`، واعرض الناتج، وبعد الموافقة شغّله من غير `--dry-run`.
- [ ] **Step 6:** `pnpm db:types`، وصدّر `Database` من `@laffa/shared`. وزوّد اختبار type إن `AppRole` و`AccountStatus` و`Locale` مطابقين للـ enums.
- [ ] **Step 7:** Commit: `Add profiles and app settings with RLS`، وpush. المتوقع: الـ CI كله أخضر.

---

### Task 6: التسجيل والأدوار في الداتابيز + إعدادات Auth

**Files:**
- Create: `supabase/migrations/<ts>_registration.sql`, `supabase/tests/03_registration.test.sql`, `04_phone_status.test.sql`
- Create: `scripts/grant-admin.mjs`, `.env.admin.example`
- Modify: `supabase/config.jsonc`, `supabase/tests/00_guards.test.sql`

**Interfaces:**
- Produces:

```sql
public.phone_status(p_phone text) returns text                    -- 'new' | 'registered' · anon, authenticated
public.complete_registration(p_full_name text, p_role public.app_role,
  p_locale public.app_locale, p_invite_code text default null) returns public.profiles   -- authenticated
public.grant_admin(p_phone text) returns void                     -- service_role بس
```

- الأخطاء: `raise exception '<code>' using errcode = 'P0001'` بأكواد `AppErrorCode`.

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| `phone_status` لرقم مش موجود، ولرقم `incomplete` | `new` |
| `phone_status` لرقم `active` أو `suspended` | `registered` |
| `phone_status('123')` | `invalid_phone` |
| 61 نداء من نفس الـ IP في 10 دقايق | الأخير `too_many_requests` |
| من غير header للـ IP | من غير حد |
| تسجيل `customer` | `active`، والاسم واللغة اتسجلوا |
| تسجيل `merchant` و`driver` و`craftsman` | `pending` |
| تسجيل `admin` | `role_not_allowed`، والصف متغيرش |
| تسجيل مرتين | `already_registered` |
| اسم مسافات بس | `name_invalid` |
| كود دعوة صح بحروف صغيرة | `invited_by` = صاحب الكود |
| كود غلط، أو كود صاحبه مش عميل، أو كوده هو | `invite_code_not_found`، والحالة لسه `incomplete` |
| شريك معاه كود دعوة | الكود بيتجاهل |
| `anon` ينادي `complete_registration` | `42501` |
| `authenticated` ينادي `grant_admin` | `42501` |
| `service_role` ينادي `grant_admin` لرقم موجود / مش موجود | `admin` و`active` / `profile_not_found` |

- [ ] **Step 2:** اكتب الـ migration. الـ IP من `cf-connecting-ip` في `request.headers`، وجدول `private.phone_status_requests (ip inet, requested_at timestamptz)` بـ index، والـ function بتمسح القديم لنفس الـ IP. و`complete_registration` بتقفل الصف بـ `for update`. وحدّث قايمة `anon` في `00_guards` لـ `phone_status` بس.
- [ ] **Step 3:** `config.jsonc`: **سيب فيه المفاتيح اللي قاصدينها بس.** النسخة الحالية لو اتعمل لها push هتغيّر 14 إعداد في `laffa-dev`، منهم قفل تأكيد الـ SMS. القيم:

```jsonc
"auth": {
  "site_url": "http://localhost:3000", "additional_redirect_urls": [],
  "minimum_password_length": 8,
  "email": { "enabled": false },
  "sms": {
    "enabled": true, "enable_confirmations": true,
    "otp_length": 6, "otp_expiry": 300, "max_frequency": "45s",
    "template": "كود لفه: {{ .Code }}",
    "test_otp": { "201000000001": "123456" /* … لحد 201000000010 */ },
    "twilio": { "enabled": true, "account_sid": "placeholder", "message_service_sid": "placeholder",
      "auth_token": "env(SUPABASE_AUTH_SMS_TWILIO_AUTH_TOKEN)" }
  }
}
```

  وتعليق: أرقام الاختبار لـ `laffa-dev` والـ CI بس، وممنوع توصل `laffa-prod`. والـ env في الـ CI قيمته `placeholder`.
- [ ] **Step 4:** `scripts/grant-admin.mjs <phone>`: بيقرا `SUPABASE_URL` و`SUPABASE_SECRET_KEY` من `.env.admin` (متشال من git)، وينادي `grant_admin`. المستخدم هو اللي بيكتب المفتاح في الملف.
- [ ] **Step 5:** push. المتوقع: job `database` أخضر.
- [ ] **Step 6: 🔒** `db push --remote --dry-run` و`config diff`، واعرض الناتجين. بعد الموافقة: `db push --remote`، وبعده `config push`. وبعدهم `config diff` تاني. المتوقع: مفيش فرق.
- [ ] **Step 7:** حدّث الـ types، وCommit: `Add registration functions and phone auth config`.

---

### Task 7: `packages/api`

**Files:**
- Create: `packages/api/src/{client,auth,profile,settings}.ts`
- Test: `packages/api/src/{auth,profile}.test.ts`

**Interfaces:**
- Consumes: الـ functions بتاعة Task 6، و`AppError` و`SessionProfile` من Task 2.
- Produces:

```ts
type LaffaClient = SupabaseClient<Database>
interface AuthActions {
  checkPhone(phone: string): Promise<'new' | 'registered'>
  sendCode(phone: string, opts: { createUser: boolean }): Promise<void>
  verifyCode(input: { phone: string; code: string; sentAt: number }): Promise<void>
  signIn(input: { phone: string; password: string }): Promise<void>
  setPassword(password: string): Promise<void>
  completeRegistration(input: { fullName: string; role: Exclude<AppRole, 'admin'>; locale: Locale; inviteCode?: string }): Promise<void>
  signOut(): Promise<void>
}
createAuthActions(client: LaffaClient, now?: () => number): AuthActions
toAppError(error: unknown): AppError
fetchSessionProfile(client: LaffaClient, userId: string): Promise<SessionProfile | null>
updateProfileLocale(client: LaffaClient, userId: string, locale: Locale): Promise<void>
publicSettingsQuery(client: LaffaClient)   // queryOptions ← { defaultLocale: Locale; supportPhone: string | null }
```

- [ ] **Step 1: اكتب الاختبارات** بـ client وهمي
  - `invalid_credentials` ← `wrong_password`. و`over_sms_send_rate_limit` ← `too_many_codes`. و`over_request_rate_limit` ← `too_many_requests`. و`sms_send_failed` ← `sms_failed`. و`AuthRetryableFetchError` ← `network`. و`P0001` برسالة معروفة ← نفس الكود. وأي حاجة تانية ← `unknown`.
  - `verifyCode`: Supabase بيرجع `otp_expired` للكود الغلط وللمنتهي. قبل 300 ثانية من `sentAt` ← `code_invalid`، وبعدها ← `code_expired`.
  - `setPassword` لما Supabase يرجع `same_password` ← **ينجح** (Review Focus 1).
  - `signOut` بينادي `{ scope: 'local' }`، عشان ميخرّجش الشريك من أجهزته التانية.
- [ ] **Step 2:** شغّل الاختبارات. المتوقع: FAIL. نفّذ. المتوقع: PASS.
- [ ] **Step 3:** Commit: `Add auth and profile API`.

---

### Task 8: `apps/web`، الهيكل واللغة

**اللوجو:** لو فيه نسخة شفافة في `docs/design/logo/` استخدمها، وإلا `logo.jpeg` متحوّل لـ WebP بعرض 480px.

**Files:**
- Create: `apps/web/{package.json,vite.config.ts,tsconfig.json,.env.example}`, `apps/web/src/{env.ts,router.tsx}`, `apps/web/src/lib/*`
- Create: `apps/web/src/routes/{__root,index,account,suspended,wrong-app}.tsx`, `routes/dev.ui.tsx`
- Create: `packages/shared/src/i18n/{ar,en}.json`, `create-i18n.ts`, `apps/web/src/i18n/{ar,en}.json`
- Test: `packages/shared/src/i18n/i18n.test.ts`, `apps/web/src/lib/bootstrap.test.ts`

**Interfaces:**
- Consumes: كل اللي فوق.
- Produces:

```ts
type Bootstrap = { locale: Locale; supportPhone: string | null; profile: SessionProfile | null }
loadBootstrap(deps: { cookieLocale: string | null; getSettings(): Promise<PublicSettings>; getProfile(): Promise<SessionProfile | null> }): Promise<Bootstrap>
createI18n(locale: Locale, appResources: { ar: object; en: object }): i18n   // instance جديدة كل مرة
```

- Env: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_PARTNERS_URL`. بتتفحص بـ Zod وقت التشغيل.

- [ ] **Step 1: اكتب الاختبارات**
  - `i18n`: نفس الـ keys في `ar` و`en` لكل زوج ملفات، ومفيش قيمة فاضية. و`createI18n('ar')` و`createI18n('en')` مش بيأثروا على بعض (السيرفر بيخدم اتنين في نفس اللحظة).
  - `loadBootstrap`: `getSettings` وقعت ← `locale: 'ar'` و`supportPhone: null` من غير ما ترمي خطأ. و`getProfile` وقعت ← `profile: null`. ومفيش cookie وفيه `profile.locale: 'en'` ← `en`.
- [ ] **Step 2:** شغّلها. المتوقع: FAIL.
- [ ] **Step 3:** Vite: `resolve.tsconfigPaths`، و`plugins: [tailwindcss(), tanstackStart(), viteReact()]`، و`ssr.noExternal: [/^@laffa\//]`. بورت `web` 3000 و`partners` 3001.
- [ ] **Step 4:** Supabase clients بـ `@supabase/ssr`: السيرفر بـ `getRequest` و`setCookie` من `@tanstack/react-start/server` و`getClaims()`، والبراوزر بـ `createBrowserClient`. اسم الـ cookie: `laffa-web-auth` هنا و`laffa-partners-auth` في الشركاء، لأن localhost بيشارك الـ cookies بين البورتات.
- [ ] **Step 5:** `__root.tsx`: `beforeLoad` ينادي server function بترجّع `Bootstrap` (متخزنة في QueryClient ومش بتتكرر كل تنقل). و`<html lang dir>`، و`DirectionProvider`، و`Toaster`، و`I18nextProvider`. وصفحات 404 وخطأ مترجمة.
- [ ] **Step 6:** تغيير اللغة: server function بتكتب cookie اسمها `laffa_locale` (سنة، `Path=/`، `SameSite=Lax`) وبتحدّث `profiles.locale` لو فيه مستخدم، وبعدها `router.invalidate()`. ومتكتبش الـ cookie من غير اختيار من المستخدم، عشان تغيير الأدمن للافتراضي يوصل للزوار.
- [ ] **Step 7:** الصفحات: `/` مؤقتة (wordmark، وزرار اللغة، ولينك "حسابي"). و`/account` زي التصميم للزائر، وللمسجّل الاسم والرقم وكود الدعوة و"اخرج". من غير سطر "المركز" والـ Bottom Nav لحد مرحلة 5. و`/suspended` (زرار الاتصال يظهر لو `supportPhone` موجود). و`/wrong-app`. و`/dev/ui` في `import.meta.env.DEV` بس، بيعرض المكونات بحالاتها.
- [ ] **Step 8:** متعملش `src/start.ts`: من غيره TanStack Start بيشغّل حماية CSRF لوحده.
- [ ] **Step 9:** شغّل الفحص كله و`pnpm build`، وافتح `/dev/ui` في المتصفح (390 و1280، عربي وإنجليزي) وقارنه بالـ PDF. المتوقع: مطابق، ومفيش أخطاء hydration في الـ console.
- [ ] **Step 10:** Commit: `Add customer web app shell`.

---

### Task 9: رحلة الدخول (مشتركة) على `apps/web`

**Files:**
- Create: `packages/ui/src/auth/login-flow.tsx`, `packages/ui/src/auth/steps/{welcome,phone,password,code,profile,new-password}-step.tsx`
- Create: `apps/web/src/routes/login.tsx`, `apps/web/src/features/auth/login-store.ts`
- Modify: `packages/shared/src/i18n/{ar,en}.json`
- Test: `packages/ui/src/auth/login-flow.test.tsx`

**Interfaces:**
- Consumes: نوع `AuthActions` (type import بس)، و`resolveLoginStep`، و`getAccessDecision`، و`safeRedirect`.
- Produces:

```ts
LoginFlow: {
  surface: Surface
  step: LoginStep
  onStepChange(step: LoginStep): void
  session: { phone: string | null; codeSentAt: number | null }
  onSessionChange(next: { phone: string | null; codeSentAt: number | null }): void
  actions: AuthActions
  locale: Locale
  logoSrc: string
  onBrowseAsGuest?(): void     // من غيره الزرار ميظهرش
  onAuthenticated(): Promise<void>
}
```

- الـ route: `/login?step=<LoginStep>&redirect=<path>` بـ `validateSearch`. **الرقم في Zustand في الذاكرة بس، ومش في الـ URL ولا localStorage.**

- [ ] **Step 1: ضيف النصوص** (من التصميم بالحرف)

| key | ar | en |
|---|---|---|
| `auth.welcome.title` | أهلًا بيك في لفه | Welcome to Laffa |
| `auth.welcome.body` | كل اللي محتاجه من محلات بلدك، لحد باب البيت. | Everything from your town's shops, right to your door. |
| `auth.welcome.signIn` | سجّل دخول | Sign in |
| `auth.welcome.guest` | اتصفح كزائر | Browse as guest |
| `auth.welcome.hint` | تقدر تتصفح وتملا سلتك، والتسجيل بيبقى لما تطلب. | You can browse and fill your cart. You only sign up when you order. |
| `auth.phone.title` | رقم موبايلك | Your mobile number |
| `auth.phone.body` | هنستخدمه عشان تدخل أو تعمل حساب جديد. | We'll use it to sign you in or create your account. |
| `auth.phone.label` | رقم الموبايل | Mobile number |
| `auth.phone.submit` | كمّل | Continue |
| `auth.password.title` | أهلًا بيك تاني | Welcome back |
| `auth.password.change` | غيّر الرقم | Change number |
| `auth.password.label` | كلمة السر | Password |
| `auth.password.forgot` | نسيت كلمة السر؟ | Forgot password? |
| `auth.password.submit` | ادخل | Sign in |
| `auth.code.title` | اكتب الكود | Enter the code |
| `auth.code.body` | بعتنالك كود من 6 أرقام في رسالة على {{phone}} | We sent a 6-digit code by text to {{phone}} |
| `auth.code.resendIn` | ابعت الكود تاني بعد {{time}} | Resend code in {{time}} |
| `auth.code.resend` | ابعت كود جديد | Send a new code |
| `auth.code.submit` | أكّد | Confirm |
| `auth.profile.title` | فاضل خطوة | One last step |
| `auth.profile.body` | اكتب اسمك واعمل كلمة سر للدخول بعد كده. | Add your name and set a password for next time. |
| `auth.profile.name` | اسمك | Your name |
| `auth.profile.passwordHint` | 8 حروف أو أرقام على الأقل | At least 8 letters or numbers |
| `auth.profile.invite` | عندك كود دعوة؟ | Have an invite code? |
| `auth.profile.inviteHint` | اكتبه دلوقتي، لأنه مينفعش يتضاف بعد التسجيل. | Add it now. It can't be added after sign-up. |
| `auth.profile.submit` | اعمل الحساب | Create account |
| `auth.forgot.title` | نسيت كلمة السر | Forgot password |
| `auth.forgot.body` | هنبعتلك كود على رقمك عشان تعمل كلمة سر جديدة. بعتناه على {{phone}} | We'll text you a code so you can set a new password. We sent it to {{phone}} |
| `auth.newPassword.title` | كلمة سر جديدة | New password |
| `auth.newPassword.body` | اختار كلمة سر جديدة، وهتدخل بيها على طول. | Choose a new password. You'll be signed in right away. |
| `auth.newPassword.label` | كلمة السر الجديدة | New password |
| `auth.newPassword.submit` | احفظ وادخل | Save and sign in |
| `common.optional` | اختياري | Optional |
| `errors.invalid_phone` | اكتب رقم موبايل صح، زي 010 1234 5678 | Enter a valid mobile number, like 010 1234 5678 |
| `errors.wrong_password` | كلمة السر مش صح. | Wrong password. |
| `errors.code_invalid` | الكود مش صح. اتأكد منه وجرّب تاني. | That code isn't right. Check it and try again. |
| `errors.code_expired` | الكود خلصت مدته. ابعت كود جديد. | This code has expired. Send a new one. |
| `errors.invite_code_not_found` | الكود ده مش موجود. اتأكد منه أو سيب الخانة فاضية. | This invite code doesn't exist. Check it or leave it empty. |
| `account.suspended.title` | حسابك موقوف | Your account is suspended |
| `account.suspended.body` | عشان تعرف السبب وترجّع حسابك، كلّم خدمة العملاء. | To find out why and get it back, contact customer support. |
| `account.suspended.call` | كلّم خدمة العملاء | Contact customer support |
| `account.suspended.back` | رجوع للبداية | Back to start |
| `account.guest.title` | إنت داخل كزائر | You're browsing as a guest |
| `account.guest.body` | سجّل دخول عشان تطلب وتتابع طلباتك. | Sign in to place and track orders. |

باقي `errors.*` (كل كود في `AppErrorCode`) و`wrongApp.*` ملهمش نص في التصميم: اكتبهم بنفس الأسلوب، واعرضهم على المستخدم في آخر Task.

- [ ] **Step 2: اكتب الاختبارات** بـ `AuthActions` وهمية
  - رقم `new` ← `sendCode({ createUser: true })` وخطوة `code`. ورقم `registered` ← خطوة `password` من غير رسالة.
  - رقم غلط ← رسالة `invalid_phone` من غير نداء.
  - نفس الرقم و`codeSentAt` من 20 ثانية ← خطوة `code` من غير `sendCode` (Review Focus 4). ومن 50 ثانية ← `sendCode`.
  - `code_expired` ← الخانات مقفولة وزرار "ابعت كود جديد". و`code_invalid` ← الخانات شغالة والعداد ظاهر.
  - خطوة `profile`: الترتيب `setPassword` ثم `completeRegistration`. و`invite_code_not_found` ← الرسالة تحت خانة الدعوة، والاسم وكلمة السر لسه مكتوبين.
  - `surface="partners"` ← اختيار دور إجباري (تاجر، مندوب، صنايعي) ومن غير خانة دعوة. و`surface="customer"` ← الدور `customer`.
  - `forgot` ← `sendCode({ createUser: false })` مرة واحدة، وبعد الكود خطوة `new-password`.
  - الضغط مرتين على الزرار ← نداء واحد.
- [ ] **Step 3:** شغّلها. المتوقع: FAIL. نفّذ. المتوقع: PASS.
- [ ] **Step 4:** وصّل `/login` في `apps/web`. بعد الدخول، حسب `getAccessDecision('customer', profile)`: `ok` ← `safeRedirect(redirect)`. و`incomplete` ← خطوة `profile`. و`suspended` ← `/suspended`. و`wrong_app` ← `signOut()` ثم `/wrong-app`. واللي داخل أصلًا وفتح `/login` يتحوّل، إلا في `new-password`.
- [ ] **Step 5:** جرّب على `laffa-dev` بأرقام الاختبار، وقارن كل شاشة بـ `customer-login-phone.png` في اللغتين.
- [ ] **Step 6:** Commit: `Add phone sign-in and sign-up flow`.

---

### Task 10: `apps/partners`

**Files:**
- Create: `apps/partners/` بنفس هيكل `apps/web`
- Create: `apps/partners/src/routes/{__root,login,index,pending,rejected,suspended,wrong-app}.tsx`, `routes/_app/{route,merchant,driver,craftsman,admin}.tsx`
- Create: `apps/partners/src/lib/guard.ts`
- Test: `apps/partners/src/lib/guard.test.ts`

**Interfaces:**
- Consumes: `LoginFlow`, `getAccessDecision`, `roleHome`.
- Produces: `guardPath(profile: SessionProfile | null, pathname: string): string | null` (المسار اللي يتحوّل له، أو `null` لو مسموح).

- [ ] **Step 1: اكتب الاختبار**

| profile | المسار | المتوقع |
|---|---|---|
| `null` | `/merchant` | `/login?redirect=%2Fmerchant` |
| merchant · active | `/` | `/merchant` |
| merchant · active | `/merchant/orders` | `null` |
| merchant · active | `/admin` | `/merchant` |
| merchant · active | `/merchantx` | `/merchant` |
| driver · pending | `/driver` | `/pending` |
| driver · pending | `/pending` | `null` |
| `null` | `/login` | `null` |
| driver · rejected | `/driver` | `/rejected` |
| driver · suspended | `/driver` | `/suspended` |
| driver · active | `/pending` | `/driver` |
| craftsman · incomplete | `/craftsman` | `/login?step=profile` |
| customer · active | `/merchant` | `/wrong-app` |

- [ ] **Step 2:** شغّله. المتوقع: FAIL. نفّذ، ونادِه من `beforeLoad`. قبل التحويل لـ `/wrong-app` نادِ `signOut()`، زي Task 9. المتوقع: PASS.
- [ ] **Step 3:** الصفحات: `/login` بـ `surface="partners"` من غير "اتصفح كزائر". و`/pending` بنص "حسابك تحت المراجعة". وصفحة مؤقتة لكل دور (العنوان واللغة والخروج). و`noindex` على الموقع كله. و`VITE_WEB_URL` للينك موقع العميل.
- [ ] **Step 4:** جرّب الـ 3 أدوار على `laffa-dev` في اللغتين.
- [ ] **Step 5:** Commit: `Add partners app with role guards`.

---

### Task 11: اختبارات الرحلة والتسليم

**Files:**
- Create: `e2e/{playwright.config.ts,helpers.ts,auth.spec.ts,locale.spec.ts,partners.spec.ts}`
- Modify: `.github/workflows/ci.yml`, `docs/ARCHITECTURE.md`, `CLAUDE.md`

**Interfaces:**
- Consumes: أرقام الاختبار، و`supabase status -o env` في الـ CI.

- [ ] **Step 1: اكتب السيناريوهات**، وكل واحد برقم اختبار مختلف. الحسابات الجاهزة (متسجل، ناقص، موقوف) تتعمل في `helpers.ts` بالـ admin API على Supabase المؤقت بس، لأن طلب كودين لنفس الرقم في أقل من 45 ثانية بيترفض
  - عميل جديد: رقم ← كود `123456` ← اسم وكلمة سر ← `/account` فيه اسمه. خروج ← دخول بكلمة السر.
  - قفل الصفحة بعد الكود وفتح `/` ← خطوة `profile` (Review Focus 2). ونفس الرقم من متصفح جديد ← كود، ومش كلمة سر.
  - نسيت كلمة السر ← كلمة جديدة ← دخول. والقديمة ← "كلمة السر مش صح."
  - اللغة: الـ HTML الخام من السيرفر `lang="ar" dir="rtl"`. وبعد الضغط على EN وreload ← `lang="en" dir="ltr"`. ومفيش سكرول أفقي على 390 في اللغتين.
  - شريك جديد (مندوب) ← `/pending`. وبعد تفعيله ← `/driver`. ولو فتح `/admin` ← يرجع `/driver`.
  - شريك على موقع العميل ← `/wrong-app`. وعميل موقوف ← `/suspended`.
- [ ] **Step 2:** زوّد job اسمه `e2e` بالتوازي مع `database`: Supabase مؤقت + `pnpm build` + `vite preview` للموقعين + Playwright (Chromium). وارفع الـ report لو فشل.
- [ ] **Step 3:** push. المتوقع: `quality` و`database` و`e2e` خضر. متقولش إن المرحلة خلصت قبل كده.
- [ ] **Step 4:** حدّث `docs/ARCHITECTURE.md`:
  - قسم 4 و12: ترتيب أول شاشة، ومنع الشريك من موقع العميل.
  - قسم 12 و15: الدور من `profiles` مش من الـ JWT، و`profiles.id` من غير FK.
  - "ترتيب البناء": bunny.net و`media` في 2، وفورم بيانات الشريك في أول 3.
  - قسم 16 "قبل الإطلاق": شيل `test_otp`، ومزود الـ SMS، وحدود الـ rate limit.
- [ ] **Step 5:** حدّث `CLAUDE.md`: أمر `pnpm db:types` و`grant-admin`، وقاعدة أكواد الأخطاء، و`private.has_role`، و`grant` الصريح، وتثبيت TypeScript 6.
- [ ] **Step 6:** اعمل أول أدمن على `laffa-dev`: سجّل برقم اختبار من موقع العميل، والمستخدم يشغّل السكربت، والرقم يدخل `/admin`.
- [ ] **Step 7:** Commit: `Add e2e tests and update docs`، واعرض على المستخدم النصوص اللي مش في التصميم.

---

## المرحلة خلصت لما

- [ ] الـ 3 jobs في الـ CI خضر على الـ PR.
- [ ] `pnpm dev` بيفتح الموقعين، والـ 5 أدوار بيدخلوا لمكانهم على `laffa-dev`.
- [ ] شاشات الدخول مطابقة للتصميم في اللغتين.
- [ ] `config diff` مفيهوش فرق، وكل الـ migrations متطبقة.
- [ ] المستندين متحدثين.
