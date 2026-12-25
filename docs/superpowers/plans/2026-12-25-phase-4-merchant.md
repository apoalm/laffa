# المرحلة 4 (التاجر) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** التاجر يجهّز محله وأصنافه وعروضه، ويسمع الأوردر ويرد عليه، من اللابتوب أو الموبايل بنفس الأهمية.

**Architecture:** كل قرار (القبول، والرفض، والرجوع، وحفظ الصنف، وقواعد العرض) في Postgres. الموقع بيقرا بـ supabase-js تحت الـ RLS. وRealtime إشارة "فيه جديد" بس، والبيانات نفسها بتتقرا بالـ query، ومعاها سؤال كل 15 ثانية لو Realtime قطع. ونفس الصفحات بتشتغل على العرضين من غير ما يتعاد بناؤها.

**Tech Stack:** Supabase Postgres 17 (Realtime، وpg_cron، وpg_net، وVault)، وpgTAP، وTanStack Start/Router/Query، وReact Hook Form + Zod، وTailwind + Radix، وWeb Audio، وScreen Wake Lock، وVitest، وPlaywright. **مفيش مكتبات جديدة.**

**Spec:** [2026-12-25-phase-4-merchant-design.md](../specs/2026-12-25-phase-4-merchant-design.md) (القرارات 1 لـ 30)، والشاشات في `docs/design/screens/merchant-*.png` و`admin-offers.png`، و`docs/ARCHITECTURE.md` (أقسام 5 و6 و13 لـ 15). والنصوص بالحرف في [2026-12-25-phase-4-texts.md](2026-12-25-phase-4-texts.md).

---

## Global Constraints

- **الجهازين:** كل زرار ومعلومة على 360 و390 و1280، عربي وإنجليزي. الشاشة متتقالش خلصت من غير اختبار على العرضين.
- ممنوع Docker أو `supabase start` على الجهاز. pgTAP والـ e2e في GitHub Actions بس. ومفيش `apps/mobile`.
- الداتابيز بـ migration + `pnpm supabase db push --remote` بس. migration اتطبقت متتعدلش.
- 🔒 = اسأل المستخدم واستنى موافقته: تطبيق migration على `laffa-dev`، ونشر function، وحفظ secret، ودمج PR.
- `security definer`: `set search_path = ''` وتحقق من `auth.uid()` والدور. وكل function ليها `grant execute` صريح، ومش لـ `anon`.
- أخطاء الـ functions أكواد بـ `errcode = 'P0001'`، وكل كود في `errors.ts` و`errors` في الملفين.
- الكتابة المباشرة على جدول بـ `sendOne`. الفلوس بالقروش `*_cents`. الأسعار والأرقام بـ `formatPrice` و`formatNumber` بس.
- النصوص من ملف النصوص بالحرف، وفي `ar.json` و`en.json` مع بعض. نص التاجر والعميل في `<bdi>`، والنص الحر `dir="auto"`، والأرقام `dir="ltr"`.
- ألوان وأحجام الـ Design System بس، وlogical properties بس. مفيش `any`.
- `packages/api` و`packages/shared` من غير أي حاجة خاصة بالويب.
- الصفحات بـ `ssr: 'data-only'` + `pendingComponent`، و`useSupabase()` في المتصفح بس. وكل اختبار شاشة بيتعاد بقيمتين `screenSize.isWide`.
- أسماء وصور وهمية بس. والباسورد المستخدم هو اللي بيكتبه.
- قبل كل commit: `pnpm lint && pnpm typecheck && pnpm test`. ومتبدأش المرحلة 5.

## Review Focus

1. **التاجر فاتح تاب تاني وتاب لفه مستخبي:** المتصفح بيبطّأ المؤقتات لمرة في الدقيقة. الصوت لازم يفضل يتكرر، والأوردر لازم يوصل (Task 10).
2. **بيعدّل صنف وأوردر وصل، فداس "افتح":** اللي كتبه ميضيعش من غير سؤال (Task 1، Task 8).
3. **صغّر شباك اللابتوب أو لف التابلت والفورم مفتوح:** اللي كتبه يفضل (Task 1).
4. **الموبايل اتقفل ورجع:** يا إما بيستقبل فعلًا، يا إما بيقوله "ابدأ" تاني. ميقولش "بتستقبل" والصوت واقف (Task 10).
5. **الرد على القبول ضاع وداس تاني، أو العميل لغى في نفس اللحظة:** الأول ينجح، والتاني يقول إن الأوردر اتغيّر (Task 4، Task 10).

---

## خريطة الملفات

```
supabase/migrations/<ts>_merchant_menu.sql, <ts>_offer_rules.sql, <ts>_merchant_orders.sql, <ts>_media_cleanup.sql
supabase/tests/23_merchant_menu, 24_offer_rules, 25_merchant_orders, 26_media_cleanup (.test.sql)
supabase/seed.sql                             # + create_test_order و move_test_order (laffa-dev والـ CI بس)
supabase/functions/delete-unused-media/{index,handler,handler.test}.ts, deno.json
scripts/test-order.mjs, scripts/setup-media-cleanup.mjs

packages/shared/src/{store-hours,offers}.ts, schemas/merchant.ts
packages/api/src/{my-store,menu,offers,orders}.ts

apps/partners/src/features/dashboard/         # اللي اللوحتين بيستخدموه (متنقول من features/admin)
apps/partners/src/features/merchant/{shell,store,items,offers,orders,reception}/
apps/partners/src/features/admin/offers/
apps/partners/src/routes/_app/merchant/…      # كل route رفيع
e2e/merchant.spec.ts
```

