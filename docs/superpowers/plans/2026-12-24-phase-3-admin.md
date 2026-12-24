# المرحلة 3 (الأدمن الأساسي) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** الشريك يبعت بياناته وصوره من موبايله، والأدمن يراجعها ويوافق أو يرفض، ويدير المكان والأقسام والبانرات والإعدادات من غير مبرمج.

**Architecture:** كل قرار (مين يقدّم، ومين يوافق، والفترة المجانية، وفتح مركز) في Postgres functions وtriggers. الموقع بيقرا بـ supabase-js من المتصفح تحت الـ RLS، والكتابة العادية للأدمن (أسماء، وأسعار، وبانرات) مباشرة على الجداول اللي الـ RLS بيسمحله بيها. وكود البيانات في `packages/api` من غير أي حاجة خاصة بالويب.

**Tech Stack:** Supabase Postgres 17، pgTAP، TanStack Start/Router/Query، React Hook Form + Zod، Tailwind + Radix، Vitest، Playwright. جديد: `date-fns` + `@date-fns/tz` (التواريخ، زي ARCHITECTURE قسم 13).

**Spec:** [2026-12-24-phase-3-admin-design.md](../specs/2026-12-24-phase-3-admin-design.md)، و`docs/ARCHITECTURE.md` (أقسام 2 لـ 4، و9، و11، و13 لـ 15)، و`CLAUDE.md`. والنصوص بالحرف في [2026-12-24-phase-3-texts.md](2026-12-24-phase-3-texts.md).

---

## 1. الحالة قبل البداية

- الـ CI أخضر على `main` (commit `714e5f8`)، و`laffa-dev` عليه نفس الـ 20 migration.
- رفع الصور منشور وشغال. **مفيش تعديل في الـ Edge Functions في المرحلة دي**، فمفيش نشر.
- الفرع: `feat/phase-3-admin`.

## 2. قرارك، واللي محتاجه منك

| # | الموضوع | ليه | الحل |
|---|---|---|---|
| 1 | ✅ اتوافق عليه: **شريك اختار شغل غلط وقت التسجيل** (مندوب داس "تاجر") | دلوقتي مفيش أي طريقة يرجع بيها، ورقمه بيتقفل على الدور الغلط | زرار "اخترت شغل غلط؟" في الفورم، شغال **قبل أول إرسال بس**. function صغيرة (`change_partner_role`)، في Task 2 و8 |
| 2 | **عنوان الـ Pull Zone العام** على bunny.net (زي `xxx.b-cdn.net`) | عشان صور البانرات تظهر. ده مش سر | تبعتهولي وقت Task 13 |
| 3 | **الدخول على `laffa-dev`** بحساب أدمن وحساب شريك تجريبي | التجربة الحقيقية في Task 8 و9 و15 | أنا أجهّز الشاشة، وإنت تكتب الباسورد |

## 3. كل شاشة بتعمل إيه

| الشاشة | المسار | بتعمل إيه |
|---|---|---|
| فورم الشريك | `/pending` و`/rejected` | لو الشريك لسه مبعتش بياناته، أو اترفض، بيظهر الفورم. التاجر: اسم المحل وقسمه وتليفونه ومكانه. المندوب: المركز و3 صور. الصنايعي: صنايعه والمركز و3 صور. الصورة بتترفع أول ما يختارها، مش عند الإرسال |
| تحت المراجعة | `/pending` | بعد الإرسال. زي الموجودة دلوقتي |
| التسجيلات | `/admin/partners` | 4 تابات: مستنية (الأقدم الأول)، ومتوافق عليها، ومرفوضة، وموقوفة. وعدد المستنيين في القايمة بيتحدث كل دقيقة |
| تفاصيل التسجيل | `/admin/partners/$partnerId` | البيانات والصور، و"وافق" أو "ارفض" بسبب. وبعد القرار اللي بعده يفتح لوحده على الكمبيوتر |
| الشريك بعد الموافقة | نفس المسار | المركز، والمنطقة والعمولة (تاجر)، أو الفترة المجانية (مندوب وصنايعي)، والإيقاف والرجوع |
| المكان | `/admin/places` و`/admin/places/$centerId` | المحافظات والمراكز، وجوه المركز: مناطقه وأسعارها، وأقسامه، وحدوده، وحالته |
| الأقسام والصنايع | `/admin/sections/$sectionId` و`/admin/trades/$tradeId` | الاسم واللون والأيقونة والترتيب والظهور |
| البانرات | `/admin/banners` و`/admin/banners/$bannerId` | النص باللغتين، والشكل، وبيفتح إيه، وفين، وإمتى، مع معاينة |
| الإعدادات | `/admin/settings` | 4 كروت، كل واحد بيتحفظ لوحده |
| المزيد | `/admin/more` | للموبايل: البانرات، والإعدادات، واللغة، والخروج |

`/admin` بيحوّل على `/admin/partners`. والإضافة في كل قايمة مسارها `new`.

## 4. الـ functions

كلهم `security definer` بـ `set search_path = ''`، إلا اللي مكتوب جنبه غير كده. و`grant execute` لـ `authenticated` بس. وأول فحص في كل function للأدمن: `private.has_role('admin')`، وإلا `not_allowed`.

### مين يناديها وبتتحقق من إيه

**`public.submit_partner_application`**: الشريك من الفورم.
```sql
(p_center_id bigint,
 p_section_id bigint default null, p_zone_id bigint default null,
 p_store_name text default null, p_store_phone text default null, p_store_address text default null,
 p_trade_ids bigint[] default null,
 p_id_card_front_path text default null, p_id_card_back_path text default null,
 p_selfie_path text default null, p_photo_path text default null)
returns void
```

| الفحص بالترتيب | الكود لو فشل |
|---|---|
| فيه جلسة وحساب مش محذوف. وبتقفل صف `profiles` (`for update`) | `not_authenticated` |
| تاجر أو مندوب أو صنايعي، وحالته `pending` أو `rejected` | `not_allowed` |
| مفيش طلب مستني مراجعة | `application_under_review` |
| المركز مش `hidden` | `center_not_available` |
| **تاجر:** القسم نوعه `products` وشغال ومتفعّل في المركز | `section_not_available` |
| **تاجر:** المنطقة مفتوحة وفي نفس المركز | `zone_not_available` |
| **تاجر:** الاسم 2 لـ 80، والتليفون `^\+?[0-9]{3,15}$`، والعنوان 3 لـ 200 | `store_name_invalid`، `store_phone_invalid`، `store_address_invalid` |
| **صنايعي:** صنعة واحدة على الأقل، وكلهم شغالين | `trades_missing` |
| **مندوب:** وش وضهر وصورة شخصية. **صنايعي:** ومعاهم `p_photo_path` | `photos_missing` |
| كل صورة بتاعته ونوعها صح ورفعها كمل (`private.check_media` الموجود) | `media_not_allowed` |

