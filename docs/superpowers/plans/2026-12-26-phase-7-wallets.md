# المرحلة 7 (المحافظ والتسويات) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**الحالة:** اتوافق عليها في 26 ديسمبر 2026. التنفيذ في نفس الجلسة، ومراجعة مستقلة قبل كل دمج.

**Goal:** كل جنيه بين لفه والعميل والتاجر والمندوب يتسجل لوحده مرة واحدة، وكل واحد يشوف حسابه.

**Architecture:** trigger واحد (`settle_order`) بيكتب حركات الأوردر لما حالته تتغير. الشحن والتحويل والتعديل والكوبون والشكاوى functions في Postgres. العمولة مهمة `pg_cron` كل يوم بتكمّل الناقص. الشاشات بأجزاء `features/dashboard` و`shop-shell` الموجودة.

**Tech Stack:** Supabase Postgres 17، وpgTAP، وpg_cron، وTanStack Start/Router/Query، وTailwind + Radix، وVitest، وPlaywright. **مفيش مكتبات جديدة.**

**Spec:** [2026-12-26-phase-7-wallets-design.md](../specs/2026-12-26-phase-7-wallets-design.md) (القرارات 1 لـ 30)، و`docs/ARCHITECTURE.md` (أقسام 5 و6 و9 و11 و15)، والنصوص بالحرف في [2026-12-26-phase-7-texts.md](2026-12-26-phase-7-texts.md).

## Global Constraints

- كل شاشة على 360 و390 و1280، عربي وإنجليزي، وكل زرار ومعلومة على العرضين.
- ممنوع Docker أو `supabase start` على الجهاز. pgTAP والـ e2e في GitHub Actions بس. ومفيش `apps/mobile`.
- migration + `pnpm supabase db push --remote` بس. migration اتطبقت متتعدلش.
- 🔒 = اسأل المستخدم واستنى موافقته: أول push وفتح كل PR، وتطبيق أي migration على `laffa-dev`، وكل دمج.
- الرصيد = مجموع `wallet_entries`. مفيش عمود رصيد، ومفيش كتابة مباشرة من client في أي جدول فلوس غير `coupons` و`reward_rules` و`platform_settings`.
- أي function بتقرا رصيد عشان تخصم: `profiles` بتاع صاحبه `for update` الأول.
- ترتيب القفل: مندوب بيقبل أو بيتسندله = `profiles` بتاعه، وبعده `orders`. التسوية = `orders`، وبعده `profiles` بتاع العميل، وبعده اللي دعاه. الطلب = `profiles` بتاع العميل، وبعده `coupons`. الشكوى = `complaints`، وبعدها `orders`، وبعدها `profiles`.
- `security definer`: `set search_path = ''` وتحقق من `auth.uid()` والدور، و`grant execute` صريح لـ `authenticated` بس. أخطاء بأكواد `P0001`، وكل كود في `errors.ts` والملفين.
- التاجر ميقراش كوبون ولا رصيد ولا شكوى. والمندوب ميتعرضش عليه نوع الخصم.
- الفلوس بالقروش، والعرض بـ `formatPrice` و`formatNumber`. اسم InstaPay والأكواد والأرقام في `<bdi dir="ltr">`، ونص المستخدم في `<bdi>`. ألوان الـ Design System وlogical properties بس.
- `packages/api` و`packages/shared` من غير أي حاجة خاصة بالويب. الكتابة المباشرة بـ `sendOne`.
- قبل كل commit: `pnpm lint && pnpm typecheck && pnpm test`. ومتبدأش المرحلة 8.

## Review Focus

1. **الرد على "سجّل التحويل" أو "وافق" ضاع والأدمن داس تاني:** حركة واحدة، ومن غير رسالة خطأ (Task 1، Task 4).
2. **رصيد العميل غطّى الطلب كله:** مفيش "استلمت 0 ج.م من العميل؟" عند المندوب، ولا "هتدفع 0 كاش" عند العميل (Task 9، Task 10).
3. **الكوبون خلص أو الرصيد اتصرف من جهاز تاني والعميل بيأكد:** بيتسأل بالإجمالي الجديد، ومفيش أوردر بسعر مشافوش (Task 8، Task 9).
4. **أوردرين لنفس العميل اتسلموا في نفس اللحظة وهو عنده 8:** المكافأة بتنزل مرة عند العاشر، ومتضيعش (Task 12).
5. **التاجر أكد رجوع الأصناف والأدمن بيعوّض المندوب في نفس اللحظة:** المندوب مياخدش فلوسه مرتين (Task 14).

## خريطة الملفات

| المكان | المسؤولية |
|---|---|
| `supabase/migrations/<ts>_wallet_entry_types.sql` | `payout` و`store_refund`. لوحدها، لأن قيمة enum جديدة متتستخدمش في نفس الـ transaction |
| `<ts>_wallets.sql`، و`tests/33_wallets.test.sql` | التسوية، والشحن، والتحويل، والتعديل |
| `<ts>_commission.sql`، و`tests/34_commission.test.sql` | كشوف العمولة |
| `<ts>_coupons_and_wallet_payment.sql`، و`tests/35_coupon_orders.test.sql` | تسعير الكوبون والرصيد، والطلب بيهم |
| `<ts>_rewards.sql`، و`tests/36_rewards.test.sql` | الصرف، والتقدّم، والتقرير |
| `<ts>_complaints.sql`، و`tests/37_complaints.test.sql` | شكوى المندوب، والحل |
| `packages/api/src/{wallet,admin-money,commission,coupons,rewards,complaints}.ts` | القراءة والكتابة |
| `packages/shared/src/{wallet,coupons,rewards}.ts`، و`schemas/money.ts` | schemas الردود والفورمات |
| `packages/web-core/src/components/{balance-card,wallet-entries}.tsx` | كارت الرصيد وقايمة الحركات، للموقعين |
| `apps/partners/src/features/wallet/` | محفظة المندوب والتاجر، والشحن |
| `apps/partners/src/features/merchant/statements/` | كشف التاجر |
| `apps/partners/src/features/admin/{money,coupons,rewards,complaints,customers}/` | شاشات الأدمن |
| `apps/web/src/features/wallet/`، و`features/cart/{coupon-box,wallet-switch}.tsx`، و`features/home/coupon-sheet.tsx` | محفظة العميل والخصم |
| `e2e/money.spec.ts` | الرحلات بالفلوس الحقيقية |

