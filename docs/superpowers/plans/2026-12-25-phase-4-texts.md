# المرحلة 4: النصوص الجديدة

الخطة: [2026-12-25-phase-4-merchant.md](2026-12-25-phase-4-merchant.md). دي النصوص بالحرف، والكود ياخدها من هنا. لو عايز تغيّر جملة، ابعت اسم الـ key والبديل.

الكلمات اللي بين `{{ }}` بتتبدل وقت العرض. والـ keys اللي جنبها "(عدد)" بتتكتب بكل صيغ العدد في الملفين (`_one` و`_two` و`_few` و`_many` و`_other` و`_zero`)، واللي هنا صيغة 3 لـ 10. الكلمات الموجودة قبل كده (احفظ، رجوع، اختياري، ضيف…) بتتاخد من `common`.

## المشترك (`packages/shared/src/i18n`)

### أخطاء (`errors`)

| key | عربي | English |
|---|---|---|
| `order_not_found` | الأوردر ده مش موجود. | This order doesn’t exist. |
| `order_changed` | الأوردر ده اتغيّر. شوف حالته الجديدة. | This order has changed. Check its new status. |
| `prep_time_invalid` | اكتب وقت من 5 لـ 180 دقيقة. | Enter a time from 5 to 180 minutes. |
| `item_name_invalid` | اكتب اسم الصنف، لحد 100 حرف. | Enter the item name, up to 100 letters. |
| `item_changed` | الصنف ده اتغيّر من مكان تاني. افتحه تاني. | This item was changed somewhere else. Open it again. |
| `label_invalid` | اكتب الاسم، لحد 60 حرف. | Enter a name, up to 60 letters. |
| `text_too_long` | النص طويل. | This text is too long. |
| `options_missing` | ضيف اختيار واحد على الأقل. | Add at least one choice. |
| `options_limit_invalid` | العدد لازم يبقى من 1 لعدد الاختيارات. | The limit must be from 1 to the number of choices. |
| `too_many_options` | أقصى حد 10 مجموعات، و30 اختيار في المجموعة. | The limit is 10 groups, with 30 choices each. |
| `category_not_empty` | الفئة دي فيها أصناف. انقلهم الأول أو اخفي الفئة. | This category has items. Move them first, or hide the category. |
| `prescription_not_allowed` | القسم ده مفيهوش أصناف بروشتة. | This section has no prescription items. |
| `hours_invalid` | اكتب ميعاد الفتح والقفل. | Enter the opening and closing times. |
| `discount_invalid` | اكتب نسبة من 1 لـ 99. | Enter a percentage from 1 to 99. |
| `discount_too_big` | الخصم لازم يبقى أقل من السعر. | The discount must be less than the price. |
| `offer_not_found` | العرض ده مش موجود. | This offer doesn’t exist. |
| `offer_stopped` | لفه وقفت العرض ده، ومينفعش يتعدّل. | Laffa stopped this offer, so it can’t be changed. |

### الأيام (`days`، و`daysShort` بنفس العربي)

| key | عربي | English | `daysShort` English |
|---|---|---|---|
| `6` | السبت | Saturday | Sat |
| `0` | الحد | Sunday | Sun |
| `1` | الاتنين | Monday | Mon |
| `2` | التلات | Tuesday | Tue |
| `3` | الأربع | Wednesday | Wed |
| `4` | الخميس | Thursday | Thu |
| `5` | الجمعة | Friday | Fri |

## موقع الشركاء (`apps/partners/src/i18n`)

### مشترك في اللوحات (`dashboard`)

| key | عربي | English |
|---|---|---|
| `unsavedTitle` | تسيب من غير ما تحفظ؟ | Leave without saving? |
| `unsavedBody` | اللي غيّرته هنا هيضيع. | What you changed here will be lost. |
| `leave` | سيب من غير حفظ | Leave without saving |
| `stay` | كمّل تعديل | Keep editing |

### القايمة (`merchant.nav`)

| key | عربي | English |
|---|---|---|
| `orders` | الأوردرات | Orders |
| `items` | الأصناف | Items |
| `offers` | العروض | Offers |
| `store` | المحل | Store |
| `new` (عدد) | {{count}} أوردرات جديدة | {{count}} new orders |

### الاستقبال (`merchant.reception`)

