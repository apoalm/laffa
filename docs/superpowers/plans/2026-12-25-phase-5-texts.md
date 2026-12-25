# المرحلة 5: النصوص الجديدة

الخطة: [2026-12-25-phase-5-customer.md](2026-12-25-phase-5-customer.md). دي النصوص بالحرف، والكود ياخدها من هنا. لو عايز تغيّر جملة، ابعت اسم الـ key والبديل.

الكلمات اللي بين `{{ }}` بتتبدل وقت العرض. والـ keys اللي جنبها "(عدد)" بتتكتب بكل صيغ العدد في الملفين، واللي هنا صيغة 3 لـ 10. والموجود في `common` و`account` و`days` بيتاخد من هناك.

## المشترك (`packages/shared/src/i18n`)

### أخطاء (`errors`)

`order_not_found` و`order_changed` موجودين، ونصهم بيقول "الأوردر". موقع العميل بيقول "الطلب"، فليهم نص تاني في `order.errors` تحت.

| key | عربي | English |
|---|---|---|
| `store_not_available` | المحل ده مش متاح دلوقتي. | This store isn’t available right now. |
| `store_closed` | المحل قفل دلوقتي. | The store just closed. |
| `cart_empty` | سلتك فاضية. | Your cart is empty. |
| `cart_invalid` | فيه حاجة غلط في السلة. افتحها تاني. | Something is wrong with this cart. Open it again. |
| `cart_changed` | فيه صنف في سلتك اتغيّر. راجع السلة. | An item in your cart changed. Check your cart. |
| `price_changed` | السعر اتغيّر. راجع الإجمالي. | The price changed. Check the total. |
| `order_too_small` | الطلب أقل من الحد الأدنى للمحل. | The order is below the store’s minimum. |
| `order_too_big` | الطلب أكبر من المسموح. قسّمه على طلبين. | The order is over the limit. Split it in two. |
| `too_many_pending_orders` | عندك 3 طلبات لسه المحلات مردتش عليها. | You have 3 orders that stores haven’t answered yet. |
| `address_not_found` | العنوان ده مش موجود. اختار عنوان تاني. | This address doesn’t exist. Choose another. |
| `address_label_invalid` | اكتب اسم للعنوان، لحد 40 حرف. | Name this address, up to 40 letters. |
| `street_invalid` | اكتب الشارع ورقم البيت، لحد 200 حرف. | Enter the street and building, up to 200 letters. |
| `stars_required` | اختار عدد النجوم. | Choose the stars. |
| `already_reviewed` | قيّمت الطلب ده قبل كده. | You’ve already rated this order. |
| `review_closed` | وقت تقييم الطلب ده خلص. | The time to rate this order is over. |
| `complaint_closed` | وقت التبليغ عن الطلب ده خلص. كلّم خدمة العملاء. | The time to report this order is over. Contact support. |
| `complaint_exists` | مشكلتك وصلتنا وبنراجعها. | We have your report and we’re looking into it. |
| `description_invalid` | احكيلنا اللي حصل، من 3 لـ 1000 حرف. | Tell us what happened, in 3 to 1000 letters. |
| `too_many_photos` | أقصى حد 3 صور. | The limit is 3 photos. |

### الساعات (`time`)

`{{time}}` هي الساعة زي `5` أو `5:30`. والإنجليزي بيكتب `5 PM` و`5:30 PM`، و`12 AM` بتبقى `midnight`.

| key | عربي | من |
|---|---|---|
| `night` | {{time}} بالليل | 18:00 لـ 02:59 |
| `dawn` | {{time}} الفجر | 03:00 لـ 05:59 |
| `morning` | {{time}} الصبح | 06:00 لـ 11:59 |
| `noon` | {{time}} الضهر | 12:00 لـ 14:59 |
| `afternoon` | {{time}} العصر | 15:00 لـ 17:59 |

| key | عربي | English |
|---|---|---|
| `today` | {{time}} | {{time}} |
| `tomorrow` | بكرة {{time}} | tomorrow at {{time}} |
| `onDay` | {{day}} {{time}} | {{day}} at {{time}} |