المسارات: `/merchant` بيحوّل على `/merchant/orders`. و`orders/$orderId`، و`items/$productId`، و`categories`، و`offers/$offerId`، و`store` و`store/details` و`store/hours` و`store/account`. والإضافة `new`. و`/admin/offers/$offerId`.

---

### Task 1: الأجزاء المشتركة بين اللوحتين

**Files:**
- Move (`git mv`) من `apps/partners/src/features/admin/` لـ `features/dashboard/`: `shell/{split,detail}.tsx`، و`shell/admin-page.tsx` ← `page.tsx`، و`form-sheet`، و`form-parts`، و`edit-button`، و`list-item`، و`name-fields`، و`order-buttons`، و`position`، و`use-change`، و`use-reorder`
- Create: `features/dashboard/{frame,use-unsaved}.tsx`, `dashboard.test.tsx`
- Modify: `features/admin/shell/admin-shell.tsx`، وكل import قديم

**Interfaces (Produces):**
- `DashboardFrame({ label, items: NavItem[], person: { name: string | null; icon: LucideIcon }, status?: ReactNode, isDetail: boolean, children })`، و`NavItem = { to; also?; label; shortLabel?; icon; only?: 'phone' | 'wide'; count?: number; countLabel?: string }`
- `DashboardPage` (اسم `AdminPage` الجديد)، و`Split`، و`Detail`، بنفس الـ props
- `ListItem<T extends { id: number | string }>`
- `useReorder<Id extends number | string>(name: string, queryKey: QueryKey, save: (ids: Id[]) => Promise<void>)`
- `useUnsaved(isDirty: boolean): ReactNode`: بيرجّع الـ ConfirmSheet بنصوص `dashboard.*`، ومبني على `useBlocker` بتاع TanStack Router

- [ ] **Step 1: اكتب الاختبارات** في `dashboard.test.tsx`

| الاختبار | المتوقع |
|---|---|
| `Split` + `Detail` وجواهم input مكتوب فيه، والعرض يتغيّر من واسع لضيق وبالعكس | النص لسه موجود، ونفس الـ DOM node |
| ضيق و`detail` مفتوح / مقفول | التفاصيل بس / القايمة بس، والمستخبي مش في الـ accessibility tree |
| `useUnsaved(true)` والانتقال لصفحة تانية | الـ sheet يظهر. "كمّل تعديل" يفضل مكانه، و"سيب من غير حفظ" ينتقل |
| `useUnsaved(false)` | ينتقل على طول |
| `useReorder` بأرقام uuid، وضغطتين ورا بعض | تترتب على طول، والحفظ بالترتيب |

- [ ] **Step 2:** `pnpm test dashboard`. المتوقع: يقع، الملفات مش موجودة.
- [ ] **Step 3:** انقل الملفات واكتب الجديد. `Split` و`Detail` بيرسموا **نفس شجرة الـ components** في العرضين، والفرق بـ classes `lg:` و`hidden`. (ده بيقفل ملاحظة عرض 1024 في تسليم المرحلة 3.)
- [ ] **Step 4:** `pnpm lint && pnpm typecheck && pnpm test`. المتوقع: أخضر، واختبارات الأدمن ناجحة من غير تغيير غير الـ imports.
- [ ] **Step 5:** Commit: `Share the parts of the dashboard, and keep forms when the width changes`. Push، وافتح draft PR فيه التصميم والخطة والنصوص والصور.

---

### Task 2: المنيو والمواعيد في الداتابيز

**Files:** Create: `<ts>_merchant_menu.sql`, `supabase/tests/23_merchant_menu.test.sql`. Modify: `errors.ts`، و`errors` في الملفين (**كل** أكواد ملف النصوص مرة واحدة هنا)، و`database.types.ts`.