وبعدها: صف `stores` أو `drivers` أو `craftsmen` + `craftsman_trades` (إضافة، أو تعديل لو بيبعت تاني)، وصف `partner_applications` بـ `submitted_at = now()` ومن غير نتيجة قديمة، و`profiles.status = 'pending'`. وأي حاجة مش بتاعة دوره بتتجاهل: تاجر بعت بطاقة، متتسجلش.

**`public.my_partner_application()`**: الشريك وهو `pending` أو `rejected` بس، عشان الفورم يرجع مليان. بترجع صف واحد أو ولا حاجة: `submitted_at, reviewed_at, rejection_reason, center_id, section_id, zone_id, store_name, store_phone, store_address, trade_ids bigint[], id_card_front_path, id_card_back_path, selfie_path, photo_path`. السبب: الـ RLS بيقفل `stores` و`drivers` و`craftsmen` على غير الـ `active`، وده قرار محسوم.

**`public.change_partner_role(p_role public.app_role) returns void`**: الشريك وهو `pending` ومبعتش أي طلب قبل كده. الدور `merchant` أو `driver` أو `craftsman` بس، وإلا `role_not_allowed`. ولو بعت: `not_allowed`.

**`public.review_partner(p_profile_id uuid, p_submitted_at timestamptz, p_approve boolean, p_reason text default null) returns void`**: الأدمن.

| الفحص | الكود |
|---|---|
| الحساب شريك ومش محذوف، وليه طلب. وبتقفل صف `profiles` | `partner_not_found` |
| الحالة `pending`، والطلب متراجعش، و`submitted_at` هو نفس اللي الأدمن شايفه | `application_changed` |
| لو رفض: السبب 3 لـ 300 حرف بعد شيل المسافات | `reason_invalid` |

الموافقة: `profiles.status = 'active'`. ومندوب: `drivers.free_until`. وصنايعي: صف `craftsman_subscriptions` بـ `trial`. والتاريخ = النهارده بتوقيت القاهرة + `platform_settings.free_months`، لحد آخر اليوم. ولو `free_months = 0`: المندوب `null`، والصنايعي `now()`. الرفض: `status = 'rejected'` والسبب. وفي الحالتين `reviewed_at` و`reviewed_by`.

**`public.set_partner_terms(p_profile_id uuid, p_center_id bigint, p_zone_id bigint default null, p_commission_bps integer default null, p_free_until timestamptz default null) returns void`**: الأدمن. بتكتب الشروط كلها كل مرة، مش جزء منها.

| الفحص | الكود |
|---|---|
| شريك حالته `active` أو `suspended` | `partner_not_found` |
| المركز موجود (المخفي مسموح للأدمن) | `center_not_available` |
| تاجر: المنطقة في المركز، ومفتوحة لو اتغيرت | `zone_not_available` |
| تاجر والمركز اتغيّر: قسمه متفعّل في المركز الجديد | `section_not_available` |
| العمولة 0 لـ 10000، أو `null` = الافتراضي (صف `store_terms` يتمسح) | `commission_invalid` |
| صنايعي: التاريخ إجباري، واشتراكه `trial` | `date_invalid` |

**`public.set_account_status(p_profile_id uuid, p_status public.account_status) returns void`**: الأدمن. من `active` لـ `suspended` والعكس بس، ولأي دور غير `admin`. أي حاجة تانية `not_allowed`، وحساب مش موجود أو محذوف `partner_not_found`. نفس الحالة تاني = نجاح من غير تغيير. والإيقاف بيخلي المندوب والصنايعي "مش متاح"، عشان لما يرجع ميستقبلش أوردر من غير ما يعرف.

**`public.reorder(p_list public.ordered_list, p_ids bigint[]) returns void`**: الأدمن. `ordered_list` = `sections, trades, banners`. بتكتب `position` = المكان في القايمة، في عملية واحدة. `security invoker` + فحص الدور. رقم مش موجود بيتجاهل.

### Triggers وصلاحيات

| الاسم | بيعمل إيه |
|---|---|
| `private.set_slug()` على `governorates, centers, sections, trades` (before insert) | الأدمن ميكتبش slug. لو فاضي، بيتعمل من `name_en`: `New Center` ← `new-center`، ولو موجود `new-center-2`، ولو مفيهوش حروف لاتيني `item`. والعمود بقى `default ''` |
| `private.guard_open_center()` على `centers` و`zones` | مركز بيتحول لـ `active` (أو بيتضاف `active`) من غير منطقة مفتوحة، أو آخر منطقة مفتوحة في مركز `active` بتتقفل أو بتتمسح أو بتتنقل: `center_needs_zone`. وتعديل المنطقة بيقفل صف المركز، عشان أدمنين ميقفلوش آخر منطقتين في نفس اللحظة |
| صلاحية التعديل على `sections` | أعمدة محددة، من غير `kind` و`slug` |
| index على `partner_applications (submitted_at)` | قايمة التسجيلات |

مركز القوصية على `laffa-prod` هيبدأ `active` من غير مناطق (من migration قديمة)، وده مسموح: الـ trigger بيمنع التحويل الجديد بس.

## 5. الاختبارات

| النوع | الملفات |
|---|---|
| pgTAP (في الـ CI) | `20_partner_application`، `21_partner_admin`، `22_admin_catalog`. الحالات بالتفصيل في Task 2 و3 و4 |
| Vitest | الـ schemas، والمبالغ والتواريخ، وتصغير الصورة، والرفع، وكل query وكتابة في `packages/api`، والـ components، والشاشات في `apps/partners` |
| Playwright (في الـ CI) | مندوب يقدّم بالصور ← الأدمن يرفض بسبب ← يصلّح ويبعت ← الأدمن يوافق ← المندوب يدخل لوحته. وتاجر يقدّم. وأدمن يفتح مركز جديد من الصفر |
| تجربة حقيقية على `laffa-dev` | Task 15، بصور وهمية |

