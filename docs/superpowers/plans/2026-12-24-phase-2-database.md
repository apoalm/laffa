# المرحلة 2 (الداتابيز) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** كل جداول لفه موجودة ومحمية بـ RLS ومتختبرة، والبيانات الأولية جاهزة، ورفع الصور على bunny.net شغال، بحيث المراحل 3 لـ 9 تضيف functions وشاشات من غير ما تغيّر شكل الجداول.

**Architecture:** الجداول اللي أطراف مختلفة بتشوف أجزاء مختلفة منها متقسمة لجداول منفصلة، لأن الـ RLS بيحمي صفوف مش أعمدة. القواعد اللي بتحمي الداتا (انتقال الحالات، والسجل، والـ ledger، ونسخة العرض للمناديب) triggers وconstraints من دلوقتي. والأحداث نفسها (`place_order`، القبول، التسويات) functions في مرحلتها.

**Tech Stack:** Supabase Postgres 17، pgTAP، Supabase CLI 3.7.0، Edge Functions (Deno)، bunny.net، Vitest، GitHub Actions.

**Spec:** `docs/ARCHITECTURE.md` (أقسام 3 لـ 9 و13 و15 و16)، و`CLAUDE.md`، و`docs/design/screens/`، و`docs/design/design-system/design-tokens.md` (ألوان الأقسام).

---

## حالة المرحلة 1

- الـ CI أخضر على `main` (commit `362c10b`): lint وtypecheck والاختبارات والـ build والداتابيز والـ e2e.
- الـ migrations الاتنين متطبقين على `laffa-dev` زي ما هما في git.
- مفيش حاجة بتوقف المرحلة 2. حاجتين صغيرين كانوا متأجلين ليها، وهيتعملوا في Task 1: اسم الحساب بيقبل مسافات غير مرئية، وفحص الـ views مش شامل الـ materialized views.

## قراراتك (24 ديسمبر 2026)

| الموضوع | القرار |
|---|---|
| البانرات | جدول `banners` دلوقتي، وشاشته في لوحة الأدمن في المرحلة 3 |
| التقييمات والشكاوى وحذف الحساب | الجداول في 2. عند العميل في 5، وتقييم الصنايعي في 9، وحل الشكاوى بفلوس في 7 |
| غلاف المحل من غير صورة | لون القسم من `design-tokens.md`، والفاكهة yellow |
| إلغاء طلب الصنايعي | العميل يلغي لحد ما السعر يتكتب. الأدمن في أي وقت قبل ما الشغل يخلص |
| التاجر يشوف من بيانات العميل | الاسم والمنطقة بس |
| مندوب أو صنايعي مش هيقدر يكمل | الأدمن يرجّع الطلب للقايمة. للمندوب قبل الاستلام من المحل بس |
| مناطق القوصية | أرقام التصميم مثال: بيانات تجريبية على `laffa-dev` بس |
| bunny.net | الحساب لسه. الداتابيز الأول، والرفع آخر جزء |
| "المندوب جايلك خلال 10 دقايق" | مدة تقريبية لكل منطقة، اختيارية |
| اسم المقيّم | الاسم الأول بس |
| الصنايع | التمانية في الـ seed |

## قرارات أخدتها ومحتاجة مراجعتك

| # | القرار | السبب |
|---|---|---|
| 1 | عنوان العميل ورقمه في جدول لوحده، والمندوب يشوفه **والأوردر معاه بس**. بعد التسليم يختفي | "بعد القبول" في ARCHITECTURE مش محدد لحد إمتى |
| 2 | الكوبون والمحفظة في جدول لوحده، والتاجر **ميشوفهمش** | التاجر بياخد تمن الأصناف كامل، والباقي بين العميل ولفه |
| 3 | طلب الروشتة ليه رقم من نفس عداد الأوردرات، والأوردر بياخد نفس الرقم | التصميم بيعرض "طلب #1042" من أول المراجعة |
| 4 | الصيدلية تقدر ترفض طلب الروشتة | ARCHITECTURE فيه رفض العميل بس، والصيدلية ممكن ميكونش عندها أي صنف |
| 5 | كوبون "أول طلب بس" | موجود في بانر التصميم، ومش في قايمة الكوبونات |
| 6 | بيانات الأقسام والمراكز في **migration**، والبيانات التجريبية في `seed.sql` | `laffa-prod` بيتبني من الـ migrations، و`seed.sql` مبيوصلوش |
| 7 | أسماء الأقسام زي مربعات التصميم ("صيدليات"، "صنايعية") | أقصر من ARCHITECTURE، والأدمن يقدر يغيّرها |
| 8 | قيم افتراضية: أقصى أوردر 1000 جنيه، ورسم المندوب 3 جنيه، ورد التاجر 10 دقايق، وقبول المندوب 10، وقبول الصنايعي 30، و3 أوردرات فاشلة للتنبيه | من أمثلة التصميم وARCHITECTURE، وكلها من لوحة الأدمن. سعر الاشتراك يفضل فاضي لحد ما تحدده |
| 9 | رقم وعنوان المحل واسم المنطقة بيتنسخوا في الأوردر | لو المحل وقف أو المركز اتخفى، الأوردر القديم يفضل مقروء |
| 10 | `push_subscriptions` يتعمل في المرحلة 10 | مستقل، ومفيش جدول محتاجه |
| 11 | مسح الصور القديمة من bunny.net يتعمل في المرحلة 4 | أول مرحلة فيها صور بتتغير |

## أسئلة لمراحل بعدها (مش بتوقف المرحلة 2)

- **قبل 4:** إضافة بسعر على صنف بالكيلو: على الكيلو ولا على الصنف كله؟
- **قبل 5:** شاشة التقييم فيها نجوم مرة واحدة، وARCHITECTURE بيقول تقييم للمحل وتقييم للمندوب.
- **قبل 5:** قسم "العروض" في الرئيسية وعلامة "عرض" مكتوبين في ARCHITECTURE، ومش مرسومين.
- **قبل 8:** الزائر بيضيف للسلة من غير حساب، بس دوا الروشتة محتاج رفع صورة، والرفع محتاج حساب.
- **قبل 9:** سعر اشتراك الصنايعي.

---

## Global Constraints

- ممنوع Docker أو `supabase start` على الجهاز. pgTAP بيشتغل في GitHub Actions بس.
- الداتابيز بـ migration + `pnpm supabase db push --remote` بس، ومفيش SQL مباشر ولا MCP. migration اتطبقت متتعدلش. و`db reset --remote` بعد سؤال المستخدم كل مرة.
- 🔒 = خطوة بتغيّر `laffa-dev`: اعرض الناتج الأول، واستنى موافقة المستخدم. **مفيش أي حاجة بتتطبق قبل Task 13.**
- كل جدول: RLS + `grant` صريح (حتى لـ `service_role`) + اختبار pgTAP. و`anon` مبيكتبش في أي جدول.
- `security definer`: `set search_path = ''` وتحقق من `auth.uid()`. في الـ policies: `(select private.has_role('…'))` و`(select auth.uid())`.
- أخطاء الـ functions أكواد بـ `errcode = 'P0001'`. الكود اللي المستخدم يشوفه يتضاف في `packages/shared/src/errors.ts` و`errors` في `ar.json` و`en.json`.
- الفلوس `integer` بالقروش (`*_cents`). النسب `*_bps` (10% = 1000). الوقت `timestamptz`.
- أسماء الجداول والأعمدة والـ commits بالإنجليزي. كل FK عليه index.
- قبل أي commit: `pnpm lint && pnpm typecheck && pnpm test`.

## Review Focus

1. **تاجر اتوقف:** محله وأصنافه يختفوا من الزائر في نفس اللحظة، من غير تحديث أي صف تاني (Task 4، Task 5).
2. **تاجر يربط صنفه بفئة محل تاني، أو يعمل عرض على صنف مش بتاعه:** يترفض من الداتابيز نفسها (Task 5، Task 6).
3. **مندوب خلّص الأوردر وفتحه تاني:** يشوف المبالغ، وميشوفش رقم العميل ولا عنوانه (Task 7).
4. **مركز اتحوّل لـ `hidden` وفيه أوردرات قديمة:** العميل يفضل شايف أوردره باسم المنطقة والمحل (Task 7).
5. **محل بيقفل بعد نص الليل (1 الضهر لـ 2 الفجر) أو فاتح 24 ساعة:** المواعيد تتقبل (Task 4).

---

## 1. الجداول

49 جدول جديد، ومعاهم `profiles` و`app_settings` من المرحلة 1.

**المفاتيح:** اللي المستخدمين بيعملوه `uuid` (بيظهر في اللينكات). جداول الأدمن `bigint identity`. السجلات والحركات `bigint identity`.
**الأعمدة المشتركة:** كل جدول فيه `created_at`، واللي بيتعدل فيه `updated_at` بـ trigger `private.set_updated_at`. مش مكتوبين تحت.
**الاختصار:** `name_ar/en` = العمودين إجباري. `name` + `name_en` = لغة التاجر، والإنجليزي اختياري. `→` = foreign key. `?` = ممكن يبقى فاضي.
**الصور:** أي `*_path` هو FK على `media(path)`، فالـ path في الصف على طول من غير join.

### العلاقات

