# المرحلة 7: النصوص الجديدة

الخطة: [2026-12-26-phase-7-wallets.md](2026-12-26-phase-7-wallets.md). دي النصوص بالحرف، والكود ياخدها من هنا. لو عايز تغيّر جملة، ابعت اسم الـ key والبديل.

الكلمات اللي بين `{{ }}` بتتبدل وقت العرض. والـ keys اللي جنبها "(عدد)" بتتكتب بكل صيغ العدد في الملفين، واللي هنا صيغة 3 لـ 10. والكلمات الموجودة (رجوع، احفظ، هات كمان، كلّم خدمة العملاء، جرّب تاني) بتتاخد من مكانها.

## المشترك (`packages/shared/src/i18n`)

### أخطاء (`errors`)

| key | PR | عربي | English |
|---|---|---|---|
| `amount_invalid` | 1 | اكتب مبلغ من 1 لـ 50,000 جنيه. | Enter an amount from EGP 1 to 50,000. |
| `receipt_missing` | 1 | ارفع صورة التحويل. | Add a photo of the transfer. |
| `too_many_topups` | 1 | عندك 3 شحنات بتتراجع. استنى الرد عليهم. | You have 3 transfers in review. Wait for an answer first. |
| `topup_not_found` | 1 | الشحنة دي مش موجودة. | This transfer doesn’t exist. |
| `topup_changed` | 1 | الشحنة دي اترد عليها قبل كده. | This transfer was already answered. |
| `wallet_not_found` | 1 | المحفظة دي مش موجودة. | This wallet doesn’t exist. |
| `balance_too_low` | 1 | المبلغ أكبر من الرصيد. | The amount is more than the balance. |
| `entry_exists` | 1 | الحركة دي اتسجلت قبل كده بقيم تانية. اقفل الشاشة وراجع المحفظة. | This entry was already recorded with other values. Close this and check the wallet. |
| `coupon_code_invalid` | 3 | اكتب كود من 3 لـ 20 حرف إنجليزي أو رقم. | Enter a code of 3 to 20 English letters or numbers. |
| `coupon_code_taken` | 3 | الكود ده موجود قبل كده. | This code already exists. |
| `coupon_used` | 3 | الكوبون اتستخدم، فالكود مبيتغيرش. | The coupon has been used, so its code can’t change. |
| `answer_invalid` | 5 | اكتب الرد، من 3 لـ 1000 حرف. | Write an answer of 3 to 1,000 characters. |
| `complaint_not_found` | 5 | الشكوى دي مش موجودة. | This complaint doesn’t exist. |
| `complaint_changed` | 5 | الشكوى دي اترد عليها قبل كده. | This complaint was already answered. |
| `refund_too_big` | 5 | المبلغ أكبر من اللي العميل دفعه. | The amount is more than the customer paid. |

`driver_low_balance` بيتغيّر: "رصيدك أقل من رسم الأوردرات اللي معاك. اشحن محفظتك." / "Your balance doesn’t cover the fees of your orders. Add money to your wallet."

### المحفظة (`wallet`، للموقعين)

