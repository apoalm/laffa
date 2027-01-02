# لفه (Laffa)

منصة طلبات وتوصيل (Marketplace) زي طلبات، فيها 10 أقسام: مطاعم، وسوبر ماركت، ولحوم ودواجن، وصيدليات ومستلزمات طبية، وفاكهة وخضروات، ومنظفات، ومستحضرات تجميل، وإكسسوارات هواتف، وعطارة، وخدمات منزلية (حرف).
أول مكان: القوصية، أسيوط. الواجهة **عربي (RTL) وإنجليزي (LTR)**، والافتراضي عربي والأدمن يقدر يغيّره.

**التصميم الكامل والقرارات وأسبابها:** `docs/ARCHITECTURE.md`. اقرأه قبل أي شغل في feature جديدة.

## ⚠️ المرحلة الحالية: الويب بس

- إحنا بنبني **الويب بس** (`apps/web` و`apps/partners` والداتابيز).
- **ممنوع** تعمل `apps/mobile` أو تثبّت أي حاجة Expo أو React Native، أو تكتب كود للموبايل.
- المطلوب بس إن الويب **ميقفلش الباب** على الموبايل بعدين:
  - منطق البيزنس في الداتابيز، مش في TanStack Start.
  - `packages/api` و`packages/shared` ميعملوش import لأي حاجة خاصة بالويب (زي `@tanstack/react-start` أو `window` أو `localStorage`).
- تطبيق الموبايل هيتعمل **بعد ما الويب يخلص**، بطلب صريح مني.

## التصميم

- **Design System:** `docs/design/design-system/` (الألوان، والخطوط، والمسافات، والـ radius، والـ components).
- **الشاشات الرئيسية:** `docs/design/screens/`.
- الـ tokens بتتحط **مرة واحدة** في Tailwind theme وCSS variables بتاعة shadcn في `packages/ui`، وكل الـ apps بتاخد منها.
- **ممنوع تخترع ألوان أو أحجام أو مسافات** من بره الـ Design System. لو محتاج حاجة مش موجودة، اسأل.
- الشاشات اللي ليها تصميم تتبني **مطابقة له**. والشاشات اللي ملهاش تصميم تتبني بنفس الستايل ومن نفس الـ components.
- التصميم معمول RTL. ولازم كمان يشتغل صح في الإنجليزي (LTR).
- **اللابتوب والموبايل بنفس الأهمية** في موقع الشركاء: كل شاشة تتبني وتتجرب على 360 و390 و1280 من الأول، وكل زرار ومعلومة موجودين على الاتنين. وتغيير عرض الشاشة ميمسحش اللي اتكتب في فورم.

## الأدوار والواجهات

| الدور | الواجهة |
|---|---|
| عميل | `apps/web` (ويب)، و`apps/mobile` (أندرويد) **بعد انتهاء الويب** |
| تاجر، مندوب، صنايعي، أدمن | `apps/partners` (ويب بس) |

## الـ Stack

- **Monorepo:** pnpm workspaces + Turborepo
- **Web:** TanStack Start (React + Vite + TanStack Router) + TypeScript strict
- **Mobile (بعد الويب):** Expo + Expo Router (للعميل بس)
- **Backend + DB:** Supabase (Postgres, Auth, RLS, Realtime, Edge Functions, pg_cron)
- **الصور والملفات:** **bunny.net** (Storage + CDN). **مش** Supabase Storage.
- **Data:** TanStack Query + route loaders | **State:** Zustand | **Forms:** React Hook Form + Zod
- **UI:** Tailwind CSS + shadcn/ui (Radix) + lucide-react + Motion + sonner + i18next
- **مش مستخدمين (لحد ما نقرر):** Google Maps، وPostGIS، وPWA، وبوابات الدفع

## هيكل المشروع