المسارات: `/driver/wallet` و`/driver/wallet/add`. و`/merchant/store/wallet` و`/merchant/store/wallet/add` و`/merchant/store/statements/$month` (`2026-11`، والشهر الحالي ينفع). و`/admin/money/topups/$topupId` و`/admin/money/wallets/$profileId` و`/admin/money/statements?month=`، و`/admin/coupons/$couponId`، و`/admin/rewards?month=`، و`/admin/complaints/$complaintId`، و`/admin/customers/$customerId`. و`/account/wallet`.

**الفروع:** `feat/phase-7-wallets` (Tasks 1 لـ 5)، و`feat/phase-7-commission` (6، 7)، و`feat/phase-7-coupons` (8 لـ 11)، و`feat/phase-7-rewards` (12، 13)، و`feat/phase-7-complaints` (14 لـ 16). كل واحد من `main` بعد دمج اللي قبله.

---

## PR 1: المحافظ والتسوية

### Task 1: قواعد المحفظة في الداتابيز (القرارات 1، 9، 10، 12، 17 لـ 20)

**Files:** Create: `<ts>_wallet_entry_types.sql`، و`<ts>_wallets.sql`، و`33_wallets.test.sql`. Modify: `16_wallets.test.sql` (النوعين الجداد)، و`31_driver_orders.test.sql` (شرط الرصيد)، و`errors.ts` و`errors` في الملفين (**كل** أكواد ملف النصوص)، و`database.types.ts`.

**Interfaces (Produces):**
```sql
alter type public.wallet_entry_type add value 'payout';        -- سالب، ولازم payout_method وcreated_by
alter type public.wallet_entry_type add value 'store_refund';  -- سالب، ولازم order_id وcomplaint_id وcreated_by
create type public.payout_method as enum ('instapay', 'vodafone_cash', 'cash');
wallet_entries.payout_method public.payout_method   -- موجود مع payout بس
wallet_entries.request_id uuid unique               -- رقم محاولة الأدمن
platform_settings.instapay_address text (3..80)، vodafone_cash_number text (01 + 9 أرقام)   -- + grant update
private.settle_order()                              -- trigger: after update of status on orders
public.request_topup(p_amount_cents integer, p_method public.topup_method, p_receipt_path text) returns uuid
public.review_topup(p_topup_id uuid, p_approve boolean, p_reason text default null) returns void
public.record_payout(p_request_id uuid, p_profile_id uuid, p_amount_cents integer, p_method public.payout_method) returns void
public.adjust_wallet(p_request_id uuid, p_profile_id uuid, p_amount_cents integer, p_reason text) returns void  -- الإشارة في المبلغ
public.topup_accounts() returns table (instapay text, vodafone_cash text)     -- شريك active بس
public.list_wallets(p_side text, p_query text, p_offset integer default 0)    -- side: owing | credit | all
  returns table (profile_id uuid, name text, role public.app_role, phone text, center_ar text, center_en text,
                 balance_cents bigint, last_topup_at timestamptz)             -- 50 في الصفحة
```
- `settle_order` حسب `new.status`، ولما `old.status` مختلفة بس:
  - `delivered`: `discount_compensation` = `gross_cents - cash_due_cents` لو أكبر من 0. و`order_fee` = سالب `driver_fee_cents` لو الرسم أكبر من 0 و`free_until` فاضي أو `<= delivered_at`.
  - `failed` و`not is_returnable`: `failed_order_compensation` بـ `items_total_cents`. بيتشال من `mark_failed`.
  - `cancelled` و`rejected` و`failed`: `order_payment_return` للعميل بـ `wallet_cents` لو أكبر من 0.
  - `cancelled` و`rejected`: `coupon_redemptions.released_at = now()`.
- `private.driver_state`: `ready` لما الرصيد `>= driver_fee_cents * (الأوردرات المفتوحة + 1)`.
- `adjust_wallet`: موجب لعميل = `gift`، وغيره = `adjustment`. العميل ميبقاش تحت الصفر.
- `list_wallets`: `owing` = رصيد أقل من 0، الأكبر دين الأول. `credit` = شريك رصيده أكبر من 0، الأكبر الأول. `all` = كل حساب مكمّل تسجيله. الاسم = اسم المحل للتاجر. البحث بالاسم (`private.normalize_search`) أو أرقام الموبايل.

- [ ] **Step 1: اكتب الاختبارات** (الرسم 300)

| الحالة | المتوقع |
|---|---|
| `delivered` بعد الفترة المجانية، من غير خصم | حركة واحدة: `order_fee` −300 |
| `delivered`، 20000 أصناف + 1500 توصيل، ورصيد 3000 | +3000 و−300، وصافي المندوب من المثال في قسم 9 = 1200 |
| `free_until` بعد التسليم بثانية / قبله بثانية / الرسم 0 | مفيش رسم / −300 / مفيش رسم |
| الأدمن سلّم مكان المندوب | نفس الحركات للمندوب، مش للأدمن |
| `failed` لمطعم برصيد 3000 | المندوب +20000 بس، والعميل +3000، والكوبون `released_at` فاضي |
| `failed` لسوبر ماركت برصيد 3000 | مفيش حركة للمندوب، والعميل +3000 |
| `cancelled` من العميل، ومن الأدمن، و`rejected` | العميل +3000، و`released_at` مكتوب، ومفيش حركة للمندوب |
| أوردر رجع للقايمة واتسند لمندوب تاني واتسلم | الحركات للتاني بس |
| مندوب رصيده 599 ومعاه أوردر / 600 / 300 ومعهوش | `low_balance` / `ready` / `ready` |
| `request_topup`: مندوب، تاجر، صنايعي / عميل، أدمن، موقوف | `pending` / `not_allowed` |
| مبلغ 99 / 100 / 5000000 / 5000001 | `amount_invalid` / يتقبل / يتقبل / `amount_invalid` |
| من غير صورة / صورة حد تاني / نفس الصورة تاني من صاحبها | `receipt_missing` / خطأ `check_media` / نفس الـ id |
| رابع شحنة مستنية | `too_many_topups` |
| `review_topup` موافقة / تاني / رفض بعدها | +المبلغ مرة واحدة / ينجح / `topup_changed` |
| رفض من غير سبب / بسبب، وصاحبها يقراه | `reason_invalid` / السبب ظاهر |
| `record_payout` 5000 من 8000 / 8001 / لعميل / لمندوب موقوف | −5000 / `balance_too_low` / `not_allowed` / يتقبل |
| نفس `p_request_id` تاني في `record_payout` و`adjust_wallet` | حركة واحدة، ومن غير خطأ |
| `adjust_wallet` +5000 لعميل / −3000 لتاجر رصيده 0 / لعميل رصيده 1000 | `gift` / رصيده −3000 / `balance_too_low` |
| سبب حرفين / مبلغ 0 / حساب مش موجود | `reason_invalid` / `amount_invalid` / `wallet_not_found` |
| `topup_accounts`: مندوب / عميل، موقوف / `anon` | الرقمين / `not_allowed` / `42501` |
| `list_wallets`: التلات أنواع، وبحث باسم محل وبآخر 4 أرقام | الترتيب والأسماء صح |
| غير الأدمن في `review_topup` و`record_payout` و`adjust_wallet` و`list_wallets` / `anon` | `not_allowed` / `42501` |