| key | عربي | English |
|---|---|---|
| `balance` | رصيدك | Your balance |
| `owed` | عليك للفه | You owe Laffa |
| `entries` | الحركات | Activity |
| `empty` | مفيش حركات لسه | No activity yet |
| `method.instapay` | InstaPay | InstaPay |
| `method.vodafone_cash` | فودافون كاش | Vodafone Cash |
| `method.cash` | كاش | Cash |
| `type.topup` | شحن | Money added |
| `type.order_fee` | رسم أوردر {{number}} | Fee for order {{number}} |
| `type.discount_compensation` | تعويض خصم أوردر {{number}} | Discount on order {{number}} |
| `type.failed_order_compensation` | تعويض أوردر {{number}} | Order {{number}} repaid |
| `type.commission` | عمولة {{month}} | {{month}} commission |
| `type.payout` | لفه حوّلتلك رصيدك | Laffa sent you your balance |
| `type.store_refund` | مرتجع أوردر {{number}} | Refund for order {{number}} |
| `type.adjustment` | تعديل من لفه | Adjustment by Laffa |
| `type.refund` | لفه رجّعتلك من طلب {{number}} | Refund for order {{number}} |
| `type.gift` | هدية من لفه | Gift from Laffa |
| `type.order_reward` | مكافأة طلبات | Order reward |
| `type.referral_reward` | مكافأة دعوة | Invite reward |
| `type.order_payment` | استخدمته في طلب {{number}} | Used on order {{number}} |
| `type.order_payment_return` | رجع من طلب {{number}} | Returned from order {{number}} |
| `note.discount` | العميل دفع أقل، والفرق من لفه | The customer paid less. Laffa covers it |
| `note.failed` | العميل مستلمش | Not received |
| `note.commission` | {{rate}} من مبيعات {{sales}} | {{rate}} of {{sales}} in sales |

## PR 1: الشركاء (`apps/partners/src/i18n`، `wallet`)

| key | عربي | English |
|---|---|---|
| `title` | المحفظة | Wallet |
| `covers` (عدد) | يكفي رسم {{count}} أوردرات، {{fee}} على كل أوردر. | Covers the fee of {{count}} orders, {{fee}} each. |
| `coversNone` | مش مكفّي رسم أوردر، {{fee}}. | Doesn’t cover the fee of an order, {{fee}}. |
| `free` | من غير رسوم لحد {{date}}. بعدها {{fee}} على كل أوردر. | No fees until {{date}}. Then {{fee}} for each order. |
| `storeOwes` | محلك شغال عادي. اشحن عشان تسدد. | Your store stays open. Add money to pay it off. |
| `emptyHint` | كل حاجة تدخل محفظتك أو تخرج منها هتظهر هنا. | Everything that goes in or out shows up here. |
| `payout` | عايز تسحب رصيدك؟ كلّمنا | Want your balance in cash? Contact us |
| `topup` | اشحن المحفظة | Add money |
| `step1` | 1. حوّل الفلوس | 1. Send the money |
| `sendTo` | حوّل على | Send to |
| `copy` | انسخ | Copy |
| `copied` | اتنسخ. | Copied. |
| `step2` | 2. ابعت التفاصيل | 2. Tell us about it |
| `amount` | حوّلت كام؟ | How much did you send? |
| `receipt` | صورة التحويل | Photo of the transfer |
| `receiptHint` | سكرين شوت فيه المبلغ والتاريخ | A screenshot with the amount and date |
| `after` | الرصيد بينزل بعد ما نراجع التحويل. | The money shows up after we check the transfer. |
| `send` | ابعت للمراجعة | Send for review |
| `sent` | وصلتنا. هنراجعها وننزّل الرصيد. | Got it. We’ll check it and add the money. |
| `noAccounts` | الشحن من هنا مش متاح دلوقتي. كلّم خدمة العملاء. | You can’t add money here right now. Call customer service. |
| `pending` | شحنة {{amount}} | Transfer of {{amount}} |
| `reviewing` | بتتراجع | In review |
| `rejected` | شحنة {{amount}} اترفضت | Transfer of {{amount}} was rejected |

`driver.nav.wallet` و`merchant.store.wallet`: المحفظة / Wallet. و`merchant.store.owes`: عليك {{amount}} / You owe {{amount}}.
`driver.offers.lowBalance` بيتغيّر: "رصيدك مش مكفّي" / "Your balance is too low". و`lowBalanceHint`: "الرسم {{fee}} على كل أوردر، ولازم رصيدك يكفي كل اللي معاك. اشحن عشان الأوردرات تظهرلك." / "The fee is {{fee}} for each order, and your balance has to cover all the ones you have. Add money to see orders."

### الأدمن (`admin.money`، و`admin.nav.money` = الفلوس / Money)