```
governorates ─< centers ─< zones
                  │  └──< center_sections >── sections
                  ├──< stores (1 لكل تاجر) ─< store_categories ─< products ─< option_groups ─< options
                  │       ├─ store_terms   ├─< store_hours   └─< offers
                  ├──< drivers
                  └──< craftsmen ─< craftsman_trades >── trades
                          └─ craftsman_subscriptions
profiles ─ partner_applications      profiles ─< customer_addresses · wallet_entries · topup_requests · media

orders ─ order_payments · order_contacts · order_offers (مؤقت)
   └──< order_items · order_status_history          orders ─ store_reviews · driver_reviews
prescription_requests ─< prescription_images · prescription_quote_items      (بيتحول لـ order)
service_requests ─ service_request_contacts · service_request_offers (مؤقت) · craftsman_reviews
   └──< service_request_photos · service_request_status_history
coupons ─< coupon_redemptions     reward_rules ─< reward_grants     stores ─< commission_statements
complaints ─< complaint_photos    banners → stores | sections | coupons
```

### الـ enums

| النوع | القيم |
|---|---|
| `center_status` | `hidden, coming_soon, active` |
| `section_kind` | `products, service` |
| `brand_color` | `yellow, orange, purple, teal, navy` |
| `media_kind` | عامة: `store_logo, store_cover, product_image, section_image, trade_image, banner_image, craftsman_photo` · خاصة: `id_card, selfie, prescription, topup_receipt, complaint_photo, service_photo` |
| `sale_unit` | `piece, kg` |
| `offer_target` | `product, category, store, order` |
| `discount_type` | `percent, amount` |
| `banner_target` | `store, section, coupon` |
| `order_status` | `pending, accepted, driver_assigned, picked_up, delivered, rejected, cancelled, failed` |
| `delivery_failure` | `refused, absent, no_answer` |
| `prescription_status` | `pending, quoted, accepted, declined, rejected, cancelled` |
| `service_status` | `pending, accepted, quoted, approved, completed, rejected_after_quote, cancelled` |
| `service_timing` / `day_period` | `now, scheduled` / `morning, afternoon, evening` |
| `subscription_status` | `trial, active, expired` |
| `wallet_entry_type` | `topup, order_fee, discount_compensation, failed_order_compensation, commission, subscription, refund, gift, order_reward, referral_reward, order_payment, order_payment_return, adjustment` |
| `topup_method` / `review_status` | `instapay, vodafone_cash` / `pending, approved, rejected` |
| `reward_kind` | `monthly_orders, lifetime_orders, referral` |
| `complaint_kind` / `complaint_status` | `missing_item, wrong_item, quality, delay, refund_refused, other` / `open, resolved, rejected` |

### المكان والأقسام والإعدادات

| الجدول | بيعمل إيه | الأعمدة المهمة |
|---|---|---|
| `governorates` | المحافظات | `slug` unique · `name_ar/en` · `position` |
| `centers` | المراكز، وحالة كل مركز وحدوده | `governorate_id →` · `slug` unique · `name_ar/en` · `status` = `hidden` · `position` · `max_order_cents` = 100000 · `max_open_orders_per_driver` = 2 · `max_open_now_jobs` = 1 |
| `zones` | المناطق، وسعر التوصيل ومدته | `center_id →` · `name_ar/en` · `delivery_fee_cents` ≥ 0 · `delivery_minutes?` > 0 · `is_active` · `position` · unique `(id, center_id)` |
| `sections` | الأقسام العشرة | `slug` unique · `name_ar/en` · `kind` · `icon` (اسم lucide) · `color` (مش navy) · `image_path?` · `is_returnable?` (للمنتجات بس، وإجباري ليها) · `position` · `is_active` |
| `center_sections` | القسم متفعّل في أنهي مركز. وجود الصف = متفعّل | pk `(center_id, section_id)` |
| `trades` | الصنايع | `slug` unique · `name_ar/en` · `icon` · `image_path?` · `position` · `is_active` |
| `platform_settings` | أرقام داخلية للأدمن بس. صف واحد | `default_commission_bps` = 1000 · `driver_fee_cents` = 300 · `subscription_cents?` · `free_months` = 2 · `merchant_response_minutes` = 10 · `driver_accept_minutes` = 10 · `craftsman_accept_minutes` = 30 · `complaint_hours` = 24 · `review_days` = 7 · `failed_orders_alert` = 3 |

### الحسابات والملفات

| الجدول | بيعمل إيه | الأعمدة المهمة |
|---|---|---|
| `profiles` (تعديل) | الحساب نفسه، وجاهز للحذف | `deleted_at?` جديد. الاسم إجباري إلا لو `incomplete` أو `deleted_at` موجود |
| `media` | سجل كل ملف على bunny.net | `path` unique · `kind` · `is_private` generated من `kind` · `owner_id → profiles` · `content_type` · `size_bytes` ≤ 5 ميجا · `uploaded_at?` (فاضي لحد ما الرفع ينجح) |
| `partner_applications` | صور التحقق ونتيجة المراجعة | pk `profile_id →` · `id_card_front_path?` · `id_card_back_path?` · `selfie_path?` · `submitted_at` · `reviewed_at?` · `reviewed_by? →` · `rejection_reason?` |
| `drivers` | المندوب ومركزه وزرار متاح | pk `profile_id →` · `center_id →` · `is_available` = false · `free_until?` |
| `craftsmen` | الصنايعي زي ما العميل يشوفه | pk `profile_id →` · `center_id →` · `photo_path?` · `is_available` = false · `rating_sum` · `rating_count` · `rating_avg` generated · `completed_jobs` |
| `craftsman_trades` | صنايع كل صنايعي | pk `(craftsman_id, trade_id)` |
| `craftsman_subscriptions` | الاشتراك، ومنفصل عشان العميل ميشوفوش | pk `craftsman_id →` · `status` = `trial` · `ends_at` (نهاية الفترة المجانية أو المدفوعة) |
| `customer_addresses` | عناوين العميل | `customer_id →` · `label` · `zone_id →` · `street` · `landmark?` · `floor?` · `phone` · `latitude?` + `longitude?` (الاتنين أو ولا واحد) |

صف `stores` أو `drivers` أو `craftsmen` بيتعمل وقت التقديم (مرحلة 3)، و`profiles.status` هو اللي بيفتح الشغل.

### المحلات والمنتجات والعروض

| الجدول | بيعمل إيه | الأعمدة المهمة |
|---|---|---|
| `stores` | المحل | `merchant_id → profiles` unique · `section_id →` · `center_id` · FK `(zone_id, center_id) → zones` · `name` + `name_en` · `description?` + `description_en?` · `phone` · `address` · `logo_path?` · `cover_path?` · `min_order_cents` = 0 · `is_paused` = false · `rating_sum/count/avg` · `search_text` generated |
| `store_terms` | عمولة خاصة لمحل. مفيش صف = الافتراضي | pk `store_id →` · `commission_bps` بين 0 و10000 |
| `store_hours` | ميعاد كل يوم. مفيش صف = إجازة | pk `(store_id, weekday)` · `weekday` 0 (الأحد) لـ 6 · `opens_at time` · `closes_at time`. الإقفال ≤ الفتح = بعد نص الليل، ومتساويين = 24 ساعة |
| `store_categories` | فئات المحل | `store_id →` · `name` + `name_en` · `position` · `is_hidden` · unique `(id, store_id)` |
| `products` | الأصناف | `store_id` · FK `(category_id, store_id) → store_categories` بـ `restrict` · `name` + `name_en` · `description?` · `image_path?` · `sale_unit` · `price_cents` > 0 · `is_available` · `requires_prescription` · `position` · `search_text` generated · unique `(id, store_id)` |
| `product_option_groups` | "الحجم"، "إضافات" | FK `(product_id, store_id)` cascade · `name` + `name_en` · `min_select` ≥ 0 · `max_select` ≥ 1 و≥ `min_select` · `position` · unique `(id, store_id)` |
| `product_options` | الاختيارات | FK `(group_id, store_id)` cascade · `name` + `name_en` · `price_cents` ≥ 0 · `is_available` · `position` |
| `offers` | عروض التاجر | `store_id →` · `target` · `product_id?` و`category_id?` (FK مركّب مع `store_id`، cascade) · `discount_type` · `percent?` 1 لـ 100 · `amount_cents?` · `min_order_cents?` · `starts_at` < `ends_at` · `weekdays smallint[]?` · `daily_from?` + `daily_to?` · `is_active` · `stopped_at?` (إيقاف الأدمن) |
| `coupons` | كوبونات لفه | `code` unique `^[A-Z0-9]{3,20}$` · `discount_type` · `percent?` · `amount_cents?` · `max_discount_cents?` · `min_order_cents` = 0 · `starts_at` · `ends_at?` · `max_uses?` · `max_uses_per_customer` = 1 · `first_order_only` · `center_id?` · `section_id?` · `is_active` |
| `banners` | بانرات الرئيسية | `badge_ar/en?` · `title_ar/en` · `subtitle_ar/en?` · `button_ar/en?` · `color` · `icon?` · `image_path?` · `target` + `store_id?`/`section_id?`/`coupon_id?` (واحد بس، ومطابق للـ target) · `center_id?` (فاضي = الكل) · `starts_at` · `ends_at?` · `is_active` · `position` |

قيود `offers`: `category` و`store` نسبة بس. و`order` لازم معاه `min_order_cents`. و`product_id` مع `product` بس، و`category_id` مع `category` بس.

### الأوردرات