## موقع العميل (`apps/web/src/i18n`)

### التنقل (`nav`) والمكان (`place`)

| key | عربي | English |
|---|---|---|
| `nav.label` | القايمة الرئيسية | Main menu |
| `nav.home` | الرئيسية | Home |
| `nav.orders` | طلباتي | My orders |
| `nav.cart` | السلة | Cart |
| `nav.cartCount` (عدد) | السلة، فيها {{count}} أصناف | Cart, {{count}} items |
| `nav.account` | حسابي | Account |
| `nav.footer` | لفه · من محلات بلدك لحد باب البيت | Laffa · From your town’s shops to your door |
| `place.governorate` | اختار محافظتك | Choose your governorate |
| `place.town` | اختار مركزك | Choose your town |
| `place.townFirst` | اختار مركزك الأول | Choose your town first |
| `place.go` | يلا بينا | Let’s go |
| `place.soon` | قريبًا | Coming soon |
| `place.soonTitle` | لفه جاية {{town}} قريب | Laffa is coming to {{town}} soon |
| `place.soonBody` | بنجهّز المحلات والمناديب هناك. أول ما نبدأ هتلاقي المحلات هنا على طول. | We’re getting shops and drivers ready there. Once we start, you’ll find them right here. |
| `place.other` | اختار مركز تاني | Choose another town |
| `place.deliverTo` | التوصيل لـ | Delivering to |
| `place.change` | تغيير | Change |
| `place.pickZone` | اختار منطقتك | Choose your area |
| `place.pickZoneFirst` | اختار منطقتك الأول عشان تقدر تطلب. | Choose your area first so you can order. |
| `place.feeHint` | سعر التوصيل على حسب المنطقة | The delivery fee depends on your area |
| `place.otherTownStore` | المحل ده في {{town}} | This store is in {{town}} |
| `place.otherTownBody` | إنت مختار {{current}}. غيّر المركز عشان تطلب منه. | You chose {{current}}. Change your town to order from it. |
| `place.switchTown` | غيّر المركز لـ {{town}} | Change town to {{town}} |

### الرئيسية والقسم والبحث (`browse`)

| key | عربي | English |
|---|---|---|
| `need` | محتاج إيه النهارده؟ | What do you need today? |
| `offers` | العروض | Offers |
| `openNow` | محلات مفتوحة دلوقتي | Open now |
| `closedNow` | مقفولة دلوقتي | Closed now |
| `storeCount` (عدد) | {{count}} محلات | {{count}} stores |
| `allClosed` | المحلات كلها مقفولة دلوقتي | All stores are closed right now |
| `sectionClosed` | محلات {{section}} كلها مقفولة دلوقتي | All {{section}} stores are closed right now |
| `firstOpens` | أول محل بيفتح {{time}} | The first opens {{time}} |
| `browseUntil` | تقدر تتفرج على المنيو لحد ما يفتحوا. | You can look through the menus until then. |
| `topRated` | الأعلى تقييمًا | Top rated |
| `openOnly` | مفتوح دلوقتي | Open now |
| `noStores` | لسه مفيش محلات هنا | No stores here yet |
| `noStoresBody` | بنضيف محلات جديدة كل يوم. جرّب قسم تاني. | We add new stores every day. Try another section. |
| `noneOpen` | مفيش محل مفتوح دلوقتي | No store is open right now |
| `slides` | الإعلانات | Highlights |
| `slide` | إعلان {{index}} من {{count}} | Highlight {{index}} of {{count}} |
| `previous` / `next` | اللي قبله / اللي بعده | Previous / Next |
| `search` | دوّر على محل أو صنف | Search stores or items |
| `clear` | امسح البحث | Clear search |
| `all` | الكل · {{count}} | All · {{count}} |
| `stores` | محلات · {{count}} | Stores · {{count}} |
| `items` | أصناف · {{count}} | Items · {{count}} |
| `storesTitle` / `itemsTitle` | محلات / أصناف | Stores / Items |
| `noResults` | مفيش نتايج لـ "{{query}}" | No results for “{{query}}” |
| `noResultsBody` | جرّب كلمة أقصر، أو دوّر باسم المحل. | Try a shorter word, or search by store name. |