| key | عربي | English |
|---|---|---|
| `waiting` (عدد) | {{count}} شحنات مستنية مراجعة | {{count}} transfers to review |
| `tabs.topups` | الشحن | Transfers |
| `tabs.wallets` | المحافظ | Wallets |
| `written` | المبلغ اللي كتبه | Amount they entered |
| `method` | الطريقة | Method |
| `sentAt` | اتبعت | Sent |
| `balanceNow` | رصيده دلوقتي | Balance now |
| `openReceipt` | كبّر صورة التحويل | Enlarge the photo of the transfer |
| `last` | آخر شحنات ليه | Their last transfers |
| `lastHint` | قارنها بالصورة، عشان نفس التحويل ميتحسبش مرتين. | Compare them with the photo, so one transfer isn’t counted twice. |
| `lastNone` | أول شحنة ليه. | Their first transfer. |
| `approve` | وافق على {{amount}} | Approve {{amount}} |
| `approveTitle` | الفلوس وصلت فعلًا؟ | Did the money arrive? |
| `approveBody` | {{amount}} هينزلوا في محفظة {{name}}. | {{amount}} goes into the wallet of {{name}}. |
| `approveConfirm` | أيوه، وصلت | Yes, it arrived |
| `approved` | {{amount}} نزلوا في محفظة {{name}}. | {{amount}} added to the wallet of {{name}}. |
| `reject` | ارفض | Reject |
| `rejectTitle` | ترفض الشحنة ليه؟ | Why reject this transfer? |
| `reasons.amount` | المبلغ مش زي الصورة | The amount doesn’t match the photo |
| `reasons.missing` | التحويل موصلش | The transfer didn’t arrive |
| `reasons.repeated` | الصورة دي اتبعتت قبل كده | This photo was sent before |
| `rejectConfirm` | ارفض الشحنة | Reject transfer |
| `rejected` | الشحنة اترفضت. | Transfer rejected. |
| `emptyTopups` | مفيش شحنات مستنية | No transfers to review |
| `search` | دوّر بالاسم أو الموبايل | Search by name or phone |
| `filter.owing` | عليهم فلوس | Owe Laffa |
| `filter.credit` | ليهم فلوس | Laffa owes |
| `filter.all` | الكل | All |
| `role.customer` | عميل | Customer |
| `owes` | عليه للفه | Owes Laffa |
| `has` | ليه عند لفه | Has with Laffa |
| `lastTopup` | آخر شحن {{date}} | Last transfer {{date}} |
| `neverTopup` | مشحنش قبل كده | Never added money |
| `emptyWallets` | مفيش محافظ هنا | No wallets here |
| `noResults` | مفيش حد بالاسم أو الرقم ده | Nobody has this name or number |
| `by` | سجّلها {{name}} | Recorded by {{name}} |
| `move` | حركة يدوية | Manual entry |
| `moveHint` | بتتسجل باسمك ومبتتمسحش. لو غلط، سجّل عكسها. | It’s recorded under your name and can’t be deleted. If it’s wrong, record the opposite. |
| `add` | ضيف | Add |
| `take` | اخصم | Deduct |
| `amount` | المبلغ | Amount |
| `reason` | السبب، وصاحب المحفظة هيشوفه | Reason. The owner of the wallet sees it |
| `addConfirm` | ضيف {{amount}} | Add {{amount}} |
| `takeConfirm` | اخصم {{amount}} | Deduct {{amount}} |
| `moved` | الحركة اتسجلت. | Entry recorded. |
| `payout` | سجّل تحويل ليه | Record a payout |
| `payoutTitle` | حوّلت رصيده؟ | Did you send their balance? |
| `payoutBody` | رصيد {{name}} {{balance}}. حوّله الأول، وبعدها سجّل هنا عشان يتخصم من محفظته. | {{name}} has {{balance}}. Send it first, then record it here to take it out of the wallet. |
| `payoutAmount` | حوّلت كام؟ | How much did you send? |
| `payoutMax` | مينفعش أكتر من رصيده. | No more than their balance. |
| `payoutConfirm` | سجّل التحويل | Record payout |
| `paidOut` | التحويل اتسجل. | Payout recorded. |
| `pick` | اختار من القايمة | Choose from the list |