**Interfaces (Produces):** كلهم `security invoker` بـ `set search_path = ''`، والـ RLS بيحدد المحل. `not_allowed` لو `private.my_store_id()` فاضي.
```sql
public.save_product(p_id uuid, p_category_id uuid, p_name text, p_name_en text, p_description text, p_image_path text,
  p_sale_unit public.sale_unit, p_price_cents integer, p_is_available boolean, p_requires_prescription boolean, p_groups jsonb)
  returns uuid            -- p_id فاضي = صنف جديد
-- p_groups: [{"id"?, "name", "name_en"?, "min_select", "max_select", "options": [{"id"?, "name", "name_en"?, "price_cents", "is_available"}]}]
create type public.menu_list as enum ('categories', 'products');
public.reorder_menu(p_list public.menu_list, p_ids uuid[]) returns void
public.save_store_hours(p_hours jsonb) returns void   -- [{"weekday": 0, "opens_at": "13:00", "closes_at": "00:00"}]، واليوم الناقص إجازة
```
- `sections.allows_prescription boolean not null default false`، و`true` لـ `slug = 'pharmacies'`، و`grant update` للعمود. وقيد: `products` بس.
- `private.guard_prescription()` على `products`: صنف `requires_prescription` في قسم مش مسموح = `prescription_not_allowed`.
- `private.guard_profile_name()` على `profiles`: صاحب الحساب بيغيّر `full_name` وحالته `pending` أو `rejected` أو `suspended` = `not_allowed`. وبيتخطى لو `auth.uid()` فاضي أو `deleted_at` بيتكتب.

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| صنف جديد بمجموعتين و4 اختيارات | كل الصفوف بـ `position` بترتيب الـ jsonb، والصنف في آخر فئته |
| تعديل: اختيار اتغيّر سعره، وواحد اتمسح، وواحد جديد | الأول **بنفس الـ id**، والتاني مش موجود، والتالت اتضاف |
| تعديل فيه مجموعة غلط في الآخر | ولا صف اتغيّر، ولا السعر |
| نقل الصنف لفئة تانية | في آخر الفئة الجديدة |
| `id` اختيار أو مجموعة من صنف تاني / صنف اتمسح | `item_changed` |
| صنف أو فئة محل تاني | `not_allowed`، ومفيش تغيير |
| اسم مسافات / 101 حرف، وسعر 0، ومجموعة من غير اختيارات، و`max_select` 4 لـ 3 اختيارات، و11 مجموعة | `item_name_invalid`، `price_invalid`، `options_missing`، `options_limit_invalid`، `too_many_options` |
| روشتة في صيدلية / مطعم، بالـ function وبتعديل مباشر | يتقبل / `prescription_not_allowed` في الاتنين |
| `reorder_menu` لفئاته / بـ id فئة محل تاني | يترتبوا / التاني بيتجاهل |
| `save_store_hours`: 6 أيام، وبعدها 5 | 5 صفوف بس |
| ميعاد `13:00` لـ `02:00`، و`00:00` لـ `00:00` | يتقبلوا |
| يوم متكرر، أو 7، أو ساعة ناقصة | `hours_invalid`، والمواعيد القديمة زي ما هي |
| عميل، ومندوب، وتاجر `suspended` أو `pending` / `anon` | `not_allowed` / `42501` |
| اسم الحساب: `pending` / `active` / التسجيل الأول من `incomplete` | `not_allowed` / يتغيّر / يتغيّر |

- [ ] **Step 2:** Push. المتوقع: `23` يقع لأن الـ functions مش موجودة.
- [ ] **Step 3:** اكتب الـ migration. Push، و`gh run download -n database-types`، وانقله لـ `packages/shared/src/database.types.ts`. المتوقع: أخضر.
- [ ] **Step 4:** Commit: `Save an item with its options at once`.

---

### Task 3: قواعد العروض

**Files:** Create: `<ts>_offer_rules.sql`, `supabase/tests/24_offer_rules.test.sql`.

**Interfaces (Produces):**
- `public.stop_offer(p_offer_id uuid, p_stopped boolean) returns void`: definer، أدمن بس. `offer_not_found`. ونفس الحالة تاني = نجاح من غير تغيير.
- `private.check_offer()` (before insert or update على `offers`): النسبة 1 لـ 99 (`discount_invalid`)، ومبلغ الصنف أقل من `price_cents` ومبلغ الأوردر أقل من `min_order_cents` (`discount_too_big`)، والعرض الموقوف ميتعدّلش غير من أدمن (`offer_stopped`).
- `private.discounted_cents(p_cents integer, p_type public.discount_type, p_percent integer, p_amount_cents integer) returns integer` immutable. القاعدة: السعر بعد الخصم، متقرّب لأقرب 25 قرش (والنص لفوق)، ومش أعلى من السعر الأصلي، ومش أقل من 25 قرش أو السعر الأصلي أيهما أقل. **`place_order` في المرحلة 5 بيستخدمها.**

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| `discounted_cents`: 12000 بـ 20% / 4500 بـ 15% / 3333 بـ 10% | 9600 / 3825 / 3000 |
| 1024 بـ 1% / 1000 بـ 99% / 20 بـ 50% / 14000 ناقص 1500 / 1000 ناقص 2000 | 1024 / 25 / 20 / 12500 / 25 |
| نسبة 0 أو 100 | `discount_invalid` |
| مبلغ = سعر الصنف / أقل بقرش | `discount_too_big` / يتقبل |
| السعر نزل تحت مبلغ الخصم بعد كده، والتاجر قفل العرض | القفل يتقبل: الفحص بس لما الخصم أو الهدف يتغيّر |
| الأدمن يوقف / يرجّع | `stopped_at` / فاضي. والزائر ميشوفهوش / يشوفه |
| التاجر يعدّل أو يشغّل عرض موقوف / يمسحه | `offer_stopped` / يتقبل |
| تاجر أو أدمن موقوف ينادي `stop_offer` / `anon` | `not_allowed` / `42501` |

- [ ] **Step 2:** Push، يقع. **Step 3:** اكتب الـ migration، والـ types من الـ CI. المتوقع: أخضر، و`13_promotions` زي ما هو.
- [ ] **Step 4:** Commit: `Check offers, and let admins stop them`.

---

### Task 4: القبول والرفض والرجوع، والأوردر الوهمي

**Files:** Create: `<ts>_merchant_orders.sql`, `supabase/tests/25_merchant_orders.test.sql`, `scripts/test-order.mjs`. Modify: `supabase/seed.sql`, `package.json` (`"order:test": "node --env-file=.env.admin scripts/test-order.mjs"`), `.github/workflows/ci.yml` (شيل `realtime` من `--exclude` في job الـ `e2e` بس).

**Interfaces (Produces):** التلاتة definer، وبيقفلوا صف الأوردر (`for update`) جوه محل المتصل بس.

