# المرحلة 6: النصوص الجديدة

الخطة: [2026-12-26-phase-6-driver.md](2026-12-26-phase-6-driver.md). دي النصوص بالحرف، والكود ياخدها من هنا. لو عايز تغيّر جملة، ابعت اسم الـ key والبديل.

الكلمات اللي بين `{{ }}` بتتبدل وقت العرض. والـ keys اللي جنبها "(عدد)" بتتكتب بكل صيغ العدد في الملفين، واللي هنا صيغة 3 لـ 10. والكلمات الموجودة (رجوع، خلصت، أسباب الفشل، "مش متصل"، "كلّم خدمة العملاء") بتتاخد من مكانها.

## المشترك (`packages/shared/src/i18n`)

### أخطاء (`errors`)

| key | عربي | English |
|---|---|---|
| `order_taken` | الأوردر ده اتاخد. شوف اللي بعده. | Somebody took this order. Look at the next one. |
| `driver_off` | إنت مش متاح. ابدأ استقبال الطلبات الأول. | You’re not available. Start receiving orders first. |
| `driver_full` | معاك أقصى عدد أوردرات. سلّم واحد الأول. | You have as many orders as allowed. Deliver one first. |
| `driver_low_balance` | رصيدك أقل من رسم الأوردر. كلّم خدمة العملاء. | Your balance is less than the order fee. Call customer service. |
| `failure_required` | اختار السبب. | Choose the reason. |
| `driver_not_available` | المندوب ده مينفعش ياخد الأوردر. اختار غيره. | This driver can’t take the order. Choose another one. |

## المندوب (`apps/partners/src/i18n`، `driver`)

### القايمة والمتاح

| key | عربي | English |
|---|---|---|
| `nav.orders` | الأوردرات | Orders |
| `nav.account` | حسابي | Account |
| `nav.mine` (عدد) | معاك {{count}} أوردرات | You have {{count}} orders |
| `shift.off` | إنت مش متاح | You’re not available |
| `shift.offHint` | مفيش أوردرات هتظهرلك لحد ما تبدأ. وهنشغّل صوت التنبيه معاها. | You won’t see orders until you start. We’ll turn on the alert sound too. |
| `shift.start` | ابدأ استقبال الطلبات | Start receiving orders |
| `shift.on` | إنت متاح | You’re available |
| `shift.onHint` | هتسمع صوت مع كل أوردر جديد. سيب الصفحة مفتوحة. | You’ll hear a sound with each new order. Keep this page open. |
| `shift.silent` | بس الصوت مقفول، فممكن أوردر يفوتك. | But the sound is off, so you may miss an order. |
| `shift.sound` | شغّل الصوت | Turn on the sound |
| `shift.offlineHint` | أول ما النت يرجع هتسمع الجديد. | You’ll hear new orders once you’re connected. |
| `shift.switch` | متاح للأوردرات | Available for orders |
| `shift.live` | متاح، وبتستقبل الطلبات | Available and receiving orders |

### الأوردرات المتاحة (`offers`)

| key | عربي | English |
|---|---|---|
| `customerZone` | منطقة العميل | Customer’s area |
| `readyIn` (عدد) | هيجهز خلال {{count}} دقايق | Ready in {{count}} min |
| `ready` | المفروض جهز | Should be ready |
| `pay` | هتدفع للمحل | Pay the store |
| `collect` | هتحصّل | Collect |
| `earn` | هتكسب | You earn |
| `accept` | اقبل الأوردر | Accept order |
| `askTitle` | تاخد الأوردر ده؟ | Take this order? |
| `askBody` | هتدفع للمحل {{pay}} من جيبك وإنت بتستلم، وهتحصّل {{collect}} من العميل. | You pay the store {{pay}} from your own money at pickup, and collect {{collect}} from the customer. |
| `askWarning` | بعد ما تقبل، لو مش هتقدر تكمل لازم تكلّم خدمة العملاء. | After you accept, you have to call customer service if you can’t finish. |
| `askConfirm` | أيوه، هاخده | Yes, I’ll take it |
| `accepted` | أوردر {{number}} بقى معاك. | Order {{number}} is yours. |
| `empty` | مفيش أوردرات متاحة | No orders available |
| `emptyHint` | أول ما محل يقبل أوردر في {{center}}، هتسمع الصوت وهيظهر هنا. | When a store in {{center}} accepts an order, you’ll hear the sound and see it here. |
| `full` | معاك أقصى عدد أوردرات | You have as many orders as allowed |
| `fullHint` | أول ما تسلّم واحد، الأوردرات المتاحة هتظهر هنا. | Once you deliver one, available orders show up here. |
| `lowBalance` | رصيدك أقل من رسم الأوردر | Your balance is less than the order fee |
| `lowBalanceHint` | الرسم {{fee}} على كل أوردر. كلّم خدمة العملاء عشان تشحن. | The fee is {{fee}} for each order. Call customer service to add money. |