### المحل والصنف (`store` و`item`)

| key | عربي | English |
|---|---|---|
| `store.offer` | عرض | Offer |
| `store.new` | جديد | New |
| `store.newLong` | جديد على لفه | New on Laffa |
| `store.noReviews` | لسه مفيش تقييمات | No reviews yet |
| `store.reviewCount` (عدد) | {{count}} تقييمات | {{count}} reviews |
| `store.minOrder` | أقل طلب {{price}} | Min. order {{price}} |
| `store.open` | مفتوح | Open |
| `store.closesAt` | مفتوح · بيقفل {{time}} | Open · closes at {{time}} |
| `store.closed` | مقفول | Closed |
| `store.opensAt` | مقفول، يفتح {{time}} | Closed, opens {{time}} |
| `store.opensShort` | يفتح {{time}} | Opens {{time}} |
| `store.paused` | مقفول مؤقتًا | Paused |
| `store.pausedLong` | مقفول مؤقتًا، جرّب بعد شوية | Paused for now, try again soon |
| `store.closedTitle` | المحل مقفول دلوقتي | This store is closed right now |
| `store.closedBody` | تقدر تتفرج على المنيو، والطلب بيفتح {{time}}. | You can browse the menu. Ordering opens {{time}}. |
| `store.info` | المواعيد والعنوان | Hours & address |
| `store.hours` | مواعيد المحل | Opening hours |
| `store.today` | النهارده | Today |
| `store.dayOff` | إجازة | Closed |
| `store.allDay` | 24 ساعة | 24 hours |
| `store.address` / `store.phone` | العنوان / التليفون | Address / Phone |
| `store.call` | اتصل | Call |
| `store.orderOffer` | خصم {{discount}} على طلبك | {{discount}} off your order |
| `store.orderOfferHint` | لما الأصناف توصل {{min}} · لحد {{date}} | When your items reach {{min}} · until {{date}} |
| `store.rxTitle` | الأصناف اللي محتاجة روشتة مش متاحة أونلاين لسه | Prescription items can’t be ordered online yet |
| `store.rxBody` | كلّم الصيدلية من "المواعيد والعنوان". | Call the pharmacy from “Hours & address”. |
| `store.gone` | المحل ده مش موجود | This store isn’t here |
| `store.goneBody` | ممكن يكون وقف شغل مع لفه، أو اللينك غلط. | It may have left Laffa, or the link is wrong. |
| `item.add` | أضف للسلة | Add to cart |
| `item.addPrice` | أضف للسلة · {{price}} | Add to cart · {{price}} |
| `item.addNamed` | أضف {{name}} | Add {{name}} |
| `item.more` / `item.less` | زوّد {{name}} / قلّل {{name}} | More {{name}} / Less {{name}} |
| `item.added` | اتضاف {{name}} للسلة | {{name}} added to your cart |
| `item.undo` | تراجع | Undo |
| `item.soldOut` | خلص | Sold out |
| `item.perKilo` | للكيلو | per kg |
| `item.kilos` | {{amount}} كجم | {{amount}} kg |
| `item.off` | خصم {{percent}}% | {{percent}}% off |
| `item.offAmount` | خصم {{price}} | {{price}} off |
| `item.wasPrice` | قبل الخصم {{price}} | Was {{price}} |
| `item.needsRx` | يحتاج روشتة | Needs prescription |
| `item.chooseOne` | اختار واحد | Choose 1 |
| `item.optional` (عدد) | اختياري · لحد {{count}} | Optional · up to {{count}} |
| `item.limit` (عدد) | وصلت للحد الأقصى · {{count}} | Limit reached · {{count}} |
| `item.missing` | لازم تختار {{group}} | Choose {{group}} |
| `item.quantity` | الكمية بالكيلو | Quantity in kg |
| `item.quantityHint` | العداد بيزوّد ربع كيلو | Each tap adds ¼ kg |