| الـ function | الفحص بالترتيب |
|---|---|
| `public.accept_order(p_order_id uuid, p_prep_minutes integer) returns void` | `my_store_id()` ← `not_allowed`. في محله ← `order_not_found`. 5 لـ 180 ← `prep_time_invalid`. مقبول بنفس الوقت = نجاح من غير تغيير. مش `pending` ← `order_changed`. وبتكتب `accepted_at` |
| `public.reject_order(p_order_id uuid, p_reason text) returns void` | نفس أول اتنين. السبب 3 لـ 300 بعد شيل المسافات ← `reason_invalid`. مرفوض بنفس السبب = نجاح. مش `pending` ← `order_changed` |
| `public.confirm_return(p_order_id uuid) returns void` | نفس أول اتنين. راجع قبل كده = نجاح. لازم `failed` و`is_returnable` ← `order_changed`. وبتكتب `returned_at` |

- `alter publication supabase_realtime add table public.orders`. الجدول ده بس.
- في `seed.sql` (بـ `create or replace`، و`grant execute` لـ `service_role` بس): `public.create_test_order(p_merchant_phone text, p_customer_phone text) returns bigint` (رقم الأوردر، من 1 لـ 3 أصناف متاحة من المحل، بأسعارهم)، و`public.move_test_order(p_number bigint, p_status public.order_status, p_driver_phone text default null) returns void`. **متتحطش في migration أبدًا**، فمش هتوصل `laffa-prod`.
- الاستخدام: `pnpm order:test new +2010… +2010…` و`pnpm order:test move 1042 picked_up +2010…`. السكريبت بنفس فحوصات `grant-admin.mjs`، ومبيطبعش المفتاح.

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| قبول بـ 20 دقيقة | `accepted`، و`accepted_at`، وصف في `order_offers`، والسجل باسم التاجر |
| نفس القبول تاني / بوقت مختلف | نجاح من غير سجل جديد / `order_changed` |
| قبول أوردر العميل لغاه، أو رفض أوردر مقبول | `order_changed` |
| أوردر محل تاني / مش موجود | `order_not_found` في الاتنين، ومفيش تغيير |
| وقت 4 أو 181 أو `null` / سبب بمسافات | `prep_time_invalid` / `reason_invalid` |
| رجوع أوردر `failed` في قسم بيرجّع / تاني مرة / في مطعم / `picked_up` | `returned_at` / نجاح ونفس الوقت / `order_changed` / `order_changed` |
| تاجر `suspended`، وعميل، ومندوب، وأدمن / `anon` | `not_allowed` / `42501` |
| جداول `supabase_realtime` | `public.orders` بس |
| التاجر بعد القبول يقرا `order_contacts` و`order_payments` | 0 صفوف |
| `create_test_order` من `authenticated` | `42501` |

- [ ] **Step 2:** Push، يقع. **Step 3:** اكتب الـ migration والـ seed والسكريبت، والـ types من الـ CI. المتوقع: أخضر. (الـ types هيبقى فيها function-ين الـ seed، لأن الـ CI و`laffa-dev` الاتنين عليهم الـ seed. سيبهم.)
- [ ] **Step 4:** Commit: `Let merchants answer orders`.

---

### Task 5: مسح الصور اللي مش مستخدمة

**Files:** Create: `<ts>_media_cleanup.sql`, `26_media_cleanup.test.sql`, `supabase/functions/delete-unused-media/{index.ts,handler.ts,handler.test.ts,deno.json}`, `scripts/setup-media-cleanup.mjs`. Modify: `_shared/bunny.ts` + اختباره، و`functions/.env.example`، و`package.json` (`"media:setup": "node --env-file=.env.admin --env-file=supabase/functions/.env scripts/setup-media-cleanup.mjs"`)، و`config.jsonc` (`functions.delete-unused-media.verify_jwt: false`)، و`supabase/README.md`.

**Interfaces (Produces):**
- `private.media_deletions (path text primary key, is_private boolean not null, created_at timestamptz not null default now())` بالـ RLS ومن غير grants
- `public.take_unused_media(p_limit integer default 100) returns table (path text, is_private boolean)` لـ `service_role`: بتنقل اللي مش مستخدم من `media` للجدول ده، وترجّع أقدم `p_limit` مستنيين
- `public.finish_media_deletions(p_paths text[]) returns void` لـ `service_role`
- `public.configure_media_cleanup(p_url text, p_secret text) returns void` لـ `service_role`: بتحفظهم في Vault
- `private.start_media_cleanup()`: `net.http_post` بـ header اسمه `x-cleanup-secret`. ولو Vault فاضي متعملش حاجة. وpg_cron كل يوم `0 2 * * *`
- `deleteFile(zone: StorageZone, path: string, fetcher: typeof fetch): Promise<void>` في `_shared/bunny.ts`

**قرارات الأمان:**
- "مش مستخدم" = `created_at` أقدم من 7 أيام، ومفيش **ولا** foreign key على `media(path)` بيشاور عليه. الـ function بتلف على `pg_constraint`، فأي جدول جديد بيتحسب لوحده. وبتقفل صف `media` بـ `for update skip locked` قبل ما تبص.
- مسح مجلد على bunny.net بيمسح كل اللي جواه، فـ `deleteFile` بترفض أي path مش شكله `^[a-z_]+/[0-9a-f-]{36}\.(jpg|png|webp)$` قبل ما تبعت.
- السر **رقم عشوائي لوحده**، مش الـ secret key بتاع Supabase، لأن pg_net بيكتب الـ headers في جدول وهو بيبعت.

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| صورة عمرها 8 أيام مش مستخدمة / 6 أيام / 8 أيام ورفعها مكملش | تتنقل / تفضل / تتنقل |
| عمرها 8 أيام ومستخدمة، مرة لكل عمود في الداتابيز بيشاور على `media` | تفضل |
| جدول تجريبي جديد بيشاور على `media` | الصورة تفضل، من غير تعديل الـ function |
| `take` مرتين من غير `finish` / بعد `finish` | نفس الصفوف / فاضي |
| `authenticated` و`anon` على الأربعة | `42501` |
| `deleteFile`: 200 / 404 / 401 / شبكة واقعة | نجاح / نجاح / خطأ من غير المفتاح / خطأ |
| `deleteFile` بـ `product_image/`، و`../x`، وفاضي | بيرمي، و`fetch` متنادتش |
| الـ handler من غير السر، أو بسر غلط | 401، ومفيش مسح |
| ملف من 3 فشل | الاتنين التانيين بس في `finish`، والرد فيه العدد |