```
apps/web/         # العميل: TanStack Start + SSR
apps/partners/    # تاجر + مندوب + صنايعي + أدمن: TanStack Start
apps/mobile/      # تطبيق العميل: Expo. متتعملش دلوقتي
packages/shared/  # types, zod schemas, formatters (formatPrice ...)
packages/ui/      # shadcn components متظبطة RTL
packages/web-core/  # كود الويب المشترك بين الموقعين (الجلسة، وبيانات الصفحة، وSupabase clients، واللغة)
packages/api/     # supabase queries + query options (ويب + موبايل)
supabase/         # migrations, seed, functions
```

الكود جوه كل app مترتب حسب الـ feature: `features/cart` و`features/orders` و`features/stores`.

`packages/api` ميعملش import لأي حاجة خاصة بالويب أو الموبايل، والـ Supabase client بيتبعتله من بره.

كود الجلسة وبيانات الصفحة مكانه `packages/web-core` بس، مرة واحدة للموقعين.

## أين يوضع الكود (قاعدة أساسية)

| نوع الكود | المكان |
|---|---|
| قواعد البيزنس والكتابة الحساسة (طلب، قبول، تغيير حالة، تسويات، محافظ، كوبونات) | **Postgres Database Function** ← `supabase.rpc()` |
| خدمات خارجية أو secrets (Push، SMS) | **Supabase Edge Function** |
| مهام دورية (عمولة شهرية، اشتراكات، مهل) | **pg_cron** |
| عرض، SEO، cookies، حماية الصفحات | **TanStack Start server functions** |
| قراءة عادية محمية بـ RLS | supabase-js من الـ client |

**ممنوع** تحط منطق بيزنس في TanStack Start، لأن تطبيق الموبايل لازم يستخدم نفس المنطق.

## قواعد البيزنس اللي متتكسرش

- **المكان:** محافظة ← مركز ← منطقة (ولكل منطقة سعر توصيل). التاجر والمندوب والصنايعي مربوطين بمركز. العميل يشوف بس اللي في مركزه. ومفيش حاجة خاصة بمركز معين مكتوبة في الكود، كل حاجة من الداتابيز. وكل مركز ليه حالة: `hidden` أو `coming_soon` (الشركاء يسجلوا، والعميل ميطلبش) أو `active`.
- **الزائر** يتصفح ويضيف للسلة، بس **ميقدرش يطلب** من غير حساب. وبعد الدخول يرجع لنفس السلة.
- **السلة من تاجر واحد.** والطلب من محل مقفول ممنوع.
- **الفئات:** كل تاجر بيعمل فئات محله، وكل صنف لازم يبقى تحت فئة.
- **عروض التاجر** (خصم على صنف، أو فئة أو المحل، أو أوردر فوق مبلغ): **التاجر بيتحملها**، والسعر بعد العرض هو اللي العميل والمندوب بيدفعوه والعمولة بتتحسب عليه. والترتيب: أحسن عرض واحد على الصنف، وبعده عرض الأوردر، وبعده كوبون لفه، وبعده المحفظة. وكله بيتحسب في `place_order`.
- **المندوب:** أول واحد يقبل ياخد الأوردر (بيتحسم في الداتابيز). الحد الأقصى للأوردرات المفتوحة إعداد لكل مركز (افتراضي 2). المندوب يدفع للتاجر من جيبه ويحصّل من العميل، وعشان كده في حد أقصى لقيمة الأوردر لكل مركز. والتحقق من الحد الأقصى والرصيد بيتعمل في نفس الـ transaction بتاع القبول.
- **الفلوس:** عمولة التاجر نسبة شهرية (افتراضي 10%)، والمندوب رسم ثابت على كل أوردر، والصنايعي اشتراك شهري. ورسوم التوصيل كلها للمندوب.
- **المحافظ:** ledger بس، والرصيد = مجموع الحركات. ممنوع تعديل رصيد مباشرة. والشحن يدوي بموافقة الأدمن.
- خصومات العميل (محفظة أو كوبون) **تتعوض للمندوب** في محفظته أوتوماتيك. ورصيد العميل **لأوردرات المنتجات بس**، مش لطلبات الصنايعية.
- **المكافآت:** قواعد في الداتابيز يتحكم فيها الأدمن، ومفيش أرقام مكتوبة في الكود. بتتحسب على الأوردرات المكتملة (`delivered`) بس، وفوق حد أدنى للقيمة، ومتتصرفش مرتين لنفس الإنجاز. ومكافأة الدعوة للي بعت الكود بس، وبتنزل بعد أول أوردر مكتمل للشخص الجديد، مش عند التسجيل.
- **التقييمات:** بعد التسليم بس، ومرة لكل أوردر. تقييم المندوب يظهر للأدمن بس. والتاجر ميقدرش يمسح تقييم.
- **الخصوصية:** المندوب والصنايعي ميشوفوش اسم العميل ولا رقمه ولا عنوانه قبل ما يقبلوا. وعروض الأوردرات تتبعت من جدول أو view منفصل، مش من جدول الأوردرات. وبعد القبول يشوفوا الرقم والعنوان والطلب معاهم بس. والتاجر يشوف اسم العميل ومنطقته بس: لا رقم ولا عنوان ولا كوبون ولا محفظة. ومحادثة الروشتة للعميل وصيدليته والأدمن بس، ومفيهاش أرقام ولا لينكات. والسبب في إلغاء لفه لطلب صنعة للأدمن بس.
- **الإشعار بيظهر على شاشة مقفولة:** مفيهوش اسم عميل ولا رقم ولا عنوان ولا دوا ولا كلام محادثة ولا وصف مشكلة ولا سبب، لأي دور. واللي يوصله بيتحدد ساعة الإرسال. ولو الإشعار وقع، الأوردر بيكمّل.
- **التوصيل الفاشل:** الأقسام اللي بترجع، التاجر يرجّع الفلوس للمندوب. والمطاعم، لفه تعوض المندوب. والعميل يتسجل عليه في الحالتين.