- [ ] **Step 2:** 🔒 Push وdraft PR (فيه التصميم والخطة والنصوص والصور). المتوقع: `33` يقع لأن الـ functions مش موجودة.
- [ ] **Step 3:** اكتب الـ migrations، والـ types من artifact `database-types`. المتوقع: الـ CI أخضر.
- [ ] **Step 4:** Commit: `Settle an order the moment it ends`.

### Task 2: قراءة وكتابة المحفظة

**Files:** Create: `packages/shared/src/wallet.ts`، و`schemas/money.ts`، و`packages/api/src/{wallet,admin-money}.ts` باختباراتهم. Modify: `settings.ts` و`schemas/admin.ts` (كارت أرقام الشحن)، و`index.ts` في الاتنين، و`wallet` في ملفات `packages/shared/src/i18n`.

**Interfaces (Produces):**
```ts
type WalletEntry = { id: number; type: Enums['wallet_entry_type']; cents: number; at: string; orderNumber: number | null; reason: string | null
  method: 'instapay' | 'vodafone_cash' | 'cash' | null; statement: { month: string; rateBps: number; salesCents: number } | null; byName: string | null }
type Topup = { id: string; cents: number; method: TopupMethod; status: 'pending' | 'approved' | 'rejected'; at: string; reason: string | null }
type AdminTopup = Topup & { receiptPath: string; person: { id: string; name: string; role: PartnerRole; phone: string | null; center: Named } }
WALLET_KEY = ['wallet'] · ADMIN_MONEY_KEY = ['admin-money']
balanceQuery(client, profileId): number · walletEntriesQuery(client, profileId)   // infinite، 30، الأحدث الأول
topupAccountsQuery(client) · myTopupsQuery(client, userId)                       // المستنية، وآخر مرفوضة لو مفيش شحنة بعدها
requestTopup(client, { cents, method, receiptPath }): Promise<string>
adminTopupsQuery(client) · adminTopupQuery(client, id) · waitingTopupsQuery(client): number   // كل 60 ثانية
walletsQuery(client, { side, query }) · walletOwnerQuery(client, profileId)
reviewTopup(client, { id, approve, reason? }) · recordPayout(client, { requestId, profileId, cents, method }) · adjustWallet(client, { requestId, profileId, cents, reason })
topupSchema · moveSchema · payoutSchema(balanceCents)
```

- [ ] **Step 1: اختبارات:** تحويل كل نوع حركة، ومحفظة من غير حركات = 0، والمرفوضة بتختفي بعد شحنة أحدث، والصفحة التانية بتبدأ بعد آخر `id`، والمبالغ `1` و`50000` و`50000.5` و`0`، و`payoutSchema` بأكبر من الرصيد.
- [ ] **Step 2:** `pnpm vitest run packages/api/src/wallet.test.ts packages/api/src/admin-money.test.ts` يقع. **Step 3:** الكود. **Step 4:** أخضر. Commit: `Read wallets and move money`.

### Task 3: محفظة المندوب والتاجر (القرارات 1، 5، 17)

**Files:** Create: `web-core/src/components/{balance-card,wallet-entries}.tsx`، و`features/wallet/{wallet-page,topup-form,topup-status}.tsx`، و`wallet.test.tsx`، والمسارات الأربعة. Modify: `driver-shell.tsx` (خانة تالتة)، و`store-page.tsx` (جزء `wallet`)، و`merchant-shell.tsx` (`WHOLE_PAGES`)، و`offers-list.tsx` (زرار الشحن في `low_balance`)، و`driver/orders/order-detail.tsx` (بيحدّث `WALLET_KEY` بعد التسليم والفشل)، والـ test kits. الشكل: `driver-wallet.png` و`merchant-wallet.png` و`wallet-en.png`.

**Interfaces (Produces):** `BalanceCard({ cents, hint, action? })` (أقل من 0: `owed` بالقيمة الموجبة)، و`WalletEntries({ profileId, emptyHint })`، و`WalletPage({ profile, hint, extra? })`.

- [ ] **Step 1: اختبارات** (كلهم بقيمتين `screenSize.isWide`)

| الاختبار | المتوقع |
|---|---|
| رصيد 8700 والرسم 300 / 200 / فترة مجانية | "يكفي رسم 29 أوردر" / `coversNone` / `free` بالتاريخ |
| تاجر رصيده −42000 | "عليك للفه 420 ج.م"، و`storeOwes` |
| كل نوع حركة | النص والإشارة، والرقم والسبب في `<bdi>` |
| الشحن: رقمين / رقم واحد / مفيش | اختيارين / من غير اختيار / `noAccounts` وزرار المكالمة، ومن غير فورم |
| "انسخ" | الرقم في الـ clipboard، و`copied` |
| ابعت من غير صورة / والصورة بتترفع | `receipt_missing` / `photo_uploading` |
| نجاح | يرجع للمحفظة، و"بتتراجع" ظاهرة |
| الرد ضاع وداس تاني | نفس `receiptPath`، وشحنة واحدة |
| مرفوضة | السبب ظاهر، وبيختفي بعد شحنة جديدة |
| `low_balance` في المتاح | زرار "اشحن المحفظة" يفتح `/driver/wallet/add` |
| عرض الشاشة اتغيّر والفورم مكتوب | اللي اتكتب والصورة فاضلين |

- [ ] **Step 2:** يقعوا. **Step 3:** الكود. **Step 4:** أخضر، وقارن بالصور على 360 و390 و1280، RTL وLTR. Commit: `Show drivers and merchants their wallet`.

### Task 4: "الفلوس" عند الأدمن (القرارات 1، 18 لـ 20)