| key | عربي | English |
|---|---|---|
| `start` | ابدأ استقبال الطلبات | Start receiving orders |
| `startHint` | دوس عشان نشغّل صوت التنبيه. المتصفح مبيشغّلوش لوحده. | Press to turn on the alert sound. The browser doesn’t play it by itself. |
| `ready` | جاهز تستقبل؟ | Ready to receive? |
| `waiting` (عدد) | عندك {{count}} أوردرات مستنيين | {{count}} orders are waiting |
| `live` | بتستقبل الطلبات | Receiving orders |
| `keepOpen` | سيب الصفحة مفتوحة عشان تسمع الطلبات | Keep this page open to hear new orders |
| `newOrder` | أوردر جديد | New order |
| `open` | افتح | Open |
| `offlineTitle` | مش متصل. | Not connected. |
| `offline` | ممكن أوردر يفوتك. بنحاول نوصل تاني. | You may miss an order. We’re trying to reconnect. |

### الأوردرات (`merchant.orders`)

| key | عربي | English |
|---|---|---|
| `tabs.new` | جديدة | New |
| `tabs.active` | شغالة | In progress |
| `tabs.done` | خلصت | Finished |
| `order` | أوردر | Order |
| `items` (عدد) | {{count}} أصناف | {{count}} items |
| `kilos` | {{amount}} كجم | {{amount}} kg |
| `note` | الملاحظة: | Note: |
| `customer` | العميل | Customer |
| `zone` | المنطقة | Area |
| `itemsPrice` | تمن الأصناف | Items |
| `itemsDiscount` | عروض الأصناف | Item offers |
| `orderDiscount` | عرض الأوردر | Order offer |
| `driverPays` | المندوب هيدفعلك | The driver pays you |
| `driverPaid` | المندوب دفعلك | The driver paid you |
| `cashAtPickup` | كاش وهو بيستلم | Cash at pickup |
| `accepted` | قبلته | Accepted |
| `acceptedValue` | {{time}}، تحضير {{count}} دقيقة | {{time}}, {{count}} min to prepare |
| `driver` | المندوب | Driver |
| `driverComing` | جاي يستلم | On the way to you |
| `driverHasIt` | استلم الأوردر | Has the order |
| `callDriver` | كلّم المندوب {{name}} | Call the driver, {{name}} |
| `state.waiting` | مستني ردك | Waiting for you |
| `state.new` | جديد | New |
| `state.preparing` (عدد) | بيتجهز، فاضل {{count}} دقايق | Preparing, {{count}} min left |
| `state.late` | المفروض جهز | Should be ready |
| `state.driverComing` | المندوب جاي | Driver on the way |
| `state.pickedUp` | مع المندوب | With the driver |
| `state.toReturn` | مستني يرجع | Waiting to come back |
| `state.delivered` | اتسلم | Delivered |
| `state.rejected` | رفضته | You rejected it |
| `state.cancelled` | اتلغى | Cancelled |
| `state.failed` | العميل مستلمش | Not received |
| `state.returned` | رجع | Returned |
| `accept` | اقبل | Accept |
| `reject` | ارفض | Reject |
| `prepTitle` | هيجهز بعد قد إيه؟ | How long to prepare it? |
| `prepHint` | المندوب بيشوف الوقت ده قبل ما يقبل. | Drivers see this time before they accept. |
| `minutes` (عدد) | {{count}} دقايق | {{count}} minutes |
| `hour` | ساعة | 1 hour |
| `otherTime` | وقت تاني | Another time |
| `otherTimeLabel` | الوقت بالدقايق | Time in minutes |
| `minutesUnit` | دقيقة | min |
| `acceptConfirm` | اقبل الأوردر | Accept order |
| `acceptedToast` | قبلت أوردر {{number}}. | You accepted order {{number}}. |
| `rejectTitle` | ترفض الأوردر ليه؟ | Why reject this order? |
| `rejectHint` | العميل هيشوف السبب. | The customer will see the reason. |
| `reasons.soldOut` | الأصناف خلصت | The items are sold out |
| `reasons.busy` | المحل زحمة دلوقتي | The store is busy right now |
| `reasons.closing` | المحل بيقفل | The store is closing |
| `reasons.other` | سبب تاني | Another reason |
| `reasonLabel` | اكتب السبب | Write the reason |
| `rejectConfirm` | ارفض الأوردر | Reject order |
| `rejectedToast` | رفضت أوردر {{number}}. | You rejected order {{number}}. |
| `returnNotice` | العميل مستلمش الأوردر. المندوب هيرجّعلك الأصناف، وإنت ترجّعله {{amount}}. | The customer didn’t receive the order. The driver brings the items back, and you repay {{amount}}. |
| `failure.label` | السبب | Reason |
| `failure.refused` | العميل رفض يستلم | The customer refused it |
| `failure.absent` | العميل مش موجود | The customer wasn’t there |
| `failure.no_answer` | العميل مبيردش | The customer didn’t answer |
| `returned` | الأصناف رجعت | Items are back |
| `returnTitle` | استلمت الأصناف ودفعت للمندوب؟ | Did you get the items and repay the driver? |
| `returnBody` | أكّد بعد ما ترجّعله {{amount}}. مش هتقدر تلغي التأكيد. | Confirm after you repay {{amount}}. You can’t undo it. |
| `returnConfirm` | أيوه، رجعت | Yes, they’re back |
| `notYet` | لسه | Not yet |
| `emptyNew` | مفيش أوردرات جديدة | No new orders |
| `emptyNewHint` | أول ما أوردر يوصل هتسمع الصوت وهيظهر هنا. | When an order arrives you’ll hear the sound and see it here. |
| `emptyActive` | مفيش أوردرات شغالة | No orders in progress |
| `emptyDone` | لسه مفيش أوردرات خلصت | No finished orders yet |
| `pick` | اختار أوردر من القايمة | Choose an order from the list |