`admin.settings.topup`: `title` أرقام الشحن / Accounts for transfers · `hint` الشركاء بيحوّلوا عليها. الفاضي مبيظهرش ليهم. / Partners send money to them. An empty one isn’t shown. · `instapay` عنوان InstaPay / InstaPay address · `vodafone` رقم فودافون كاش / Vodafone Cash number.

## PR 2: العمولة

### التاجر (`merchant.statements`)

| key | عربي | English |
|---|---|---|
| `title` | كشوف الحساب | Statements |
| `now` | {{month}}، لحد دلوقتي | {{month}} so far |
| `line` (عدد) | {{count}} أوردرات، مبيعات {{sales}} | {{count}} orders, {{sales}} in sales |
| `one` | كشف {{month}} | {{month}} statement |
| `orders` | أوردرات اتسلمت | Delivered orders |
| `sales` | المبيعات بعد عروضك | Sales after your offers |
| `rate` | العمولة | Commission |
| `taken` | اتخصم من محفظتك | Taken from your wallet |
| `soFar` | هيتخصم أول الشهر، لو وقفت على كده | Taken at the start of the month if it stays like this |
| `list` | الأوردرات | Orders |
| `delivery` | رسوم التوصيل للمندوب، ومش محسوبة هنا. | Delivery fees go to the driver and aren’t counted here. |
| `empty` | أول كشف هينزل أول الشهر الجاي. | Your first statement comes at the start of next month. |

### الأدمن (`admin.money`)

| key | عربي | English |
|---|---|---|
| `tabs.statements` | كشوف الحساب | Statements |
| `month` | الشهر | Month |
| `sales` | مبيعات | Sales |
| `commission` | عمولة لفه | Laffa’s commission |
| `unpaid` | لسه متسددش | Not paid yet |
| `columns.store` | المحل | Store |
| `columns.orders` | أوردرات | Orders |
| `columns.rate` | النسبة | Rate |
| `columns.balance` | رصيده دلوقتي | Balance now |
| `emptyStatements` | مفيش كشوف للشهر ده. | No statements for this month. |

## PR 3: الكوبونات والدفع من المحفظة

### العميل (`apps/web/src/i18n`)