### السلة (`cart`)

| key | عربي | English |
|---|---|---|
| `title` / `yours` | السلة / سلتك | Cart / Your cart |
| `from` | من | From |
| `addMore` | أضف أصناف تانية | Add more items |
| `bar` (عدد) | {{count}} أصناف · اعرض السلة | {{count}} items · View cart |
| `checkout` | كمّل الطلب · {{price}} | Checkout · {{price}} |
| `emptyTitle` | سلتك فاضية | Your cart is empty |
| `emptyBody` | اختار محل وأضف اللي نفسك فيه، وهتلاقيه هنا. | Pick a store and add what you like. It will show up here. |
| `browse` | اتفرج على المحلات | Browse stores |
| `otherTitle` | سلتك فيها أصناف من محل تاني. تفضّيها وتبدأ من المحل ده؟ | Your cart has items from another store. Empty it and start from this one? |
| `otherBody` (عدد) | في سلتك {{count}} أصناف من {{store}}. السلة بتبقى من محل واحد بس. | Your cart has {{count}} items from {{store}}. A cart can only hold one store. |
| `otherYes` / `otherNo` | أيوه، فضّيها / لأ، خليني في سلتي | Yes, empty it / No, keep my cart |
| `summary` | ملخص الطلب | Order summary |
| `items` | الأصناف | Items |
| `itemDiscounts` | خصم على الأصناف | Item discounts |
| `orderDiscount` | خصم على الطلب | Order discount |
| `delivery` | التوصيل | Delivery |
| `deliveryTo` | التوصيل · {{zone}} | Delivery · {{zone}} |
| `total` | الإجمالي | Total |
| `nextOffer` | باقيلك {{missing}} وتاخد خصم {{discount}} | {{missing}} more and you get {{discount}} off |
| `nextOfferHint` | عرض من المحل على الطلبات فوق {{min}} | The store’s offer on orders over {{min}} |
| `gotOffer` | خدت خصم {{discount}} من المحل | You got {{discount}} off from the store |
| `belowMin` | فاضل {{missing}} على أقل طلب | {{missing}} more to reach the minimum |
| `belowMinHint` | أقل طلب من {{store}} هو {{min}}. | The minimum order at {{store}} is {{min}}. |
| `belowMinButton` | فاضل {{missing}} | {{missing}} more to go |
| `overMax` | قسّم طلبك | Split your order |
| `overMaxBody` | أقصى قيمة للطلب في {{town}} {{max}}، وطلبك {{total}}. شيل أصناف، أو اطلب الباقي في طلب تاني. | The maximum order in {{town}} is {{max}}, and yours is {{total}}. Remove some items or order the rest separately. |
| `soldOut` | {{name}} خلص. شيله عشان تكمّل طلبك. | {{name}} sold out. Remove it to continue. |
| `optionsChanged` | اختيارات {{name}} اتغيّرت. شيله وضيفه تاني. | The choices of {{name}} changed. Remove it and add it again. |
| `removeItem` | شيل الصنف | Remove item |
| `note` | ملاحظة للمحل | Note for the store |
| `notePlaceholder` | مثلًا: الحواوشي من غير شطة | e.g. no chilli in the hawawshi |
| `payment` | طريقة الدفع | Payment |
| `cash` / `cashHint` | كاش عند الاستلام / ادفع للمندوب لما يوصلك. | Cash on delivery / Pay the courier when they arrive. |
| `place` | أكّد الطلب · {{price}} | Place order · {{price}} |
| `signIn` | سجّل عشان تطلب | Sign in to order |
| `signInHint` | هتسجّل برقم موبايلك، وترجع للسلة دي زي ما هي. | Sign in with your mobile number and come back to this same cart. |
| `welcomeBack` | أهلًا يا {{name}}! سلتك زي ما هي، كمّل طلبك. | Hi {{name}}! Your cart is just as you left it. |
| `closedTitle` | المحل قفل دلوقتي | The store just closed |
| `closedBody` | {{store}} قفل. سلتك محفوظة زي ما هي، وتقدر تطلب لما يفتح {{time}}. | {{store}} closed. Your cart is saved, and you can order when it opens {{time}}. |
| `closedBodyNoTime` | {{store}} قفل. سلتك محفوظة زي ما هي. | {{store}} closed. Your cart is saved. |
| `ok` | تمام | OK |
| `priceTitle` | السعر اتغيّر | The price changed |
| `priceBody` | سعر صنف في سلتك اتغيّر. الإجمالي بقى {{now}} بدل {{before}}. | The price of an item in your cart changed. The total is now {{now}} instead of {{before}}. |
| `priceYes` / `priceNo` | أكّد بـ {{price}} / ارجع للسلة | Confirm {{price}} / Back to cart |
| `pendingBody` | استنى رد محل منهم، أو الغي طلب، وبعدها كمّل. سلتك محفوظة. | Wait for an answer or cancel one, then go on. Your cart is saved. |
| `openOrders` | افتح طلباتي | Open my orders |
| `offline` | مش متأكدين إن طلبك وصل. دوس تاني، ومش هيتبعت مرتين. | We’re not sure your order got through. Press again, it won’t be sent twice. |