- [ ] **Step 2:** `pnpm test supabase/functions` وPush. المتوقع: يقعوا.
- [ ] **Step 3:** اكتب الكود. المقارنة بالسر بوقت ثابت. وثائق bunny.net مش كاتبة 404 للملف الناقص، فيتأكد منها في Task 12.
- [ ] **Step 4:** أخضر. Commit: `Delete photos that nothing uses`.

---

### Task 6: المراجعة المستقلة والتطبيق على `laffa-dev`

- [ ] **Step 1:** مراجع مستقل (superpowers:requesting-code-review) على الـ 4 migrations والـ seed والـ Edge Function. الأسئلة: مين يوصل لأوردر أو محل مش بتاعه؟ ومين يعدّي إيقاف الأدمن؟ وهل صورة مستخدمة ممكن تتمسح؟
- [ ] **Step 2:** صلّح، واختبار لكل مشكلة. CI أخضر.
- [ ] **Step 3:** `pnpm supabase migration list --remote` و`pnpm supabase db push --remote --include-seed --dry-run`. المتوقع: الـ 4 الجداد والـ seed بس.
- [ ] **Step 4:** 🔒 اعرض النتيجة واستنى الموافقة، وبعدها طبّق من غير `--dry-run`.
- [ ] **Step 5:** `pnpm db:types`، و`git diff` يطلع فاضي. وراجع الـ Advisors.

---

### Task 7: القواعد المشتركة وطبقة البيانات

**Files:** Create: `packages/shared/src/{store-hours,offers}.ts`, `schemas/merchant.ts`, `packages/api/src/{my-store,menu,offers,orders}.ts`، وكل ملف باختباره. Modify: `dates.ts`, `schemas/admin.ts` و`catalog.ts` (`allowsPrescription`)، و`index.ts` في الاتنين، والنصوص المشتركة (`days` و`daysShort`).

**Interfaces (Produces):**

`packages/shared`:
- `WEEK = [6, 0, 1, 2, 3, 4, 5]`، و`cairoWeekday(now: number): number`، و`cairoTime(now: number): string` (`HH:mm`)، و`formatTime(time: string, locale: Locale): string`
- `type DayHours = { weekday: number; opensAt: string; closesAt: string }`
- `storeStatus(hours: DayHours[], isPaused: boolean, now: number): { state: 'open'; closesAt: string | null } | { state: 'closed'; opens: { weekday: number; at: string } | null } | { state: 'paused' }`. `closesAt` فاضي = 24 ساعة
- `type OfferRule` (أعمدة `offers` اللي بتتحسب)، و`discountedCents(cents: number, offer: Pick<OfferRule, 'discount_type' | 'percent' | 'amount_cents'>): number`، و`offerRunsAt(offer: OfferRule, now: number): boolean` (بالأيام والساعات، وبعد نص الليل)، و`bestOffer(product: { id: string; category_id: string; price_cents: number }, offers: OfferRule[], now: number): { offer: OfferRule; cents: number } | null`
- schemas: `storeDetailsSchema`، `storeHoursSchema`، `categorySchema`، `productSchema`، `optionGroupSchema`، `offerSchema`، `prepTimeSchema`، `accountSchema`

`packages/api`:
- `my-store.ts`: `myStoreQuery(client)` (المحل، وقسمه بـ `allowsPrescription` ولونه وأيقونته، ومركزه `| null`، ومنطقته، ومواعيده)، `saveStoreDetails(client, id, values)`، `setStorePaused(client, id, isPaused)`، `saveStoreHours(client, hours)`، `saveMyName(client, userId, name)`
- `menu.ts`: `menuQuery(client, storeId)` ← `{ categories: Category[]; products: ProductSummary[] }` (بصفحات 1000 لحد الآخر)، `productQuery(client, id)`، `saveProduct(client, input): Promise<string>`، `setProductAvailable`، `deleteProduct`، `saveCategory`، `setCategoryHidden`، `deleteCategory` (`23503` ← `category_not_empty`)، `reorderMenu(client, list, ids)`
- `offers.ts`: `offersQuery(client, storeId)`، `saveOffer`، `setOfferActive`، `deleteOffer`، `offerState(offer, now): 'running' | 'scheduled' | 'ended' | 'off' | 'stopped'`، `adminOffersQuery(client)`، `stopOffer(client, id, isStopped)`
- `orders.ts`: `openOrdersQuery(client, storeId)` (جديدة وشغالة ومستنية ترجع، `refetchInterval: 15_000`، و`refetchIntervalInBackground: true`)، `doneOrdersQuery(client, storeId)` (infinite، 30، بـ `created_at`)، `orderQuery(client, id)`، `acceptOrder`، `rejectOrder`، `confirmReturn`، `watchOrders(client: LaffaClient, storeId: string, onChange: () => void): () => void` (كل `SUBSCRIBED` بينادي `onChange` كمان، عشان اللي فات وقت القطع)، `orderTab(order): 'new' | 'active' | 'done'`