**Files:** Create: `features/admin/money/{money-tabs,topups-page,topup-review,wallets-page,wallet-detail,move-sheet,payout-sheet}.tsx`، و`money.test.tsx`، والمسارات، و`admin/settings/topup-card.tsx`. Modify: `admin-shell.tsx` و`more-page.tsx` ("الفلوس" مكان "المكان" على الموبايل)، و`settings-page.tsx`، والـ test kit. الشكل: `admin-money.png`.

- [ ] **Step 1: اختبارات** (بالعرضين)

| الاختبار | المتوقع |
|---|---|
| شحنة جديدة والصفحة مفتوحة | العداد يزيد خلال دقيقة |
| "وافق" ← تأكيد | `review_topup`، والرسالة، والتالية بتفتح على اللابتوب، والقايمة على الموبايل |
| أدمن تاني سبقه (`topup_changed`) | الرسالة، والقايمة تتحدّث |
| الرفض بسبب جاهز / مكتوب من حرفين | النص يتبعت / `reason_invalid` |
| آخر شحنات: فيه / مفيش | القايمة / `lastNone` |
| الفلاتر والبحث، والرجوع من محفظة | في الـ URL، وبيفضلوا |
| حركة يدوية، والرد ضاع، وداس تاني | نفس `requestId`، وحركة واحدة |
| قفل الشاشة وفتحها | `requestId` جديد |
| "سجّل تحويل ليه": رصيد موجب لشريك / 0 أو سالب / عميل | ظاهر والمبلغ مكتوب / مخفي / مخفي |
| تاجر اسمه متغيّر | اسم المحل، مش اسم الحساب |
| كارت أرقام الشحن: رقم غلط / فاضي | `store_phone_invalid` / يتحفظ `null` |
| شريط الموبايل | الأوردرات، والتسجيلات، والفلوس، والمزيد. و"المكان" في "المزيد" |

- [ ] **Step 2:** يقعوا. **Step 3:** الكود. **Step 4:** أخضر، وقارن بالصور. Commit: `Let admins review transfers and wallets`.

### Task 5: الرحلة، والمراجعة، والدمج

**Files:** Create: `e2e/money.spec.ts`. Modify: `e2e/helpers.ts` (`endFreePeriod(phone)`)، و`docs/ARCHITECTURE.md` (قسمي 9 و15: `settle_order`، وترتيب القفل، ورقم المحاولة)، و`CLAUDE.md` (سطر: حركات الأوردر في `settle_order` بس).

- [ ] **Step 1: e2e على 390 و1280:** مندوب خلصت فترته ورصيده 0 يشوف "رصيدك مش مكفّي"، ويشحن بصورة، والأدمن يوافق، ويقبل أوردر ويسلّمه، والرسم يظهر في محفظته. والأدمن يسجّل تحويل، والرصيد يقل عند المندوب. وكل الشاشات الجديدة بـ `layoutProblems` على التلات عروض باللغتين.
- [ ] **Step 2:** CI أخضر. **Step 3:** مراجعة مستقلة للفرع، وكل مشكلة مهمة باختبار وقع الأول.
- [ ] **Step 4:** 🔒 طبّق الـ migrations على `laffa-dev`، و`pnpm db:types` من غير فرق. 🔒 ادمج.

---

## PR 2: العمولة

### Task 6: كشف الشهر (القرارات 4، 5، 16)

**Files:** Create: `<ts>_commission.sql`، و`34_commission.test.sql`، و`packages/api/src/commission.ts` باختباره.

**Interfaces (Produces):**
```sql
private.cairo_month(p_at timestamptz) returns date                         -- أول يوم في الشهر بتوقيت القاهرة
private.issue_statements(p_now timestamptz default now()) returns integer  -- عدد الكشوف الجديدة
cron: 'issue-statements'، '5 0,21,22 * * *'                                -- 12:05 بالليل القاهرة صيف وشتا، ومحاولة كمان
public.my_sales() returns table (orders_count integer, sales_cents bigint, commission_bps integer, commission_cents bigint)  -- الشهر الحالي
public.commission_month(p_month date) returns table (store_id uuid, merchant_id uuid, name text, orders_count integer, sales_cents bigint,
  commission_bps integer, commission_cents bigint, balance_cents bigint)
```
```ts
type Statement = { month: string; ordersCount: number; salesCents: number; rateBps: number; commissionCents: number }
statementsQuery(client, storeId) · mySalesQuery(client) · monthOrdersQuery(client, storeId, month) · commissionMonthQuery(client, month)
```
- `issue_statements`: لكل محل، كل شهر خلص فيه أوردرات `delivered` ومفيش كشف. النسبة = `store_terms` أو الافتراضي. العمولة = `round(sales * bps / 10000)`. `on conflict (store_id, month) do nothing`، والحركة للكشف الجديد بس، ولو العمولة أكبر من 0.

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| أوردرين 20000 و14000 بعد عرض، والتوصيل 1500 | مبيعات 34000، وعمولة 3400، وحركة −3400 |
| أوردر اتسلم 31 يناير 23:59 القاهرة / 1 فبراير 00:00 | يناير / فبراير |
| نفس الشيء في يوليو (التوقيت الصيفي) | الشهر الصح |
| ملغي، ومرفوض، وفاشل، ومفتوح | مش محسوبين |
| نسبة خاصة 700 / نسبة 0 / محل من غير أوردرات | 7% / كشف من غير حركة / مفيش كشف |
| تشغيل مرتين / شهرين فايتين | كشف واحد / كشفين |
| الشهر الحالي | مفيش كشف |
| رصيد 0 | −3400، والمحل لسه في `public_store_ids()` |
| أوردر بكوبون ورصيد | العمولة على `items_total_cents` كاملة |
| `my_sales`: تاجر / غيره. و`commission_month`: أدمن / غيره | أرقامه بس / `not_allowed` |
| `cron.job` | سطر واحد بالميعاد ده |

- [ ] **Step 2:** Push، يقع. **Step 3:** الكود والـ types. **Step 4:** أخضر. Commit: `Charge the monthly commission`.

### Task 7: كشوف الحساب عند التاجر والأدمن

**Files:** Create: `features/merchant/statements/{statement-list,statement-page}.tsx`، و`features/admin/money/statements-page.tsx`، واختباراتهم، والمسارين. الشكل: `merchant-wallet.png` و`admin-money.png`.

