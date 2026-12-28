# المرحلة 8 (الصيدليات): الخطة

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** العميل يطلب دوا محتاج روشتة من السلة، أو يصوّر روشتته والصيدلية تسعّرها.

**Architecture:** القواعد كلها في الداتابيز: `price_cart` بيقول أنهي سطر محتاج روشتة، و`place_order` بيرفض من غيرها. المندوب بيتمنع بالـ RLS مش بالشاشة. و"اطلب بالروشتة" على الجداول الموجودة، والأوردر بياخد نفس الـ id والرقم.

**Tech Stack:** Postgres (RLS, plpgsql, pgTAP)، وTanStack Start/Query، وZustand، وVitest، وPlaywright.

**Spec:** [2026-12-28-phase-8-pharmacy-design.md](../specs/2026-12-28-phase-8-pharmacy-design.md)، والنصوص: [2026-12-28-phase-8-texts.md](2026-12-28-phase-8-texts.md)

## Global Constraints

- قواعد `CLAUDE.md` كلها، وبالذات: logical properties، والنصوص في `ar.json` و`en.json` مع بعض، و`send`/`sendOne`، وكل FK على `media` معاه `check_media` وindex.
- الاختبار الأول ويقع، وبعده الكود. الكود والـ commits بالإنجليزي.
- 360 و390 و1280، عربي وإنجليزي.
- اسأل قبل أول push لكل branch، وفتح أي PR، وأي merge. الـ migration على `laffa-dev` بعد CI أخضر على نفس الـ commit والمراجعة.
- صور روشتات وهمية بس.

## Review Focus

1. الصيدلية علّمت الصنف "يحتاج روشتة" والسلة مفتوحة: الطلب بيترفض بـ `prescription_required`، والكارت بيظهر (Task 1، و4).
2. الصورة اتمسحت بعد أسبوع: السلة تفضل، والكارت يطلبها تاني (Task 4).
3. حد تاني دخل من نفس الجهاز: صورة اللي قبله مش في سلته (Task 3).
4. العميل شال صنف الروشتة بعد ما رفع الصورة: الطلب يمشي عادي، والصورة متتسجلش على الأوردر (Task 1، و4).
5. العميل داس "أكّد" والصورة لسه بتترفع: يستنى، وميتقالوش إنها ناقصة (Task 4).

---

# الجزء 1: أصناف الروشتة في السلة

Branch: `feat/phase-8-cart`.

### Task 1: الطلب بصورة

**Files:** Create: `supabase/migrations/20261228120000_prescription_items.sql`, `supabase/tests/38_prescription_items.test.sql`. Modify: `28_cart_prices.test.sql`.

**Interfaces, produces:**
- `quote_cart`/`quote_order`: كل سطر فيه `needs_prescription: boolean`. و`problem` مبقاش فيه `prescription`.
- `place_order(..., p_prescription_path text default null)`، آخر parameter. أخطاء جديدة: `prescription_required`، و`prescription_missing`.
- `orders.has_prescription boolean not null default false`.
- `public.order_private_notes (order_id pk → orders, note text)`: ملاحظة الأوردر اللي فيه روشتة، و`orders.note` بيبقى null.

- [ ] **Step 1:** `28_cart_prices`: الصنف 9 `problem` = null، و`needs_prescription` = true، وسعره في المجموع. وصنف عادي = false.
- [ ] **Step 2:** `38_prescription_items`:

| الحالة | المتوقع |
|---|---|
| من غير صورة، ونص فاضي | `prescription_required` |
| مسار مش موجود، وصورة عميل تاني، ونوع `complaint_photo`، ومرفوعة نص نص | `prescription_missing` |
| صورة سليمة | الأوردر `has_prescription`، والمسار على صنف الروشتة بس، والملاحظة في `order_private_notes` و`orders.note` null |
| سلة عادية ومعاها صورة | الأوردر عادي، ومفيش مسار، والملاحظة في `orders.note` |
| الصنف بقى محتاج روشتة بعد السلة | `prescription_required` |
| نفس `request_id` تاني من غير صورة | نفس الأوردر |
| الصيدلية، وصيدلية تانية، والعميل، وعميل تاني، والمندوب، ومندوب تاني، والأدمن، والزائر: الأصناف، والملاحظة، والصورة | العميل والصيدلية والأدمن. المندوب صفر في التلاتة، وبيقرا الأوردر نفسه |
| المندوب وأوردر عادي | بيقرا الأصناف والملاحظة |
| صورة عمرها 8 أيام مش على أوردر / على أوردر | بتتمسح / لأ |

- [ ] **Step 3:** شغّلها: تقع. **Commit:** `Test ordering items that need a prescription`.
- [ ] **Step 4:** الـ migration. فحص الصورة بـ `for key share` على صف `media` **قبل** مقارنة السعر، عشان المسح الليلي ميسبقش، وعشان الرفض بعد السعر بيكشف الكوبونات. والـ policy: `not o.has_prescription or o.driver_id is distinct from auth.uid()`.
- [ ] **Step 5:** كل اختبارات الداتابيز تعدّي. **Commit:** `Order items that need a prescription`.

### Task 2: القراءة والكتابة