- [ ] **Step 1: اكتب الاختبارات**

| الاختبار | المتوقع |
|---|---|
| `storeStatus` الخميس 13:00 لـ 02:00: الخميس 23:00 / الجمعة 01:30 / الجمعة 02:00 | مفتوح لـ `02:00` / مفتوح / مقفول |
| متساويين / من غير مواعيد / كل الأيام إجازة غير السبت / `isPaused` | `closesAt: null` / `opens: null` / السبت الجاي / `paused` |
| 24 ساعة كل الأيام، ووقت تغيير التوقيت الصيفي | مفتوح، وساعة الحائط هي اللي بتتحسب |
| `discountedCents` | **نفس جدول** Task 3 |
| `bestOffer`: 10% على المحل و15 ج.م على الصنف، والصنف بـ 100 / بـ 200 | 85 ج.م / 180 ج.م |
| عرض 15:00 لـ 18:00 الساعة 18:00 / موقوف / على فئة تانية | مش شغال |
| `productSchema`: `١٢٫٥` / مجموعة إجبارية | 1250 / `min_select = max_select = 1` |
| `offerSchema`: 100% / مبلغ أكبر من سعر الصنف / نهاية قبل البداية / "أيام معينة" من غير أيام | `discount_invalid` / `discount_too_big` / `date_order_invalid` / `choice_required` |
| `offerSchema` لحد 31 ديسمبر 2026 | `ends_at` = `2026-12-31T22:00:00.000Z` |
| `openOrdersQuery` / `orderQuery` | الطلب مفيهوش `order_contacts` ولا `order_payments` |
| `watchOrders`: حدث / قطع ورجوع / إلغاء | `onChange` / `onChange` / الـ channel اتقفل |
| كل كتابة مباشرة رجعت 0 صفوف | `not_allowed` |

- [ ] **Step 2:** `pnpm test packages`. يقعوا. **Step 3:** اكتب الكود. **Step 4:** أخضر. Commit: `Read and write everything of a store`.

---

### Task 8: اللوحة، والمحل، والمواعيد، والحساب

**Files:** Create: `features/merchant/shell/{merchant-shell,setup-card}.tsx`, `features/merchant/store/{store-page,store-details,store-hours,store-status,account}.tsx`, `store.test.tsx`، والـ routes. Delete: `routes/_app/merchant.tsx`. الشكل: `merchant-store.png`.

**Interfaces:** Consumes: Task 1 و7. Produces: `MerchantShell({ profile, children })`، و`useMyStore(): MyStore` (بيقرا من الـ query اللي الـ shell حمّلها)، و`merchantKit` في `features/dashboard/test-kit.tsx` (منقول من الأدمن، وبيقبل bootstrap لأي دور).

- [ ] **Step 1: اكتب الاختبارات** (كل واحد على العرضين)

| الاختبار | المتوقع |
|---|---|
| القايمة | 4 عناصر بنفس الترتيب على الاتنين، والحالي `aria-current` |
| محل من غير مواعيد ولا فئات | كارت "جهّز محلك"، وكل سطر ناقص لينك لصفحته. ولما يكملوا يختفي |
| زرار الفتح والقفل | بيتحفظ على طول، ولو فشل يرجع زي ما كان ومعاه رسالة |
| تعديل البيانات | الـ PATCH فيه الأعمدة المسموحة بس، و"أقل طلب" فاضي = 0 |
| غلاف جديد وداس احفظ قبل ما يترفع | `photo_uploading` |
| القسم والمركز | عرض بس. ومركز `hidden` ميوقعش الصفحة |
| المواعيد: "انسخ السبت"، وإقفال بعد نص الليل | كل الأيام زيه، ونص `nextDay` |
| حساب: الاسم / الرقم | يتحفظ والقايمة تتحدّث / مش بيتعدّل |
| غيّر حاجة وخرج من الصفحة | `useUnsaved` بيسأل. وده في كل فورم في Task 8 و9 |
| "اخرج" / تغيير اللغة | موجودين على الاتنين: اللابتوب (حسابي / القايمة الجانبية)، والموبايل (صفحة المحل) |
| فورم مفتوح والعرض اتغيّر | اللي اتكتب لسه موجود |

- [ ] **Step 2:** يقعوا. **Step 3:** اكتب الكود. صفحات `store/*` على اللابتوب تابات، وعلى الموبايل كل واحدة صفحة. **Step 4:** أخضر.
- [ ] **Step 5:** افتح `pnpm dev:partners` على 360 و390 و1280، عربي وإنجليزي، وقارن بالصورة. Commit: `Let merchants manage their store`.

---

### Task 9: الأصناف والفئات والعروض

**Files:** Create: `features/merchant/items/{items-page,item-form,option-group,group-sheet,categories-page}.tsx`، و`features/merchant/offers/{offers-page,offer-form,offer-preview,offer-text}.tsx`، و`features/admin/offers/{offers-page,offer-detail}.tsx`، واختبار لكل مجلد، والـ routes. Modify: `section-form.tsx`، و`admin-shell.tsx` و`more-page.tsx` (العروض). الشكل: `merchant-items.png` و`merchant-offers.png` و`admin-offers.png`.