- [ ] **Step 1: اختبارات** (بالعرضين): الشهر الحالي أول سطر بـ `now` و`soFar`. وكشف قديم بـ `taken` وأوردراته. وتاجر جديد: `empty`. وشهر غلط في العنوان بيرجع للمحفظة. والأدمن: التلات أرقام = مجموع السطور، و`unpaid` = مجموع الأرصدة السالبة بس، والشهر في الـ URL، والسطر بيفتح المحفظة، وعلى الموبايل كروت بنفس معلومات الجدول.
- [ ] **Step 2:** يقعوا. **Step 3:** الكود. **Step 4:** أخضر، وقارن بالصور. **Step 5: e2e:** أوردر متسلم الشهر اللي فات (تاريخه من الـ service)، و`issue_statements`، والتاجر والأدمن يشوفوا نفس الرقم.
- [ ] **Step 6:** CI أخضر، ومراجعة مستقلة. 🔒 طبّق الـ migration. 🔒 ادمج. Commit: `Show what a month cost`.

---

## PR 3: الكوبونات والدفع من المحفظة

### Task 8: التسعير والطلب (القرارات 7، 9، 13 لـ 15، 23 لـ 25)

**Files:** Create: `<ts>_coupons_and_wallet_payment.sql`، و`35_coupon_orders.test.sql`. Modify: `29_place_order.test.sql` (الباراميترين الجداد)، و`errors.ts`، والـ types.

**Interfaces (Produces):**
```sql
private.coupon_cents(p_coupon public.coupons, p_items_cents bigint) returns bigint   -- النسبة لأقرب 25 قرش، وبعدها max_discount، وبعدها ≤ الأصناف
private.check_coupon(p_code text, p_customer_id uuid, p_store_id uuid, p_items_cents bigint, p_at timestamptz) returns jsonb
  -- {"id", "code", "problem", "discount_cents", "min_order_cents", "missing_cents"}
private.price_order(p_customer_id uuid, p_store_id uuid, p_items jsonb, p_zone_id bigint, p_code text, p_use_wallet boolean, p_at timestamptz) returns jsonb
  -- price_cart + {"coupon", "wallet_balance_cents", "wallet_cents", "cash_due_cents"}
public.quote_order(p_store_id uuid, p_items jsonb, p_zone_id bigint default null, p_coupon_code text default null, p_use_wallet boolean default false) returns jsonb
public.place_order(p_request_id uuid, p_store_id uuid, p_items jsonb, p_address_id uuid, p_note text, p_total_cents integer,
  p_coupon_code text default null, p_use_wallet boolean default false) returns uuid   -- p_total_cents = cash_due اللي شافه
public.coupon_stats() returns table (coupon_id bigint, uses integer, cost_cents bigint, sales_cents bigint)
private.coupon_tries (customer_id uuid, code text, tried_at timestamptz, primary key (customer_id, code))
```
- `quote_cart` للزائر زي ما هي. `quote_order` للعميل بس، و`volatile` لأنها بتسجّل الأكواد الغلط.
- ترتيب المشاكل: `too_many`، و`not_found` (مش موجود، أو مقفول، أو لسه مبدأش)، و`ended`، و`used_up`، و`place`، و`used`، و`first_only`، و`min`. الكود بيتنضف: `upper(trim)`.
- `coupon_tries` بتسجّل `not_found` بس، وبتتعد في آخر ساعة، وبتتمسح الأقدم. الكود الغلط المتكرر بيتعد مرة.
- `wallet_cents` = `least(الرصيد, gross - الخصم)`. وبيبقى 0 لو `p_use_wallet` لأ أو الرصيد مش أكبر من 0.
- `place_order`: تقفل العميل، وبعده صف الكوبون (`for update`) قبل ما تعد الاستخدام. كوبون فيه مشكلة = من غير خصم. ولو `cash_due_cents <> p_total_cents`: `price_changed`. وبتكتب `order_payments` كاملة، و`coupon_redemptions`، و`order_payment` بالسالب.
- trigger `private.guard_coupon` على `coupons`: الكود مبيتغيرش بعد أول استخدام (`coupon_used`).

- [ ] **Step 1: اكتب الاختبارات** (أصناف 20000 وتوصيل 1500)

| الحالة | المتوقع |
|---|---|
| 20% لحد 4000 / 20% من غير حد على 20150 / 5000 ثابت على أصناف 4000 | 4000 / 4025 / 4000 |
| كوبون 4000 ورصيد 3000 | `cash_due` 14500، والحركة −3000، و`gross` 21500 |
| رصيد 50000 | `wallet_cents` = الباقي كله، و`cash_due` 0، والرصيد مبينزلش تحت 0 |
| عرض تاجر + كوبون | الكوبون على الأصناف بعد العرض، والحد الأدنى كمان |
| كل مشكلة من التمانية | الاسم الصح، وخصم 0 |
| أقل طلب 25000 | `min`، و`missing_cents` 5000 |
| `first_only`: من غير أوردرات / ملغي / مرفوض / فاشل / مفتوح | يتقبل / يتقبل / يتقبل / `first_only` / `first_only` |
| استخدام 1 لكل عميل، وأوردره اتلغى / فشل | ينفع تاني / `used` |
| آخر استخدام وعميلين | الأول ياخده، والتاني `price_changed` من غير أوردر |
| الرصيد نزل بعد ما شاف السعر | `price_changed`، ومفيش حركة ولا استخدام |
| كود غلط والإجمالي من غير خصم | الأوردر بيتعمل بالإجمالي اللي شافه |
| نفس `request_id` تاني | نفس الأوردر، وحركة واحدة، واستخدام واحد |
| 10 أكواد غلط، وبعدها كود صح / نفس الكود الغلط 20 مرة / بعد ساعة | `too_many` / مرة واحدة / يتقبل |
| أوردر بكوبون ورصيد لحد التسليم | المندوب +7000، والعمولة على 20000 |
| التاجر يقرا `order_payments` و`coupon_redemptions` | 0 صفوف |
| `quote_order` من زائر / تاجر. و`coupon_stats` من عميل | `42501` / `not_allowed` / `not_allowed` |
| تغيير كود اتستخدم / تغيير قيمته | `coupon_used` / يتقبل |

- [ ] **Step 2:** Push، يقع. **Step 3:** الكود والـ types. **Step 4:** أخضر. Commit: `Take a coupon and the wallet off an order`.

### Task 9: السلة وصفحة الطلب ومحفظة العميل