### الأصناف (`merchant.items`)

| key | عربي | English |
|---|---|---|
| `add` | ضيف صنف | Add item |
| `new` | صنف جديد | New item |
| `search` | دوّر على صنف | Search items |
| `noResults` | مفيش صنف بالاسم ده | No item has this name |
| `all` | الكل | All |
| `soldOut` | خلص | Sold out |
| `available` | متاح | Available |
| `availableFor` | {{name}} متاح | {{name}} is available |
| `perKg` | للكيلو | per kg |
| `order` | الترتيب في الفئة | Order in the category |
| `photo` | صورة الصنف | Item photo |
| `name` | الاسم | Name |
| `nameEn` | الاسم بالإنجليزي | Name in English |
| `description` | الوصف | Description |
| `category` | الفئة | Category |
| `categoryPick` | اختار الفئة | Choose a category |
| `soldBy` | بيتباع | Sold by |
| `piece` | بالقطعة | Piece |
| `kg` | بالكيلو | Kilo |
| `price` | السعر | Price |
| `priceUnitKg` | ج.م للكيلو | EGP per kg |
| `prescription` | يحتاج روشتة | Needs a prescription |
| `prescriptionHint` | العميل لازم يرفع صورة الروشتة قبل ما يطلب | The customer must upload the prescription before ordering |
| `options` | الاختيارات | Choices |
| `addGroup` | ضيف مجموعة | Add a group |
| `group` | مجموعة اختيارات | Group of choices |
| `mustChoose` | العميل لازم يختار؟ | Must the customer choose? |
| `requiredOne` | إجباري، واحد بس | Yes, exactly one |
| `optionalMany` | اختياري | Optional |
| `upTo` | يختار لحد | Choose up to |
| `choicesUnit` | اختيارات | choices |
| `groupUpTo` | {{name}}، لحد {{count}} | {{name}}, up to {{count}} |
| `addOption` | ضيف اختيار | Add a choice |
| `optionName` | اسم الاختيار | Choice name |
| `optionPrice` | السعر الزيادة | Extra price |
| `optionKgHint` | سعر الاختيار بيتضرب في الكمية: 10 ج.م على 2 كيلو = 20 ج.م زيادة. | The price is multiplied by the amount: EGP 10 on 2 kg adds EGP 20. |
| `done` | تمام | Done |
| `deleteGroup` | امسح المجموعة | Delete group |
| `delete` | امسح الصنف | Delete item |
| `deleteTitle` | تمسح {{name}}؟ | Delete {{name}}? |
| `deleteBody` | هيختفي من محلك على طول. الأوردرات القديمة مش هتتأثر. | It leaves your store at once. Old orders don’t change. |
| `deleteWithOffers` | هيختفي من محلك على طول، ومعاه العروض اللي عليه. الأوردرات القديمة مش هتتأثر. | It leaves your store at once, with the offers on it. Old orders don’t change. |
| `deleted` | الصنف اتمسح. | Item deleted. |
| `pick` | اختار صنف من القايمة | Choose an item from the list |
| `empty` | لسه مفيش أصناف | No items yet |
| `emptyHint` | ضيف أول صنف في محلك. | Add the first item of your store. |