| key | عربي | English |
|---|---|---|
| `coupon.title` | كوبون الخصم | Coupon |
| `coupon.placeholder` | LAFFA20 | LAFFA20 |
| `coupon.apply` | طبّق | Apply |
| `coupon.applied` | اتطبّق · وفّرت {{amount}} | Applied · you saved {{amount}} |
| `coupon.remove` | شيل الكوبون | Remove coupon |
| `coupon.guest` | هنتأكد منه بعد ما تسجّل دخول. | We’ll check it after you sign in. |
| `coupon.problem.not_found` | الكوبون ده مش موجود. اتأكد من الحروف. | This coupon doesn’t exist. Check the letters. |
| `coupon.problem.ended` | الكوبون ده خلصت مدته. | This coupon has expired. |
| `coupon.problem.used_up` | الكوبون ده خلص. | This coupon has run out. |
| `coupon.problem.used` | استخدمت الكوبون ده قبل كده. | You’ve already used this coupon. |
| `coupon.problem.first_only` | الكوبون ده لأول طلب بس. | This coupon is for a first order only. |
| `coupon.problem.place` | الكوبون ده مش للمحل ده. | This coupon isn’t for this store. |
| `coupon.problem.min` | الكوبون ده على طلبات من {{min}}. فاضل {{missing}}. | This coupon is for orders of {{min}} or more. Add {{missing}} more. |
| `coupon.problem.too_many` | جرّبت أكواد كتير. استنى ساعة وجرّب تاني. | You’ve tried many codes. Wait an hour and try again. |
| `coupon.sheet.percent` | خصم {{percent}} | {{percent}} off |
| `coupon.sheet.percentUpTo` | خصم {{percent}}، لحد {{max}} | {{percent}} off, up to {{max}} |
| `coupon.sheet.amount` | خصم {{amount}} | {{amount}} off |
| `coupon.sheet.min` | أقل طلب | Minimum order |
| `coupon.sheet.until` | لحد | Until |
| `coupon.sheet.uses` | الاستخدام | Use |
| `coupon.sheet.usesValue` (عدد) | {{count}} مرات لكل عميل | {{count}} times per customer |
| `coupon.sheet.first` | لأول طلب بس | First order only |
| `coupon.sheet.use` | استخدمه في السلة | Use it in the cart |
| `coupon.sheet.copy` | انسخ الكود | Copy code |
| `coupon.sheet.saved` | الكوبون هيتطبّق في السلة. | The coupon will apply in your cart. |
| `cart.useWallet` | استخدم {{amount}} من رصيدك | Use {{amount}} from your balance |
| `cart.walletBalance` | رصيدك في المحفظة: {{amount}} | Your wallet balance: {{amount}} |
| `cart.laffaDiscount.coupon` | الخصم · كوبون | Discount · coupon |
| `cart.laffaDiscount.wallet` | الخصم · رصيد المحفظة | Discount · Wallet balance |
| `cart.laffaDiscount.both` | الخصم · كوبون {{coupon}} + محفظة {{wallet}} | Discount · coupon {{coupon}} + wallet {{wallet}} |
| `cart.nothingToPay` | مش هتدفع حاجة | Nothing to pay |
| `cart.nothingToPayHint` | رصيدك والخصم غطّوا الطلب. استلمه من المندوب بس. | Your balance and discount cover it. Just take it from the courier. |
| `cart.priceBodyLaffa` | الكوبون أو رصيدك اتغيّر. الإجمالي بقى {{now}} بدل {{before}}. | Your coupon or balance changed. The total is now {{now}} instead of {{before}}. |
| `cart.priceBodyWallet` | هيتاخد من رصيدك {{now}} بدل {{before}}. | {{now}} will come out of your balance instead of {{before}}. |
| `order.payNothing` | مش هتدفع حاجة | Nothing to pay |
| `order.paidNothing` | الطلب اتدفع من رصيدك والخصم | Paid by your balance and discount |
| `order.returned.both` | رصيدك والكوبون رجعولك. | Your wallet balance and coupon are back. |
| `order.returned.wallet` | رصيدك رجعلك. | Your wallet balance is back. |
| `order.returned.coupon` | الكوبون رجعلك. | Your coupon is back. |
| `account.wallet` | محفظتي | My wallet |
| `wallet.hint` | استخدمه من السلة في أي طلب من المحلات. مش بيتسحب كاش، ومش لطلبات الصنايعية. | Use it in the cart for any store order. It can’t be cashed out or used for home services. |
| `wallet.emptyHint` | المكافآت والفلوس اللي بترجعلك هتظهر هنا. | Rewards and refunds show up here. |

### المندوب (`driver`)

| key | عربي | English |
|---|---|---|
| `offers.laffaAdds` | لفه هتضيف {{amount}} في محفظتك بعد التسليم | Laffa adds {{amount}} to your wallet after delivery |
| `offers.askBodyFree` | هتدفع للمحل {{pay}} من جيبك وإنت بتستلم. العميل مش هيدفع حاجة، ولفه هتضيف {{add}} في محفظتك. | You pay the store {{pay}} from your own money at pickup. The customer pays nothing, and Laffa adds {{add}} to your wallet. |
| `orders.collectNone` | مش هتحصّل حاجة | Nothing to collect |
| `orders.collectNoneHint` | الطلب مدفوع من لفه | Laffa paid for it |
| `orders.laffaAdds` | لفه هتضيف في محفظتك | Laffa adds to your wallet |
| `orders.laffaAdded` | لفه ضافت في محفظتك | Laffa added to your wallet |
| `orders.deliverTitleFree` | سلّمت الأصناف للعميل؟ | Did you hand over the items? |
| `orders.deliverBodyFree` | العميل مش هيدفع حاجة. مش هتقدر تلغي التأكيد. | The customer pays nothing. You can’t undo it. |