**Files:** Create: `features/cart/{coupon-box,wallet-switch}.tsx`، و`features/wallet/wallet-page.tsx`، و`routes/account.wallet.tsx`، و`packages/shared/src/coupons.ts`، و`packages/api/src/coupons.ts` باختباراتهم. Modify: `packages/shared/src/cart.ts` (`quoteSchema`، و`cartSchema`)، و`packages/api/src/{cart,my-orders}.ts`، و`cart-store.ts`، و`use-cart-quote.ts`، و`use-place-order.ts`، و`cart-summary.tsx`، و`checkout.tsx`، و`order-options.tsx`، و`order-dialogs.tsx`، و`order-sent.tsx`، و`orders/{order-page,order-details,order-row}.tsx`، و`routes/account.index.tsx`. الشكل: `customer-cart-checkout.png` و`customer-cart-states.png` و`customer-order-tracking-states.png` و`customer-wallet.png`.

**Interfaces (Produces):**
```ts
type LaffaQuote = Quote & { coupon: { code: string; problem: CouponProblem | null; discountCents: number; minOrderCents: number; missingCents: number } | null
  walletBalanceCents: number; walletCents: number; cashDueCents: number }
orderQuoteQuery(client, { userId, storeId, items, zoneId, couponCode, usesWallet })
placeOrder(client, order: NewOrder & { couponCode: string | null; usesWallet: boolean })
cart store: { cart, couponCode: string | null, usesWallet: boolean }   // الكوبون بيفضل من غير سلة
cartActions.setCoupon(code: string | null) · cartActions.setUsesWallet(on: boolean)   // بيغيّروا requestId زي أي تعديل
MyOrder.payment: { cashCents: number; couponCents: number; walletCents: number; hasCoupon: boolean }
couponText(t, locale, coupon): string
```
- العميل بيستخدم `orderQuoteQuery` بالـ client بتاعه، والزائر `quoteQuery` زي ما هو.
- سلة محفوظة من قبل المرحلة دي بتتقري: `couponCode` = `null` و`usesWallet` = `false`.
- بعد الطلب والخروج: الاتنين بيرجعوا لأصلهم.

- [ ] **Step 1: اختبارات**

| الاختبار | المتوقع |
|---|---|
| كود بحروف صغيرة ومسافات ← طبّق | الكارت الأخضر بـ "وفّرت"، وسطر الخصم، وزرار بالإجمالي الجديد |
| كل مشكلة | نصها تحت الخانة، والزرار شغال بالإجمالي من غير خصم |
| كود شكله غلط (`ab`، أو عربي) | `coupon_code_invalid` من غير نداء |
| شيل الكوبون | الخانة فاضية، والإجمالي رجع |
| زائر كتب كود، ودخل، ورجع | "هنتأكد منه"، وبعدها اتطبّق لوحده |
| رصيد 0 / 3000 والمفتاح مقفول / مفتوح | الكارت مش ظاهر / الإجمالي كامل / ناقص 30 |
| الخصم والرصيد غطّوا الكل | `nothingToPay` مكان "كاش"، و"أكّد الطلب · 0 ج.م" |
| كوبون خلص وقت التأكيد | الـ Dialog بـ `priceBodyLaffa`، والتأكيد بالجديد |
| السعر نفسه اتغيّر | `priceBody` القديم |
| الرد ضاع بعد طلب بكوبون، وداس تاني | نفس الأوردر |
| سلة قديمة في `localStorage` | بتفتح زي ما هي |
| أوردر ملغي: كوبون ورصيد / رصيد / كوبون / مفيش. وفاشل برصيد وكوبون | `both` / `wallet` / `coupon` / مفيش سطر. و`wallet` |
| أوردر `cash_due` 0: مفتوح / متسلم، و"طلبك وصل" | `payNothing` / `paidNothing` / `payNothing` |
| "حسابي" و"محفظتي" | الرصيد، والحركات، والفاضي |

- [ ] **Step 2:** يقعوا. **Step 3:** الكود. **Step 4:** أخضر، وقارن بالصور على 360 و390 و1280. Commit: `Let customers pay with a coupon and their balance`.

### Task 10: المندوب والأدمن بيشوفوا الخصم (القرارات 21، 22)

**Files:** Modify: `packages/api/src/{driving,admin-orders}.ts` (`laffaCents`)، و`offer-card.tsx`، و`offers-list.tsx`، و`driver/orders/{order-detail,order-parts,order-state}.tsx`، و`admin/orders/order-detail.tsx`، واختباراتهم.

`laffaCents` = `payCents + earnCents - collectCents`، من غير عمود جديد في `order_offers`.

- [ ] **Step 1: اختبارات:** عرض بخصم 6000 فيه `laffaAdds`، ومن غير خصم مفيش السطر. وتحصيل 0: `askBodyFree`، و`collectNone`، و`deliverTitleFree`. وبعد التسليم `laffaAdded`. والأدمن `laffaPays`. ومفيش كلمة كوبون ولا رصيد العميل في لوحة المندوب، ولا أي أثر في لوحة التاجر.
- [ ] **Step 2:** يقعوا. **Step 3:** الكود. **Step 4:** أخضر. Commit: `Tell drivers what Laffa adds`.

### Task 11: كوبونات الأدمن والبانر، والدمج

**Files:** Create: `features/admin/coupons/{coupons-page,coupon-form}.tsx` باختبارهم، والمسار، و`apps/web/src/features/home/coupon-sheet.tsx`. Modify: `bannerSchema` (`target: 'coupon'` و`couponId`)، و`banner-form.tsx`، و`home/banners.tsx`، و`admin-shell.tsx`، و`more-page.tsx`. الشكل: `admin-coupons-rewards.png` و`customer-wallet.png`.

**Interfaces (Produces):** `COUPONS_KEY`، و`couponsQuery(client)` (ومعاها `coupon_stats`)، و`saveCoupon(client, { id?, values })`، و`bannerCouponsQuery(client)`، و`couponState(coupon, now)`، و`couponSchema`.

- [ ] **Step 1: اختبارات**

| الاختبار | المتوقع |
|---|---|
| نسبة / مبلغ | "أقصى خصم" ظاهر / مخفي وبيتبعت `null` |
| كود مكرر (`23505`) | `coupon_code_taken` على الخانة |
| كوبون اتستخدم | خانة الكود مقفولة |
| الأرقام | الاستخدام والتكلفة والمبيعات، و"من 100" لو ليه حد |
| بانر كوبون: من غير كوبون / بكوبون | `choice_required` / `coupon_id` متكتب والباقي `null` |
| الرئيسية: كوبون شغال / خلص / لمركز تاني | البانر ظاهر / مخفي / مخفي |
| "استخدمه في السلة" من غير سلة، وبعدها صنف | الكوبون مطبّق في السلة |