## قواعد تقنية إلزامية

### الأمان
- RLS على **كل** جدول من أول migration.
- `service_role` key ميتحطش في أي frontend.
- على السيرفر: `getClaims()` أو `getUser()`، ومش `getSession()`.
- الأسعار تتحسب في الداتابيز، ومتتاخدش من الـ client أبدًا.
- `security definer` functions: `set search_path = ''` + تحقق من `auth.uid()` والدور.
- التحقق من الدور في الـ policies: `(select private.has_role('admin'))`. بتقرا من `profiles` مش من الـ JWT، وبترجع true للحساب الـ `active` بس.
- أي جدول أو function جديدة محتاجة `grant` صريح في الـ migration، لأن الصلاحيات الافتراضية مقفولة، حتى على `service_role`.
- أي جدول جديد الزائر بيقراه، أو الـ client بيكتب فيه مباشرة، يتضاف في قوايم `supabase/tests/00_guards.test.sql`.
- عمود للأدمن على جدول شريك بيعدّل فيه بيتغير بـ function بس، لأن الاتنين نفس الـ Postgres role. وجزء من صف مينفعش طرف يشوفه = جدول لوحده.
- أي كتابة مباشرة من الـ client على جدول لازم ترجّع الصف: `sendOne(client.from(…).update(…).select('id').single())`. الـ RLS مبيرفضش التعديل، بيرجّع 0 صفوف من غير خطأ، فالشاشة هتقول "اتحفظ" وهي متحفظتش.
- أي عمود فيه صورة: FK على `media(path)` + trigger `private.check_media`.
- حركات نهاية الأوردر بتتكتب في trigger واحد: `private.settle_order`. أي function بتقفل أوردر متكتبش حركات محفظة بنفسها. والمكافآت بتتصرف في `private.grant_rewards` بس، وفلوس الشكاوى في `resolve_complaint` بس، وخصم الاشتراك في `private.renew_subscription` بس.
- أي إشعار بيتكتب بـ `private.tell` بس، من trigger وجوه `exception when others`. ونوع جديد محتاج: سطر في `push_people` و`push_values`، ونصه في `supabase/functions/send-push/{ar,en}.json`، وصفحته في `routes.ts`، وشكله في الجرس في `packages/shared/src/notifications.ts`، وعلامته في `46_push_privacy.test.sql`. ونفس اللي بيتكتب بيظهر تحت الجرس (`public.notifications`)، ومحدش بيكتب في الجدول ده بنفسه.
- أي function بتخصم من محفظة تقفل صف `profiles` بتاع صاحبها (`for update`) قبل ما تقرا الرصيد.
- **bunny.net:** الرفع **من خلال Edge Function بس** (`upload-media`)، والـ AccessKey ميتحطش في أي frontend أبدًا. منطقتين: عامة (صور المحلات والأصناف) وخاصة (البطايق، والروشتات، وصور التحويلات والشكاوى) بـ Token Authentication ولينكات موقّعة بتخلص. والداتابيز بتخزن الـ path بس، مش اللينك كامل.
- `.env` وأي secrets ميتعملهمش commit. اعمل `.env.example` بس.