| الجدول | بيعمل إيه | الأعمدة المهمة |
|---|---|---|
| `orders` | اللي كل الأطراف تشوفه | `number` unique · `customer_id →` · `store_id →` · `center_id →` · `zone_id →` · `driver_id? →` · `status` · نسخ: `customer_name, store_name, store_phone, store_address, zone_name_ar/en, driver_name?, driver_phone?` · `is_returnable` · `items_original_cents` · `items_discount_cents` · `offer_id?` · `offer_discount_cents` · `items_total_cents` · `delivery_fee_cents` · `delivery_minutes?` · `prep_minutes?` · `note?` · `status_reason?` · `failure? delivery_failure` · `accepted_at?` · `delivered_at?` · `returned_at?` |
| `order_payments` | الكوبون والمحفظة والمطلوب كاش | pk `order_id →` · `gross_cents` · `coupon_id? →` · `coupon_discount_cents` · `wallet_cents` · `cash_due_cents` ≥ 0 |
| `order_contacts` | رقم العميل وعنوانه | pk `order_id →` · `phone` · `address_label` · `street` · `landmark?` · `floor?` · `latitude?` · `longitude?` |
| `order_items` | نسخة من الأصناف وقت الطلب | `order_id →` · `product_id?` (set null) · `name` + `name_en` · `sale_unit` · `pieces?` · `grams?` · `unit_original_cents` · `unit_price_cents` · `options jsonb` · `offer_id?` (set null) · `line_total_cents` · `prescription_path?` · `position` |
| `order_status_history` | مين غيّر الحالة وإمتى | `order_id →` · `from_status?` · `to_status` · `actor_id?` · `reason?` |
| `order_offers` | نسخة الأوردر للمناديب قبل القبول. بتتعمل وتتمسح لوحدها | pk `order_id →` · `center_id →` · `store_name` · `store_zone_ar/en` · `zone_ar/en` · `pay_store_cents` · `collect_cents` · `earn_cents` · `prep_minutes` |
| `prescription_requests` | "اطلب بالروشتة" | `number` unique · `customer_id →` · `store_id →` · `zone_id →` · `address_id?` (set null) · `customer_name` · `status` · `customer_note?` · `pharmacist_note?` · `delivery_fee_cents` · `order_id? →` unique |
| `prescription_images` | صور الروشتة | pk `(request_id, image_path)` |
| `prescription_quote_items` | عرض السعر | `request_id →` · `name` · `pieces` > 0 · `is_available` · `unit_price_cents?` (إجباري لو متاح) · `position` |

قيود `orders`:
- `items_total_cents = items_original_cents − items_discount_cents − offer_discount_cents`، ومش أقل من صفر. و`cash_due_cents = gross_cents − coupon_discount_cents − wallet_cents`.
- `driver_id` إجباري في `driver_assigned, picked_up, delivered, failed`، وفاضي في `pending, accepted, rejected`.
- `failure` موجود لو الحالة `failed` بس. و`prep_minutes` إجباري من `accepted` وطالع.
- `order_items`: `piece` معاه `pieces` ≥ 1 بس، و`kg` معاه `grams` ≥ 250 ومن مضاعفات 250 بس.
- `number` من `public.request_number_seq` (يبدأ 1001)، ومشترك بين الأوردرات والروشتات وطلبات الصنايعية.

### الحرف

| الجدول | بيعمل إيه | الأعمدة المهمة |
|---|---|---|
| `service_requests` | طلب الصنايعي | `number` unique · `customer_id →` · `center_id →` · `zone_id →` · `trade_id →` · `craftsman_id? →` · `status` · `description` · `timing` · `scheduled_on? date` + `scheduled_period?` (مع `scheduled` بس) · نسخ: `customer_name, zone_name_ar/en, craftsman_name?, craftsman_phone?` · `quote_cents?` > 0 · `quote_note?` · `status_reason?` · `cancelled_from? service_status` · `completed_at?` |
| `service_request_contacts` | زي `order_contacts` | pk `request_id →` · نفس الأعمدة |
| `service_request_photos` | صور المشكلة | pk `(request_id, photo_path)` |
| `service_request_status_history` | زي سجل الأوردر | نفس الأعمدة بـ `service_status` |
| `service_request_offers` | نسخة الطلب للصنايعية قبل القبول | pk `request_id →` · `center_id →` · `trade_id →` · `zone_ar/en` · `description` · `timing` · `scheduled_on?` · `scheduled_period?` |

Unique جزئي على `(craftsman_id, scheduled_on, scheduled_period)` لما `timing = 'scheduled'` والحالة `accepted, quoted, approved`: الصنايعي ميبقاش عنده طلبين في نفس اليوم والفترة.

### الفلوس والمكافآت

| الجدول | بيعمل إيه | الأعمدة المهمة |
|---|---|---|
| `wallet_entries` | كل حركة سطر، ومبتتعدلش ولا بتتمسح | `profile_id →` · `type` · `amount_cents` ≠ 0 وإشارته حسب النوع · `order_id?` · `service_request_id?` · `topup_id?` · `statement_id?` · `reward_grant_id?` · `complaint_id?` · `reason?` (إجباري مع `adjustment`) · `created_by?` |
| `topup_requests` | طلب شحن بصورة تحويل | `profile_id →` · `amount_cents` > 0 · `method` · `receipt_path` · `status` · `reviewed_by?` · `reviewed_at?` · `rejection_reason?` |
| `commission_statements` | كشف حساب التاجر الشهري | `store_id →` · `month date` (أول يوم) · `orders_count` · `sales_cents bigint` · `commission_bps` · `commission_cents bigint` · unique `(store_id, month)` |
| `coupon_redemptions` | مين استخدم الكوبون | `coupon_id →` · `customer_id →` · `order_id →` unique · `released_at?` (رجع متاح) |
| `reward_rules` | قواعد المكافآت | `kind` · `orders_count` ≥ 1 · `reward_cents` > 0 · `min_order_cents` · `monthly_limit?` (للدعوة) · `starts_at` · `ends_at?` · `is_active` |
| `reward_grants` | المكافآت اللي اتصرفت | `rule_id →` · `customer_id →` · `order_id →` · `achievement text` (`2026-12` أو `100` أو رقم حساب المدعو) · `amount_cents` · unique `(rule_id, customer_id, achievement)` |

- موجب بس: `topup, discount_compensation, failed_order_compensation, refund, gift, order_reward, referral_reward, order_payment_return`. سالب بس: `order_fee, commission, subscription, order_payment`. و`adjustment` الاتنين.
- Unique جزئي على `(order_id, type)` للأنواع `order_fee, discount_compensation, failed_order_compensation, order_payment, order_payment_return`، وunique على `topup_id` و`statement_id` و`reward_grant_id`: مفيش حركة بتتسجل مرتين.
- `public.wallet_balances` view بـ `security_invoker`: `profile_id, balance_cents` = مجموع الحركات.

### التقييمات والشكاوى

| الجدول | بيعمل إيه | الأعمدة المهمة |
|---|---|---|
| `store_reviews` | تقييم المحل | pk `order_id →` · `store_id →` · `reviewer_name` (الاسم الأول) · `stars` 1 لـ 5 · `comment?` · `reply?` · `replied_at?` · `is_hidden` = false |
| `driver_reviews` | تقييم المندوب، للأدمن بس | pk `order_id →` · `driver_id →` · `stars` · `comment?` |
| `craftsman_reviews` | تقييم الصنايعي | pk `request_id →` · `craftsman_id →` · باقي أعمدة `store_reviews` |
| `complaints` | مشكلة في طلب | `reporter_id →` · `order_id?` أو `service_request_id?` (واحد بالظبط) · `kind` · `description` · `status` · `resolution?` · `resolved_by?` · `resolved_at?` |
| `complaint_photos` | صور الشكوى | pk `(complaint_id, photo_path)` |

مفيش رقم حساب العميل في جداول التقييم، لأن الزائر بيقراها. صاحب التقييم بيتعرف من الأوردر.

---

## 2. الصلاحيات (RLS)

**ق** = يقرا، **ك** = يكتب مباشرة (إضافة وتعديل ومسح)، **ت** = يعدّل أعمدة محددة، **—** = ممنوع.
"تاجر" و"مندوب" و"صنايعي" و"أدمن" = حساب `active`. الشريك اللي تحت المراجعة أو الموقوف يقرا حسابه وطلب تسجيله، واللي الزائر بيشوفه، ومفيش غيرهم.
"الظاهر" = المركز مش `hidden`، والقسم والمنطقة شغالين. "المحل الظاهر" = تاجر `active` + مركز `active` + قسم شغال ومتفعّل في المركز.