### الأدمن (`admin.coupons`، و`admin.nav.coupons` = الكوبونات / Coupons)

| key | عربي | English |
|---|---|---|
| `new` | كوبون جديد | New coupon |
| `state.running` | شغال | Running |
| `state.scheduled` | لسه مبدأش | Not started |
| `state.ended` | خلص | Ended |
| `state.off` | مقفول | Off |
| `active` | الكوبون شغال | Coupon is on |
| `code` | الكود | Code |
| `codeHint` | حروف إنجليزي وأرقام، من 3 لـ 20. مش بيتغير بعد أول استخدام. | English letters and numbers, 3 to 20. It can’t change after the first use. |
| `kind` | نوع الخصم | Discount type |
| `percent` | نسبة | Percent |
| `amount` | مبلغ | Amount |
| `value` | الخصم | Discount |
| `cap` | أقصى خصم | Maximum discount |
| `min` | أقل طلب | Minimum order |
| `center` | المركز | Center |
| `everyCenter` | كل المراكز | Every center |
| `section` | القسم | Section |
| `everySection` | كل الأقسام | Every section |
| `from` | من | From |
| `to` | لحد | Until |
| `maxUses` | مرات الاستخدام للكل | Total uses |
| `perCustomer` | لكل عميل | Per customer |
| `noLimit` | من غير حد | No limit |
| `times` | مرة | times |
| `first` | لأول طلب بس | First order only |
| `firstHint` | للعميل اللي مطلبش قبل كده | For customers who haven’t ordered before |
| `used` (عدد) | اتستخدم {{count}} مرات | Used {{count}} times |
| `usedOf` | اتستخدم {{used}} من {{max}} | Used {{used}} of {{max}} |
| `cost` | كلّف لفه | Cost Laffa |
| `sales` | مبيعات أوردراته | Sales of its orders |
| `empty` | مفيش كوبونات لسه | No coupons yet |

`admin.banners.targets.coupon`: كوبون / Coupon · `admin.banners.coupon`: الكوبون / Coupon · `admin.banners.couponHint`: العميل هيشوف الكود وشروطه من البانر. / Customers see the code and its terms from the banner. · `admin.orders.laffaPays`: لفه بتدفع (كوبون ورصيد) / Laffa pays (coupon and balance).

## PR 4: المكافآت

### العميل (`rewards`)

| key | عربي | English |
|---|---|---|
| `title` | مكافآتك | Your rewards |
| `monthly` (عدد) | كمّل {{count}} طلبات في {{month}} | Complete {{count}} orders in {{month}} |
| `lifetime` (عدد) | كل {{count}} طلبات على لفه | Every {{count}} orders on Laffa |
| `progress` | كمّلت {{done}}، فاضل {{left}}. | {{done}} done, {{left}} to go. |
| `reached` | خدتها الشهر ده. بتبدأ من الأول الشهر الجاي. | You got it this month. It starts over next month. |
| `min` | بيتحسب الطلب من {{min}} وطالع. | Orders from {{min}} count. |
| `invite` | ادعي حد | Invite someone |
| `inviteHint` | لما يسجّل بكودك ويستلم أول طلب من {{min}} وطالع. | When they sign up with your code and get a first order of {{min}} or more. |
| `inviteHintAny` | لما يسجّل بكودك ويستلم أول طلب. | When they sign up with your code and get their first order. |
| `inviteLimit` (عدد) | لحد {{count}} دعوات في الشهر. | Up to {{count}} invites a month. |
| `inviteReached` | وصلت لأقصى دعوات الشهر ده. اللي يستلم أول طلب من الشهر الجاي بيتحسب. | You reached this month’s limit. Friends who get their first order next month count again. |