- [ ] **Step 2:** يقعوا. **Step 3:** الكود. **Step 4:** أخضر، وقارن بالصور.
- [ ] **Step 5: e2e:** الأدمن يعمل كوبون وبانر، وعميل معاه هدية 30 ج.م يفتح البانر ويطلب بالاتنين. المندوب يشوف "لفه هتضيف"، ويسلّم، ومحفظته تزيد. والتاجر مبيشوفش حاجة. وأوردر تاني يتلغي، والرصيد والكوبون يرجعوا.
- [ ] **Step 6:** CI أخضر، ومراجعة مستقلة. 🔒 طبّق الـ migration. 🔒 ادمج. Commit: `Let admins run coupons`.

---

## PR 4: المكافآت وكود الدعوة

### Task 12: الصرف (القرارات 2، 3، 8، 26 لـ 28)

**Files:** Create: `<ts>_rewards.sql`، و`36_rewards.test.sql`.

**Interfaces (Produces):**
```sql
private.grant_rewards()                          -- trigger: after update of status on orders، لما تبقى delivered
public.my_rewards() returns jsonb                -- [{"kind", "orders_count", "reward_cents", "min_order_cents", "done", "reached"}] للقواعد الشغالة
public.reward_report(p_month date) returns jsonb -- {"rules": [{"rule_id", "kind", "count", "cents"}], "top": [{"customer_id", "name", "cents"}]}، أكتر 10
insert into public.reward_rules: monthly_orders (10, 10000, 12000)، lifetime_orders (100, 50000, 12000)، referral (1, 1000, 5000, monthly_limit 10)
revoke delete on public.reward_rules from authenticated
```
- `grant_rewards` بتقفل `profiles` بتاع العميل (`for no key update`) قبل ما تعد، وبتعد `delivered` بـ `items_total_cents >= min_order_cents`. والأوردر نفسه لازم يتحسب.
- `monthly_orders`: العدد في شهر القاهرة `>= orders_count`، و`achievement` = `2026-12`. و`lifetime_orders`: العدد `% orders_count = 0`، و`achievement` = العدد. و`referral`: عدد أوردرات المدعو `= orders_count`، وبعد قفل صف اللي دعاه وعدّ مكافآته في الشهر، و`achievement` = رقم المدعو.
- `on conflict do nothing`، والحركة (`order_reward` أو `referral_reward`) للمكافأة الجديدة بس. وصاحبها لازم `active`.

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| الأوردر 9 / 10 / 11 في الشهر | مفيش / +10000 / مفيش |
| العاشر 11999 / 12000 | مفيش / +10000 |
| 10 في يناير و10 في فبراير، وأوردر 23:59 آخر الشهر بتوقيت القاهرة | مكافأتين / في شهره |
| عندو 8، واتنين اتسلموا ورا بعض من جلستين | مكافأة واحدة |
| الـ 100 والـ 200 / 150 | +50000 كل مرة / مفيش |
| ملغي، ومرفوض، وفاشل | مش محسوبين |
| المدعو كمّل أول أوردر 5000 / 4999 وبعده 5000 / تاني أوردر | اللي دعا +1000 / +1000 مرة عند التاني / مفيش |
| التسجيل بالكود بس | مفيش |
| الدعوة 11 في الشهر، والمدعو طلب تاني الشهر الجاي | مفيش في الاتنين |
| اللي دعا موقوف / قاعدة مقفولة / `ends_at` عدّى / لسه مبدأتش | مفيش |
| قاعدة اتشغلت والعميل عنده 12 في الشهر، وسلّم أوردر | +المكافأة مرة |
| قاعدتين شهريتين (10 و20) | كل واحدة لوحدها |
| `my_rewards` بعد 7 / بعد المكافأة / قاعدة مقفولة | `done` 7 / `reached` / مش موجودة |
| `my_rewards` لتاجر، و`reward_report` لعميل | `not_allowed` |
| الأدمن يمسح قاعدة | `42501` |

- [ ] **Step 2:** Push، يقع. **Step 3:** الكود والـ types. **Step 4:** أخضر. Commit: `Reward finished orders and invitations`.

### Task 13: شاشات المكافآت، والدمج

**Files:** Create: `packages/{shared,api}/src/rewards.ts` باختباراتهم، و`apps/web/src/features/wallet/rewards-card.tsx`، و`features/admin/rewards/{rewards-page,rule-card}.tsx` باختبارهم، والمسار. Modify: `customer-card.tsx` (المشاركة بتتنقل لـ `use-share-invite.ts` ويستخدموها الاتنين)، و`admin-shell.tsx`، و`more-page.tsx`. الشكل: `customer-wallet.png` و`admin-coupons-rewards.png`.

**Interfaces (Produces):** `myRewardsQuery(client, userId)`، و`rewardRulesQuery(client)`، و`saveRule(client, { id?, values })`، و`rewardReportQuery(client, month)`، و`rewardRuleSchema`.

- [ ] **Step 1: اختبارات:** التقدّم 7 من 10 بـ `role="progressbar"` وقيمته، و`reached`، ومفيش قواعد = الكارت مش ظاهر، وقاعدة الدعوة مقفولة = زرار المشاركة مش ظاهر في المحفظة. والأدمن: كل كارت بيتحفظ لوحده، و"قاعدة جديدة" بالأنواع التلاتة، و"أقصى دعوات" للدعوة بس، و`costNote` لقاعدة 10 أوردرات و100 ج.م وأقل أوردر 120 بعمولة 10% ورسم 3 = دخل 15 وتكلفة 10، والتقرير بالشهر في الـ URL.
- [ ] **Step 2:** يقعوا. **Step 3:** الكود. **Step 4:** أخضر، وقارن بالصور.
- [ ] **Step 5: e2e:** عميل جديد يسجّل بكود، ويستلم أول أوردر، واللي دعاه يشوف 10 ج.م في محفظته.
- [ ] **Step 6:** CI أخضر، ومراجعة مستقلة. 🔒 طبّق الـ migration. 🔒 ادمج. Commit: `Show customers how close a reward is`.

---

## PR 5: الشكاوى

### Task 14: الحل في الداتابيز (القرارات 11، 29، 30)

**Files:** Create: `<ts>_complaints.sql`، و`37_complaints.test.sql`.