| الجدول | زائر | عميل | تاجر | مندوب | صنايعي | أدمن |
|---|---|---|---|---|---|---|
| `governorates`, `centers`, `zones` | ق الظاهر | ق الظاهر | ق الظاهر | ق الظاهر | ق الظاهر | ق ك |
| `sections`, `center_sections`, `trades` | ق الظاهر | ق الظاهر | ق الظاهر | ق الظاهر | ق الظاهر | ق ك |
| `platform_settings` | — | — | — | — | — | ق ت |
| `profiles` | — | ق ت حسابه | ق ت حسابه | ق ت حسابه | ق ت حسابه | ق الكل |
| `media` | — | ق ملفاته | ق ملفاته | ق ملفاته | ق ملفاته | ق الكل |
| `partner_applications` | — | — | ق بتاعه | ق بتاعه | ق بتاعه | ق الكل |
| `customer_addresses` | — | ق ك بتاعته | — | — | — | — |
| `stores` | ق المحل الظاهر | ق المحل الظاهر | ق ت محله (1) | ق المحل الظاهر | ق المحل الظاهر | ق الكل، ت (1) |
| `store_terms` | — | — | ق بتاعه | — | — | ق ك |
| `store_hours`, `store_categories`, `products`, `product_option_groups`, `product_options` | ق المحل الظاهر (2) | ق المحل الظاهر (2) | ق ك محله | ق المحل الظاهر (2) | ق المحل الظاهر (2) | ق ك |
| `offers` | ق الشغال دلوقتي | ق الشغال دلوقتي | ق ك محله، غير `stopped_at` | ق الشغال دلوقتي | ق الشغال دلوقتي | ق الكل |
| `coupons` | ق اللي في بانر ظاهر | ق اللي في بانر ظاهر | — | — | — | ق ك |
| `banners` | ق الظاهر | ق الظاهر | ق الظاهر | ق الظاهر | ق الظاهر | ق ك |
| `drivers` | — | — | — | ق بتاعه، ت `is_available` | — | ق الكل |
| `craftsmen` | — | ق اللي قبل طلبه | — | — | ق بتاعه، ت `is_available` | ق الكل |
| `craftsman_trades`, `craftsman_subscriptions` | — | — | — | — | ق بتاعه | ق الكل |
| `orders`, `order_items`, `order_status_history` | — | ق أوردراته | ق أوردرات محله | ق اللي قبلها | — | ق الكل |
| `order_payments` | — | ق أوردراته | — | ق اللي قبلها | — | ق الكل |
| `order_contacts` | — | ق أوردراته | — | ق **والأوردر معاه بس** | — | ق الكل |
| `order_offers` | — | — | — | ق المتاح ليه (3) | — | ق الكل |
| `prescription_requests`, `prescription_images`, `prescription_quote_items` | — | ق بتاعته | ق اللي لصيدليته | — | — | ق الكل |
| `service_requests`, `service_request_status_history` | — | ق طلباته | — | — | ق اللي قبلها | ق الكل |
| `service_request_contacts` | — | ق طلباته | — | — | ق **والطلب مفتوح بس** | ق الكل |
| `service_request_photos` | — | ق طلباته | — | — | ق اللي قبلها أو متاحة ليه | ق الكل |
| `service_request_offers` | — | — | — | — | ق المتاح ليه (4) | ق الكل |
| `wallet_entries`, `wallet_balances`, `topup_requests` | — | ق بتاعته | ق بتاعته | ق بتاعته | ق بتاعته | ق الكل |
| `commission_statements` | — | — | ق محله | — | — | ق الكل |
| `coupon_redemptions`, `reward_grants` | — | ق بتاعته | — | — | — | ق الكل |
| `reward_rules` | — | ق الشغال | — | — | — | ق ك |
| `store_reviews` | ق اللي مش مخفي | ق اللي مش مخفي وتقييمه | ق محله | ق اللي مش مخفي | ق اللي مش مخفي | ق الكل |
| `driver_reviews` | — | — | — | **—** | — | ق الكل |
| `craftsman_reviews` | — | ق بتاعته، واللي مش مخفي للي قبل طلبه | — | — | ق بتاعته | ق الكل |
| `complaints`, `complaint_photos` | — | ق شكاويه | — | ق شكاويه | ق شكاويه | ق الكل |

1. أعمدة التعديل في `stores`: `name, name_en, description, description_en, phone, address, zone_id, logo_path, cover_path, min_order_cents, is_paused`. القسم والمركز والتقييم لأ.
2. الفئة المخفية متظهرش لغير صاحبها والأدمن.
3. نفس المركز + "متاح" + تحت الحد الأقصى + (فترة مجانية أو رصيد ≥ رسم الأوردر).
4. نفس المركز + "متاح" + عنده الصنعة + اشتراك ساري. وطلب "دلوقتي" لو تحت حد `max_open_now_jobs`.

**قاعدة:** أي جدول مكتوب فيه "ق" بس، الكتابة فيه من functions. ولأن الأدمن والتاجر نفس الـ Postgres role (`authenticated`)، أي عمود للأدمن على جدول الشريك يقدر يعدّله (زي `offers.stopped_at` و`drivers.free_until`) بيتغير بـ function، مش مباشرة.

---

## 3. الـ functions

### في المرحلة دي

| الـ function | بتعمل إيه | مين |
|---|---|---|
| `private.normalize_search(text) returns text` | توحيد الحروف العربي للبحث | `authenticated` (الـ generated columns) |
| `private.public_store_ids() returns setof uuid` | المحلات الظاهرة. المصدر الوحيد للشرط ده | policies: `anon`, `authenticated` |
| `private.my_store_id() returns uuid` | محل التاجر الـ `active`، وإلا null | policies: `authenticated` |
| `private.driver_offer_center() returns bigint` | مركز المندوب لو مسموحله يستقبل، وإلا null | policies: `authenticated` |
| `private.craftsman_offer_center() returns bigint` | زيها للصنايعي | policies: `authenticated` |
| `private.craftsman_is_free_now() returns boolean` | تحت حد طلبات "دلوقتي" | policies: `authenticated` |
| `private.wallet_balance(p_profile_id uuid) returns bigint` | الرصيد | داخلي |
| triggers: `private.check_media()` | الصورة بتاعة صاحب الصف، ونوعها صح، واترفعت | — |
| triggers: `private.guard_order_status()`, `private.guard_service_status()` | الانتقال المسموح بس | — |
| triggers: `private.log_order_status()`, `private.log_service_status()` | السجل | — |
| triggers: `private.sync_order_offer()`, `private.sync_service_offer()` | نسخة العرض تتعمل وتتمسح مع الحالة | — |
| triggers: `private.forbid_change()` | الـ ledger والسجل مبيتعدلوش | — |
| triggers: `private.add_store_rating()`, `private.add_craftsman_rating()`, `private.count_completed_job()` | المتوسطات والعدد | — |
| `public.create_media(p_kind, p_content_type, p_size_bytes) returns public.media` | تتحقق من الدور والنوع والحجم وتحجز اسم | `authenticated` |
| `public.confirm_media(p_path text) returns void` | الملف وصل bunny.net | `service_role` |
| `public.can_read_media(p_path text) returns boolean` | مسموحله يشوف الملف الخاص | `authenticated` |

### المتأجل، والجداول جاهزة له

| المرحلة | الـ functions | بتعتمد على |
|---|---|---|
| 3 | `submit_partner_application`, `review_partner`, `set_partner_terms` (الفترة المجانية والمركز)، `set_account_status` | `partner_applications`, `stores`, `drivers`, `craftsmen`, `craftsman_subscriptions` |
| 4 | `accept_order`, `reject_order`, `confirm_return`, `stop_offer`، ومسح الصور القديمة (pg_cron) | `orders`, `order_offers`, `offers`, `media` |
| 5 | `list_center_sections`, `store_is_open`, `search_center`, `quote_cart`, `place_order`, `cancel_order`, `review_order`, `open_complaint`, `delete_account` | `store_hours`, `search_text`, `offers`, كل جداول الأوردر، `profiles.deleted_at` |
| 6 | `claim_order`, `mark_picked_up`, `mark_delivered`, `mark_failed`, `release_order`, `assign_order`, `admin_cancel_order` | `order_offers`, `drivers`, `centers.max_open_orders_per_driver` |
| 7 | `settle_order`, `request_topup`, `review_topup`, `adjust_wallet`, `resolve_complaint`, الكوبون والمحفظة جوه `place_order`، `grant_order_rewards`، وعمولة الشهر (pg_cron) | `wallet_entries`, `coupons`, `reward_rules`, `commission_statements` |
| 8 | `request_prescription`, `quote_prescription`, `answer_prescription_quote` | `prescription_*`, والعداد المشترك |
| 9 | `request_service`, `claim_service`, `quote_service`, `answer_service_quote`, `complete_service`, `cancel_service`, `release_service`, `review_craftsman`، وتجديد الاشتراك (pg_cron) | `service_*`, `craftsman_subscriptions` |

`settle_order` في 7، بس `mark_delivered` في 6: لحد المرحلة 7 التسليم بيغيّر الحالة من غير حركات، على `laffa-dev` بس.

---

## خريطة الملفات

```
supabase/migrations/<ts>_*.sql      # 18 migration، الاسم في كل Task
supabase/seed.sql                   # بيانات تجريبية: مناطق القوصية الستة
supabase/config.jsonc               # seed.enabled = true
supabase/tests/00_guards.test.sql   # قواعد عامة جديدة
supabase/tests/05_…  → 19_…         # الأرقام في كل Task
supabase/functions/_shared/{bunny,image}.ts  + *.test.ts
supabase/functions/{upload-media,signed-media-url}/index.ts
supabase/functions/tsconfig.json
packages/shared/src/{errors.ts,i18n/*.json,database.types.ts}
.github/workflows/ci.yml            # الـ types artifact
docs/ARCHITECTURE.md, CLAUDE.md
```

**دورة كل Task:** اكتب الاختبار، push، شوفه بيفشل في الـ CI للسبب المتوقع، اكتب الـ migration، push، نزّل الـ types من الـ CI، commit. الـ migrations بتفضل قابلة للتعديل لحد Task 13، لأنها لسه متطبقتش.

**بيانات الاختبار:** كل ملف pgTAP بيعمل بياناته جوه `begin … rollback` بأرقام `00000000-0000-4000-8000-…`، وميعتمدش على `seed.sql` ولا يعدّ صفوف جدول فيه بيانات أولية من غير فلتر.

---

### Task 1: القواعد العامة، والـ types من الـ CI، وتجهيز `profiles`

**Files:**
- Create: `supabase/migrations/<ts>_profile_deletion.sql`, `supabase/tests/05_profile_deletion.test.sql`
- Modify: `supabase/tests/00_guards.test.sql`, `.github/workflows/ci.yml`

**Interfaces:**
- Produces: `profiles.deleted_at timestamptz null`.
- Produces: views الفحص في `00_guards` بقوايم مسموح: `anon_readable` و`authenticated_writable`. كل Task بعد كده يزوّد جداوله فيهم.

- [ ] **Step 1:** فرع `feat/phase-2-database` من `main`، وcommit للخطة.
- [ ] **Step 2: زوّد في `00_guards`** (كل قاعدة معاها probe بيثبت إنها بتمسك الغلط، زي الموجود):