**الـ e2e مفيهوش bunny.net:** `edge-runtime` مش شغال في الـ CI. الاختبار بيرد مكان `upload-media` بـ `page.route`: ينادي `create_media` بـ token المستخدم، و`confirm_media` بالمفتاح السري، ويرجّع الـ path. فكل قواعد الداتابيز بتتجرب، والتخزين نفسه بيتجرب في Task 15.

## 6. المتأجل

| الموضوع | المرحلة |
|---|---|
| مسح الصور القديمة من bunny.net (زي بطاقة اتبدلت بعد رفض) | 4 |
| اللوجو والغلاف والمواعيد والاسم الإنجليزي للمحل | 4 |
| متابعة عروض التجار وإيقافها | 4 |
| عرض البانرات والأقسام عند العميل | 5 |
| شاشة العملاء (إيقاف، وعدد الأوردرات الفاشلة)، وأوردرات مندوب موقوف ومعاه أوردر | 6 |
| الكوبونات وبانر الكوبون، والمكافآت، والشحن، والتقييمات والشكاوى عند الأدمن | 7 |
| تعديل اشتراك صنايعي بعد الفترة المجانية | 9 |
| إشعار للشريك لما يتوافق عليه أو يترفض | 10 |
| بحث في التسجيلات بالاسم أو الرقم | لما العدد يكبر |

---

## Global Constraints

- ممنوع Docker أو `supabase start` على الجهاز. pgTAP والـ e2e في GitHub Actions بس.
- الداتابيز بـ migration + `pnpm supabase db push --remote` بس. migration اتطبقت متتعدلش.
- 🔒 = اسأل المستخدم واستنى موافقته: تطبيق migration على `laffa-dev`، ونشر function، وحفظ secret، ودمج PR.
- صور وهمية بس. ممنوع بطاقة حقيقية على `laffa-dev`. والباسورد المستخدم هو اللي بيكتبه.
- أخطاء الـ functions أكواد بـ `errcode = 'P0001'`، وكل كود في `errors.ts` و`errors` في الملفين.
- النصوص من ملف النصوص بالحرف. كل key في `ar.json` و`en.json` مع بعض. مفيش نص جوه component.
- ألوان وأحجام الـ Design System بس. logical properties بس. كل شاشة RTL وLTR، وعرض 360 و390 و1280.
- نص المستخدم في `<bdi>`. حقول الموبايل والأرقام `dir="ltr"`، والنص الحر `dir="auto"`.
- `packages/api` و`packages/shared` من غير `window` أو `document` أو `localStorage` أو أي حاجة خاصة بالويب.
- الفلوس بالقروش، والنسب `*_bps`. الفلاتر في الـ URL بـ Zod. مفيش `any`.
- الأرقام والعملة بـ `formatNumber` و`formatPrice` بس.
- إصدارات المكتبات مثبتة بالظبط، وعمرها أكتر من 24 ساعة.
- قبل كل commit: `pnpm lint && pnpm typecheck && pnpm test`. ومتبدأش المرحلة 4.

## Review Focus

1. **الموبايل قفل الصفحة والكاميرا مفتوحة:** يرجع يلاقي اللي كتبه والصور اللي اترفعت (Task 8).
2. **الرد ضاع بعد الإرسال وداس تاني:** يوصل لـ"تحت المراجعة"، مش رسالة خطأ (Task 8).
3. **الأدمن وافق من تابين أو داس مرتين:** الفترة المجانية بتتحسب مرة، والتاني يشوف إن الطلب اتراجع (Task 3، Task 9).
4. **جلسة الأدمن انتهت أو صلاحيته اتشالت والصفحة مفتوحة:** الحفظ يقول خطأ، ومش "اتحفظ" (Task 6).
5. **صورة المتصفح مش قادر يفتحها (HEIC)، أو متصفح مبيعملش WebP:** رسالة واضحة، أو JPEG (Task 1).

---

## خريطة الملفات

```
supabase/migrations/<ts>_partner_application.sql, <ts>_partner_admin.sql, <ts>_admin_catalog.sql
supabase/tests/20_partner_application.test.sql, 21_partner_admin.test.sql, 22_admin_catalog.test.sql

packages/shared/src/{errors,money,percent,dates,media,icons}.ts
packages/shared/src/schemas/{application,admin}.ts
packages/api/src/{media,application,places,partners,catalog,banners,settings}.ts
packages/web-core/src/lib/{limited-fetch,shrink-image,use-supabase,bootstrap-client}.ts
packages/ui/src/components/{sheet,confirm-sheet,select-field,textarea,switch,tabs,chips,segmented,notice,
                            upload-field,brand-icon,section-tile,icon-picker,color-picker,banner-slide,unit-input}.tsx

apps/partners/src/features/application/     # الفورم، والمسودة، والرفع
apps/partners/src/features/admin/shell/     # القايمة الجانبية، والشريط السفلي، وSplit (قايمة وتفاصيل)
apps/partners/src/features/admin/{partners,places,catalog,banners,settings}/
apps/partners/src/routes/_app/admin/…       # كل route رفيع: search params + component من features
e2e/{application,admin}.spec.ts
```

---

### Task 1: رفع الصور من المتصفح

**Files:**
- Modify: `packages/web-core/src/lib/limited-fetch.ts`, `bootstrap-client.ts`, `packages/web-core/README.md`, `packages/api/src/index.ts`, `client.ts`, `fake-client.ts`
- Create: `packages/web-core/src/lib/{shrink-image,use-supabase}.ts`, `packages/api/src/media.ts`, `packages/shared/src/media.ts` (كل واحد ومعاه `*.test.ts`)

**Interfaces:**
- Produces: `shrinkImage(file: Blob): Promise<Blob>`
- Produces: `uploadMedia(client: LaffaClient, input: { kind: MediaKind; file: Blob; signal?: AbortSignal }): Promise<string>` بترجع الـ path
- Produces: `signedMediaQuery(client: LaffaClient, path: string)` ← `queryOptions<string>`، `staleTime` و`gcTime` 9 دقايق
- Produces: `publicImageUrl(host: string, path: string): string`
- Produces: `useSupabase(): LaffaClient` (المتصفح بس، من `useSite().supabase()`)
- Produces: `requireUser(client, userId)` متنقلة من `auth.ts` لـ `client.ts`، ومعاها `sendOne(request)`: لو مفيش ولا صف رجع (`PGRST116`) ترمي `not_allowed`