### أوردراتي (`orders`)

| key | عربي | English |
|---|---|---|
| `tabs.offers` | متاحة | Available |
| `tabs.mine` | معايا | Mine |
| `tabs.done` | خلصت | Finished |
| `route` | {{store}}، لـ {{zone}} | {{store}} to {{zone}} |
| `state.toStore` | روح للمحل | Go to the store |
| `state.toCustomer` | وصّل للعميل | Deliver it |
| `state.toReturn` | رجّع الأصناف | Take the items back |
| `state.delivered` | اتسلم | Delivered |
| `state.failed` | العميل مستلمش | Not received |
| `state.returned` | رجع | Returned |
| `state.cancelled` | اتلغى | Cancelled |
| `stepStore` | 1. المحل | 1. Store |
| `stepCustomer` | 2. العميل | 2. Customer |
| `store` | المحل | Store |
| `customer` | العميل | Customer |
| `callStore` | كلّم المحل، {{name}} | Call the store, {{name}} |
| `callCustomer` | كلّم العميل، {{name}} | Call the customer, {{name}} |
| `map` | افتح الخريطة | Open the map |
| `floor` | الدور {{floor}} | Floor {{floor}} |
| `landmark` | علامة مميزة: {{landmark}} | Landmark: {{landmark}} |
| `readyIn` (عدد) | فاضل {{count}} دقايق | {{count}} min left |
| `items` | الأصناف | Items |
| `payStore` | هتدفع للمحل | Pay the store |
| `payStoreHint` | كاش وإنت بتستلم | Cash at pickup |
| `paidStore` | دفعت للمحل | You paid the store |
| `collect` | هتحصّل من العميل | Collect from the customer |
| `cash` | كاش | Cash |
| `collected` | حصّلت من العميل | You collected |
| `earn` | مكسبك | You earn |
| `earned` | كسبت | You earned |
| `storeRepays` | المحل هيرجّعلك | The store repays you |
| `storeRepaid` | رجعلك | You got back |
| `laffaRepays` | تعويض من لفه | Repaid by Laffa |
| `deliveredAt` | اتسلم | Delivered |
| `customerZone` | منطقة العميل | Customer’s area |
| `pickUp` | استلمت الأوردر | I have the order |
| `pickUpTitle` | دفعت للمحل واستلمت؟ | Did you pay the store and get the order? |
| `pickUpBody` | أكّد بعد ما تدفع {{amount}} وتستلم الأصناف كلها. بعدها الأوردر مش هينفع يروح لمندوب تاني. | Confirm after you pay {{amount}} and get all the items. After that, no other driver can take it. |
| `pickUpConfirm` | أيوه، استلمت | Yes, I have it |
| `deliver` | سلّمت الأوردر | Delivered |
| `deliverTitle` | استلمت {{amount}} من العميل؟ | Did you get {{amount}} from the customer? |
| `deliverBody` | أكّد بعد ما تاخد الفلوس وتسلّم الأصناف. مش هتقدر تلغي التأكيد. | Confirm after you get the money and hand over the items. You can’t undo it. |
| `deliverConfirm` | أيوه، سلّمت | Yes, delivered |
| `notYet` | لسه | Not yet |
| `deliveredToast` | أوردر {{number}} اتسلم. كسبت {{amount}}. | Order {{number}} is delivered. You earned {{amount}}. |
| `fail` | العميل مستلمش | Customer didn’t receive it |
| `failTitle` | العميل مستلمش ليه؟ | Why didn’t the customer receive it? |
| `failBody` | كلّمه الأول. مش هتقدر تلغي التأكيد. | Call them first. You can’t undo this. |
| `failReturns` | هترجّع الأصناف للمحل، وهو يرجّعلك {{amount}}. | You take the items back to the store, and it repays you {{amount}}. |
| `failKept` | أصناف المحل ده مش بترجع. لفه هتعوضك {{amount}} في محفظتك. | This store doesn’t take items back. Laffa repays you {{amount}} into your wallet. |
| `failConfirm` | أكّد إنه مستلمش | Confirm not received |
| `returnTitle` | رجّع الأصناف للمحل وخد منه {{amount}} | Take the items back and get {{amount}} from the store |
| `returnBody` | قبل ما تمشي، خلّي المحل يدوس "الأصناف رجعت" عنده. | Before you leave, have the store press “Items are back”. |
| `notRepaid` | المحل مرجّعش الفلوس؟ | The store didn’t repay you? |
| `cannot` | مش هقدر أكمل | I can’t finish this order |
| `cannotTitle` | مش هتقدر تكمل؟ | Can’t finish it? |
| `cannotBody` | كلّم خدمة العملاء، وهما يدّوا الأوردر لمندوب تاني. ده ينفع قبل ما تستلم من المحل بس. | Call customer service, and they give the order to another driver. That works only before you pick it up. |
| `cancelledTitle` | لفه لغت الأوردر ده | Laffa cancelled this order |
| `cancelledBody` | متروحش للمحل، ومتدفعش حاجة. | Don’t go to the store, and don’t pay anything. |
| `assigned` | لفه سندتلك أوردر {{number}} | Laffa gave you order {{number}} |
| `open` | افتح | Open |
| `cancelledToast` | لفه لغت أوردر {{number}}. متروحش للمحل. | Laffa cancelled order {{number}}. Don’t go to the store. |
| `goneToast` | أوردر {{number}} مبقاش معاك. | Order {{number}} isn’t with you any more. |
| `gone` | الأوردر ده مش معاك. | This order isn’t with you. |
| `emptyMine` | مفيش أوردرات معاك | You have no orders |
| `emptyMineHint` | اقبل أوردر من "متاحة" وهتلاقيه هنا. | Accept one from “Available” and you’ll find it here. |
| `emptyDone` | لسه مفيش أوردرات خلصت | No finished orders yet |
| `pick` | اختار أوردر من القايمة | Choose an order from the list |