| القاعدة | بتقع لو |
|---|---|
| `foreign_keys_without_index` | FK في `public` أو `private` أعمدته مش أول أعمدة في index |
| `cents_columns_of_wrong_type` | عمود `%\_cents` مش `integer` أو `bigint` |
| `unexpected_anon_readable` | `anon` يقرا جدول مش في القايمة (دلوقتي: `public.app_settings`) |
| `unexpected_authenticated_writable` | `authenticated` عنده insert أو update أو delete (أو على أعمدة) على جدول مش في القايمة (دلوقتي: `public.app_settings`, `public.profiles`) |
| `materialized_views` | أي materialized view في `public` (الـ RLS مبيتطبقش عليها) |

- [ ] **Step 3: اكتب `05_profile_deletion`:** حساب `active` من غير اسم يترفض `23514`. ونفسه مع `deleted_at` يتقبل. واسم كله `U+00A0` يترفض. والمستخدم ميقدرش يكتب `deleted_at` (`42501`).
- [ ] **Step 4:** في job `database`: لو مقارنة الـ types فشلت، ارفع `database.types.ts` المتولد كـ artifact اسمه `database-types`.
- [ ] **Step 5:** Push وافتح draft PR. المتوقع: `05` يقع لأن `deleted_at` مش موجود.
- [ ] **Step 6:** اكتب الـ migration. قيد الاسم يستخدم `private.trim_whitespace`، و`grant execute` عليها لـ `authenticated` و`service_role` (الـ check بيتنفذ بصلاحيات اللي بيكتب). عدّل اختبارات `03_registration` اللي بتقول إنها مقفولة عليهم.
- [ ] **Step 7:** Push، و`gh run download -n database-types`، وانقل الملف لـ `packages/shared/src/database.types.ts`. المتوقع: الـ CI أخضر.
- [ ] **Step 8:** Commit: `Prepare profiles for account deletion and widen the database guards`.

---

### Task 2: `media`

**Files:** Create: `<ts>_media.sql`, `supabase/tests/06_media.test.sql`. Modify: `errors.ts`, `packages/shared/src/i18n/{ar,en}.json`.

**Interfaces:**
- Produces: `public.media` (قسم 1)، و`create_media`, `confirm_media`.
- Produces: `private.check_media()`، بتتركب: `create trigger check_logo before insert or update of logo_path on public.stores for each row execute function private.check_media('logo_path', 'store_logo')`. بترمي `media_not_allowed` لو الملف مش بتاع `auth.uid()`، أو نوعه غلط، أو `uploaded_at` فاضي. من غير جلسة (migration أو cron) بتعدّي.
- شكل الـ path: `<kind>/<uuid>.<jpg|png|webp>`.

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| عميل `active` يطلب `prescription`، `image/webp`، 1 ميجا | صف بـ `is_private = true` و`uploaded_at` فاضي، والـ path مطابق للشكل |
| تاجر يطلب `product_image` | `is_private = false` |
| مندوب `pending` يطلب `id_card` | يتقبل |
| عميل يطلب `store_logo`، وتاجر `pending` يطلب `product_image`، وتاجر يطلب `banner_image` | `media_not_allowed` |
| `application/pdf` / 5242881 بايت | `file_type_not_supported` / `file_too_large` |
| الطلب رقم 301 في ساعة من نفس الحساب | `too_many_uploads` |
| `anon` ينادي `create_media`، و`authenticated` ينادي `confirm_media` | `42501` |
| `confirm_media` مرتين، ولـ path مش موجود | نفس `uploaded_at` / `media_not_found` |
| مستخدم يقرا `media` | صفوفه بس، والأدمن الكل |
| `authenticated` يكتب في `media` مباشرة | `42501` |

- [ ] **Step 2:** Push. المتوقع: `06` يقع لأن `public.media` مش موجود.
- [ ] **Step 3:** اكتب الـ migration. الأدوار المسموحة لكل نوع:

| النوع | الدور | الحالة |
|---|---|---|
| `store_logo, store_cover, product_image` | `merchant` | `active` |
| `craftsman_photo` | `craftsman` | `pending, active` |
| `id_card, selfie` | `driver, craftsman` | `pending, rejected, active` |
| `prescription, service_photo` | `customer` | `active` |
| `complaint_photo` | `customer, driver, craftsman` | `active` |
| `topup_receipt` | `merchant, driver, craftsman` | `active` |
| `section_image, trade_image, banner_image` | `admin` | `active` |

- [ ] **Step 4:** زوّد الأكواد:

| الكود | عربي | English |
|---|---|---|
| `media_not_allowed` | مينفعش ترفع الصورة دي هنا. | You can’t upload this photo here. |
| `file_type_not_supported` | اختار صورة JPG أو PNG أو WebP. | Choose a JPG, PNG or WebP photo. |
| `file_too_large` | الصورة كبيرة. أقصى حجم 5 ميجا. | This photo is too large. The limit is 5 MB. |
| `too_many_uploads` | رفعت صور كتير. استنى شوية وجرّب تاني. | You’ve uploaded many photos. Wait a little and try again. |

- [ ] **Step 5:** Push وحدّث الـ types. المتوقع: أخضر. Commit: `Add the media table and upload rules`.

---

### Task 3: المكان والأقسام والإعدادات والبيانات الأولية

**Files:** Create: `<ts>_locations.sql`, `<ts>_sections_and_trades.sql`, `<ts>_platform_settings.sql`, `<ts>_reference_data.sql`, `supabase/seed.sql`, `supabase/tests/07_locations.test.sql`, `08_sections.test.sql`, `09_reference_data.test.sql`. Modify: `config.jsonc`, `00_guards`.

**Interfaces:**
- Consumes: `private.check_media()`.
- Produces: `governorates, centers, zones, sections, center_sections, trades, platform_settings`. الـ slugs تحت ثابتة، وأي migration بعد كده توصل للصف بالـ slug.

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| الزائر يقرا المراكز | `active` و`coming_soon`، و`hidden` لأ |
| محافظة كل مراكزها `hidden`، ومنطقة في مركز `hidden`، ومنطقة `is_active = false` | متظهرش للزائر، وتظهر للأدمن |
| عميل أو تاجر يعدّل `centers`, `zones`, `sections`, `trades`, `center_sections` | 0 صفوف في التعديل، و`42501` في الإضافة |
| أدمن `active` يضيف محافظة ومركز ومناطق ويحوّل المركز لـ `active` | يتقبل، والزائر يشوفه |
| أدمن موقوف يعدّل مركز | 0 صفوف |
| مسح مركز فيه مناطق | `23503` |
| قسم `service` بـ `is_returnable`، وقسم `products` من غيره، وقسم لونه `navy` | `23514` |
| قسم `is_active = false` | مش ظاهر للزائر |
| أي حد غير الأدمن يقرا `platform_settings`، وصف تاني فيها | 0 صفوف، و`23505` |
| البيانات الأولية | مطابقة للجداول تحت بالظبط، بالاسم والحالة واللون والترتيب |

- [ ] **Step 2:** Push. المتوقع: الملفات الثلاثة تقع لأن الجداول مش موجودة.
- [ ] **Step 3:** اكتب الـ migrations الأربعة. `reference_data`:

**أسيوط** (`assiut`، Assiut): القوصية (`el-qusiya`، El Qusiya) `active` · منفلوط (`manfalut`، Manfalut) `coming_soon` · ديروط (`dairut`، Dairut) `coming_soon`. و`center_sections`: العشرة متفعّلين في المراكز التلاتة.

| # | slug | عربي | English | kind | color | icon | بترجع |
|---|---|---|---|---|---|---|---|
| 1 | `restaurants` | مطاعم | Restaurants | products | yellow | `utensils` | لأ |
| 2 | `supermarket` | سوبر ماركت | Supermarket | products | orange | `shopping-cart` | آه |
| 3 | `meat-poultry` | لحوم ودواجن | Meat & poultry | products | purple | `drumstick` | آه |
| 4 | `pharmacies` | صيدليات | Pharmacies | products | teal | `pill` | آه |
| 5 | `fruit-veg` | فاكهة وخضروات | Fruit & veg | products | yellow | `apple` | آه |
| 6 | `cleaning` | منظفات | Cleaning | products | teal | `spray-can` | آه |
| 7 | `beauty` | مستحضرات تجميل | Beauty | products | purple | `sparkle` | آه |
| 8 | `phone-accessories` | إكسسوارات موبايل | Phone accessories | products | orange | `smartphone` | آه |
| 9 | `spices-herbs` | عطارة | Spices & herbs | products | yellow | `leaf` | آه |
| 10 | `home-services` | صنايعية | Home services | service | teal | `wrench` | — |

| # | slug | عربي | English | icon |
|---|---|---|---|---|
| 1 | `plumber` | سباك | Plumber | `droplet` |
| 2 | `electrician` | كهربائي | Electrician | `zap` |
| 3 | `carpenter` | نجار | Carpenter | `hammer` |
| 4 | `painter` | نقاش | Painter | `paint-roller` |
| 5 | `ac-repair` | تكييف | AC repair | `snowflake` |
| 6 | `aluminium` | ألوميتال | Aluminium | `grid-2x2` |
| 7 | `appliance-repair` | صيانة أجهزة | Appliance repair | `washing-machine` |
| 8 | `satellite` | دش ورسيفر | Satellite | `satellite-dish` |