- [ ] **Step 1: اكتب الاختبارات**

| الاختبار | المتوقع |
|---|---|
| `limitedFetch` على `…/functions/v1/upload-media` | لسه شغال بعد 89 ثانية، وبيقف بعد 91. وأي لينك تاني زي ما هو: 20 |
| `shrinkImage` لصورة 4000×3000 | canvas ‏1600×1200، والنوع `image/webp` بجودة 0.82 |
| صورة 800×600 | نفس المقاس، ومتعاد كتابتها برضه (عشان مكان التصوير المتسجل جوه الصورة يتشال) |
| المتصفح رجّع PNG بدل WebP | `image/jpeg` بجودة 0.85 على خلفية بيضا |
| `createImageBitmap` فشلت | `AppError('file_type_not_supported')` |
| الناتج أكبر من 5242880 | `AppError('file_too_large')` |
| `uploadMedia` ناجح | `FormData` فيها `kind` و`file`، وبترجع الـ path |
| رد `{ "code": "too_many_uploads" }` بـ 429 / 401 من غير code / مفيش نت / اتلغى | `too_many_uploads` / `not_authenticated` / `network` / `network` |
| `forgetProfile` | كل queries غير `bootstrap` بتتمسح من الذاكرة، عشان حساب ميشوفش بيانات اللي قبله |

- [ ] **Step 2:** `pnpm test`. المتوقع: يقعوا لأن الملفات مش موجودة.
- [ ] **Step 3:** اكتب الكود. حد الرفع 90 ثانية: 30 لـ bunny.net، والباقي لنت ضعيف. حدّث تعليق `limited-fetch.ts` و"The fragile spot" في الـ README.
- [ ] **Step 4:** `pnpm lint && pnpm typecheck && pnpm test`. المتوقع: أخضر. Commit: `Upload photos from the browser with their own time limit`.

---

### Task 2: `submit_partner_application`

**Files:** Create: `<ts>_partner_application.sql`, `supabase/tests/20_partner_application.test.sql`. Modify: `errors.ts`, `errors` في `packages/shared/src/i18n/{ar,en}.json`.

**Interfaces:**
- Produces: `submit_partner_application`, `my_partner_application`, `change_partner_role` (قسم 4).
- Produces: كل أكواد `errors` في ملف النصوص، مرة واحدة هنا.

- [ ] **Step 1:** Commit للتصميم والخطة والنصوص والصور. Push، وافتح draft PR.
- [ ] **Step 2: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| تاجر `pending` ببيانات صح | صف `stores` بنفس البيانات، و`partner_applications` من غير صور، والحالة `pending` |
| نفس التاجر وبعت paths بطاقة | مش متسجلة |
| مندوب بـ 3 صور | `drivers` بـ `is_available = false` و`free_until` فاضي |
| صنايعي بصنعتين (واحدة متكررة) و4 paths | `craftsmen.photo_path`، وصفين في `craftsman_trades`، ومن غير `craftsman_subscriptions` |
| الإرسال مرة تانية قبل المراجعة | `application_under_review` |
| مرفوض بيبعت تاني بمركز وصنايع مختلفة | `pending`، والسبب والمراجعة القديمة فاضيين، والصنايع الجديدة بس |
| تاجر مرفوض بيبعت تاني بقسم مختلف | نفس صف المحل متعدّل، ومحل واحد بس |
| عميل، وأدمن، وشريك `active`، و`suspended`، و`incomplete` | `not_allowed` |
| من غير جلسة / حساب محذوف / `anon` | `not_authenticated` / `not_authenticated` / `42501` |
| مركز `hidden` / مش موجود / `null` | `center_not_available` |
| مركز `coming_soon` فيه منطقة مفتوحة | يتقبل |
| قسم `service` / مقفول / مش متفعّل في المركز | `section_not_available` |
| منطقة مقفولة / من مركز تاني | `zone_not_available` |
| اسم مسافات بس / تليفون فيه حروف / عنوان حرفين | الكود بتاع كل واحد |
| صنايع فاضية / صنعة مقفولة | `trades_missing` |
| مندوب من غير ضهر البطاقة / صنايعي من غير `p_photo_path` | `photos_missing` |
| بطاقة بتاعة حساب تاني / نوعها `selfie` / رفعها مكملش | `media_not_allowed`، ومفيش أي صف اتكتب |
| `my_partner_application` لشريك باعت / لسه مبعتش / `active` / عميل | بياناته كلها / 0 صفوف / 0 / 0 |
| `change_partner_role` قبل الإرسال / بعده / لدور `admin` أو `customer` / من عميل | يتغيّر / `not_allowed` / `role_not_allowed` / `not_allowed` |

- [ ] **Step 3:** Push. المتوقع: `20` يقع لأن الـ function مش موجودة.
- [ ] **Step 4:** اكتب الـ migration والأكواد. Push، و`gh run download -n database-types`، وانقله لـ `packages/shared/src/database.types.ts`. المتوقع: أخضر.
- [ ] **Step 5:** Commit: `Let partners send their application`.

---

### Task 3: `review_partner` و`set_partner_terms` و`set_account_status`

**Files:** Create: `<ts>_partner_admin.sql`, `supabase/tests/21_partner_admin.test.sql`.