### الأدمن (`admin.rewards`، و`admin.nav.rewards` = المكافآت / Rewards)

| key | عربي | English |
|---|---|---|
| `new` | قاعدة جديدة | New rule |
| `newHint` | بتتصرف لوحدها جنب القواعد التانية. عشان تغيّر أرقام قاعدة، عدّل الكارت بتاعها. | It pays by itself, next to the others. To change the numbers of a rule, edit its card. |
| `kind` | نوع القاعدة | Rule type |
| `monthly_orders.title` | أوردرات الشهر | Orders in a month |
| `monthly_orders.hint` | مرة واحدة في الشهر، والعداد بيبدأ من الأول كل شهر. | Once a month. The count starts over every month. |
| `lifetime_orders.title` | كل كام أوردر | Every so many orders |
| `lifetime_orders.hint` | على عمر الحساب. | Over the life of the account. |
| `referral.title` | كود الدعوة | Invite code |
| `referral.hint` | للي دعا بس، بعد أول أوردر يتسلم للشخص الجديد. | For the one who invited, after the new customer’s first delivered order. |
| `count` | عدد الأوردرات | Number of orders |
| `every` | كل | Every |
| `reward` | المكافأة | Reward |
| `min` | أقل أوردر يتحسب | Smallest order that counts |
| `limit` | أقصى دعوات في الشهر | Most invites per month |
| `inviteUnit` | دعوة | invites |
| `from` | من | From |
| `to` | لحد | Until |
| `active` | القاعدة شغالة | Rule is on |
| `costNote` | الأوردر من {{min}} بيدخّل للفه حوالي {{income}}، والقاعدة دي بتكلّف لحد {{cost}} على الأوردر. | An order of {{min}} earns Laffa about {{income}}, and this rule costs up to {{cost}} per order. |
| `report` | اتصرف في {{month}} | Paid in {{month}} |
| `reportLine` (عدد) | {{rule}}، {{count}} مرات | {{rule}}, {{count}} times |
| `total` | الإجمالي | Total |
| `top` | أكتر عملاء استفادوا | Customers who got the most |
| `emptyReport` | مفيش مكافآت اتصرفت الشهر ده. | No rewards were paid this month. |

## PR 5: الشكاوى

### الأدمن (`admin.complaints`، و`admin.nav.complaints` = الشكاوى / Complaints)