- [ ] **Step 4:** `seed.sql` بتعليق إنه تجريبي وميوصلش `laffa-prod`: مناطق القوصية: الحمراء (El Hamra) 1500 · حي الجمهورية (El Gomhoreya) 1500 · الشرقية (El Sharqeya) 1500 · المحطة (El Mahatta) 2000 · الغربية (El Gharbeya) 2000 · نزلة الشيخ (Nazlet El Sheikh) 2500، و`delivery_minutes` فاضي. يتشغل مرتين من غير تكرار. وفي `config.jsonc`: `"seed": { "enabled": true }`.
- [ ] **Step 5:** زوّد الجداول العامة في قوايم `00_guards`. Push وحدّث الـ types. المتوقع: أخضر. Commit: `Add locations, sections, trades and reference data`.

---

### Task 4: الشركاء والمحلات

**Files:** Create: `<ts>_partners.sql`, `<ts>_stores.sql`, `supabase/tests/10_partners.test.sql`, `11_stores.test.sql`. Modify: `00_guards`.

**Interfaces:**
- Produces: `partner_applications, drivers, craftsmen, craftsman_trades, craftsman_subscriptions, stores, store_terms, store_hours`.
- Produces: `private.normalize_search`, `private.public_store_ids`, `private.my_store_id` (قسم 3).

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| `normalize_search('أَحْمَد إلى المكتبـــة KFC')` | `احمد الي المكتبه kfc` |
| الزائر يقرا محل تاجره `active` في القوصية | ظاهر |
| نفس المحل وتاجره بقى `suspended`، أو المركز بقى `coming_soon`، أو القسم اتقفل، أو اتشال من `center_sections` | مش ظاهر (كل حالة لوحدها) |
| التاجر يشوف محله ومركزه `coming_soon` | ظاهر، ويقدر يعدّله |
| تاجر يعدّل محل تاني | 0 صفوف |
| تاجر يغيّر `center_id` أو `section_id` أو `rating_sum` أو `merchant_id` | `42501` |
| تاجر يعمل محل تاني بنفس الحساب | `23505` |
| منطقة من مركز تاني | `23503` |
| `logo_path` بتاع تاجر تاني، أو نوعه `product_image` | `media_not_allowed` |
| مواعيد 13:00 لـ 02:00، و00:00 لـ 00:00، و`weekday = 7` | يتقبل، يتقبل، `23514` |
| التاجر يقرا `store_terms` بتاعه / بتاع غيره / يعدّلها | صف / 0 / 0 صفوف متعدلة |
| المندوب يغيّر `is_available` / `free_until` / `center_id` | يتقبل / `42501` / `42501` |
| مندوب أو صنايعي يقرا صف زميله، وعميل يقرا `drivers` | 0 صفوف |
| مندوب `pending` يقرا `partner_applications` | صفه بس، وتعديله `42501` |

- [ ] **Step 2:** Push. المتوقع: `10` و`11` يقعوا لأن الجداول مش موجودة.
- [ ] **Step 3:** اكتب الـ migrations. `anon` ياخد `grant execute` على `private.public_store_ids` **من غير** `usage` على الـ schema: الـ policy متخزنة بالـ OID، والـ usage بيتفحص وقت كتابة الاسم بس. اختبار "الزائر يقرا محل" هو الإثبات، واختبار `01` ("anon cannot use schema private") يفضل زي ما هو. و`pg_trgm` في schema `extensions`، وindex GIN بـ `gin_trgm_ops` على `stores.search_text`.
- [ ] **Step 4:** Push وحدّث الـ types. المتوقع: أخضر. Commit: `Add partners and stores`.

---

### Task 5: المنتجات

**Files:** Create: `<ts>_catalog.sql`, `supabase/tests/12_catalog.test.sql`. Modify: `00_guards`.

**Interfaces:**
- Consumes: `private.public_store_ids`, `private.my_store_id`, `private.check_media`, `private.normalize_search`.
- Produces: `store_categories, products, product_option_groups, product_options`.

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| تاجر يضيف فئة وصنف ومجموعة واختيار في محله | يتقبل، والزائر يشوفهم |
| تاجره بقى `suspended` | الزائر ميشوفش ولا واحد من الأربعة |
| صنف من غير فئة / في فئة محل تاني | `23502` / `23503` |
| تاجر يضيف أو يعدّل أو يمسح في محل تاني | `42501` / 0 / 0 صفوف |
| مسح فئة فيها أصناف / فاضية | `23503` / يتقبل |
| فئة `is_hidden` | التاجر والأدمن بس |
| `price_cents = 0`، واختيار بسعر سالب، و`max_select < min_select` | `23514` |
| `is_available = false` | الصنف لسه ظاهر للزائر (بيتعرض "خلص") |
| مسح صنف | مجموعاته واختياراته يتمسحوا |
| تاجر ينقل صنفه لمحل تاني (`store_id`) | `42501` |

- [ ] **Step 2:** Push. المتوقع: `12` يقع لأن `store_categories` مش موجود.
- [ ] **Step 3:** اكتب الـ migration. الـ update grants أعمدة محددة من غير `store_id`. Index: `products (store_id, category_id, position)`، وGIN على `search_text`.
- [ ] **Step 4:** Push وحدّث الـ types. المتوقع: أخضر. Commit: `Add the store catalog`.

---

### Task 6: العروض والكوبونات والبانرات

**Files:** Create: `<ts>_offers_coupons_banners.sql`, `supabase/tests/13_promotions.test.sql`. Modify: `00_guards`.

**Interfaces:**
- Produces: `offers, coupons, banners`.

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| عرض `product` بمبلغ، و`category` بنسبة، و`order` بحد أدنى | يتقبلوا |
| عرض `store` بمبلغ، و`order` من غير حد أدنى، و`percent = 101`، ونسبة ومبلغ مع بعض، ونهاية قبل البداية | `23514` |
| عرض على صنف محل تاني | `23503` |
| الزائر: عرض شغال / منتهي / لسه مبدأش / `is_active = false` / `stopped_at` موجود | ظاهر / لأ في الباقي |
| عرض ليه ساعات والوقت بره الساعات | ظاهر (الواجهة بتعرض ميعاده، و`place_order` بيطبق الوقت) |
| تاجر يكتب `stopped_at` | `42501` |
| عميل يقرا كوبون مش في بانر / في بانر ظاهر / في بانر منتهي | 0 / 1 / 0 صفوف |
| كود بحروف صغيرة، وكود مكرر | `23514`، `23505` |
| بانر `target = 'store'` من غير `store_id`، أو بهدفين | `23514` |
| بانر لمحل تاجره موقوف، وبانر منتهي | مش ظاهر للزائر |
| عميل أو تاجر يضيف بانر أو كوبون | `42501` |

- [ ] **Step 2:** Push. المتوقع: `13` يقع لأن `offers` مش موجود.
- [ ] **Step 3:** اكتب الـ migration. سياسة الكوبون: `id in (select b.coupon_id from public.banners as b)`، والـ RLS بتاع `banners` بيفلتر الظاهر. وسياسة البانر متقراش `coupons`، عشان ميحصلش تكرار لا نهائي.
- [ ] **Step 4:** Push وحدّث الـ types. المتوقع: أخضر. Commit: `Add offers, coupons and banners`.

---

### Task 7: العناوين والأوردرات

**Files:** Create: `<ts>_customer_addresses.sql`, `<ts>_orders.sql`, `supabase/tests/14_orders.test.sql`. Modify: `00_guards`.

**Interfaces:**
- Produces: `customer_addresses, orders, order_payments, order_contacts, order_items, order_status_history`، و`public.request_number_seq`.
- Produces: `guard_order_status` بترمي `invalid_status_transition`. و`log_order_status` بتكتب `actor_id = auth.uid()` و`reason = new.status_reason`. و`forbid_change` بترمي `row_is_final` (مش أكواد للمستخدم).

الانتقالات المسموحة:

| من | لـ |
|---|---|
| `pending` | `accepted, rejected, cancelled` |
| `accepted` | `driver_assigned, cancelled` |
| `driver_assigned` | `picked_up, cancelled, accepted` (الأدمن رجّعه للقايمة) |
| `picked_up` | `delivered, failed` |

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| كل الـ 56 انتقال بين حالتين مختلفتين | الـ 10 اللي فوق يتقبلوا، والباقي `invalid_status_transition` |
| إضافة أوردر وتغيير حالته | صف في السجل لكل واحد، بالـ actor والسبب |
| تعديل أو مسح صف في السجل، حتى من `postgres` | `row_is_final` |
| `items_total_cents` غلط، و`driver_assigned` من غير مندوب، و`failed` من غير سبب، و`kg` بـ 300 جرام | `23514` |
| العميل | يقرا أوردره وأصنافه وسجله ودفعه وعنوانه، وميشوفش أوردر غيره |
| التاجر | يقرا الأوردر والأصناف والسجل. و`order_payments` و`order_contacts`: 0 صفوف. وأوردر محل تاني: 0 |
| مندوب مش بتاع الأوردر | 0 صفوف في الستة |
| المندوب بتاعه في `driver_assigned` و`picked_up` | يقرا `order_contacts` |
| نفس المندوب بعد `delivered` أو `failed`، أو بعد ما اتوقف | `order_contacts`: 0. وبعد `delivered` لسه بيقرا الأوردر والدفع |
| المركز بقى `hidden` والتاجر موقوف | العميل لسه بيقرا أوردره باسم المنطقة والمحل |
| أي دور، حتى الأدمن، يكتب في الستة مباشرة | `42501` |
| عميل يضيف عنوان لنفسه / لغيره / في منطقة مركز `coming_soon` | يتقبل / `42501` / `42501` |
| خط عرض من غير خط طول | `23514` |
| مسح صنف اتطلب قبل كده | `order_items.product_id` فاضي، والاسم والسعر زي ما هم |