### الداتا
- الفلوس integer بالقروش (`*_cents`).
- `order_items` تسجل نسخة من الاسم والسعر والاختيارات.
- الحالات enums، والانتقالات بتتحقق منها في الداتابيز وتتسجل في history. الانتقالات المسموحة في triggers الـ `guard_*_status`، والـ function بتتحقق من مين بيعمل الانتقال.
- `timestamptz` UTC، والعرض بتوقيت القاهرة.
- كل تعديل = migration في `supabase/migrations`. وبعده اعمل generate للـ types.
- أخطاء الـ functions أكواد مش جمل: `raise exception 'invite_code_not_found' using errcode = 'P0001'`. والكود اللي المستخدم ممكن يشوفه يتضاف في `packages/shared/src/errors.ts`، ونصه في `errors` في ملفات الترجمة.

### اللغات والاتجاه
- اللغة من cookie أو `profiles.locale`، والافتراضي من إعدادات الأدمن. والسيرفر بيرندر `<html lang dir>` صح من أول مرة.
- تغيير اللغة من "حسابي" (والأدمن من "الإعدادات"). زرار اللغة في الصفحات اللي من غير حساب بس.
- **كل component لازم يشتغل صح في RTL و LTR.** مفيش اتجاه مكتوب ثابت.
- Tailwind logical properties بس: `ms-` `me-` `ps-` `pe-` `start-` `end-` `text-start`. **ممنوع** `ml-` `mr-` `pl-` `pr-` `left-` `right-` `text-left` `text-right`.
- الأيقونات اللي ليها اتجاه: `rtl:-scale-x-100`.
- حقول الموبايل والكوبون وكلمة السر: `dir="ltr"`. والنصوص اللي المستخدم بيكتبها: `dir="auto"`.
- الأرقام والعملة عن طريق `formatPrice` و`formatNumber` من `packages/shared` بس (أرقام لاتيني في اللغتين).
- كل النصوص في ملفات i18next، و**أي key جديد يتضاف في `ar.json` و`en.json` مع بعض**.
- محتوى الأدمن ليه `name_ar` و`name_en`. ومحتوى التاجر لغة واحدة، ومعاها اسم إنجليزي اختياري.

## Supabase: أونلاين بس، من غير Docker

