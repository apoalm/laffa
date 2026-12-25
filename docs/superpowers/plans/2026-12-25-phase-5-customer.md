# المرحلة 5 (العميل، ويب) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** العميل يختار مركزه، ويتصفح، ويملا السلة، ويطلب، ويتابع، ويقيّم أو يشتكي، من الموبايل أو اللابتوب.

**Architecture:** السعر وقبول الأوردر في Postgres: `quote_cart` و`place_order` بينادوا نفس `private.price_cart`. الصفحات العامة (الرئيسية، والقسم، والمحل، والبحث) بـ SSR كامل بـ client من غير جلسة، وصفحات العميل (السلة، والطلبات، والحساب) بـ `ssr: 'data-only'`. السلة على الجهاز، وRealtime إشارة بس ومعاها سؤال كل 30 ثانية.

**Tech Stack:** Supabase Postgres 17، وpgTAP، وTanStack Start/Router/Query، وZustand 5.1.1 (نفس نسخة `web-core`، وبيتضاف لـ `apps/web`)، وReact Hook Form + Zod، وTailwind + Radix، وVitest، وPlaywright. **مفيش مكتبات جديدة على المشروع.**

**Spec:** [2026-12-25-phase-5-customer-design.md](../specs/2026-12-25-phase-5-customer-design.md) (القرارات 1 لـ 32)، والشاشات في `docs/design/screens/customer-*.png`، و`docs/ARCHITECTURE.md` (أقسام 4 لـ 8 و13 لـ 15). والنصوص بالحرف في [2026-12-25-phase-5-texts.md](2026-12-25-phase-5-texts.md).

---

## Global Constraints

- كل شاشة على 360 و390 و1280، عربي وإنجليزي. كل زرار ومعلومة على العرضين، وتغيير العرض ميمسحش اللي اتكتب.
- ممنوع Docker أو `supabase start` على الجهاز. pgTAP والـ e2e في GitHub Actions بس. ومفيش `apps/mobile`.
- الداتابيز بـ migration + `pnpm supabase db push --remote` بس. migration اتطبقت متتعدلش.
- 🔒 = اسأل المستخدم واستنى موافقته: push، وفتح PR، ودمجه، وتطبيق migration على `laffa-dev`.
- `security definer`: `set search_path = ''` وتحقق من `auth.uid()` والدور. وكل function ليها `grant execute` صريح. `anon` ياخد `quote_cart` و`search_products` بس، ويتضافوا في `unexpected_anon_functions` في `00_guards.test.sql`.
- أخطاء الـ functions أكواد بـ `errcode = 'P0001'`، وكل كود في `errors.ts` و`errors` في الملفين.
- العميل مبيبعتش أسعار. الإجمالي اللي بيبعته للمقارنة بس.
- الفلوس بالقروش. المجاميع في الداتابيز `bigint`. العرض بـ `formatPrice` و`formatNumber` بس.
- `packages/api` و`packages/shared` من غير أي import للويب. الكتابة المباشرة بـ `sendOne`.
- Tailwind logical properties بس، ومفيش لون ولا مقاس بره الـ Design System. نص التاجر والعميل في `<bdi>`.
- مفيش كوبون، ولا محفظة، ولا صنايعية، ولا رفع روشتة، ولا حذف حساب في أي شاشة.
- قبل كل commit: `pnpm lint && pnpm typecheck && pnpm test`. ومتبدأش المرحلة 6.

## Review Focus

1. **الرد ضاع والعميل غيّر السلة وداس تاني:** يروح لأوردره الأول، ومفيش أوردر تاني (Task 9).
2. **الموبايل قفل التاب والعميل بيستنى كود الـ SMS:** السلة والعنوان اللي كتبه يفضلوا (Task 9).
3. **تابين مفتوحين على السلة:** اللي اتضاف في واحد يظهر في التاني، والتاب القديم ميرجّعش سلة اتطلبت (Task 5).
4. **الصفحة مفتوحة من ساعة والمحل قفل أو العرض خلص:** الحالة والسعر يتغيّروا لوحدهم خلال دقيقة (Task 4).
5. **أوردر لمحل وقف أو مركز اتخفى:** المتابعة وطلباتي يفضلوا مقروئين (Task 10).

## خريطة الملفات

| المكان | المسؤولية |
|---|---|
| `packages/shared/src/{cart,order-steps,time-words}.ts` | السلة والسطور والأسعار للعرض، ومراحل الأوردر، والساعة بالكلام |
| `packages/api/src/{shop,cart,addresses,my-orders,feedback}.ts` | قراءة المحلات، والتسعير والطلب، والعناوين، وأوردرات العميل، والتقييم والشكوى |
| `packages/web-core/src/lib/public-client.ts` | client من غير جلسة، للسيرفر والمتصفح |
| `packages/web-core/src/media/*` | `usePhotoUpload` و`UploadPhotoField`، منقولين من `apps/partners/src/components` |
| `packages/ui/src/components/{stepper,chip,stars,timeline,checkbox-list,carousel,disclosure}.tsx` | مكونات الـ Design System الناقصة |
| `apps/web/src/features/place/` | المركز والمنطقة، والـ cookie |
| `apps/web/src/features/shell/` | الهيدر، والشريط السفلي، وإطار الصفحة |
| `apps/web/src/features/{home,browse,store}/` | الرئيسية، والقسم والبحث، والمحل والصنف |
| `apps/web/src/features/{cart,address,orders,feedback}/` | السلة والتأكيد، والعناوين، والمتابعة، والتقييم والشكوى |

المسارات: `/town`، و`/`، و`/sections/$slug`، و`/stores/$storeId`، و`/stores/$storeId/reviews`، و`/search?q&show`، و`/cart`، و`/orders`، و`/orders/$orderId`، و`/orders/$orderId/problem`، و`/account`، و`/account/addresses`، و`/account/addresses/$addressId` (`new` للإضافة).