**Interfaces:** Consumes: Task 1 و7 و8. Produces: `offerName(t, locale, offer): string` و`offerWhen(t, locale, offer): string` في `offer-text.ts`، للتاجر والأدمن.

- [ ] **Step 1: اكتب اختبارات الأصناف** (على العرضين)

| الاختبار | المتوقع |
|---|---|
| مفيش فئات / فيه فئات من غير أصناف | "ابدأ بأول فئة" / "لسه مفيش أصناف" |
| بحث بـ `كفته` | يلاقي "كفتة" (نفس قواعد `private.normalize_search`)، والفلتر والبحث في الـ URL |
| "متاح" من القايمة | يتحفظ من غير ما الصنف يتفتح |
| صنف عليه عرض شغال | السعر القديم مشطوب والجديد جنبه |
| حفظ صنف باختيارات | نداء واحد لـ `save_product`، والـ ids القديمة فيه |
| اختيار ناقص في مجموعة | الـ focus يروح لأول خانة غلط |
| بالكيلو | "للكيلو" جنب السعر والاختيارات |
| "يحتاج روشتة" في مطعم / صيدلية | مش ظاهرة / ظاهرة |
| مسح صنف عليه عرض / من غير | `deleteWithOffers` / `deleteBody` |
| الفئات: ترتيب، وإخفاء، ومسح واحدة فيها أصناف | يتحفظ / يتحفظ / `category_not_empty` في الـ sheet |

- [ ] **Step 2: اكتب اختبارات العروض** (على العرضين)

| الاختبار | المتوقع |
|---|---|
| تبديل النوع بين الأربعة | الخانات المناسبة بس: الفئة والمحل نسبة، والصنف والأوردر الاتنين، والأوردر معاه الحد الأدنى |
| معاينة 20% على فئة أول صنف متاح فيها بـ 120 | 96 ج.م و120 مشطوبة، ونص `youPay` |
| معاينة الأوردر: 20 فوق 200 ("الباقي" في المعاينة = 15% من الحد، متقرّب لجنيه، وأقله 1) | "باقيلك 30 ج.م وتاخد خصم 20 ج.م" |
| عرض موقوف | عرض بس، ومن غير "احفظ" ولا زرار تشغيل، ومعاه رقم خدمة العملاء والمسح |
| الأدمن: 4 تابات، ووقّف، ورجّع | بتأكيد / من غير تأكيد، والعرض ينتقل لتابه |
| الأدمن على الموبايل | العروض تحت "المزيد" |
| "فيه أصناف محتاجة روشتة" في قسم خدمة | مش ظاهر |

- [ ] **Step 3:** يقعوا. **Step 4:** اكتب الكود، والبحث على الجهاز بـ `normalizeSearch(text: string): string` في `packages/shared` بنفس حالات اختبار الداتابيز. **Step 5:** أخضر، وافتح الشاشات على المقاسات التلاتة باللغتين.
- [ ] **Step 6:** Commit-ين: `Let merchants manage their items` و`Let merchants make offers, and admins stop them`.

---

### Task 10: الأوردرات والاستقبال

**Files:** Create: `features/merchant/reception/{reception,use-alarm,use-wake-lock,alarm-sound,new-order-bar}.tsx`، و`features/merchant/orders/{orders-page,order-card,order-detail,accept-sheet,reject-sheet,return-sheet,order-state}.tsx`، واختبارين، والـ routes. الشكل: `merchant-orders.png` و`merchant-order-states.png`.

**Interfaces:** Consumes: Task 1 و7 و8. Produces: `ReceptionProvider({ storeId, children })` جوه `MerchantShell`، و`useReception(): { isReceiving: boolean; isOffline: boolean; newOrders: OrderSummary[]; start(): Promise<void> }`

**القرارات اللي الاختبارات مبتحسمهاش:**
- الصوت `AudioBufferSourceNode` بـ `loop = true` على buffer فيه نغمتين وسكوت (2.5 ثانية). **مفيش `setInterval`**، عشان التاب المستخبي. والـ `AudioContext` بيتعمل جوه ضغطة "ابدأ".
- عند `visibilitychange`: `resume()` والـ wake lock من جديد. ولو الـ context مبقاش `running`، `isReceiving` يبقى `false`.
- `isOffline` = آخر قراءة لـ `openOrdersQuery` فشلت. Realtime لوحده لو قطع مش بيظهر حاجة، لأن السؤال كل 15 ثانية شغال.
- بعد الرد: على اللابتوب أقدم أوردر جديد يفتح، وعلى الموبايل يرجع للقايمة.

- [ ] **Step 1: اكتب اختبارات الاستقبال**

| الاختبار | المتوقع |
|---|---|
| فتح الصفحة وفيه 2 جداد | مفيش صوت، والزرار ظاهر، والأوردرات ظاهرة |
| "ابدأ" وفيه جديد / مفيش / وبعدها وصل | `start()` بـ `loop: true` / سكوت / يبدأ |
| اترد على واحد من 2 / على الاتنين / الأوردر اتلغى أو اترد عليه من جهاز تاني | لسه / يسكت / يسكت |
| `document.hidden` والأوردر وصل | الصوت يبدأ، والقراءة لسه شغالة كل 15 ثانية |
| رجع من الخلفية والـ context `suspended` و`resume()` فشلت | زرار "ابدأ" تاني، ومش "بتستقبل" |
| المتصفح من غير wake lock | بيستقبل عادي |
| وصل وهو في الأصناف / فيه تعديل متحفظش وداس "افتح" | الشريط، و"افتح" بيروح للأوردر / `useUnsaved` بيسأل |
| القراءة فشلت / رجعت | الشريط الأصفر / يختفي واللي فات يظهر |
| خروج من الحساب | الصوت والـ channel والـ wake lock يقفوا |