### العنوان (`address`)

| key | عربي | English |
|---|---|---|
| `deliverTo` | التوصيل لـ | Deliver to |
| `mine` | عناويني | My addresses |
| `new` / `edit` | عنوان جديد / عدّل العنوان | New address / Edit address |
| `label` | اسم العنوان | Name this address |
| `home` / `work` / `other` | البيت / الشغل / اسم تاني | Home / Work / Other |
| `zone` | المنطقة | Area |
| `street` | الشارع ورقم البيت | Street and building no. |
| `landmark` | علامة مميزة | Landmark |
| `floor` | الدور والشقة | Floor and flat |
| `phone` | رقم الموبايل | Mobile number |
| `share` | شارك موقعي | Share my location |
| `shareHint` | بيساعد المندوب يوصلك أسرع. | Helps the courier find you faster. |
| `sharing` | بنحدد موقعك | Finding your location |
| `shared` | اتبعت موقعك | Location shared |
| `shareAgain` | حدّثه | Update |
| `shareDenied` | المتصفح مانع الموقع. اسمح بيه من إعداداته، أو كمّل من غيره. | Your browser blocks location. Allow it in its settings, or go on without it. |
| `shareFailed` | مقدرناش نحدد موقعك. جرّب تاني، أو كمّل من غيره. | We couldn’t find your location. Try again, or go on without it. |
| `deleteTitle` | تمسح العنوان ده؟ | Delete this address? |
| `deleteBody` | طلباتك القديمة مش هتتأثر. | Your past orders stay the same. |
| `delete` / `keep` | امسح / لأ، خليه | Delete / No, keep it |
| `deleted` | العنوان اتمسح. | Address deleted. |
| `empty` | لسه مفيش عناوين | No addresses yet |
| `emptyBody` | ضيف عنوانك مرة، وهتلاقيه جاهز في كل طلب. | Add your address once, and it’s ready for every order. |
| `closedZone` | المنطقة دي مش متاحة دلوقتي | This area isn’t available now |

### الطلب (`order`)