- [ ] **Step 2:** Push. المتوقع: `14` يقع لأن `customer_addresses` مش موجود.
- [ ] **Step 3:** اكتب الـ migrations. السجل وباقي الجداول سياستها `order_id in (select o.id from public.orders as o)`، فالـ RLS بتاع `orders` هو المصدر الوحيد. إلا `order_payments` و`order_contacts`: شرطهم صريح (العميل، أو `driver_id` + `has_role('driver')`، أو الأدمن)، لأن التاجر بيقرا `orders`. Indexes: `(customer_id, created_at desc)`، و`(store_id, status, created_at desc)`، و`(center_id, status)`، و`(driver_id)` جزئي لـ `driver_assigned, picked_up`.
- [ ] **Step 4:** Push وحدّث الـ types. المتوقع: أخضر. Commit: `Add customer addresses and orders`.

---

### Task 8: طلبات الصنايعية والروشتات

**Files:** Create: `<ts>_service_requests.sql`, `<ts>_prescriptions.sql`, `supabase/tests/15_requests.test.sql`. Modify: `00_guards`.

**Interfaces:**
- Consumes: `private.forbid_change`, `public.request_number_seq`, `private.check_media`.
- Produces: `service_requests, service_request_contacts, service_request_photos, service_request_status_history, prescription_requests, prescription_images, prescription_quote_items`.
- Produces: `count_completed_job` بتزوّد `craftsmen.completed_jobs` عند `completed`.

الانتقالات المسموحة:

| من | لـ |
|---|---|
| `service: pending` | `accepted, cancelled` |
| `service: accepted` | `quoted, cancelled, pending` (الأدمن رجّعه) |
| `service: quoted` | `approved, rejected_after_quote, cancelled` |
| `service: approved` | `completed, cancelled` |
| `prescription: pending` | `quoted, rejected, cancelled` |
| `prescription: quoted` | `accepted, declined` |

مين يقدر يلغي من أنهي حالة بيتحقق منه `cancel_service` في المرحلة 9. و`cancelled_from` بيتسجل من الـ trigger، عشان الأدمن يشوف اللي بيلغي بعد القبول.

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| كل الانتقالات (42 للصنايعي و30 للروشتة) | الـ 10 والـ 5 يتقبلوا، والباقي `invalid_status_transition` |
| إلغاء من `accepted` | `cancelled_from = 'accepted'` |
| `scheduled` من غير فترة، و`now` بتاريخ، و`quoted` من غير سعر | `23514` |
| صنايعي بطلبين في نفس اليوم والفترة / بعد ما الأول خلص | `23505` / يتقبل |
| صنايعي قبل الطلب / صنايعي تاني | يقرا الطلب والعنوان / 0 صفوف |
| نفس الصنايعي بعد `completed` أو `cancelled` | الطلب ظاهر، والعنوان 0 |
| العميل يقرا `craftsmen` | اللي قبل طلبه بس، و`craftsman_subscriptions`: 0 |
| `completed` | `completed_jobs` زاد 1 |
| الصيدلية / صيدلية تانية / مندوب | تقرا الطلب والصور والعرض / 0 / 0 |
| صنف في العرض متاح من غير سعر | `23514` |
| أوردر وروشتة وطلب صنايعي ورا بعض | أرقام مختلفة من نفس العداد |
| أي كتابة مباشرة | `42501` |

- [ ] **Step 2:** Push. المتوقع: `15` يقع لأن `service_requests` مش موجود.
- [ ] **Step 3:** اكتب الـ migrations. ومعاهم سياسة `craftsmen` للعميل: `profile_id in (select r.craftsman_id from public.service_requests as r)`، لأن الجدول ده مكانش موجود في Task 4. و`service_requests` متقراش `craftsmen` في سياستها، عشان ميحصلش تكرار لا نهائي.
- [ ] **Step 4:** Push وحدّث الـ types. المتوقع: أخضر. Commit: `Add service requests and prescriptions`.

---

### Task 9: المحافظ والمكافآت

**Files:** Create: `<ts>_wallets_and_rewards.sql`, `supabase/tests/16_wallets.test.sql`. Modify: `00_guards`.

**Interfaces:**
- Produces: `topup_requests, commission_statements, coupon_redemptions, reward_rules, reward_grants, wallet_entries`، وview `public.wallet_balances (profile_id uuid, balance_cents bigint)`، و`private.wallet_balance(p_profile_id uuid)` (من غير حركات = 0).
- `wallet_entries.complaint_id` بيتعمل عمود هنا، والـ FK والـ index بتوعه في Task 11.

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| شحن 5000 ورسم −300 | الرصيد 4700 في الـ view والـ function |
| تعديل أو مسح حركة، حتى من `postgres` | `row_is_final` |
| `amount_cents = 0`، و`order_fee` موجب، و`topup` سالب، و`adjustment` من غير سبب | `23514` |
| نفس `(order_id, 'order_fee')` مرتين، ونفس `topup_id` مرتين | `23505` |
| نفس الإنجاز لنفس العميل والقاعدة مرتين، ونفس شهر العمولة لنفس المحل مرتين | `23505` |
| مثال ARCHITECTURE: `discount_compensation` 3000 و`order_fee` −300 لنفس الأوردر | الرصيد 2700 |
| كل دور يقرا الحركات والأرصدة | بتاعته بس، والأدمن الكل |
| أي دور، حتى الأدمن، يضيف حركة أو طلب شحن مباشرة | `42501` |
| عميل يقرا `reward_rules` | الشغال وفي تاريخه بس |
| الزائر يقرا أي جدول من دول | `42501` |

- [ ] **Step 2:** Push. المتوقع: `16` يقع لأن `wallet_entries` مش موجود.
- [ ] **Step 3:** اكتب الـ migration. Index: `wallet_entries (profile_id, created_at desc) include (amount_cents)`. و`comment on table wallet_entries`: أي function بتخصم من رصيد لازم تقفل صف `profiles` بتاع صاحبه (`for update`) قبل ما تقرا الرصيد. وقواعد المكافآت نفسها بتتضاف في المرحلة 7.
- [ ] **Step 4:** Push وحدّث الـ types. المتوقع: أخضر. Commit: `Add wallets, top-ups, commissions and rewards`.

---

### Task 10: العروض للمناديب والصنايعية

**Files:** Create: `<ts>_open_offers.sql`, `supabase/tests/17_open_offers.test.sql`. Modify: `15_requests.test.sql` (الصور المتاحة).

**Interfaces:**
- Consumes: `private.wallet_balance`, `platform_settings.driver_fee_cents`, حدود `centers`.
- Produces: `order_offers, service_request_offers`، و`driver_offer_center`, `craftsman_offer_center`, `craftsman_is_free_now`، والـ triggers `sync_order_offer`, `sync_service_offer`.

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| أوردر بقى `accepted` | صف في `order_offers`: `pay_store_cents` = `items_total_cents`، و`collect_cents` = `cash_due_cents`، و`earn_cents` = `delivery_fee_cents` |
| بقى `driver_assigned` أو `cancelled` | الصف اتمسح |
| رجع من `driver_assigned` لـ `accepted` | صف جديد |
| أعمدة `order_offers` و`service_request_offers` | مفيش اسم ولا رقم ولا شارع ولا إحداثيات ولا `customer_id` (قايمة الأعمدة ثابتة في الاختبار) |
| مندوب متاح في نفس المركز | يشوف العرض، و`orders`: 0 صفوف |
| مركز تاني / مش متاح / موقوف / عنده 2 مفتوحين | 0 (كل حالة لوحدها) |
| الفترة المجانية خلصت: رصيد 299 / 300 | 0 / ظاهر |
| الفترة المجانية شغالة ورصيده بالسالب | ظاهر |
| الأدمن رفع الحد لـ 3 والمندوب معاه 2 | ظاهر |
| طلب صنايعي جديد | صنايعي بنفس الصنعة والمركز يشوف العرض والصور. وصنعة تانية: 0 |
| اشتراك `expired`، أو `ends_at` عدّى | 0 |
| عنده طلب "دلوقتي" مفتوح | عروض "دلوقتي": 0، و"بميعاد": ظاهرة |
| طلب اتقبل | العرض والصور يختفوا من باقي الصنايعية |
| عميل وتاجر | 0 صفوف |

- [ ] **Step 2:** Push. المتوقع: `17` يقع لأن `order_offers` مش موجود.
- [ ] **Step 3:** اكتب الـ migration. السياسة `center_id = (select private.driver_offer_center())`، فالشرط بيتحسب مرة للاستعلام كله. و`service_request_photos` تتزوّد بـ `request_id in (select o.request_id from public.service_request_offers as o)`.
- [ ] **Step 4:** Push وحدّث الـ types. المتوقع: أخضر. Commit: `Add open offers for drivers and craftsmen`.

---

### Task 11: التقييمات والشكاوى

**Files:** Create: `<ts>_reviews_and_complaints.sql`, `supabase/tests/18_reviews.test.sql`. Modify: `00_guards`.

**Interfaces:**
- Produces: `store_reviews, driver_reviews, craftsman_reviews, complaints, complaint_photos`، وFK `wallet_entries.complaint_id`.

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| محل من غير تقييمات | `rating_count = 0` و`rating_avg` فاضي (الواجهة تعرض "جديد") |
| تقييمات 5 و4 و4 | `rating_avg = 4.3`، و`rating_count = 3` |
| الأدمن أخفى تعليق | الزائر ميشوفش الصف، والمتوسط زي ما هو |
| تقييم تاني لنفس الأوردر، و`stars = 6` | `23505`، `23514` |
| المندوب يقرا `driver_reviews` / الأدمن | 0 / الكل |
| التاجر يعدّل أو يمسح تقييم | `42501` |
| الصنايعي / عميل قبل الصنايعي طلبه / عميل تاني | تقييماته / اللي مش مخفي / 0 |
| شكوى من غير طلب، أو على الاتنين | `23514` |
| صاحب الشكوى / التاجر اللي عليه الشكوى / الأدمن | يشوفها / 0 / يشوفها |