- [ ] **Step 2: اكتب اختبارات الأوردرات** (على العرضين)

| الاختبار | المتوقع |
|---|---|
| التابات | `failed` ومستني يرجع في "شغالة"، وبعد الرجوع في "خلصت" |
| الأوردر | الكميات (قطع، و`½ كجم`)، والاختيارات، والملاحظة، والخصمين، و"المندوب هيدفعلك" = `items_total_cents` |
| القبول: 20 دقيقة / وقت تاني 200 | `accept_order` بـ 20 / `prep_time_invalid` من غير نداء |
| الرفض: سبب جاهز / "سبب تاني" فاضي | نص السبب بلغة الموقع / `reason_invalid` |
| الرد رجع `order_changed` | الرسالة، والقايمة تتقرا تاني |
| مقبول من 25 دقيقة وتحضيره 20 | "المفروض جهز" |
| مندوب قبل | اسمه ورقمه لينك `tel:` |
| تأكيد الرجوع | المبلغ في الـ sheet، ونداء واحد |

- [ ] **Step 3:** يقعوا. **Step 4:** اكتب الكود. **Step 5:** أخضر، وافتح الشاشات على المقاسات التلاتة باللغتين.
- [ ] **Step 6:** Commit-ين: `Show merchants their orders` و`Ring until every new order is answered`.

---

### Task 11: الرحلة كاملة في الـ CI

**Files:** Create: `e2e/merchant.spec.ts`. Modify: `e2e/helpers.ts` (`createTestOrder`، و`moveTestOrder`، و`seedStore`).

- [ ] **Step 1: اكتب الاختبارات**

| الرحلة | العرض |
|---|---|
| تاجر جديد: مواعيد ← فئة ← صنف بصورة واختيارات ← عرض 20% ← السعر الجديد في القايمة | 390 |
| نفس الرحلة | 1280 |
| "ابدأ" ← أوردر يوصل **في أقل من 8 ثواني** (يعني Realtime، مش السؤال كل 15) ← اقبل ← مندوب ← فشل ← "الأصناف رجعت" | 390 |
| تاجر فاتح من جهازين: واحد يقبل، والتاني يتحدّث لوحده | 390 و1280 |
| أوردر وهو بيعدّل صنف ← الشريط ← السؤال عن الحفظ | 1280 |
| الأدمن يوقف العرض ← التاجر يشوف "وقفته لفه" | 1280 |
| كل صفحة تاجر على 360 و390 و1280، RTL وLTR | الصفحة نفسها مبتسكرولش بالعرض، ومفيش زرار بره الشاشة |

- [ ] **Step 2:** Push. المتوقع: كل الـ jobs خضرا. Commit: `Try the whole day of a merchant in a browser`.

---

### Task 12: التجربة الحقيقية، والمراجعة، والتسليم

- [ ] **Step 1:** مراجع مستقل على الفرع كله، ضد التصميم والـ Review Focus وقاعدة الجهازين. صلّح المهم، كل واحد باختبار.
- [ ] **Step 2:** 🔒 نشر `delete-unused-media`، وحفظ `MEDIA_CLEANUP_SECRET`، و`pnpm media:setup`، بعد موافقة المستخدم.
- [ ] **Step 3: التجربة على `laffa-dev`** بحساب التاجر التجريبي. المستخدم بيكتب الباسورد.

| التجربة | الجهاز |
|---|---|
| غلاف ولوجو وصنف بصورة حقيقية على bunny.net | لابتوب |
| أوردر وهمي والتاب مستخبي من 10 دقايق | لابتوب، والمستخدم يأكد إنه سمع |
| أوردر وهمي والشاشة منوّرة، وبعدها قفل الموبايل ورجع | موبايل حقيقي، والمستخدم يأكد |
| النت اتقطع ورجع وفيه أوردر وصل في النص | موبايل |
| `start_media_cleanup` على صورة وهمية قديمة، ومسح ملف مش موجود | الصورة 404 على الـ CDN، ورد bunny.net الحقيقي يتسجل |

- [ ] **Step 4:** حدّث `ARCHITECTURE.md`: قسم 5 (التقريب لربع جنيه، والخصم 1 لـ 99%، وإعداد الروشتة)، وقسم 6 (وقت التحضير، والاستقبال)، وقسم 13 (Realtime + السؤال كل 15 ثانية، ومسح الصور). و`CLAUDE.md`: قاعدة الجهازين، و`pnpm order:test`. واكتب `2026-12-25-phase-4-handover.md`.
- [ ] **Step 5:** CI أخضر، والـ PR يبقى ready. 🔒 الدمج بموافقة المستخدم.

---

## المتأجل

| الموضوع | المرحلة |
|---|---|
| `store_is_open` و`place_order` بنفس قواعد `storeStatus` و`bestOffer` و`discounted_cents` | 5 |
| المحل الفاضي (من غير أصناف متاحة) ميظهرش للعميل | 5 |
| تنبيه الأدمن إن التاجر مردش، والإسناد والإلغاء | 6 |
| رجوع المحفظة والكوبون عند الرفض، والعمولة عند التاجر | 7 |
| أوردر الروشتة | 8 |
| الصوت والصفحة مقفولة (Web Push) | 10 |
| فترتين شغل في اليوم | لو التجار طلبوها |