| key | عربي | English |
|---|---|---|
| `errors.not_found` | الطلب ده مش موجود. | This order doesn’t exist. |
| `errors.changed` | الطلب ده اتغيّر. شوف حالته الجديدة. | This order has changed. Check its new status. |
| `sentTitle` | طلبك وصل للمحل! | Your order reached the store! |
| `sentBody` | {{store}} هيأكد طلبك دلوقتي، وهتشوف في صفحة الطلب أول ما يبدأ يجهّزه. | {{store}} will confirm it now, and you’ll see on the order page when they start preparing it. |
| `number` | رقم الطلب | Order no. |
| `payLine` | هتدفع {{price}} كاش للمندوب | You’ll pay {{price}} cash to the courier |
| `track` | تابع طلبك | Track your order |
| `title` | طلب | Order |
| `live` | بتتحدث لوحدها | Updates live |
| `eta` | الوقت المتوقع | Estimated time |
| `minutes` (عدد) | {{count}} دقايق | {{count}} min |
| `head.pending` / `head.pendingBody` | مستنيين المحل يقبل طلبك / عادةً المحل بيرد في دقايق. | Waiting for the store to accept / Stores usually reply within minutes. |
| `head.accepted` / `head.acceptedBody` (عدد) | المحل بيجهز طلبك / جاهز خلال {{count}} دقايق تقريبًا | The store is preparing your order / Ready in about {{count}} minutes |
| `head.acceptedLate` | المفروض طلبك جهز، ومستنيين المندوب. | Your order should be ready, and we’re waiting for a courier. |
| `head.driver_assigned` / `head.driver_assignedBody` | المندوب رايح للمحل / هيستلم طلبك ويجيلك على طول. | The courier is heading to the store / They’ll pick up your order and come straight to you. |
| `head.picked_up` / `head.picked_upBody` (عدد) | المندوب جايلك / هيوصلك خلال {{count}} دقايق تقريبًا | The courier is on the way / Arriving in about {{count}} minutes |
| `head.delivered` / `head.deliveredBody` | طلبك اتسلم / بالهنا والشفا! | Your order was delivered / Enjoy! |
| `head.rejected` | المحل اعتذر عن الطلب | The store couldn’t take your order |
| `head.cancelled` | الطلب اتلغى | Order cancelled |
| `head.cancelledByMe` | لغيت الطلب {{time}}. | You cancelled the order at {{time}}. |
| `head.cancelledByLaffa` | لفه لغت الطلب. كلّم خدمة العملاء لو محتاج تعرف السبب. | Laffa cancelled the order. Contact support to find out why. |
| `head.failed` | التوصيل فشل | Delivery failed |
| `head.failedRefused` | المندوب وصل، والطلب اترفض. | The courier arrived, and the order was refused. |
| `head.failedAbsent` | المندوب وصل العنوان وملقاش حد. | The courier reached the address and found nobody. |
| `head.failedNoAnswer` | المندوب وصل وكلّمك ومحدش رد. | The courier arrived and called you with no answer. |
| `reason` | السبب من المحل: | The store’s reason: |
| `step.sent` | اتبعت للمحل | Sent to the store |
| `step.preparing` | المحل بيجهز | The store is preparing it |
| `step.driver` | المندوب في الطريق للمحل | Courier heading to the store |
| `step.pickedUp` | المندوب استلم وجايلك | Picked up, coming to you |
| `step.delivered` | اتسلم | Delivered |
| `step.rejected` / `step.cancelled` / `step.failed` | المحل اعتذر عن الطلب / الطلب اتلغى / التوصيل فشل | The store couldn’t take your order / Order cancelled / Delivery failed |
| `step.readyIn` (عدد) | {{time}} · جاهز خلال {{count}} دقايق | {{time}} · ready in about {{count}} min |
| `courier` / `callCourier` | المندوب / اتصل بالمندوب | Courier / Call the courier |
| `pay` | هتدفع للمندوب {{price}} كاش | You’ll pay the courier {{price}} cash |
| `payHint` | جهّز الفلوس، وياريت تبقى فكة. | Have the money ready, small notes if you can. |
| `paid` | دفعت {{price}} كاش | You paid {{price}} cash |
| `details` | تفاصيل الطلب والعنوان | Order details and address |
| `address` | العنوان | Address |
| `cancel` | الغي الطلب | Cancel order |
| `cancelHint` | تقدر تلغي لحد ما المحل يقبل الطلب. | You can cancel until the store accepts. |
| `cancelTitle` / `cancelBody` | تلغي الطلب؟ / المحل لسه مقبلش، فمش هتدفع حاجة. | Cancel this order? / The store hasn’t accepted yet, so you pay nothing. |
| `cancelYes` / `cancelNo` | أيوه، الغيه / لأ، خليه | Yes, cancel it / No, keep it |
| `again` | اطلب تاني | Order again |
| `otherStore` | اطلب من محل تاني | Order from another store |
| `support` | كلّم خدمة العملاء | Contact support |