**Interfaces:** Consumes: Task 2. Produces: الـ 3 functions (قسم 4)، والـ index على `submitted_at`.

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| موافقة على مندوب، و`free_months = 2` | `active`، و`free_until` = أول لحظة في اليوم اللي بعد (النهارده + شهرين) بتوقيت القاهرة، و`reviewed_by` الأدمن |
| موافقة على صنايعي | اشتراك `trial` بنفس التاريخ |
| موافقة على تاجر | `active`، ومن غير فترة مجانية. والزائر يشوف محله |
| `free_months = 0` | المندوب `null`، والصنايعي `now()` |
| موافقة تانية على نفس الطلب | `application_changed`، و`free_until` زي ما هو |
| `p_submitted_at` قديم (الشريك بعت تاني) | `application_changed` |
| رفض بسبب / من غير سبب / بمسافات بس | `rejected` والسبب متسجل / `reason_invalid` / `reason_invalid` |
| شريك مبعتش طلب، وعميل، ورقم مش موجود | `partner_not_found` |
| تاجر، ومندوب، وأدمن موقوف ينادوا أي واحدة من التلاتة | `not_allowed` |
| `anon` ينادي أي واحدة | `42501` |
| عمولة 1500 / `null` / 10001 / سالب | صف `store_terms` / الصف يتمسح / `commission_invalid` / `commission_invalid` |
| نقل تاجر لمركز فيه قسمه ومنطقة منه / منطقة من مركز تاني / قسمه مش متفعّل هناك | يتقبل / `zone_not_available` / `section_not_available` |
| حفظ تاجر من غير تغيير ومنطقته اتقفلت | يتقبل |
| `p_free_until` لمندوب: تاريخ / `null`. ولصنايعي `null` | يتسجل / يتسجل / `date_invalid` |
| شروط لشريك `pending` | `partner_not_found` |
| إيقاف تاجر `active` | `suspended`، والزائر ميشوفش محله |
| إيقاف مندوب متاح ثم رجوعه | `active` و`is_available = false` |
| إيقاف عميل | يتقبل |
| إيقاف أدمن / نفسه / شريك `pending` / تحويل لـ `rejected` | `not_allowed` |
| إيقاف واحد موقوف | نجاح، ومن غير تغيير |

- [ ] **Step 2:** Push. المتوقع: `21` يقع. **Step 3:** اكتب الـ migration، والـ types من الـ CI. المتوقع: أخضر.
- [ ] **Step 4:** Commit: `Let admins review, suspend and set the terms of partners`.

---

### Task 4: قواعد المكان والأقسام

**Files:** Create: `<ts>_admin_catalog.sql`, `supabase/tests/22_admin_catalog.test.sql`. Modify: `07_locations.test.sql`, `08_sections.test.sql` (المراكز التجريبية تتضاف `hidden`، وبعدها المناطق، وبعدها `active`).

**Interfaces:** Produces: `public.ordered_list`، `reorder`، والـ triggers والصلاحيات (قسم 4). و`slug` بقى اختياري في الـ types.

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| مركز `New Center!` من غير slug / تاني بنفس الاسم / اسم إنجليزي `١٢` / slug مكتوب | `new-center` / `new-center-2` / `item` / زي ما هو |
| نفس الكلام على محافظة وقسم وصنعة | slug لكل واحد |
| مركز من غير مناطق، أو كلها مقفولة، يبقى `active` | `center_needs_zone` |
| يضيف منطقة ويحوّله `active` / يحوّله `coming_soon` من غير مناطق | يتقبل / يتقبل |
| آخر منطقة مفتوحة في مركز `active`: تتقفل / تتمسح / تتنقل | `center_needs_zone` |
| منطقة من اتنين تتقفل، وآخر منطقة في مركز `coming_soon` تتقفل | يتقبل |
| تعديل سعر آخر منطقة، أو حد في مركز `active` | يتقبل |
| أدمن يغيّر `sections.kind` أو `slug` / الاسم واللون | `42501` / يتقبل |
| `reorder('sections', …)` معكوسة | `position` بالترتيب الجديد |
| `reorder` فيها رقم مش موجود / من تاجر / من `anon` | الباقي يترتب / `not_allowed` / `42501` |

- [ ] **Step 2:** Push. المتوقع: `22` يقع. **Step 3:** اكتب الـ migration، والـ types من الـ CI. المتوقع: كل الملفات من `00` لـ `22` أخضر.
- [ ] **Step 4:** Commit: `Protect open centers and name places by themselves`.

---

### Task 5: المراجعة المستقلة والتطبيق على `laffa-dev`

- [ ] **Step 1:** مراجع مستقل (superpowers:requesting-code-review) على الـ migrations التلاتة واختباراتهم، ضد أقسام 4 و"Review Focus" هنا وجدول الصلاحيات في خطة المرحلة 2. السؤال الأساسي: مين يقدر يوصل لحاجة مش بتاعته، أو يعدّي مراجعة الأدمن؟
- [ ] **Step 2:** صلّح، واختبار لكل مشكلة. CI أخضر.
- [ ] **Step 3:** `pnpm supabase migration list --remote` و`pnpm supabase db push --remote --dry-run`. المتوقع: الـ 3 الجداد بس.
- [ ] **Step 4:** 🔒 اعرض النتيجة على المستخدم، واستنى موافقته. وبعدها `pnpm supabase db push --remote`.
- [ ] **Step 5:** `pnpm db:types`، و`git diff` يطلع فاضي. وراجع الـ Advisors.

---

### Task 6: الـ schemas والقراءة والكتابة

**Files:** Create: `packages/shared/src/{percent,dates,icons}.ts`, `schemas/{application,admin}.ts`, `packages/api/src/{application,places,partners,catalog,banners}.ts`. Modify: `money.ts`, `packages/api/src/{settings,fake-client,index}.ts`, `i18n.test.ts`، والنصوص المشتركة. كل ملف ومعاه اختباره.

**Interfaces (Produces):**

`packages/shared`:
- `parsePrice(text: string): number | null` بالقروش. و`parsePercent(text: string): number | null` بالـ bps، و`formatPercent(bps: number): string`
- `formatDate(iso: string, locale: Locale): string`، و`formatDateTime`
- `cairoDayStart(day: string): string`، و`cairoDayEnd(day: string): string`، و`cairoDayOf(iso: string): string`، و`cairoLastDayOf(endIso: string): string`. اليوم `YYYY-MM-DD`، والنهاية = بداية اليوم اللي بعده
- `timeAgo(iso: string, now: number): { unit: 'now' | 'minutes' | 'hours' | 'days'; count: number } | null`، و`null` بعد 6 أيام
- `ICON_NAMES` (60 اسم، منهم كل أيقونات البيانات الأولية) و`type IconName`
- `applicationSchema(role)`، `zoneSchema`، `centerSchema`، `centerLimitsSchema`، `governorateSchema`، `sectionSchema`، `tradeSchema`، `bannerSchema`، و4 schemas للإعدادات، و`rejectionSchema`، و`termsSchema(role)`. رسايلهم أكواد `AppErrorCode`