| key | عربي | English |
|---|---|---|
| `waiting` (عدد) | {{count}} شكاوى مستنية رد | {{count}} complaints to answer |
| `tabs.open` | مفتوحة | Open |
| `tabs.done` | اتردّ عليها | Answered |
| `kind.missing_item` | صنف ناقص | Missing item |
| `kind.wrong_item` | صنف غلط | Wrong item |
| `kind.quality` | الجودة | Quality |
| `kind.delay` | التأخير | Late |
| `kind.other` | حاجة تانية | Something else |
| `kind.refund_refused` | المحل مرجّعش الفلوس | The store didn’t repay |
| `state.open` | مفتوحة | Open |
| `state.resolved` | اتحلت | Resolved |
| `state.rejected` | اترفضت | Rejected |
| `what` | اللي حصل | What happened |
| `openPhoto` | كبّر الصورة {{index}} | Enlarge photo {{index}} |
| `customerPaid` | العميل دفع | The customer paid |
| `openOrder` | افتح الأوردر | Open order |
| `notReturned` | لسه مأكدش الرجوع | Hasn’t confirmed the return |
| `driverPaid` | دفع للمحل {{amount}} | Paid the store {{amount}} |
| `answerCustomer` | الرد، والعميل هيقراه | Answer. The customer reads it |
| `answerDriver` | الرد، والمندوب هيقراه | Answer. The driver reads it |
| `refund` | رجّع لمحفظة العميل | Refund to the customer’s wallet |
| `refundMax` | لحد {{amount}}، اللي دفعه في الطلب. | Up to {{amount}}, what they paid for the order. |
| `repay` | عوّض المندوب {{amount}} | Repay the driver {{amount}} |
| `repayHint` | والأوردر هيتقفل عنده. | The order closes for them. |
| `charge` | اخصمهم من المحل | Take it from the store |
| `chargeHint` | هيشوف "مرتجع أوردر {{number}}" من غير الشكوى ولا الصور. | It sees “Refund for order {{number}}”, not the complaint or the photos. |
| `send` | ابعت الرد | Send answer |
| `sendRefund` | ابعت الرد ورجّع {{amount}} | Send answer and refund {{amount}} |
| `sendRepay` | ابعت الرد وعوّضه {{amount}} | Send answer and repay {{amount}} |
| `reject` | ارفض الشكوى | Reject complaint |
| `rejectTitle` | ترفض الشكوى؟ | Reject this complaint? |
| `rejectBody` | صاحبها هيشوف ردك، ومفيش فلوس هترجع. | They see your answer, and no money goes back. |
| `answered` | الرد اتبعت. | Answer sent. |
| `emptyOpen` | مفيش شكاوى مستنية | No complaints to answer |
| `emptyDone` | لسه مفيش شكاوى اتردّ عليها | No answered complaints yet |
| `returned` | أكد إن الأصناف رجعت | Confirmed the return |
| `storeConfirmed` | المحل أكد الرجوع، فمفيش تعويض من هنا. لو لسه مدفعش للمندوب، سجّلها بحركة يدوية من المحفظة. | The store confirmed the return, so nothing is repaid here. If the driver still has no money, record it by hand in the wallet. |
| `driverWallet` | محفظة المندوب | Driver’s wallet |
| `refundLeft` | لحد {{amount}}. رجعله {{before}} قبل كده. | Up to {{amount}}. They got {{before}} back before. |
| `coupon` | كوبون | Coupon |
| `refunded` | رجع لمحفظة العميل | Refunded to the customer |
| `charged` | اتخصم من المحل | Taken from the store |
| `by` | ردّ عليها {{name}} | Answered by {{name}} |

### العميل عند الأدمن (`admin.customer`)

| key | عربي | English |
|---|---|---|
| `open` | صفحة العميل | Customer page |
| `since` | عميل من {{date}} | Customer since {{date}} |
| `delivered` | أوردرات اتسلمت | Delivered orders |
| `failed` | مستلمش | Not received |
| `complaints` | شكاوى | Complaints |
| `balance` | رصيد المحفظة | Wallet balance |
| `active` | شغال | Active |
| `suspended` | موقوف | Suspended |
| `suspend` | وقّف الحساب | Suspend account |
| `suspendTitle` | توقف حساب {{name}}؟ | Suspend {{name}}? |
| `suspendBody` | مش هيقدر يطلب. وأوردراته المفتوحة هتكمّل. | They can’t order. Their open orders go on. |
| `suspendDone` | الحساب اتوقف. | Account suspended. |
| `restore` | رجّع الحساب | Bring back account |
| `restored` | الحساب رجع. | Account is back. |

### المندوب (`driver.orders`)

| key | عربي | English |
|---|---|---|
| `report` | المحل مرجّعش الفلوس | The store didn’t repay me |
| `reportTitle` | المحل مرجّعش الفلوس؟ | The store didn’t repay you? |
| `reportBody` | هنكلم المحل ونرد عليك هنا. | We’ll call the store and answer you here. |
| `reportWhat` | إيه اللي حصل؟ | What happened? |
| `reportSend` | ابعت للفه | Send to Laffa |
| `reportSent` | وصلتنا، وهنرد عليك هنا. | Got it. We’ll answer you here. |
| `reviewing` | بنراجعها | In review |
| `resolved` | اتحلت | Resolved |
| `rejected` | اترفضت | Rejected |
| `answer` | رد لفه | Laffa’s answer |