- [ ] **Step 2:** Push. المتوقع: `18` يقع لأن `store_reviews` مش موجود.
- [ ] **Step 3:** اكتب الـ migration.
- [ ] **Step 4:** Push وحدّث الـ types. المتوقع: أخضر. Commit: `Add reviews and complaints`.

---

### Task 12: مين يشوف الملفات الخاصة

**Files:** Create: `<ts>_media_access.sql`, `supabase/tests/19_media_access.test.sql`.

**Interfaces:**
- Produces: `public.can_read_media(p_path text) returns boolean`، **security invoker**: الـ RLS بتاع جداول الربط هو اللي بيقرر.

- [ ] **Step 1: اكتب الاختبارات**

| الملف | مسموح | ممنوع |
|---|---|---|
| `id_card`, `selfie` | صاحبها، الأدمن | أي شريك تاني |
| `prescription` في طلب روشتة أو في صنف | العميل، الصيدلية بتاعته، الأدمن | صيدلية تانية، **ومندوب الأوردر** |
| `service_photo` | العميل، صنايعي شايف العرض أو قبله، الأدمن | صنايعي بصنعة تانية، وصنايعي بعد ما غيره قبل |
| `complaint_photo`, `topup_receipt` | صاحبها، الأدمن | التاجر اللي عليه الشكوى |
| path مش موجود، أو `uploaded_at` فاضي | — | الكل (`false`) |

  و`anon` ينادي الـ function: `42501`.
- [ ] **Step 2:** Push. المتوقع: `19` يقع لأن `can_read_media` مش موجودة.
- [ ] **Step 3:** اكتب الـ migration. المندوب بيقرا `order_items`، فشرط روشتة الصنف لازم يبقى `orders.store_id = (select private.my_store_id())`.
- [ ] **Step 4:** Push وحدّث الـ types. المتوقع: أخضر. Commit: `Decide who can open private files`.

---

### Task 13: التطبيق على `laffa-dev`

- [ ] **Step 1:** راجع الـ migrations كلها مرة واحدة، واتأكد إن الـ CI أخضر على آخر commit.
- [ ] **Step 2: 🔒** `pnpm supabase db push --remote --include-seed --dry-run`، واعرض الناتج. المتوقع: 18 migration و`seed.sql`. بعد الموافقة شغّله من غير `--dry-run`.
- [ ] **Step 3:** `pnpm supabase migration list --remote`. المتوقع: 20 صف، والمحلي = الأونلاين.
- [ ] **Step 4:** `pnpm db:types`، والمتوقع: الـ CI أخضر بعد الـ push.
- [ ] **Step 5:** من الموقعين على `laffa-dev`: دخول عميل وشريك قدام شغالين زي ما كانوا.

---

### Task 14: رفع الصور على bunny.net

**Files:** Create: `supabase/functions/_shared/{bunny,image}.ts` واختباراتهم، `supabase/functions/{upload-media,signed-media-url}/index.ts`, `supabase/functions/tsconfig.json`, `supabase/functions/.env.example`. Modify: `config.jsonc`, `package.json` (typecheck)، `supabase/README.md`.

**Interfaces:**

```ts
// image.ts: من أول بايتات الملف، مش من اللي المتصفح قاله
export function detectImageType(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null
// bunny.ts: من غير أي حاجة خاصة بـ Deno، عشان Vitest يختبرها
export type StorageZone = { host: string; name: string; accessKey: string }
export function uploadFile(zone: StorageZone, path: string, body: Uint8Array, fetcher: typeof fetch): Promise<void>
export function signUrl(options: { host: string; path: string; tokenKey: string; expiresAt: number }): Promise<string>
```

- `POST upload-media` (multipart: `kind`, `file`) ← `{ path }`. `POST signed-media-url` `{ path }` ← `{ url, expiresAt }`، صالح 10 دقايق.
- الأخطاء `{ code }` بأكواد Task 2، و`not_authenticated`، و`media_not_found` (404، لأي ملف مش مسموح أو مش موجود).

**المستخدم يعمل (أول ما يقدر):**
1. حساب bunny.net، وStorage Zone اسمها `laffa-public` وتانية `laffa-private`، ولكل واحدة Pull Zone.
2. يفعّل Token Authentication على الـ Pull Zone الخاص بس.
3. يكتب القيم بنفسه في `supabase/functions/.env` (متشال من git) على شكل `.env.example`: `BUNNY_STORAGE_HOST`, `BUNNY_PUBLIC_ZONE`, `BUNNY_PUBLIC_ACCESS_KEY`, `BUNNY_PRIVATE_ZONE`, `BUNNY_PRIVATE_ACCESS_KEY`, `BUNNY_PRIVATE_CDN_HOST`, `BUNNY_PRIVATE_TOKEN_KEY`. القيم متتبعتش في الشات.

- [ ] **Step 1:** اقرا توثيق bunny.net الحالي للـ Storage API والـ Token Authentication، وثبّت في اختبار `signUrl` مثال محسوب من التوثيق.
- [ ] **Step 2: اكتب اختبارات Vitest:** JPEG وPNG وWebP صح. وPDF اسمه `.jpg`، وSVG، وملف فاضي ← `null`. و`uploadFile` بيبعت `PUT` بـ `AccessKey` في الـ header، وبيرمي لو الرد مش 201، والمفتاح مبيظهرش في رسالة الخطأ. و`signUrl` مطابق لمثال التوثيق.
- [ ] **Step 3:** شغّل `pnpm test`. المتوقع: FAIL، الملفات مش موجودة.
- [ ] **Step 4:** اكتب الـ functions. الترتيب في `upload-media`: المستخدم من `getClaims()`، وبعده `detectImageType`، وبعده `create_media` بـ JWT المستخدم، وبعده `uploadFile` على المنطقة حسب `is_private`، وبعده `confirm_media` بـ secret key. لو الرفع فشل، `uploaded_at` يفضل فاضي والملف مينفعش يتربط بحاجة. و`signed-media-url` بينادي `can_read_media` بـ JWT المستخدم.
- [ ] **Step 5:** `pnpm lint && pnpm typecheck && pnpm test`. المتوقع: PASS. Commit: `Add image upload and signed links through bunny.net`.
- [ ] **Step 6: 🔒** بعد الموافقة، المستخدم يشغّل `pnpm supabase secrets set` من ملف `supabase/functions/.env` (راجع الـ flags بـ `--help`)، وبعدها `pnpm supabase functions deploy upload-media signed-media-url --use-api`.
- [ ] **Step 7:** جرّب على `laffa-dev` بأرقام الاختبار: عميل يرفع `prescription` ويفتحها بلينك موقّع. نفس اللينك من غير التوقيع ← 403. وعميل تاني يطلب لينك ← 404. ومن غير جلسة ← 401.

لو الحساب لسه مش جاهز بعد Task 13، الـ PR يتدمج من غير Step 6 و7، ويتقال بوضوح إن الرفع لسه متجربش، ومرحلة 3 متبدأش في فورم البطاقة قبلهم.

---

### Task 15: التوثيق والتسليم

**Files:** Modify: `docs/ARCHITECTURE.md`, `CLAUDE.md`, `supabase/README.md`. Create: `docs/superpowers/plans/2026-12-24-phase-2-handover.md`.

- [ ] **Step 1: `ARCHITECTURE.md`:** قراراتك الـ 11 والقرارات اللي وافقت عليها في مكانها. منها: التاجر يشوف الاسم والمنطقة (6)، وإرجاع الطلب للقايمة ورسمة الحالات (6 و7)، ومدة التوصيل (4)، وكوبون أول طلب (9)، والبانرات (11)، ومراحل التقييمات والشكاوى وحذف الحساب (16)، ومكان البيانات الأولية (13).
- [ ] **Step 2: `CLAUDE.md`:** (أ) التاجر ميشوفش رقم العميل ولا عنوانه ولا الكوبون والمحفظة. (ب) عمود للأدمن على جدول الشريك بيكتب فيه بيتغير بـ function بس. (ج) خصم من محفظة = قفل صف `profiles` الأول. (د) `packages/api`: القراءة `…Query(client)` بترجع `queryOptions`، والكتابة function عادية بترجع Promise، والـ app بيحطها في `useMutation`.
- [ ] **Step 3:** ملف التسليم: النصوص الجديدة (4 أكواد)، والقرارات وقت التنفيذ، وأسئلة المراحل الجاية.
- [ ] **Step 4:** Commit: `Document the phase 2 database`، والـ PR يبقى ready. الدمج بموافقتك.

---

## المرحلة خلصت لما

- [ ] الـ CI أخضر على آخر commit: كل ملفات pgTAP و`db lint` ومقارنة الـ types والـ e2e.
- [ ] كل خانة "ق" أو "—" في جدول الصلاحيات (قسم 2) عليها اختبار.
- [ ] `laffa-dev` عليه نفس الـ migrations بالظبط، والقوصية ومنفلوط وديروط والأقسام العشرة والصنايع التمانية موجودين.
- [ ] صورة خاصة اترفعت واتفتحت بلينك موقّع، ومن غيره متفتحتش (أو متسجل إنها مستنية حساب bunny.net).
- [ ] `ARCHITECTURE.md` و`CLAUDE.md` متحدثين.