### حسابي (`account`)

| key | عربي | English |
|---|---|---|
| `name` | الاسم | Name |
| `center` | المركز | Center |
| `freeUntil` | من غير رسوم لحد | No fees until |
| `feeAfter` | رسم لفه بعدها | Laffa’s fee after that |
| `fee` | رسم لفه | Laffa’s fee |
| `feeValue` | {{fee}} على كل أوردر | {{fee}} for each order |
| `fixed` | لو محتاج تغيّر المركز أو اسمك، كلّم خدمة العملاء. | To change your center or your name, call customer service. |

## الأدمن (`admin.orders`، و`admin.nav.orders` = الأوردرات / Orders)

| key | عربي | English |
|---|---|---|
| `waiting` (عدد) | {{count}} أوردرات محتاجة تدخل | {{count}} orders need you |
| `tabs.help` | محتاجة تدخل | Need you |
| `tabs.active` | شغالة | In progress |
| `tabs.done` | خلصت | Finished |
| `search` | دوّر برقم الأوردر | Search by order number |
| `noResults` | مفيش أوردر بالرقم ده | No order has this number |
| `noAnswer` (عدد) | المحل مردش من {{count}} دقايق | No answer from the store for {{count}} min |
| `noDriver` (عدد) | محدش قبله من {{count}} دقايق | No driver for {{count}} min |
| `noAnswerHint` | كلّم المحل. لو مش هيرد، الغي الأوردر. | Call the store. If it won’t answer, cancel the order. |
| `noDriverHint` | كلّم مندوب واسنده ليه. | Call a driver and assign it. |
| `state.pending` | مستني المحل | Waiting for the store |
| `state.accepted` | مستني مندوب | Waiting for a driver |
| `state.driver_assigned` | مع المندوب | With a driver |
| `state.picked_up` | في الطريق للعميل | On the way |
| `state.delivered` | اتسلم | Delivered |
| `state.rejected` | المحل رفضه | Rejected by the store |
| `state.cancelled` | اتلغى | Cancelled |
| `state.failed` | العميل مستلمش | Not received |
| `store` | المحل | Store |
| `customer` | العميل | Customer |
| `driver` | المندوب | Driver |
| `toStore` | رايح للمحل | On the way to the store |
| `hasIt` | استلم من المحل | Picked it up |
| `failedBefore` (عدد) | مستلمش {{count}} أوردرات قبل كده | Didn’t receive {{count}} orders before |
| `history` | اللي حصل | What happened |
| `event.pending` | العميل طلب | The customer ordered |
| `event.accepted` (عدد) | المحل قبل، تحضير {{count}} دقايق | The store accepted, {{count}} min to prepare |
| `event.released` | لفه رجّعته من {{driver}} للمناديب | Laffa took it back from {{driver}} |
| `event.claimed` | {{driver}} أخد الأوردر | {{driver}} took the order |
| `event.assigned` | لفه سندته لـ {{driver}} | Laffa assigned it to {{driver}} |
| `event.picked_up` | {{driver}} استلم من المحل | {{driver}} picked it up |
| `event.delivered` | اتسلم للعميل | Delivered to the customer |
| `event.rejected` | المحل رفض | The store rejected it |
| `event.cancelledByCustomer` | العميل لغى | The customer cancelled |
| `event.cancelledByLaffa` | لفه لغت | Laffa cancelled |
| `event.failed` | العميل مستلمش | The customer didn’t receive it |
| `byLaffa` | سجّلها الأدمن | Recorded by an admin |
| `reason` | السبب: {{reason}} | Reason: {{reason}} |
| `pays` | المندوب يدفع للمحل | The driver pays the store |
| `collects` | المندوب يحصّل | The driver collects |
| `deliveryFee` | رسوم التوصيل | Delivery fee |
| `assign` | اسنده لمندوب | Assign a driver |
| `assignTitle` | تسنده لمين؟ | Assign to whom? |
| `assignBody` | كلّم المندوب الأول. هيظهرله على طول، وهيدفع للمحل {{amount}} من جيبه. | Call the driver first. They see it at once, and pay the store {{amount}} from their own money. |
| `available` | متاح، معاه {{open}} من {{max}} | Available, has {{open}} of {{max}} |
| `unavailable` | مش متاح، معاه {{open}} من {{max}} | Not available, has {{open}} of {{max}} |
| `call` | كلّمه | Call |
| `callFor` | كلّم {{name}} | Call {{name}} |
| `assignConfirm` | اسند الأوردر | Assign order |
| `assigned` | الأوردر بقى مع {{driver}}. | {{driver}} has the order now. |
| `noDrivers` | مفيش مناديب شغالين في المركز ده. | This center has no active drivers. |
| `release` | رجّعه للمناديب | Give it back to the drivers |
| `releaseTitle` | تاخد الأوردر من {{driver}}؟ | Take the order from {{driver}}? |
| `releaseBody` | هيختفي من عنده، وهيظهر لكل المناديب المتاحين. | It disappears for them and shows up for every available driver. |
| `released` | الأوردر رجع للمناديب. | The order is back with the drivers. |
| `move` | انقله لمندوب تاني | Move it to another driver |
| `cancel` | الغي الأوردر | Cancel order |
| `cancelTitle` | تلغي الأوردر ليه؟ | Why cancel this order? |
| `cancelBody` | المحل هيشوف السبب. والعميل هيتقاله إن لفه لغت الطلب. | The store sees the reason. The customer is told that Laffa cancelled it. |
| `reasons.noDriver` | مفيش مندوب متاح | No driver is available |
| `reasons.noAnswer` | المحل مبيردش | The store doesn’t answer |
| `reasons.customer` | العميل طلب الإلغاء | The customer asked to cancel |
| `cancelled` | الأوردر اتلغى. | Order cancelled. |
| `pickedUpNotice` | المندوب دفع للمحل، فالأوردر مش هينفع يتلغي. لو المندوب مش قادر يقفله من عنده، كلّم الطرفين واقفله إنت. | The driver paid the store, so it can’t be cancelled. If the driver can’t close it, call both sides and close it yourself. |
| `deliver` | اتسلم للعميل | Delivered to the customer |
| `deliverTitle` | الأوردر اتسلم فعلًا؟ | Was the order really delivered? |
| `deliverBody` | أكّد بعد ما تكلّم العميل والمندوب. مش هتقدر تلغي التأكيد. | Confirm after you call the customer and the driver. You can’t undo it. |
| `deliverConfirm` | أيوه، اتسلم | Yes, delivered |
| `fail` | العميل مستلمش | Customer didn’t receive it |
| `closed` | الأوردر اتقفل. | Order closed. |
| `emptyHelp` | مفيش حاجة محتاجاك | Nothing needs you |
| `emptyHelpHint` | لو محل مردش أو محدش قبل أوردر، هتلاقيه هنا. | If a store doesn’t answer or no driver accepts, you’ll find it here. |
| `emptyActive` | مفيش أوردرات شغالة | No orders in progress |
| `emptyDone` | لسه مفيش أوردرات خلصت | No finished orders yet |
| `pick` | اختار أوردر من القايمة | Choose an order from the list |