### طلباتي (`orders`)

| key | عربي | English |
|---|---|---|
| `title` | طلباتي | My orders |
| `current` / `past` | الحالية / القديمة | Current / Past |
| `state.pending` | مستني المحل | Waiting for the store |
| `state.accepted` | بيتجهز | Preparing |
| `state.driver_assigned` | المندوب رايح للمحل | Courier to the store |
| `state.picked_up` | المندوب جايلك | On the way |
| `state.delivered` | اتسلم | Delivered |
| `state.rejected` | اترفض | Rejected |
| `state.cancelled` | اتلغى | Cancelled |
| `state.failed` | فشل التوصيل | Delivery failed |
| `today` / `yesterday` | النهارده {{time}} / امبارح | Today {{time}} / Yesterday |
| `more` | +{{count}} | +{{count}} |
| `empty` / `emptyBody` | لسه مفيش طلبات / أول طلب ليك هيظهر هنا. | No orders yet / Your first order will show up here. |
| `guest` / `guestBody` | سجّل دخول عشان تشوف طلباتك / هتلاقي هنا كل طلب ووصل لفين. | Sign in to see your orders / Every order and where it is will be here. |

### التقييم والشكوى (`review` و`complaint`)

| key | عربي | English |
|---|---|---|
| `review.title` / `review.body` | قيّم طلبك / رأيك بيساعد المحلات تتحسن. | Rate your order / Your feedback helps stores improve. |
| `review.star` (عدد) | {{count}} نجوم | {{count}} stars |
| `review.comment` | اكتب رأيك في المحل (اختياري) | Tell others about the store (optional) |
| `review.courier` | المندوب: {{name}} | Courier: {{name}} |
| `review.courierHint` | تقييم المندوب بتشوفه لفه بس. | Only Laffa sees the courier’s rating. |
| `review.send` / `review.thanks` | ابعت التقييم / شكرًا على تقييمك. | Send rating / Thanks for your rating. |
| `review.list` | التقييمات | Reviews |
| `review.average` | {{rating}} من 5 | {{rating}} out of 5 |
| `review.reply` | رد المحل | Reply from the store |
| `complaint.ask` | فيه مشكلة في الطلب؟ | Problem with your order? |
| `complaint.kind` | إيه المشكلة؟ | What went wrong? |
| `complaint.missing_item` / `wrong_item` | صنف ناقص / صنف غلط | Missing item / Wrong item |
| `complaint.quality` / `delay` / `other` | الجودة / التأخير / حاجة تانية | Quality / Late / Something else |
| `complaint.description` | احكيلنا اللي حصل | Tell us what happened |
| `complaint.photos` / `complaint.photosHint` | صور / اختياري · لحد 3 | Photos / Optional · up to 3 |
| `complaint.privacy` | الكلام والصور بيوصلوا للفه بس، مش للمحل. | Only Laffa sees this, not the store. |
| `complaint.send` / `complaint.sent` | ابعت / مشكلتك وصلتنا. | Send / We got your report. |
| `complaint.problem` | مشكلة: {{kind}} | Problem: {{kind}} |
| `complaint.open` / `resolved` / `rejected` | بنراجعها / اتحلت / اتقفلت | In review / Resolved / Closed |
| `complaint.waiting` | هنرد عليك هنا في نفس الصفحة. | We’ll answer you here on this page. |
| `complaint.answer` | رد لفه | Laffa’s answer |

### الحساب (`profile`)

| key | عربي | English |
|---|---|---|
| `town` | المركز | Town |
| `share` | شارك كود الدعوة | Share your invite code |
| `shareText` | سجّل في لفه بكود الدعوة بتاعي: {{code}} | Sign up on Laffa with my invite code: {{code}} |