`packages/api` (كل قراءة `queryOptions`، وكل كتابة Promise):
- `application.ts`: `myApplicationQuery(client, userId)`، `applicationChoicesQuery(client)` (مراكز ومناطق وأقسام وصنايع)، `submitApplication(client, userId, input)`، `changePartnerRole(client, userId, role)`
- `partners.ts`: `partnersQuery(client, tab)` (`infiniteQueryOptions`، 30 في الصفحة، بـ `submitted_at` مش بـ offset)، `partnerQuery(client, id)`، `waitingCountQuery(client)` (`refetchInterval` دقيقة)، `reviewPartner`، `setPartnerTerms`، `setAccountStatus`
- `places.ts`: `placesQuery`، `centerQuery(client, id)`، `saveGovernorate`، `saveCenter`، `saveCenterLimits`، `setCenterStatus`، `saveZone`، `setZoneOpen`، `setCenterSection`
- `catalog.ts`: `sectionsQuery`، `tradesQuery`، `saveSection`، `saveTrade`، `reorder(client, list, ids)`
- `banners.ts`: `bannersQuery`، `bannerStoresQuery`، `saveBanner`، `deleteBanner`، `bannerState(banner, now)`
- `settings.ts`: `platformSettingsQuery`، `saveGeneralSettings`، `savePlatformSettings`

- [ ] **Step 1: اكتب الاختبارات**

| الاختبار | المتوقع |
|---|---|
| `parsePrice`: `15`، `15.5`، `١٥٫٥`، ` 1,000 ` | 1500، 1550، 1550، 100000 |
| `parsePrice`: فاضي، `-5`، `15.555`، `abc` | `null` |
| `parsePercent('12.5')` / `'100.01'` | 1250 / `null` |
| `cairoDayStart('2026-12-24')` / `('2027-07-01')` (توقيت صيفي) | `2026-12-23T22:00:00.000Z` / `2027-06-30T21:00:00.000Z` |
| `cairoLastDayOf(cairoDayEnd('2027-02-24'))` | `2027-02-24` |
| `formatDate` لـ 24 فبراير 2027 | `24 فبراير 2027`، `24 Feb 2027` |
| `applicationSchema('merchant')` بتليفون `٠٨٨ ٢٣٤ ٥٦٧٨` | `0882345678` |
| `applicationSchema('driver')` من غير صورة | `photos_missing` على الصورة نفسها |
| `bannerSchema`: علامة بالعربي بس / نهاية قبل البداية / لا أيقونة ولا صورة | `both_languages` / `date_order_invalid` / `choice_required` |
| أي كتابة مباشرة للأدمن رجعت 0 صفوف | `not_allowed`، ومش نجاح |
| أي كتابة للشريك والجلسة بقت لحد تاني | `not_authenticated`، ومفيش طلب اتبعت |
| `partnersQuery` | المستنية بالأقدم، والباقي بالأحدث، والصفحة التانية بعد آخر `submitted_at` |
| `reviewPartner` | `p_submitted_at` زي ما جه بالحرف (من غير `Date`، عشان أجزاء الثانية متضيعش) |
| `i18n.test`: مفاتيح الجمع | المقارنة بين اللغتين من غير `_one` و`_few`…، وكل لغة فيها صيغ الجمع اللي محتاجاها |

- [ ] **Step 2:** `pnpm test`، المتوقع: يقعوا. **Step 3:** ثبّت `date-fns` و`@date-fns/tz`، واكتب الكود. **Step 4:** أخضر. Commit: `Add the admin and application data layer`.

---

### Task 7: الـ components الجديدة

**Files:** Create: الـ components في خريطة الملفات. Modify: `components.test.tsx`, `apps/web/src/features/dev/ui-gallery.tsx`.

**Interfaces (Produces):** props اللي شاشتين أو أكتر بتستخدمها:
- `Sheet({ open, onOpenChange, title, hint?, closeLabel, children })`: من تحت على الموبايل، وفي النص من `md`
- `ConfirmSheet({ …Sheet, confirmLabel, cancelLabel, danger?, pending, error?, onConfirm })`
- `SelectField<T>({ value, onChange, options: { value: T; label: string; extra?: string }[], placeholder, title, closeLabel })`: شكل الحقل، وبيفتح `Sheet` فيه `RadioGroup`
- `UploadField({ label, hint, icon, state: { status: 'empty' | 'running' | 'done' | 'failed'; previewUrl?: string; error?: string }, onPick(file: File), onRemove(), texts })`
- `Switch({ checked, onCheckedChange, label, pending? })`، `Chips`، `Segmented`، `Tabs`، `Notice({ tone: 'error' | 'warning' | 'info', title?, children })`
- `BrandIcon({ name })`: اسم مش معروف بيرسم `store`. و`SectionTile({ color, icon, size })`
- `BannerSlide({ banner, imageUrl? })`: 2:1، بمقاسات `customer-banner-carousel.png`، والمرحلة 5 هتستخدمه

- [ ] **Step 1: اكتب الاختبارات:** `SelectField` بيتفتح ويتقفل بالكيبورد والـ focus بيرجع للحقل · `UploadField`: كل حالة بنصها، والاختيار من الكيبورد، واختيار نفس الملف تاني بعد الشيل بينادي `onPick` · `Switch` المعلّق ميستقبلش ضغطة تانية · `BrandIcon` فيها كل `ICON_NAMES` · `BannerSlide` لون النص لكل لون من الخمسة · `ConfirmSheet` مبتتقفلش والطلب شغال.
- [ ] **Step 2:** يقعوا، اكتبهم، أخضر.
- [ ] **Step 3:** ضيفهم في `/dev/ui` بكل حالاتهم، وراجعهم في المتصفح عربي وإنجليزي على 390 و1280، ضد `design-tokens.md` والصور. Commit: `Add the form and dashboard components`.

---

### Task 8: فورم الشريك

**Files:** Create: `apps/partners/src/features/application/{application-page,application-form,application-draft,use-photo-upload}.ts(x)`, `e2e/application.spec.ts`. Modify: `routes/{pending,rejected}.tsx`, `features/review-page.tsx`, `routes.test.tsx`, `e2e/{helpers,partners.spec}.ts`، والنصوص.

**Interfaces:**
- Consumes: Task 1, 6, 7.
- Produces: `usePhotoUpload({ kinds: MediaKind[] })`: بتصغّر مرة وترفع نفس الصورة لكل نوع (`['selfie', 'craftsman_photo']` للصنايعي)، والبانرات هتستخدمها.
- Produces في `e2e/helpers.ts`: `fakeUploads(page)`، و`submitMerchant(phone)`.