**Files:** Modify: `packages/shared/src/{cart,errors,database.types}.ts`، و`i18n/{ar,en}.json`، و`packages/api/src/{cart,orders,my-orders,driving,admin-orders}.ts`، وكل واحد باختباره.

**Interfaces, produces:**
- `QuoteLine.needsPrescription: boolean`.
- `NonNullable<Cart>.prescriptionPath: string | null` (سلة قديمة محفوظة = null)، و`setPrescription(cart: Cart, path: string | null, newId): Cart`.
- `placeOrder(client, { ..., prescriptionPath: string | null })`.
- `OrderItem.needsPrescription: boolean`. و`Order` و`AdminOrder`: `prescriptionPath: string | null`، و`note` من أي مكان من الاتنين. و`MyOrder.note` زيهم.
- `DriverOrder.hasPrescription: boolean`. والمندوب ميطلبش `prescription_path` ولا `order_private_notes`.

- [ ] اختبارات تقع، وبعدها الكود. **Commit:** `Read and send prescriptions of orders`.

### Task 3: الصورة في السلة المحفوظة

**Files:** Modify: `apps/web/src/features/cart/cart-store.ts` + `cart-store.test.ts`.

**Interfaces, produces:** `cartActions.setPrescription(path: string | null)`.

| الحالة | المتوقع |
|---|---|
| إضافة صورة | `prescriptionPath`، و`requestId` جديد |
| `belongTo` حد تاني، أو خروج | `prescriptionPath` null، والأصناف زي ما هي |
| زائر عمل دخول | السلة زي ما هي |
| `takeOut` وفاضل أصناف | الصورة اتشالت |

- [ ] **Commit:** `Keep the photo of a prescription with its cart`.

### Task 4: السلة عند العميل

**Files:** Create: `apps/web/src/features/cart/{prescription-card.tsx,use-prescription.ts}`. Modify: `checkout.tsx`, `cart-lines.tsx`, `cart-notices.tsx`, `use-place-order.ts`, `store/{item-card,item-sheet,store-page,cart-panel}.tsx`, النصوص، و`test-kit.tsx`.

**Interfaces, produces:** `usePrescription(isNeeded: boolean)` ← `{ upload, state: 'empty' | 'missing' | 'deleted' | 'done' | ..., isUploading, check(): boolean, forget() }`.

| الحالة | المتوقع |
|---|---|
| صنف روشتة في صفحة المحل | زرار + شغال، والعلامة ظاهرة، ومفيش "مش متاحة أونلاين" |
| زائر في السلة | "هترفعها بعد ما تسجّل"، ومفيش رفع |
| عميل داس "أكّد" من غير صورة | مفيش طلب، والخطأ على الكارت |
| رفع وتأكيد | `place_order` بـ `p_prescription_path` |
| الصورة بتترفع | الزرار بيحمّل |
| فتح السلة وصورتها اتمسحت (`media_not_found`) | "ارفع الصورة تاني"، والأصناف زي ما هي |
| `prescription_missing` من الداتابيز | نفس الشاشة |
| شال صنف الروشتة | الكارت بيختفي، والطلب يمشي |

- [ ] اختبارات تقع، وبعدها الكود. **Commit:** `Let customers order items that need a prescription`.

### Task 5: الصيدلية والأدمن والمندوب

**Files:** Create: `apps/partners/src/features/orders/{prescription-box,sealed-bag}.tsx`. Move: `features/admin/partners/photo.tsx` ← `components/photo.tsx` (بقت مشتركة). Modify: `merchant/orders/order-detail.tsx`, `admin/orders/order-detail.tsx`, `driver/orders/order-detail.tsx`, `orders/item-line.tsx`، والنصوص والـ test kits.

| الحالة | المتوقع |
|---|---|
| الصيدلية، أوردر `pending` فيه روشتة | الصورة بلينك موقّع، و"راجعها قبل ما تقبل"، والعلامة على الصنف |
| بعد القبول | الصورة من غير الجملة |
| الأدمن | الصورة |
| المندوب | "كيس مقفول"، ومفيش عدد أصناف ولا أسماء |
| أوردر عادي عند التلاتة | زي ما كان |

- [ ] اختبارات تقع، وبعدها الكود. **Commit:** `Show prescriptions to the pharmacy and to admins, and a sealed bag to drivers`.

### Task 6: الرحلة والتسليم للمراجعة

**Files:** Create: `e2e/pharmacy.spec.ts`. Modify: `e2e/helpers.ts`، و`docs/ARCHITECTURE.md` (قسم 5 و6 و13).

- [ ] زائر يضيف الصنف، ويدخل، ويرفع، ويطلب. الصيدلية تشوف الروشتة وتقبل. المندوب يشوف "كيس مقفول". على 390 و1280، وصور الشاشات.
- [ ] `lint` و`typecheck` و`test`. وبعدها أسأل قبل الـ push والـ PR.
- [ ] CI أخضر، ومراجعة مستقلة، و`db push` على `laffa-dev`، وأسأل قبل الـ merge.

---

# الجزء 2 والجزء 3

بيتكتبوا بنفس التفصيل بعد ما الجزء اللي قبلهم يدخل. المحتوى في "الأجزاء" في ملف التصميم.