**التقسيم:** Tasks 1 لـ 6 في PR أول من `feat/phase-5-customer`، وTasks 7 لـ 12 في PR تاني من `feat/phase-5-orders`.

---

## الجزء الأول: التصفح والسلة

### Task 1: المحلات الظاهرة والتسعير في الداتابيز

**Files:** Create: `<ts>_shop.sql`, `supabase/tests/27_shop.test.sql`, `28_cart_prices.test.sql`. Modify: `00_guards.test.sql`، والاختبارات اللي بتعتمد على محل ظاهر من غير أصناف (المرشحين: 11، 12، 13، 18، 21، 24)، و`errors.ts` و`errors` في الملفين (**كل** أكواد ملف النصوص مرة واحدة)، و`database.types.ts`.

**Interfaces (Produces):**
```sql
private.store_is_open(p_store_id uuid, p_at timestamptz) returns boolean      -- نفس storeStatus، وبتحسب is_paused
private.offer_runs(p_offer public.offers, p_at timestamptz) returns boolean    -- نفس offerRunsAt
private.price_cart(p_store_id uuid, p_items jsonb, p_zone_id bigint, p_at timestamptz) returns jsonb
public.quote_cart(p_store_id uuid, p_items jsonb, p_zone_id bigint default null) returns jsonb   -- definer, stable, anon + authenticated
public.search_products(p_center_id bigint, p_query text) returns setof public.products           -- definer, stable, anon + authenticated
```
- `p_items`: `[{"product_id": uuid, "option_ids": [uuid], "pieces": 2}]` أو `"grams": 750` بدل `pieces`.
- الرد:
```json
{ "state": "open|closed|paused",
  "lines": [{ "product_id", "problem": null, "name", "name_en", "sale_unit", "pieces", "grams",
    "options": [{ "id", "group", "group_en", "name", "name_en", "price_cents" }], "offer_id",
    "unit_original_cents", "unit_price_cents", "original_cents", "total_cents" }],
  "items_original_cents", "items_discount_cents", "order_offer_id", "offer_discount_cents", "items_total_cents",
  "delivery_fee_cents", "total_cents", "min_order_cents", "max_order_cents",
  "is_below_min": false, "is_over_max": false,
  "next_offer": { "missing_cents", "min_order_cents", "percent", "amount_cents" } }
```
- السطور بنفس ترتيب `p_items`. `problem`: `gone` (اتمسح، أو من محل تاني، أو فئته مخفية)، و`sold_out`، و`options` (مش بتاعه، أو متكرر، أو خلص، أو العدد بره `min_select` لـ `max_select`)، و`prescription`، و`quantity` (الوحدة غلط). السطر اللي فيه مشكلة مبيدخلش في أي مجموع.
- `delivery_fee_cents` فاضي من غير منطقة، و`total_cents` = الأصناف بس ساعتها. ومنطقة بره المركز أو مقفولة = `zone_not_available`.
- حساب الوحدة: `discounted_cents(سعر الصنف)` لأحسن عرض + الإضافات كاملة. سطر القطع = الوحدة × العدد. وسطر الوزن = الوحدة × الجرامات ÷ 1000، متقرّب لأقرب 25 قرش (والنص لفوق)، ومش أقل من 25.
- عرض الأوردر: أكبر خصم من العروض اللي `min_order_cents` بتاعها ≤ مجموع السطور بعد خصمها. الخصم = المجموع − `discounted_cents(المجموع)`.
- `next_offer`: أقل `min_order_cents` لسه موصلوش، وخصمه عند الحد ده أكبر من الخصم الحالي.
- `is_below_min`: مجموع السطور **قبل** عرض الأوردر < `min_order_cents`. و`is_over_max`: `items_total_cents` > `centers.max_order_cents`.
- `private.public_store_ids()`: + فيه صنف `is_available` في فئة مش مخفية. وسياسة قراءة الأصناف للزائر: + الفئة مش مخفية.
- `search_products`: 2 لـ 60 حرف بعد التنضيف وإلا فاضي. `%` و`_` و`\` بيتهربوا. بتفلتر بالمركز و`public_store_ids()` والفئة، والمتاح الأول وبعده `similarity`، ولحد 40.

- [ ] **Step 1: اكتب `27_shop`**

| الحالة | المتوقع |
|---|---|
| محل كل أصنافه خلصت / رجع واحد متاح / المتاح في فئة مخفية | مش ظاهر / ظاهر / مش ظاهر |
| الزائر يقرا صنف في فئة مخفية / صاحب المحل | 0 / بيشوفه |
| `store_is_open`: الخميس 13:00 لـ 02:00، الخميس 23:00 / الجمعة 01:30 / الجمعة 02:00 | true / true / false |
| متساويين / من غير مواعيد / `is_paused` | true / false / false |
| `offer_runs`: 15:00 لـ 18:00 الساعة 18:00 / 22:00 لـ 02:00 يوم الخميس بس، الجمعة 01:00 / موقوف | false / true / false |
| بحث `كفته` / `KOFTA` / `%` / حرف واحد / 61 حرف | يلاقي "كفتة" / بالاسم الإنجليزي / فاضي / فاضي / فاضي |
| بحث عن صنف في محل موقوف أو مركز تاني | فاضي |

- [ ] **Step 2: اكتب `28_cart_prices`** (كفتة 120 عليها 20% على الفئة، وحواوشي 45، وليمون 25، وعرض أوردر 20 فوق 200، والتوصيل 15)

| السلة | المتوقع |
|---|---|
| كفتة + 2 حواوشي + ليمون | أصلي 23500، وخصم 2400، وأوردر 2000، وأصناف 19100، وإجمالي 20600 |
| كفتة + حواوشي + ليمون | 16600، و`missing_cents` 3400، وإجمالي 18100 |
| كفتة ومعاها جبنة 15 | الوحدة 13500 قبل، و11100 بعد |
| ربع كيلو من 35.50 / 750 جم من 20 / كيلو وربع من 33.33 | 900 / 1500 / 4175 |
| 2 كيلو من 100 واختيار فرم 10 | 22000 |
| 10% على المحل و15 ج.م على الصنف، والصنف بـ 100 | 8500، ورقم عرض الصنف |
| حد أدنى 50 وطلب 60 وعليه خصم 20 فوق 60 | `is_below_min` false، وأصناف 4000 |
| حد أقصى 1000 وأصناف 1010 بعد الخصم / 1000 بالظبط | `is_over_max` true / false |
| صنف خلص وسط السلة | السطر `sold_out`، والمجموع من غيره |
| اختيار من صنف تاني / متكرر / مجموعة إجبارية فاضية / أكتر من الحد | `options` في الأربعة |
| مجموعة إجبارية كل اختياراتها خلصت | `options` |
| قطعة لصنف بالكيلو / 300 جم / 0 قطعة | `quantity` |
| أسعار تعدّي حد الـ integer (3 أصناف بـ 2 مليار قرش) | `is_over_max` من غير خطأ |
| 51 سطر / `p_items` مش قايمة / `[]` | `cart_invalid` / `cart_invalid` / `cart_empty` |
| 99 قطعة / 100 / 50000 جم / 50250 | يتقبل / `quantity` / يتقبل / `quantity` |
| محل مش ظاهر / مقفول | `store_not_available` / `state: closed` والأسعار موجودة |

- [ ] **Step 3:** 🔒 Push وdraft PR (فيه التصميم والخطة والنصوص والصور). المتوقع: `27` و`28` يقعوا لأن الـ functions مش موجودة.
- [ ] **Step 4:** اكتب الـ migration. `gh run download -n database-types` وانقله لـ `packages/shared/src/database.types.ts`. وصلّح الاختبارات القديمة بإضافة صنف متاح لمحلاتها، من غير تغيير اللي بتتأكد منه. المتوقع: أخضر.
- [ ] **Step 5:** Commit: `Price a cart in the database`.

---

### Task 2: القواعد المشتركة وقراءة المحلات

**Files:** Create: `packages/shared/src/{cart,time-words}.ts`، و`packages/api/src/{shop,cart}.ts`، و`packages/web-core/src/lib/public-client.ts`، وكل واحد باختباره. Modify: `catalog.ts` (`slug` في `Section`)، و`index.ts` في الاتنين، و`apps/web/src/env.ts` و`.env.example` (`VITE_MEDIA_HOST`، زي موقع الشركاء).

**Interfaces (Produces):**

`packages/shared`:
- `type CartLine = { key: string; productId: string; optionIds: string[]; pieces?: number; grams?: number; name: string; nameEn: string | null; optionNames: string[]; unitCents: number; beforeCents: number | null }`
- `type Cart = { storeId: string; storeName: string; lines: CartLine[]; note: string; requestId: string } | null`
- `lineKey(productId, optionIds): string` (الترتيب مبيفرقش)، و`addLine(cart, store, line): Cart | 'other_store'`، و`setAmount(cart, key, amount): Cart` (0 = شيل، ولو فضيت = `null`)، و`lineCents(line): number`، و`cartCents(cart): number`، و`toQuoteItems(cart): QuoteItem[]`. أي تعديل بيعمل `requestId` جديد بـ `newId` بيتبعت من بره
- `spokenTime(t, time, locale): string`، و`opensText(t, status, now, locale): string | null`، و`minutesUntilOpen(status, now): number | null`

`packages/api`:
- `centerStoresQuery(client, centerId)` ← `StoreSummary[]` (المحل، و`sectionId`، ومواعيده، وعروضه، وتقييمه)، بـ `sendAll`
- `storeQuery(client, id)` ← `StorePage | null` (المحل، ومركزه، وقسمه، والفئات، والأصناف بـ `hasOptions`)، و`productOptionsQuery(client, productId)`، و`storeReviewsQuery(client, storeId)` (infinite، 20)
- `searchProductsQuery(client, centerId, query)`، و`quoteQuery(client, { storeId, items, zoneId })` ← `Quote` (camelCase، والـ JSON بيتفحص بـ Zod)
- `sortStores(stores, now): { open: StoreSummary[]; closed: StoreSummary[] }`، و`hasOffer(store, now): boolean`

`packages/web-core`: `getPublicClient(config): LaffaClient` (من غير جلسة، وبـ `storageKey` لوحده. على السيرفر حد 4 ثواني)، و`prefetchPage(queryClient, queries): Promise<void>` (السيرفر بيستنى لحد 4 ثواني ومبيرميش. المتصفح مبيستناش)

- [ ] **Step 1: اكتب الاختبارات**

| الاختبار | المتوقع |
|---|---|
| `addLine` نفس الصنف بنفس الاختيارات بترتيب تاني / باختيار مختلف / محل تاني | العدد يزيد / سطر جديد / `other_store` |
| `setAmount` لـ 0 لآخر سطر / 100 قطعة | `null` / 99 |
| `lineCents` و`unitCents` | **نفس أرقام** الوزن والإضافات في `28_cart_prices` |
| `requestId` بعد تعديل / بعد قراءة | بيتغيّر / زي ما هو |
| `spokenTime`: 17:00 / 00:00 / 05:30 / 13:00 | "5 العصر" و`5 PM` / "12 بالليل" و`midnight` / "5:30 الفجر" / "1 الضهر" |
| `opensText`: بعد ساعتين / بكرة / بعد 3 أيام / من غير مواعيد | الساعة / "بكرة …" / اليوم والساعة / `null` |
| `sortStores` | المفتوح بالتقييم والجديد في الآخر، والمقفول بالأقرب فتح، و`paused` آخر حاجة |
| `storeQuery` لمحل مش ظاهر / النت واقع | `null` / خطأ `network` |
| `quoteQuery` برد ناقص | خطأ `unknown`، مش `NaN` على الشاشة |
| `prefetchPage` والرد متأخر 10 ثواني، على السيرفر | يكمّل بعد 4، ومفيش خطأ |

- [ ] **Step 2:** `pnpm test packages`، يقعوا. **Step 3:** اكتب الكود. **Step 4:** أخضر. Commit: `Read the stores of a town`.

---

### Task 3: المركز وإطار الموقع

**Files:** Create: `packages/ui/src/components/{chip,stepper,stars,carousel}.tsx`، و`features/place/{place.ts,place-cookie.ts,town-page,zone-sheet}.tsx`، و`features/shell/{shop-shell,shop-header,bottom-nav,use-now}.tsx`، و`routes/town.tsx`، واختبارات. Modify: `routes/__root.tsx`، و`account.tsx` (سطر المركز، والشريط، ومشاركة كود الدعوة). الشكل: `customer-choose-center-soon.png`، والهيدر من `customer-home-*.png`.

**Interfaces (Produces):**
- `type Place = { centerId: number; zoneId: number | null }`، و`readPlace(): Place | null` (`createIsomorphicFn`: السيرفر من الـ request، والمتصفح من `document.cookie`)، و`savePlace(place: Place): void`. الـ cookie اسمها `laffa_place`، وقيمتها `"<center>.<zone?>"`، وسنة، و`SameSite=Lax`
- الـ root context فيه `place: Place | null` و`renderedAt: number`. و`usePlace(): { place; center: Center | null; zone: Zone | null; choose(place): Promise<void> }`
- `useNow(): number`: بيبدأ بـ `renderedAt` (عشان الـ hydration)، وبيتحدّث كل دقيقة ولما التاب يرجع
- `ShopShell({ header: 'home' | ReactNode, children })`، و`Stepper({ value, label, onChange, unit, size, removeAtMin })`

- [ ] **Step 1: اكتب الاختبارات** (كل شاشة على العرضين)

| الاختبار | المتوقع |
|---|---|
| `/` من غير cookie / بمركز شغال / بمركز `coming_soon` / بمركز اتخفى أو قيمة غلط | `/town` / الرئيسية / شاشة قريبًا / `/town` |
| اختيار المركز | الزرار مقفول لحد ما يختار، ومحافظة واحدة متختارة لوحدها |
| منطقة اتقفلت بعد ما اتحفظت | المركز يفضل، والمنطقة تبقى فاضية |
| غيّر المركز وفيه سلة | السلة تفضل، والمنطقة تتمسح |
| الشريط السفلي / اللابتوب | 4 خانات بـ `aria-current` / نفس اللينكات في الهيدر |
| المراكز محمّلتش | رسالة و"جرّب تاني"، ومش "مفيش مراكز" |
| `Stepper` بالكيلو | `¼` ثم `½`، والاسم في `aria-label` |

- [ ] **Step 2:** يقعوا. **Step 3:** اكتب الكود. **Step 4:** أخضر، وافتح `pnpm dev:web` على المقاسات التلاتة باللغتين. Commit: `Choose a town and an area`.

---

### Task 4: الرئيسية والقسم والبحث

**Files:** Create: `features/home/{home-page,banner-carousel,section-grid,offers-row}.tsx`، و`features/browse/{store-card,store-list,section-page,search-page}.tsx`، والـ routes، واختبارات. الشكل: `customer-home-*.png`، و`customer-offers.png`، و`customer-category-page.png`، و`customer-laptop-shop.png`.

**Interfaces:** Consumes: Task 2 و3. Produces: `StoreCard({ store, section, now })`، و`StoreCover({ store, section, dim })`، و`OpenLine({ status, now })`.

- [ ] **Step 1: اكتب الاختبارات**

| الاختبار | المتوقع |
|---|---|
| الأقسام | اللي فيها محل ظاهر بس، بترتيب الأدمن، ومن غير `service` |
| البانرات: 3 / 1 / 0 / مركز تاني / هدفه كوبون | نقط وحركة / من غيرهم / السلايدر مش موجود / مش ظاهر / مش ظاهر |
| السلايدر مع `prefers-reduced-motion` أو وهو متلمس | مبيتحركش لوحده |
| العروض: عرض شغال / محل مقفول / ساعات العرض خلصت | في الصف بعلامة "عرض" / مش في الصف / العلامة تختفي |
| الدقيقة اتغيّرت والمحل قفل والصفحة مفتوحة | ينزل في "مقفولة" من غير تحميل |
| كله مقفول | الشريط الكحلي بأول ميعاد فتح |
| القسم: "الأعلى تقييمًا" و"مفتوح دلوقتي" | في الـ URL، ومحل واحد = من غيرهم. وقسم مش موجود = 404 |
| بحث: `كشري` / مفيش / `<b>` / كتابة سريعة | الكلمة متعلّمة / الرسالة / نص عادي / آخر كلمة هي اللي بتظهر |
| محل من غير تقييمات | "جديد" من غير نجوم |
| SSR: الـ HTML من غير JavaScript | فيه أسماء المحلات. ولو Supabase بطيء، الصفحة تفتح بـ skeleton |

- [ ] **Step 2:** يقعوا. **Step 3:** اكتب الكود. **Step 4:** أخضر، وقارن بالصور. Commit: `Show what a town has to offer`.

---

### Task 5: المحل والصنف والسلة على الجهاز

**Files:** Create: `packages/ui/src/components/checkbox-list.tsx`، و`features/store/{store-page,store-head,menu-tabs,item-card,item-sheet,item-price,info-sheet,cart-panel,reviews-page}.tsx`، و`features/cart/{cart-store,cart-bar,other-store-dialog,use-add-to-cart}.tsx`، والـ routes، واختبارات. الشكل: `customer-store-*.png`، و`customer-product-options.png`، و`customer-offers.png`، والتقييمات من `customer-reviews-complaints.png`.

**Interfaces (Produces):**
- `useCart(): { cart: Cart; isReady: boolean }`، و`cartActions.{add, setAmount, remove, undo, clear, setNote}`. Zustand + `persist` في `localStorage` باسم `laffa-cart` و`version: 1`، و`skipHydration` والقراءة بعد أول رسم. **السيرفر مبيكتبش فيه أبدًا**، لأنه مشترك بين الطلبات. وتغيير من تاب تاني بيتقرا بحدث `storage`
- `ItemPrice({ product, offers, now })`: السعر، والقديم في `<s>` بـ `store.wasPrice` لقارئ الشاشة، وعلامة الخصم

- [ ] **Step 1: اكتب الاختبارات** (على العرضين)

| الاختبار | المتوقع |
|---|---|
| ضيف صنف عادي / بالكيلو / ليه اختيارات | يتضاف ومعاه "تراجع" / ربع كيلو / الشاشة تفتح |
| الشاشة: إجباري ناقص / وصل للحد الأقصى / اختيار خلص | رسالة والـ focus عليه / الباقي مقفول / مقفول |
| سعر الزرار: كفتة 120 بـ 20% + جبنة 15 × 2 | 222 ج.م |
| اختيارات الصنف محمّلتش | "جرّب تاني"، والزرار مقفول |
| صنف من محل تاني | السؤال. "أيوه" بتفضّي وتضيف، و"لأ" متغيّرش حاجة |
| محل مقفول / صنف خلص / صنف روشتة | مفيش إضافة في التلاتة، والسبب مكتوب |
| لينك محل من غير مركز / في مركز تاني / مش موجود | المركز يتحفظ / يتفرج بس ومعاه "غيّر المركز" / الرسالة بـ HTTP 404 |
| تاب تاني ضاف / تاب تاني طلب فالسلة فضيت | تظهر هنا / تفضى هنا |
| `localStorage` ممنوع أو فيه بيانات غلط | السلة تشتغل في الذاكرة / تبدأ فاضية، والصفحة مبتقعش |
| التابات وهو بينزل | التاب يتغيّر، والضغطة تنزله للفئة |
| تقييم مخفي / اسم المقيّم / رد المحل | مش ظاهر / الاسم الأول / تحت التعليق |

- [ ] **Step 2:** يقعوا. **Step 3:** اكتب الكود. **Step 4:** أخضر، وقارن بالصور. Commit-ين: `Show a store and its menu` و`Keep a cart on the device`.

---

### Task 6: صفحة السلة، ومراجعة الجزء الأول

**Files:** Create: `features/cart/{cart-page,cart-lines,cart-summary,cart-notices}.tsx`، و`routes/cart.tsx`، و`cart.test.tsx`، و`e2e/shop.spec.ts`. Modify: `e2e/helpers.ts` (`seedShop({ merchant, name })`: محل مفتوح 24 ساعة بفئات وأصناف وعرض). الشكل: `customer-cart-*.png`، و`customer-laptop-order.png`.

- [ ] **Step 1: اكتب الاختبارات**

| الاختبار | المتوقع |
|---|---|
| الملخص | من `quoteQuery` بس. وهو بيتحدّث: الرقم القديم باهت والزرار مقفول |
| أقل من الحد / أكتر من الحد / باقي على العرض / خد العرض | النص والشريط من ملف النصوص، والأولوية للحد الأدنى |
| سطر `sold_out` / `options` / `gone` | متعلّم ومعاه "شيل الصنف"، والتأكيد مقفول. `gone` و`quantity` بنص `cart.soldOut`، و`prescription` بنص `store.rxTitle` |
| من غير منطقة | "التوصيل" مكتوب جنبه "اختار منطقتك"، ومفيش إجمالي نهائي |
| السعر فشل يتحمّل | رسالة و"جرّب تاني"، والسلة موجودة |
| e2e على 390 و1280: مركز ← منطقة ← قسم ← محل ← صنفين واختيارات ← السلة | الإجمالي = الحساب باليد. وإعادة التحميل بتسيب السلة |
| e2e: كل صفحة على 360 و390 و1280، RTL وLTR | مبتسكرولش بالعرض، ومفيش تحذير hydration في الـ console |

- [ ] **Step 2:** يقعوا. **Step 3:** اكتب الكود، من غير زرار التأكيد (بييجي في Task 9). **Step 4:** أخضر. Commit: `Show what the cart costs`.
- [ ] **Step 5:** مراجع مستقل (superpowers:requesting-code-review) على الجزء كله. الأسئلة: رقم على الشاشة ممكن يختلف عن الداتابيز؟ وزائر يشوف محل أو صنف مش ظاهر؟ وحاجة مشتركة بين زائرين على السيرفر؟ صلّح المهم، كل واحد باختبار.
- [ ] **Step 6:** 🔒 `pnpm supabase db push --remote --dry-run`، واعرض النتيجة، وبعد الموافقة طبّق. وبعدها `pnpm db:types` و`git diff` يطلع فاضي. 🔒 دمج الـ PR.

---

## الجزء التاني: الطلب والمتابعة

### Task 7: الطلب والإلغاء في الداتابيز

**Files:** Create: `<ts>_customer_orders.sql`, `supabase/tests/29_place_order.test.sql`. Modify: `database.types.ts`.

**Interfaces (Produces):** definer، و`grant execute` لـ `authenticated` بس.
```sql
alter table public.orders add column request_id uuid;   -- + unique index (customer_id, request_id) where request_id is not null
public.place_order(p_request_id uuid, p_store_id uuid, p_items jsonb, p_address_id uuid, p_note text, p_total_cents integer) returns uuid
public.cancel_order(p_order_id uuid) returns void
```
`place_order` بالترتيب:

| # | الفحص | الكود |
|---|---|---|
| 1 | `has_role('customer')` | `not_allowed` |
| 2 | قفل صف `profiles` (`for update`)، ولو `request_id` موجود له = رجّع نفس الأوردر | — |
| 3 | أقل من 3 أوردرات `pending` | `too_many_pending_orders` |
| 4 | العنوان بتاعه / المحل ظاهر / المنطقة شغالة وفي مركز المحل | `address_not_found` / `store_not_available` / `zone_not_available` |
| 5 | المحل مفتوح | `store_closed` |
| 6 | `price_cart`، ومفيش `problem` في أي سطر | `cart_changed` |
| 7 | الحد الأدنى / الأقصى | `order_too_small` / `order_too_big` |
| 8 | الإجمالي = `p_total_cents` | `price_changed` |
| 9 | الملاحظة لحد 500 بعد التنضيف | `text_too_long` |

وبعدها `orders` و`order_payments` (من غير كوبون ولا محفظة) و`order_contacts` (نسخة من العنوان) و`order_items` (الاختيارات بـ `id`). و`cancel_order`: أوردره ← `order_not_found`. ملغي قبل كده = نجاح. مش `pending` ← `order_changed`. وبتقفل صف الأوردر.

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| سلة 206 ج.م من `28_cart_prices` | كل عمود في الأربع جداول، والعرضين، والسجل باسم العميل |
| نفس `request_id` تاني / بأصناف مختلفة / من عميل تاني | نفس الـ id ومفيش صفوف / نفس الـ id / أوردر جديد |
| كل صف في جدول الفحوصات فوق | الكود بتاعه، و**ولا صف** اتكتب |
| عنوان عميل تاني / منطقة في مركز تاني | `address_not_found` / `zone_not_available` |
| التاجر غيّر السعر / العرض خلص بين السلة والتأكيد | `price_changed` في الاتنين |
| الأوردر التالت / الرابع / الرابع بعد ما التاجر رد على واحد | يتقبل / `too_many_pending_orders` / يتقبل |
| تاجر، ومندوب، وأدمن، وعميل موقوف / `anon` | `not_allowed` / `42501` |
| العنوان اتعدّل أو اتمسح بعد الطلب | `order_contacts` زي ما هو |
| التاجر يقرا الأوردر / `order_contacts` و`order_payments` | الاسم والمنطقة / 0 |
| عميل تاني يقرا أي جدول من الأربعة | 0 |
| إلغاء `pending` / تاني / `accepted` / أوردر غيره | `cancelled` / نجاح / `order_changed` / `order_not_found` |
| `accept_order` بعد `place_order` | بيتقبل، و`order_offers` بـ `collect_cents` 20600 |

- [ ] **Step 2:** 🔒 Push على `feat/phase-5-orders`، يقع. **Step 3:** اكتب الـ migration، والـ types من الـ CI. أخضر. **Step 4:** Commit: `Let customers place an order`.

---

### Task 8: التقييم والشكوى في الداتابيز

**Files:** Create: `<ts>_feedback.sql`, `supabase/tests/30_feedback.test.sql`. Modify: `database.types.ts`.

**Interfaces (Produces):** definer، ولـ `authenticated` بس.
```sql
public.review_order(p_order_id uuid, p_store_stars integer, p_comment text, p_driver_stars integer default null) returns void
public.open_complaint(p_order_id uuid, p_kind public.complaint_kind, p_description text, p_photos text[]) returns uuid
public.order_actions(p_order_id uuid) returns table (can_review boolean, can_complain boolean)
```
الاتنين الأولانيين: عميل شغال (`not_allowed`)، وأوردره (`order_not_found`)، وقفل صف الأوردر. المهل من `platform_settings` (`review_days` و`complaint_hours`) من `delivered_at`. و`refund_refused` مش للعميل (`choice_required`).

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| تقييم 5 وتعليق، والمندوب 4 | صفين، ومتوسط المحل اتحدّث، والاسم "سارة" من "سارة محمد" |
| من غير نجوم المندوب / من غير نجوم المحل / 6 | صف واحد / `stars_required` / `stars_required` |
| مرة تانية / بعد 7 أيام وثانية / أوردر `picked_up` | `already_reviewed` / `review_closed` / `review_closed` |
| العميل يقرا تقييم المندوب / الزائر يقرا تقييم المحل | 0 / بيشوفه من غير رقم العميل |
| شكوى بـ 3 صور / 4 / صورة عميل تاني / صورة نوعها `prescription` | تتقبل / `too_many_photos` / `media_not_allowed` / `media_not_allowed` |
| بعد 24 ساعة وثانية / وفيه واحدة مفتوحة / والأولى اتحلت | `complaint_closed` / `complaint_exists` / تتقبل |
| وصف مسافات | `description_invalid`، ومفيش صفوف |
| التاجر أو المندوب يقرا الشكوى أو صورها | 0 |
| `order_actions`: بعد يوم ونص من التسليم / أوردر غيره | true وfalse / ولا صف |
| أدوار تانية / `anon` | `not_allowed` / `42501` |

- [ ] **Step 2:** Push، يقع. **Step 3:** اكتب الـ migration والـ types. أخضر. **Step 4:** Commit: `Let customers rate an order or report a problem`.
- [ ] **Step 5:** مراجع مستقل على الـ migration-ين. الأسئلة: ممكن أوردر يتعمل بسعر غلط أو مرتين؟ ومين يقرا عنوان عميل؟ صلّح، كل واحد باختبار.

---

### Task 9: التأكيد والعناوين

**Files:** Create: `packages/shared/src/schemas/customer.ts` (`addressSchema`)، و`packages/api/src/addresses.ts`، و`features/address/{address-form,address-choice,addresses-page,use-location,address-draft}.tsx`، و`features/cart/{checkout,use-place-order,order-sent,price-dialog,closed-dialog}.tsx`، والـ routes، واختبارات. Modify: `packages/api/src/cart.ts`، و`cart-page.tsx`، و`account.tsx`. الشكل: `customer-cart-*.png`، و`customer-account-checks.png`، و`customer-login-phone.png` (الرجوع للسلة).

**Interfaces (Produces):**
- `addressesQuery(client, userId)`، و`saveAddress(client, userId, values, id?): Promise<Address>` (بـ `requireUser` و`sendOne`)، و`deleteAddress(client, id)`
- `placeOrder(client, { userId, requestId, storeId, items, addressId, note, totalCents }): Promise<string>`، و`findOrderByRequest(client, requestId): Promise<string | null>`
- `usePlaceOrder(): { place(): void; isPending; problem: AppErrorCode | null; orderId: string | null }`
- مسودة العنوان في `sessionStorage` (`laffa-address`)، وبتتمسح بعد الطلب وعند الخروج

**الترتيب في `place()`:** لو آخر محاولة انتهت بـ `network`، الأول `findOrderByRequest` بالرقم القديم، ولو لقاه يفضّي السلة ويفتحه. وبعدها حفظ العنوان لو جديد (مرة واحدة)، ثم `placeOrder`. والسلة بتفضى بعد النجاح بس.

- [ ] **Step 1: اكتب الاختبارات**

| الاختبار | المتوقع |
|---|---|
| زائر | يشوف الفورم كله والزرار "سجّل عشان تطلب"، ويروح `/login?redirect=/cart` |
| رجع بعد الدخول، والصفحة اتحمّلت من جديد في النص | السلة والعنوان والملاحظة موجودين، وtoast الترحيب مرة واحدة |
| حساب مكملش / موقوف / شريك | يكمّل التسجيل ويرجع / `/suspended` / `/wrong-app` |
| أول طلب | العنوان يتحفظ الأول وبعده الطلب. ولو الطلب فشل والعميل داس تاني، العنوان ميتحفظش مرتين |
| عناوين محفوظة | آخر واحد اتعدّل متختار، واللي بره المركز أو منطقته مقفولة مش متاح ومكتوب ليه |
| غيّر العنوان لمنطقة تانية | سعر التوصيل والإجمالي يتحدّثوا قبل ما الزرار يتفتح |
| ضغطتين ورا بعض | نداء واحد |
| الرد ضاع وداس تاني / ضاع وغيّر السلة وداس | نفس `requestId` / يلاقي الأوردر الأول ويفتحه |
| `price_changed` | الـ dialog بالرقمين من `quoteQuery` جديدة. "أكّد" بيبعت الإجمالي الجديد |
| `store_closed` / `cart_changed` / `too_many_pending_orders` | الـ dialog بميعاد الفتح / السطر متعلّم / الرسالة ولينك طلباتي |
| الموقع: موافقة / رفض / 10 ثواني من غير رد | الإحداثيات بـ 6 أرقام / `shareDenied` / `shareFailed`، والطلب ينفع من غيره |
| العناوين: إضافة وتعديل ومسح | يتحفظوا بالأعمدة الصح، والمسح بتأكيد |
| فورم مفتوح والعرض اتغيّر | اللي اتكتب موجود |

- [ ] **Step 2:** يقعوا. **Step 3:** اكتب الكود. **Step 4:** أخضر، وقارن بالصور. Commit-ين: `Keep the addresses of a customer` و`Confirm an order from the cart`.

---

### Task 10: المتابعة وطلباتي

**Files:** Create: `packages/shared/src/order-steps.ts`، و`packages/api/src/my-orders.ts`، و`packages/ui/src/components/{timeline,disclosure}.tsx`، و`features/orders/{orders-page,order-row,order-page,order-head,order-details,cancel-sheet,use-order-again}.tsx`، والـ routes، واختبارات. الشكل: `customer-order-tracking-*.png`، و`customer-laptop-order.png`.

**Interfaces (Produces):**
- `orderSteps(status, history): { step: OrderStep; state: 'done' | 'now' | 'todo' | 'fail'; at: string | null }[]`
- `myOrdersQuery(client, userId)` (الحالية كلها)، و`myPastOrdersQuery(client, userId)` (infinite، 20)، و`myOrderQuery(client, id)` (الأوردر، والأصناف بالـ option ids، والدفع، والعنوان، والسجل، والتقييم، والشكوى)، و`cancelOrder(client, id)`، و`watchMyOrders(client, userId, onChange): () => void`
- `myOrderQuery` و`myOrdersQuery`: `refetchInterval` 30 ثانية طول ما فيه أوردر مفتوح

- [ ] **Step 1: اكتب الاختبارات**

| الاختبار | المتوقع |
|---|---|
| `orderSteps` لكل حالة من الـ 8 | زي الصورتين، و`rejected` و`cancelled` و`failed` من غير مراحل بعدهم |
| الأدمن رجّع الأوردر من المندوب للقايمة، ومندوب تاني قبل | المراحل بآخر وقت، ومن غير تكرار |
| المقبول من 25 دقيقة وتحضيره 20 | `head.acceptedLate`، ومفيش رقم بالسالب |
| `picked_up` من غير `delivery_minutes` | من غير "الوقت المتوقع" |
| رقم المندوب: `driver_assigned` و`picked_up` / `delivered` | لينك `tel:` / مش ظاهر |
| حدث Realtime / قطع ورجوع / خروج | يقرا تاني / يقرا تاني / الـ channel يتقفل |
| إلغاء: نجاح / المحل قبل في نفس اللحظة | "لغيت الطلب 2:15 م" / `order.errors.changed` والحالة الجديدة |
| ألغاه الأدمن | `head.cancelledByLaffa` |
| "اطلب تاني": كله متاح / صنف اتمسح / السلة فيها محل تاني / أوردر قديم من غير option ids | السلة / السطر متعلّم / السؤال / `options` |
| أوردر عميل تاني، أو رقم غلط في الـ URL | `order.errors.not_found` |
| محل الأوردر مبقاش ظاهر | الاسم والأصناف والعنوان من النسخة، واللوجو بالحرف، ومن غير "اطلب تاني" |
| طلباتي: زائر / فاضية / حالية وقديمة | زي الصور والنصوص |

- [ ] **Step 2:** يقعوا. **Step 3:** اكتب الكود. **Step 4:** أخضر، وقارن بالصور. Commit: `Follow an order until it arrives`.

---

### Task 11: التقييم والشكوى

**Files:** Move (`git mv`): `apps/partners/src/components/{use-photo-upload.ts,upload-photo-field.tsx}` لـ `packages/web-core/src/media/`. Create: `packages/api/src/feedback.ts`، و`features/feedback/{review-card,complaint-form,complaint-card}.tsx`، و`routes/orders.$orderId.problem.tsx`، واختبارات. الشكل: `customer-reviews-complaints.png`.

**Interfaces (Produces):** `reviewOrder(client, input)`، و`openComplaint(client, input)`، و`orderActionsQuery(client, id)` ← `{ canReview: boolean; canComplain: boolean }`.

- [ ] **Step 1: اكتب الاختبارات**

| الاختبار | المتوقع |
|---|---|
| من غير نجوم المحل / بيها بس / الاتنين | الزرار مقفول / نداء من غير نجوم المندوب / الاتنين |
| النجوم بالكيبورد، RTL وLTR | السهم بيزوّد في اتجاه القراية، وكل نجمة ليها اسم |
| بعد الإرسال / `already_reviewed` | الشكر والكارت يختفي / نفس الشيء |
| شكوى: نوع ووصف وصورة لسه بترفع | `photo_uploading` |
| اتبعتت / النت قطع وداس تاني فرجع `complaint_exists` | كارت "بنراجعها" في الاتنين |
| الأدمن حلها أو قفلها | الرد ظاهر، والحالة "اتحلت" أو "اتقفلت" |
| بعد 24 ساعة، ومعاه `supportPhone` / من غيره | زرار خدمة العملاء / مفيش زرار |
| اللابتوب / الموبايل | نافذة / صفحة، بنفس الفورم |

- [ ] **Step 2:** يقعوا. **Step 3:** اكتب الكود. **Step 4:** أخضر، واختبارات الشركاء ناجحة من غير تغيير غير الـ imports. Commit: `Ask how the order was`.

---

### Task 12: الرحلة كاملة، والمراجعة، والتسليم

**Files:** Create: `e2e/customer.spec.ts`، و`2026-12-25-phase-5-handover.md`. Modify: `ARCHITECTURE.md`، و`CLAUDE.md`، و`supabase/README.md`.

- [ ] **Step 1: اكتب الـ e2e**

| الرحلة | العرض |
|---|---|
| زائر يملا السلة ← يسجّل حساب جديد ← نفس السلة والعنوان ← يطلب ← التاجر يسمعه ويقبل ← المتابعة تتحدث لوحدها ← مندوب ← اتسلم ← تقييم ← شكوى بصورة | 390 |
| نفس الرحلة بعنوان محفوظ | 1280 |
| التاجر يغيّر السعر والعميل في السلة | 390 |
| الرد على `place_order` بيتقطع، وداس تاني | 390 |
| عميلين: واحد يفتح لينك أوردر التاني | 390 |
| كل صفحة جديدة على 360 و390 و1280، RTL وLTR، وصورها في `screens` | الثلاثة |

- [ ] **Step 2:** 🔒 Push. المتوقع: كل الـ jobs خضرا. Commit: `Try a whole order in a browser`.
- [ ] **Step 3:** مراجع مستقل على الجزء التاني كله، ضد التصميم والـ Review Focus. صلّح المهم، كل واحد باختبار.
- [ ] **Step 4:** 🔒 `db push --remote --dry-run`، واعرض، وبعد الموافقة طبّق. وراجع الـ Advisors.
- [ ] **Step 5: التجربة على `laffa-dev`.** محتاجة تاجر مقبول بمحل وأصناف، و`VITE_MEDIA_HOST` في `apps/web/.env.local`. المستخدم بيكتب كلمات السر. أوردر من موبايل، والتاجر يقبله من اللابتوب، والباقي بـ `pnpm order:test move`، وشكوى بصورة حقيقية على bunny.net.
- [ ] **Step 6:** حدّث `ARCHITECTURE.md`: قسم 5 (الخصم على سعر الصنف من غير الإضافات، وتقريب الوزن، والحد الأدنى قبل خصم الأوردر، والمحل الفاضي)، وقسم 6 (`quote_cart`، و3 أوردرات مستنيين، ورقم المحاولة)، وقسم 13 (الـ client العام، والـ SSR). و`CLAUDE.md`: وصف `order:test`.
- [ ] **Step 7:** CI أخضر، والـ PR يبقى ready. 🔒 الدمج بموافقة المستخدم.

---

## المتأجل

| الموضوع | المرحلة |
|---|---|
| تنبيه الأدمن إن المحل مردش، والإلغاء والإسناد، ومتابعة العملاء | 6 |
| الكوبون والمحفظة في `price_cart` و`place_order`، ورجوعهم مع الإلغاء، وبانر الكوبون، ورد الأدمن على الشكاوى | 7 |
| رد التاجر على التقييم (الأعمدة موجودة، والشاشة مش مرسومة، ومش مكتوب في أي مرحلة) | محتاج قرار |
| أصناف الروشتة ورفعها في السلة، و"اطلب بالروشتة" | 8 |
| مربع الصنايعية | 9 |
| إشعار العميل لما الحالة تتغيّر | 10 |
| `sitemap.xml` و`robots.txt` | قبل الإطلاق |
| حذف الحساب وشرط Google Play | قرار قبل 11 |