- [ ] **Step 1: اكتب الاختبارات** (jsdom، والـ API مستبدل):

| الحالة | المتوقع |
|---|---|
| `pending` ومبعتش / `pending` وبعت / `rejected` | الفورم / "حسابك تحت المراجعة" / الفورم مليان ومعاه السبب |
| تاجر / مندوب / صنايعي | الحقول بتاعته بس |
| تاجر، ومركز من غير مناطق مفتوحة | المركز مش في القايمة. ومندوب يشوفه |
| تغيير المركز بعد اختيار المنطقة | المنطقة والقسم بيفضوا لو مش في المركز الجديد |
| إرسال والصورة بترفع | "استنى لما الصور ترفع."، ومفيش طلب |
| رفع فشل ← ضغطة | نفس الصورة بتترفع تاني من غير اختيارها |
| الصفحة اتقفلت واتفتحت (Review Focus 1) | الحقول والصور المرفوعة رجعت من `sessionStorage`، بمفتاح فيه رقم الحساب. وبتتمسح بعد الإرسال وبعد الخروج |
| الإرسال رجع `application_under_review` (Review Focus 2) | "حسابك تحت المراجعة" |
| `not_authenticated` | الرسالة، واللي مكتوب لسه موجود |
| تحميل البيانات فشل | رسالة و"جرّب تاني"، ومش فورم فاضي |
| "اخترت شغل غلط؟" | ظاهر قبل أول إرسال بس، والاختيار الجديد بيغيّر الفورم، والمسودة القديمة بتتمسح |

- [ ] **Step 2:** يقعوا، اكتب الكود، أخضر. القراءة بـ `useQuery` من المتصفح ومعاها `Skeleton`، والسيرفر مبيقراش بيانات الشريك. وتحت زرار الإرسال `ghost`: "اخرج".
- [ ] **Step 3: e2e:** مندوب جديد يسجل ← الفورم ← 3 صور PNG متعملة في الاختبار ← "تحت المراجعة"، والملفات اللي وصلت WebP وعرضها ≤ 1600. وتاجر جديد من غير صور. عدّل اختبار "a new driver waits for approval" عشان يعدّي على الفورم.
- [ ] **Step 4:** راجع في المتصفح ضد `partners-application-form.png`، عربي وإنجليزي، 360 و390.
- [ ] **Step 5:** Commit: `Add the partner application form`. **وقفة: اعرض الفورم الحقيقي على المستخدم.**

---

### Task 9: هيكل الأدمن والتسجيلات

**Files:** Create: `features/admin/shell/{admin-shell,split,more-page}.tsx`, `features/admin/partners/{partner-list,partner-review,reject-sheet,private-photo}.tsx`, `routes/_app/admin/{route,index,more,partners,partners.$partnerId}.tsx`, `e2e/admin.spec.ts`. Delete: `routes/_app/admin.tsx`. Modify: `area-page.tsx`, `routes.test.tsx`, `guard.test.ts`, `e2e/partners.spec.ts`.

**Interfaces (Produces):**
- `AdminShell`: القايمة الجانبية من `lg`، والشريط السفلي تحتها
- `Split({ list, detail, empty })`: الاتنين جنب بعض من `lg`. وتحتها القايمة، أو التفاصيل لو فيه عنصر مفتوح
- `PrivatePhoto({ path, label })`: لينك موقّع، وضغطة بتكبّر، و"جرّب تاني" لو فشل أو خلص
- Search params: `partnersSearch = z.object({ tab: z.enum(['waiting','active','rejected','suspended']).catch('waiting') })`

- [ ] **Step 1: اكتب الاختبارات:** `/admin` بيفتح التسجيلات · التاب من الـ URL، وقيمة غلط = المستنية · تاجر بصوره (مفيش)، ومندوب 3، وصنايعي 3 وصنايعه · موافقة ← اللي بعده بيتفتح والعدد بينقص، وآخر واحد ← الشاشة الفاضية · زرار "وافق" بيقف والطلب شغال · رفض من غير سبب ← `reason_invalid` · ضغطة على سبب جاهز بتكتبه وينفع يتعدّل · أسباب الصور متظهرش للتاجر، وأسباب المحل للتاجر بس · `application_changed` (Review Focus 3) ← الرسالة والطلب بيتحمّل من جديد · الشريط السفلي على 390 والجانبي على 1280.
- [ ] **Step 2:** يقعوا، اكتب الكود، أخضر.
- [ ] **Step 3: e2e:** الرحلة الكاملة في قسم 5: رفض بسبب، وتصليح، وموافقة، والمندوب في لوحته.
- [ ] **Step 4:** راجع ضد `admin-registrations-*.png` باللغتين. Commit: `Add the admin dashboard and the review of partners`. **وقفة: اعرض الشاشة الحقيقية على المستخدم.**

---

### Task 10: الشريك بعد الموافقة

**Files:** Create: `features/admin/partners/{partner-terms,status-actions}.tsx` واختباراتهم. Modify: `partners.$partnerId.tsx`.

- [ ] **Step 1: اكتب الاختبارات:** تاجر: المركز والمنطقة والعمولة، و"الافتراضي" بيبعت `null`، و12.5 بتبعت 1250 · مندوب: 24 فبراير 2027 بتبعت `2027-02-24T22:00:00.000Z` · حفظ من غير تغيير ميغيّرش التاريخ · الإيقاف بعد تأكيد بس، والشريك بينتقل لتاب "موقوفة" · الموقوف زراره "رجّع الحساب" · المرفوض: السبب، ومن غير أزرار.
- [ ] **Step 2:** يقعوا، اكتب الكود، أخضر. راجع ضد `admin-partner.png` باللغتين. Commit: `Let admins change the terms of a partner`.

---

### Task 11: المكان

**Files:** Create: `features/admin/places/{place-list,center-detail,zones-tab,sections-tab,limits-tab,name-sheet,zone-sheet,center-status}.tsx`, `routes/_app/admin/{places,places.$centerId}.tsx`، واختباراتهم.