- الجهاز 8 جيجا رام. **ممنوع** تشغّل `supabase start` أو Docker، أو تطلب تسطيبه. الشغل على مشروع التطوير الأونلاين `laffa-dev`.
- أي أمر محتاج Docker (زي `supabase test db` و`supabase db diff` و`supabase db pull`) ميتشغلش على الجهاز. اكتب الـ migrations بإيدك.
- اختبارات pgTAP بتتكتب في `supabase/tests` وبتشتغل في **GitHub Actions**. بعد الـ push، اتأكد إن الـ CI أخضر قبل ما تقول إن حاجة خلصت.
- التعديل في الداتابيز بـ migration + `pnpm supabase db push --remote` بس، مش من لوحة التحكم ولا بـ SQL مباشر (ولا من MCP). و migration اتطبقت متتعدلش.
- `pnpm supabase db reset --remote` بيمسح كل الداتا: على `laffa-dev` بس، و**اسألني الأول كل مرة**.
- **ممنوع** تربط الجهاز بمشروع production أو تنفذ عليه أي أمر.
- لو flag مش شغال في نسخة الـ CLI، راجع `pnpm supabase <command> --help`.
- الـ CLI متسطّب جوه المشروع (dev dependency)، فبيتشغّل بـ `pnpm supabase`. وأوامر الداتابيز (`db push` و`db reset` و`migration list` و`gen types`) بتروح للـ local افتراضيًا، فلازم معاها `--remote` عشان تشتغل على `laffa-dev`.

## الأوامر

```bash
pnpm install
pnpm dev
pnpm supabase link --project-ref <laffa-dev ref>   # مرة واحدة
pnpm supabase migration new <name>
pnpm supabase db push --remote                # يطبّق الـ migrations على laffa-dev
pnpm db:types                                 # يحدّث packages/shared/src/database.types.ts من laffa-dev
pnpm admin:grant +201XXXXXXXXX                # يخلي حساب متسجل أدمن. المفتاح في .env.admin
pnpm supabase db push --remote --include-seed # ومعاه البيانات التجريبية. laffa-dev بس. كل ملف seed بيتنفذ مرة واحدة
pnpm order:test new <تاجر> <عميل>             # أوردر وهمي على laffa-dev. و move بيمشّيه من غير شاشة المندوب، للتجربة
pnpm order:test month <تاجر>                  # بيرجّع أوردرات المحل شهر لورا ويطلّع كشف العمولة، للتجربة على laffa-dev
pnpm order:test subscription <صنايعي> <أيام>  # اشتراك الصنايعي يخلص بعد كام يوم، و0 بيجدده أو يوقفه دلوقتي. للتجربة على laffa-dev
pnpm supabase functions deploy <name> --use-api    # من غير Docker
pnpm push:keys                                # مفاتيح الإشعارات، مرة لكل مشروع. بيطبع العام بس، ومبيغيّرش مفتاح موجود
pnpm push:setup                               # يقول للداتابيز عنوان send-push وسره. بعد رفع الـ function
pnpm lint && pnpm typecheck && pnpm test
```

## Conventions

- TypeScript strict، ومفيش `any`. والإصدار مثبت على 6.0.3، لأن `typescript-eslint` بيدعم أقل من 6.1 بس.
- Zod schemas في `packages/shared` وتتشارك بين الويب والموبايل.
- `packages/api`: القراءة `xxxQuery(client)` بترجع `queryOptions`، والكتابة function عادية بترجع Promise والـ app بيحطها في `useMutation`.
- الفلاتر في الـ URL search params (`validateSearch` + Zod).
- **الكود والداتابيز بالإنجليزي** (أسماء الجداول والأعمدة والمتغيرات والـ functions والـ commits). **الواجهة بالعربي** من ملفات الترجمة.
- **الاختبارات:**
  - pgTAP لكل RLS policy وكل database function أساسية (إجباري).
  - Vitest للـ utils والـ logic في `packages/`.
  - Playwright لرحلة الطلب كاملة: عميل يطلب، تاجر يقبل، مندوب يوصّل.
  - `pnpm test:e2e` محتاج Supabase محلي، فبيشتغل في GitHub Actions بس.
- قبل ما تقول إن حاجة خلصت: شغّل lint وtypecheck وtests.

## طريقة الشغل

- قبل أي feature كبيرة: اكتب خطة واعرضها قبل الكود.
- لو قرار في التصميم اتغير أو قرار جديد اتاخد: حدّث `docs/ARCHITECTURE.md`، ولو بقى قاعدة لازم تتطبق دايمًا حدّث الملف ده كمان.
- لو حاجة في التصميم مش واضحة أو متعارضة: اسأل، متخمنش.