**Interfaces (Produces):**
```sql
public.report_unpaid_return(p_order_id uuid, p_description text) returns uuid
public.resolve_complaint(p_complaint_id uuid, p_accept boolean, p_answer text, p_refund_cents integer default 0, p_charge_store boolean default false) returns void
```
- `report_unpaid_return`: مندوب الأوردر، و`failed` و`is_returnable` و`returned_at` فاضي. شكوى واحدة مفتوحة (`complaint_exists`).
- `resolve_complaint`:
  - شكوى عميل: `refund` لمحفظته. مجموع `refund` كل شكاوى الأوردر `<= cash_due_cents + wallet_cents`، وإلا `refund_too_big`.
  - شكوى مندوب: `p_refund_cents` = 0 أو `items_total_cents`. التعويض `failed_order_compensation`، و`orders.returned_at = now()`. لو `returned_at` مكتوب قبلها: `order_changed`.
  - `p_charge_store`: `store_refund` بنفس المبلغ من محفظة التاجر.
  - الرفض بمبلغ أكبر من 0: `amount_invalid`. ونفس الرد تاني ينجح، وغيره `complaint_changed`.

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| مندوب بيبلّغ عن أوردر راجع / تاني / بعد ما المحل أكد / مطعم / مش بتاعه | id / `complaint_exists` / `order_changed` / `order_changed` / `order_not_found` |
| رد من غير فلوس / 2500 / 2500 من المحل | `resolved` بس / العميل +2500 / ومعاها التاجر −2500 |
| دفع 14500 كاش و3000 رصيد وكوبون 4000: 17500 / 17501 | يتقبل / `refund_too_big` |
| شكوى تانية لنفس الأوردر بعد 10000 | الحد 7500 |
| شكوى مندوب بالتعويض | المندوب +تمن الأصناف، و`returned_at` مكتوب، ورقمه اتمسح، ومبقاش في "معايا" |
| المحل أكد الرجوع الأول، وبعدها التعويض / والعكس | `order_changed` من غير حركة / `confirm_return` ينجح من غير تغيير |
| تعويض بنص المبلغ | `amount_invalid` |
| رفض / نفس الرد مرتين / رد مختلف | `rejected` / حركة واحدة / `complaint_changed` |
| رد حرفين | `answer_invalid` |
| التاجر يقرا `complaints` / محفظته | 0 صفوف / `store_refund` برقم الأوردر |
| عمولة الشهر بعد مرتجع | زي ما هي |
| غير الأدمن / `anon` | `not_allowed` / `42501` |

- [ ] **Step 2:** Push، يقع. **Step 3:** الكود والـ types. **Step 4:** أخضر. Commit: `Settle complaints`.

### Task 15: شاشات الشكاوى والعميل

**Files:** Create: `packages/api/src/complaints.ts` باختباره، و`features/admin/complaints/{complaints-page,complaint-detail}.tsx`، و`features/admin/customers/customer-page.tsx`، و`features/driver/orders/{report-sheet,report-card}.tsx`، واختباراتهم، والمسارات. Modify: `admin-shell.tsx` و`more-page.tsx` (العداد على "المزيد" في الموبايل)، و`admin/orders/order-detail.tsx` و`admin/money/wallet-detail.tsx` (لينك العميل)، و`driver/orders/order-detail.tsx`، و`packages/api/src/driving.ts` (`complaints`). الشكل: `admin-complaints.png`.

**Interfaces (Produces):** `COMPLAINTS_KEY`، و`openComplaintsQuery(client)` (الأقدم الأول، كل 60 ثانية)، و`doneComplaintsQuery(client)`، و`complaintQuery(client, id)` (ومعاها `maxRefundCents`)، و`resolveComplaint(client, …)`، و`reportUnpaidReturn(client, { orderId, description })`، و`customerQuery(client, id)`. والإيقاف من `setAccountStatus` الموجودة.

- [ ] **Step 1: اختبارات** (بالعرضين)

| الاختبار | المتوقع |
|---|---|
| شكوى عميل بصور | الصور من لينك موقّع، وبتكبر |
| نص الزرار: من غير مبلغ / 25 / مندوب | `send` / `sendRefund` / `sendRepay` |
| مبلغ أكبر من الحد | `refund_too_big` من غير نداء |
| "اخصمهم من المحل" من غير مبلغ | مخفي |
| الرفض ومعاه مبلغ مكتوب | التأكيد، وبيتبعت 0 |
| `complaint_changed` / `order_changed` | الرسالة، والشكوى تتحدّث |
| الرد مكتوب، وعرض الشاشة اتغيّر، أو فتح شكوى تانية | فاضل / بيتسأل قبل ما يضيع |
| عداد الشكاوى | "الشكاوى" على اللابتوب، و"المزيد" على الموبايل |
| صفحة العميل | الأرقام، والإيقاف والرجوع بتأكيد |
| المندوب: أوردر راجع / بعد الإبلاغ / بعد الرد | الزرار / "بنراجعها" من غير زرار / الرد |
| بعد التعويض | الأوردر في "خلصت"، و"تعويض من لفه" |

- [ ] **Step 2:** يقعوا. **Step 3:** الكود. **Step 4:** أخضر، وقارن بالصور. Commit: `Let admins answer complaints`.

### Task 16: الرحلة، والتسليم

**Files:** Modify: `e2e/money.spec.ts`، و`docs/ARCHITECTURE.md` (أقسام 6 و9 و11 و15)، و`CLAUDE.md`. Create: `docs/superpowers/plans/2026-12-26-phase-7-handover.md`.

- [ ] **Step 1: e2e:** عميل يشتكي بصورة، والأدمن يرد ويرجّع 25 ج.م من المحل، والعميل يشوف الرد والرصيد، والتاجر يشوف "مرتجع أوردر". ومندوب يبلّغ عن محل مرجّعش، والأدمن يعوّضه، والأوردر يتقفل. وكل الشاشات على التلات عروض باللغتين.
- [ ] **Step 2:** CI أخضر، ومراجعة مستقلة، وتصليح المهم باختبار وقع الأول.
- [ ] **Step 3:** حدّث المستندات، واكتب التسليم.
- [ ] **Step 4:** 🔒 طبّق الـ migration على `laffa-dev`. 🔒 ادمج.
- [ ] **Step 5:** اعرض خطوات التجربة على `laffa-dev`: أوردر بكوبون ورصيد من الأول للآخر، وشحنة حقيقية بصورة.