- [ ] **Step 1: اكتب الاختبارات:** المراكز تحت محافظاتها بترتيبها، ومحافظة من غير مراكز ظاهرة · مركز `active` أو `coming_soon` من غير مناطق مفتوحة ← تنبيه · إضافة منطقة `الغربية` / `El Gharbeya` / `20` / `10` ← 2000 قرش و10 دقايق، ومكانها آخر القايمة · سعر `0` مقبول، ومدة فاضية = `null` · التحويل لـ `active` ومن `active` بعد تأكيد بس · `center_needs_zone` ← الزرار بيرجع لمكانه والرسالة بتظهر · القسم بيتفعّل ويتقفل، ولو فشل بيرجع · التاب من الـ URL.
- [ ] **Step 2:** يقعوا، اكتب الكود، أخضر.
- [ ] **Step 3: e2e:** أدمن يضيف محافظة ومركز ومنطقة وقسم ويفتحه، وتاجر جديد يلاقيه في الفورم.
- [ ] **Step 4:** راجع ضد `admin-places.png` باللغتين. Commit: `Let admins open and manage places`.

---

### Task 12: الأقسام والصنايع

**Files:** Create: `features/admin/catalog/{catalog-list,section-form,trade-form}.tsx`, `routes/_app/admin/{sections,sections.$sectionId,trades,trades.$tradeId}.tsx`، واختباراتهم.

- [ ] **Step 1: اكتب الاختبارات:** قسم جديد بيختار نوعه، والموجود نوعه ظاهر ومقفول · قسم `service` مفيهوش "بترجع للتاجر" وبيبعت `null` · المعاينة بتتغيّر مع اللون والأيقونة · الأسهم بتبعت القايمة كلها بـ `reorder`، وأول واحد سهمه لفوق مقفول، والـ focus بيفضل على السهم · الإضافة مكانها آخر القايمة · المخفي عليه badge.
- [ ] **Step 2:** يقعوا، اكتب الكود، أخضر. راجع ضد `admin-sections.png` باللغتين. Commit: `Let admins manage sections and trades`.

---

### Task 13: البانرات

**Files:** Create: `features/admin/banners/{banner-list,banner-form}.tsx`, `routes/_app/admin/{banners,banners.$bannerId}.tsx`، واختباراتهم. Modify: `apps/partners/src/env.ts`, `.env.example`, `env.test.ts`, `e2e/playwright.config.ts` (`VITE_MEDIA_HOST`).

- [ ] **Step 1:** خد عنوان الـ Pull Zone العام من المستخدم (قسم 2)، وحطه في `.env.local`.
- [ ] **Step 2: اكتب الاختبارات:** المعاينة بتتغيّر مع كل حقل، وتاب الإنجليزي بيقلبها LTR · نص بلغة واحدة ← بيفتح تاب اللغة الناقصة و`both_languages` · `store` بيبعت `store_id` بس · من غير محلات ← الرسالة، و"قسم" لسه شغال · من 24 لـ 31 ديسمبر بتبعت `2026-12-23T22:00:00.000Z` و`2026-12-31T22:00:00.000Z` · صورة بتفضّي الأيقونة والعكس · الحالات الأربعة في القايمة · المسح بعد تأكيد بس.
- [ ] **Step 3:** يقعوا، اكتب الكود، أخضر. راجع ضد `admin-banners.png` باللغتين. Commit: `Let admins manage banners`.

---

### Task 14: الإعدادات

**Files:** Create: `features/admin/settings/{settings-page,general-card,money-card,limits-card,after-card}.tsx`, `routes/_app/admin/settings.tsx`، واختباراتهم.

- [ ] **Step 1: اكتب الاختبارات:** كل كارت بيبعت أعمدته بس · غلطة في كارت متوقفش كارت تاني · العمولة 10 ← 1000، والرسم 3 ← 300، والاشتراك فاضي ← `null` · رقم الخدمة فاضي ← `null`، و`19000` مقبول · تغيير اللغة الافتراضية ميغيّرش لغة الأدمن نفسه · فشل الحفظ بيسيب اللي مكتوب · "المزيد": اللغة والخروج.
- [ ] **Step 2:** يقعوا، اكتب الكود، أخضر. راجع ضد `admin-settings.png` باللغتين. Commit: `Let admins change the settings`.

---

### Task 15: التجربة والمراجعة والتسليم

- [ ] **Step 1: تجربة على `laffa-dev`** بصور وهمية والمستخدم يكتب الباسورد: صنايعي يقدّم من عرض موبايل، والأدمن يفتح صوره ويرفض، ويصلّح ويتوافق عليه. وصورة البطاقة من غير لينك موقّع ← 403. وصورة 8 ميجا بتترفع بعد التصغير. وبانر بصورة. ورفع مع نت بطيء (Slow 3G) بياخد أكتر من 20 ثانية ويكمل.
- [ ] **Step 2: التوثيق:**

| الملف | التعديل |
|---|---|
| `ARCHITECTURE.md` | 2 و11: التاجر من غير بطاقة. 3: أيقونة ولون بدل الصورة. 4: المركز الشغال محتاج منطقة مفتوحة. 9: الفترة المجانية لآخر اليوم. 11: الـ functions، والرفض بسبب. 13: حد الرفع 90 ثانية، و`VITE_MEDIA_HOST` |
| `CLAUDE.md` | أي كتابة مباشرة للأدمن لازم ترجّع الصف (`sendOne`)، لأن الـ RLS بيرجّع 0 صفوف من غير خطأ |
| `docs/superpowers/plans/2026-12-24-phase-3-handover.md` | الحالة، وقرارات التنفيذ، واللي المراحل الجاية محتاجة تعرفه |

- [ ] **Step 3:** مراجعة مستقلة لكل الفرع (superpowers:requesting-code-review)، وصلّح.
- [ ] **Step 4:** `pnpm lint && pnpm typecheck && pnpm test`، والـ CI كله أخضر، والـ PR جاهز. 🔒 الدمج بموافقة المستخدم.

## المرحلة خلصت لما

- شريك من كل نوع يقدّم من موبايله، والأدمن يوافق أو يرفض بسبب، والمرفوض يصلّح ويبعت.
- أدمن يفتح مركز جديد من الصفر من اللوحة بس.
- محدش غير صاحب البطاقة والأدمن يقدر يفتح صورتها، ومتجرب على `laffa-dev`.
- كل الشاشات مطابقة للصور المتوافق عليها، باللغتين، على الموبايل والكمبيوتر.
- الـ CI أخضر، والمراجعتين المستقلتين اتقفلوا.