### الفئات (`merchant.categories`)

| key | عربي | English |
|---|---|---|
| `title` | الفئات | Categories |
| `add` | ضيف فئة | Add category |
| `new` | فئة جديدة | New category |
| `edit` | عدّل الفئة | Edit category |
| `hiddenNote` | مخفية | Hidden |
| `noItems` | من غير أصناف | No items |
| `visible` | {{name}} ظاهرة | {{name}} is visible |
| `hint` | العميل بيشوف محلك بالترتيب ده. الفئة المخفية، أو اللي مفيهاش صنف متاح، مش هتظهرله. | Customers see your store in this order. They don’t see a hidden category, or one with nothing available. |
| `delete` | امسح الفئة | Delete category |
| `deleted` | الفئة اتمسحت. | Category deleted. |
| `first` | ابدأ بأول فئة | Start with a category |
| `firstHint` | كل صنف بيبقى تحت فئة، زي "مشويات" أو "ألبان". اعمل فئة وبعدها ضيف أصنافها. | Every item belongs to a category, such as “Grills” or “Dairy”. Make one, then add its items. |

### العروض (`merchant.offers`)

| key | عربي | English |
|---|---|---|
| `add` | ضيف عرض | Add offer |
| `new` | عرض جديد | New offer |
| `on` | الخصم على | Discount on |
| `targets.product` | صنف | Item |
| `targets.category` | فئة | Category |
| `targets.store` | المحل كله | Whole store |
| `targets.order` | الأوردر | Order |
| `product` | الصنف | Item |
| `productPick` | اختار الصنف | Choose an item |
| `kind` | نوع الخصم | Type of discount |
| `amount` | مبلغ | Amount |
| `percent` | نسبة | Percentage |
| `amountLabel` | مبلغ الخصم | Discount amount |
| `percentLabel` | نسبة الخصم | Discount percentage |
| `minOrder` | لما الأصناف توصل | When the items reach |
| `from` | من | From |
| `to` | لحد آخر يوم | Until the end of |
| `sometimes` | في أيام وساعات معينة | Only on some days and hours |
| `sometimesHint` | زي من 3 لـ 6 العصر | Such as 3 to 6 PM |
| `days` | الأيام | Days |
| `fromTime` | من الساعة | Starting at |
| `toTime` | لحد الساعة | Ending at |
| `active` | العرض شغال | The offer is on |
| `preview` | العميل هيشوف كده | What customers will see |
| `previewCart` | العميل هيشوف في السلة | What customers will see in the cart |
| `previewCartLine` | باقيلك {{left}} وتاخد خصم {{discount}} | Add {{left}} more to get {{discount}} off |
| `off` | خصم {{value}} | {{value}} off |
| `youPay` | إنت اللي بتتحمل الخصم: المندوب هيدفعلك {{amount}}، والعمولة بتتحسب عليها. | You pay for the discount: the driver pays you {{amount}}, and the commission counts from it. |
| `name.target` | {{value}} على {{target}} | {{value}} off {{target}} |
| `name.order` | {{value}} خصم فوق {{min}} | {{value}} off orders over {{min}} |
| `state.running` | شغال | On |
| `state.scheduled` | يبدأ {{date}} | Starts {{date}} |
| `state.ended` | خلص | Ended |
| `state.off` | واقف | Off |
| `state.stopped` | وقفته لفه | Stopped by Laffa |
| `until` | لحد {{date}} | Until {{date}} |
| `endedOn` | خلص {{date}} | Ended {{date}} |
| `stoppedTitle` | لفه وقفت العرض ده. | Laffa stopped this offer. |
| `stoppedBody` | مش هتقدر تشغّله أو تعدّله. كلّم خدمة العملاء لو محتاج تعرف السبب. | You can’t turn it on or change it. Call customer service to know why. |
| `delete` | امسح العرض | Delete offer |
| `deleteTitle` | تمسح العرض ده؟ | Delete this offer? |
| `deleteBody` | السعر هيرجع زي ما كان على طول. | The price goes back at once. |
| `deleted` | العرض اتمسح. | Offer deleted. |
| `empty` | لسه مفيش عروض | No offers yet |
| `emptyHint` | اعمل خصم على صنف أو فئة أو المحل كله، والعميل هيشوف السعر القديم والجديد. | Discount an item, a category or the whole store. Customers see the old and the new price. |
| `pick` | اختار عرض من القايمة | Choose an offer from the list |

### المحل (`merchant.store`)

| key | عربي | English |
|---|---|---|
| `details` | بيانات المحل | Store details |
| `hours` | مواعيد الشغل | Opening hours |
| `account` | حسابي | My account |
| `open` | مفتوح دلوقتي | Open now |
| `closed` | مقفول دلوقتي | Closed now |
| `closesAt` | بيقفل {{time}} | Closes at {{time}} |
| `always` | فاتح 24 ساعة | Open 24 hours |
| `opensAt` | يفتح {{day}} {{time}} | Opens {{day}} at {{time}} |
| `noHours` | لسه من غير مواعيد | No hours yet |
| `paused` | إنت قفلته. مش هيفتح لوحده، افتحه من هنا. | You closed it. It won’t open by itself, open it from here. |
| `accepting` | المحل بيستقبل في مواعيده | The store opens at its hours |
| `cover` | الغلاف | Cover |
| `changeCover` | غيّر الغلاف | Change cover |
| `logo` | اللوجو | Logo |
| `changeLogo` | غيّر اللوجو | Change logo |
| `description` | الوصف | Description |
| `descriptionEn` | الوصف بالإنجليزي | Description in English |
| `minOrder` | أقل طلب | Minimum order |
| `minOrderHint` | العميل مش هيقدر يطلب بأقل منه. سيبه فاضي لو مفيش. | Customers can’t order for less. Leave it empty for no minimum. |
| `fixed` | لو محتاج تغيّر القسم أو المركز، كلّم خدمة العملاء. | To change the section or the center, call customer service. |
| `dayOpen` | {{day}} مفتوح | Open on {{day}} |
| `dayOff` | إجازة | Closed |
| `opens` | {{day}}، يفتح | {{day}}, opens |
| `closes` | {{day}}، يقفل | {{day}}, closes |
| `nextDay` | {{day}} بيقفل {{time}}، يعني تاني يوم. | {{day}} closes at {{time}}, the next day. |
| `allDay` | {{day}} فاتح 24 ساعة. | {{day}} is open 24 hours. |
| `copy` | انسخ {{day}} لكل الأيام | Copy {{day}} to every day |
| `phoneHint` | الرقم اللي بتدخل بيه، ومبيتغيرش. | The number you sign in with. It can’t be changed. |
| `setup.title` | جهّز محلك | Set up your store |
| `setup.hint` | محلك مقفول عند العملاء لحد ما تحط مواعيدك. | Customers see your store as closed until you add its hours. |
| `setup.details` | بيانات المحل | Store details |
| `setup.hours` | مواعيد الشغل | Opening hours |
| `setup.category` | أول فئة | First category |
| `setup.item` | أول صنف | First item |

### الأدمن (`admin.offers`، و`admin.nav.offers` = العروض / Offers)

| key | عربي | English |
|---|---|---|
| `tabs.running` | شغالة | On |
| `tabs.scheduled` | جاية | Coming |
| `tabs.stopped` | وقفتها لفه | Stopped |
| `tabs.ended` | خلصت | Ended |
| `store` | المحل | Store |
| `discount` | الخصم | Discount |
| `when` | الأيام والساعات | Days and hours |
| `stop` | وقّف العرض | Stop offer |
| `stopTitle` | توقف العرض ده؟ | Stop this offer? |
| `stopBody` | هيختفي من عند العملاء على طول، والتاجر مش هيقدر يشغّله. تقدر ترجّعه في أي وقت. | Customers stop seeing it at once, and the merchant can’t turn it on. You can bring it back any time. |
| `stopped` | العرض وقف. | Offer stopped. |
| `restore` | رجّع العرض | Bring offer back |
| `restored` | العرض رجع. | Offer is back. |
| `empty` | مفيش عروض هنا | No offers here |
| `pick` | اختار عرض من القايمة | Choose an offer from the list |

ومعاهم في `admin.sections`:

| key | عربي | English |
|---|---|---|
| `prescription` | فيه أصناف محتاجة روشتة | Has items that need a prescription |
| `prescriptionHint` | التاجر في القسم ده يقدر يعلّم الصنف "يحتاج روشتة". | Merchants of this section can mark an item as needing a prescription. |
