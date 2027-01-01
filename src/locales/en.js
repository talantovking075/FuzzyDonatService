/**
 * Uzbek source text -> English. {0}, {1}… are the values of the t`…` template, in the order of the Uzbek text.
 * After changing an Uzbek text in the code, change its key here too; tests/i18n.test.js tells which ones are off.
 */
export const EN = new Map([
  // --- Main menu
  [
    `👋 <b>Xush kelibsiz{0}!</b>

<b>FUZZY PAY</b> — Donat Servis sizga o‘z xizmatlarini taqdim etadi!

💎 Brawl Stars Gems
💰 PUBG Mobile UC
👾 Roblox Robux
🔫 Standoff 2 Gold
🎮 Steam
⭐ Telegram Stars va Premium

Arzon narxlar, sifatli va ishonchli xizmat.

⚡ Bir nechta mahsulotni bitta savatda buyurtma qiling
⚡ Buyurtma holatini botda kuzatib boring
⚡ Login ma’lumotlari shifrlanadi va buyurtma tugagach o‘chiriladi

🛍 Pastdagi tugmani bosing va boshlang 👇`,
    `👋 <b>Welcome{0}!</b>

<b>FUZZY PAY</b> — top-ups for your favourite games!

💎 Brawl Stars Gems
💰 PUBG Mobile UC
👾 Roblox Robux
🔫 Standoff 2 Gold
🎮 Steam
⭐ Telegram Stars and Premium

Low prices, quality service you can trust.

⚡ Order several products in one cart
⚡ Follow your order status right in the bot
⚡ Login details are encrypted and deleted once the order is done

🛍 Tap a button below to get started 👇`,
  ],
  ['FUZZY PAY — o‘yin donatlari, Telegram Stars va Premium do‘koni', 'FUZZY PAY — game top-ups, Telegram Stars and Premium'],
  ['🛍 Do‘kon', '🛍 Shop'],
  ['🛍 Do‘konni ochish (ilova)', '🛍 Open the shop (app)'],
  ['🛍 Xaridni boshlash', '🛍 Start shopping'],
  ['👤 Profil', '👤 Profile'],
  ['📦 Buyurtmalarim', '📦 My orders'],
  ['📦 Mening buyurtmalarim', '📦 My orders'],
  ['🎁 Do‘stga ulashish', '🎁 Share with a friend'],
  ['📢 Kanallarimiz', '📢 Our channels'],
  ['⭐ Mijozlar fikri', '⭐ Reviews'],
  ['📜 Qoidalar', '📜 Rules'],
  ['ℹ️ Biz haqimizda', 'ℹ️ About us'],
  ['💬 Qo‘llab-quvvatlash', '💬 Support'],
  ['Admin', 'Admin'],
  ['💬 Adminga yozish', '💬 Message the admin'],
  ['🏠 Asosiy menyu', '🏠 Main menu'],
  ['Asosiy menyu', 'Main menu'],
  ['Joriy amalni bekor qilish', 'Cancel the current action'],
  ['❌ Amal bekor qilindi.', '❌ Action cancelled.'],
  [
    `👤 <b>Profil</b>

🙋 Ism: <b>{0}</b>{1}
🆔 Telegram ID: <code>{2}</code>
📅 Ro‘yxatdan o‘tgan: {3}

📦 Jami buyurtmalar: <b>{4}</b>
⏳ Jarayonda: <b>{5}</b>
🎉 Bajarilgan: <b>{6}</b>`,
    `👤 <b>Profile</b>

🙋 Name: <b>{0}</b>{1}
🆔 Telegram ID: <code>{2}</code>
📅 Member since: {3}

📦 Total orders: <b>{4}</b>
⏳ In progress: <b>{5}</b>
🎉 Completed: <b>{6}</b>`,
  ],
  [
    `📞 <b>Admin bilan aloqa</b>

Savol yoki muammo bo‘lsa, adminga yozing. Buyurtma bo‘yicha yozayotganda buyurtma raqamini ham yuboring (masalan, FZ-000001).{0}

🔒 Parol yoki kodni faqat buyurtma ichida, shu bot so‘raganda kiriting. Chatda so‘ragan odamga, o‘zini admin desa ham, yubormang.`,
    `📞 <b>Contact the admin</b>

If you have a question or a problem, message the admin. If it is about an order, include the order number (for example, FZ-000001).{0}

🔒 Enter a password or code only inside your order, when this bot asks for it. Never send it to anyone in a chat, even if they say they are the admin.`,
  ],
  ['📢 <b>Kanallarimiz</b>\n\nYangiliklar va aksiyalarni o‘tkazib yubormaslik uchun obuna bo‘ling 👇', '📢 <b>Our channels</b>\n\nSubscribe so you don’t miss news and special offers 👇'],
  ['ℹ️ <b>Biz haqimizda</b>', 'ℹ️ <b>About us</b>'],
  ['FUZZY PAY — o‘yinlar uchun donat va raqamli mahsulotlar do‘koni.', 'FUZZY PAY — a shop for game top-ups and digital products.'],
  [
    'FUZZY PAY — o‘yinlar uchun donat va raqamli mahsulotlar do‘koni.\n\nBrawl Stars, PUBG Mobile, Standoff 2, Roblox, Steam, Telegram Stars va Telegram Premium xizmatlari bir joyda.',
    'FUZZY PAY — a shop for game top-ups and digital products.\n\nBrawl Stars, PUBG Mobile, Standoff 2, Roblox, Steam, Telegram Stars and Telegram Premium in one place.',
  ],

  // --- Rules, one line each
  ['📜 <b>Qoidalar. O‘qishingiz shart!</b>', '📜 <b>Rules. Please read them!</b>'],
  ['Hali kiritilmagan.', 'Not added yet.'],
  ['🟢 Pul hech qanday yo‘l bilan qaytarilmaydi. Mahsulot yetkazib berilmagan buyurtmalar bundan mustasno.', '🟢 Payments are not refunded under any circumstances. The only exception is orders whose product was not delivered.'],
  ['🟢 Shubhali ko‘ringan pullar uchun admin qo‘shimcha ma’lumot so‘rashi mumkin.', '🟢 If a payment looks suspicious, the admin may ask for more information.'],
  ['🟢 Pul tashlab, chek tashlamasangiz, mahsulot u yoqda tursin, javob ham ololmaysiz.', '🟢 If you send the money but not the receipt, you will get neither the product nor a reply.'],
  ['🟢 Pul tashlagandan keyin chekni darhol yuboring. Chekni 2 kundan keyin yuborsangiz, mahsulot berilmaydi.', '🟢 Send the receipt right after paying. If you send it more than 2 days later, the product will not be delivered.'],
  ['🟢 Bizni hech qanday feyk cheklar bilan alday olmaysiz. Buning oxiri — BLOK.', '🟢 You cannot fool us with fake receipts. It ends in a BLOCK.'],
  ['🟢 Agar sizga adashib ko‘proq UC (yoki boshqa mahsulot) tashlab yuborilsa, keyingi to‘lovingizda o‘shaning puli olib qolinadi.', '🟢 If you are sent too much UC (or another product) by mistake, its price will be deducted from your next payment.'],
  ['⏺ Mahsulot tushgan bo‘lsa ham "tushmadi" deb shantaj qilsangiz, blok bo‘lasiz.', '⏺ If the product has arrived and you still pressure us by claiming it has not, you will be blocked.'],

  // --- Catalog and cart
  ['🎮 Donat xizmatlari', '🎮 Game top-ups'],
  ['🎮 <b>Donat xizmatlari</b>\n\n{0}', '🎮 <b>Game top-ups</b>\n\n{0}'],
  ['Kategoriyani tanlang 👇', 'Choose a category 👇'],
  ['Hozircha kategoriyalar yo‘q. Keyinroq qaytib keling.', 'There are no categories yet. Please come back later.'],
  ['Mahsulotni tanlang 👇', 'Choose a product 👇'],
  ['Hozircha mahsulotlar yo‘q.', 'There are no products yet.'],
  ['Gems va Brawl Pass', 'Gems and Brawl Pass'],
  ['UC Player ID orqali', 'UC by Player ID'],
  ['Gold va Gold Pass', 'Gold and Gold Pass'],
  ['Robux', 'Robux'],
  ['Steam hisobini USD’da to‘ldirish', 'Steam balance top-up in USD'],
  ['Telegram Stars username orqali', 'Telegram Stars by username'],
  ['Telegram Premium obunasi username orqali', 'Telegram Premium subscription by username'],
  ['💎 Paket', '💎 Package'],
  ['🎟 Pass', '🎟 Pass'],
  ['🌟 Obuna', '🌟 Subscription'],
  ['so‘m', 'UZS'],
  ['📦 Mahsulot: <b>{0}</b>\n💰 Narx: <b>{1}</b>', '📦 Product: <b>{0}</b>\n💰 Price: <b>{1}</b>'],
  ['🧺 Savatda: <b>{0} ta</b>', '🧺 In the cart: <b>{0}</b>'],
  ['🧺 Savat', '🧺 Cart'],
  ['🧺 <b>Savat</b>', '🧺 <b>Cart</b>'],
  ['🧺 <b>Savat bo‘sh</b>\n\nMahsulot tanlang va savatga qo‘shing.', '🧺 <b>Your cart is empty</b>\n\nChoose a product and add it to the cart.'],
  ['⚠️ Sotuvdan olingan mahsulotlar savatdan chiqarildi.\n\n', '⚠️ Products that are no longer sold were removed from the cart.\n\n'],
  ['✅ Savatga qo‘shildi ({0} ta)', '✅ Added to the cart ({0})'],
  ['➕ Savatga qo‘shish', '➕ Add to cart'],
  ['🧺 Savatga o‘tish', '🧺 Go to cart'],
  ['🔙 Kategoriyalar', '🔙 Categories'],
  ['🔙 Yana tanlash', '🔙 More products'],
  ['🎮 Yana tanlash', '🎮 Add more'],
  ['🗑 Tozalash', '🗑 Clear'],
  ['✅ Buyurtma berish', '✅ Place order'],
  ['Savatga ko‘pi bilan {0} xil mahsulot sig‘adi.', 'The cart holds at most {0} different products.'],
  ['Bitta mahsulotdan ko‘pi bilan {0} ta olish mumkin.', 'You can buy at most {0} of one product.'],
  ['Bu kategoriya hozircha mavjud emas.', 'This category is not available at the moment.'],
  ['Bu mahsulot hozircha sotuvda yo‘q.', 'This product is not for sale at the moment.'],

  // --- Placing an order
  [
    `🛒 <b>Buyurtma</b>

{0}

{1}
Namuna: <code>{2}</code>

🔒 Bu yerga parol yoki kod yozmang, faqat so‘ralgan ma’lumotni yuboring.`,
    `🛒 <b>Order</b>

{0}

{1}
Example: <code>{2}</code>

🔒 Do not write a password or code here, send only what is asked for.`,
  ],
  [
    '📝 <b>Buyurtmani tasdiqlang</b>\n\n{0}\n\n{1}\n\nMa’lumotlar to‘g‘riligini tekshiring. Tasdiqlash orqali 📜 <b>Qoidalar</b>ga rozilik bildirasiz.',
    '📝 <b>Confirm your order</b>\n\n{0}\n\n{1}\n\nPlease check that everything is correct. By confirming, you agree to the 📜 <b>Rules</b>.',
  ],
  ['🧪 <b>DEMO rejim:</b> hozircha bot orqali to‘lov qabul qilinmaydi.', '🧪 <b>DEMO mode:</b> the bot does not accept payments yet.'],
  ['💳 Tasdiqlaganingizdan so‘ng to‘lov ma’lumotlari ko‘rsatiladi.', '💳 The payment details are shown after you confirm.'],
  ['👤 O‘zimga: @{0}', '👤 For myself: @{0}'],
  ['✅ Tasdiqlash', '✅ Confirm'],
  ['✏️ Ma’lumotni o‘zgartirish', '✏️ Change details'],
  ['❌ Bekor qilish', '❌ Cancel'],
  ['❌ Bekor qilindi. Mahsulotlar savatda qoldi.', '❌ Cancelled. The products are still in your cart.'],
  ['⚠️ <b>Narx o‘zgardi!</b> Yangi narxni tekshiring.\n\n', '⚠️ <b>The price has changed!</b> Please check the new price.\n\n'],
  ['✅ <b>Buyurtma yaratildi.</b>\n\n', '✅ <b>Order created.</b>\n\n'],
  ['✅ <b>Buyurtmangiz qabul qilindi!</b> Oxirgi qadam:\n\n', '✅ <b>Your order has been accepted!</b> Last step:\n\n'],
  ['✅ <b>Buyurtmangiz qabul qilindi!</b>\nHolat o‘zgarganda xabar beramiz.', '✅ <b>Your order has been accepted!</b>\nWe will let you know when its status changes.'],
  ['ℹ️ Bu buyurtma avval qabul qilingan.', 'ℹ️ This order has already been accepted.'],
  ['Savat bo‘sh. Avval mahsulot tanlang.', 'Your cart is empty. Choose a product first.'],
  ['Yuqoridagi tugmalar orqali buyurtmani tasdiqlang yoki bekor qiling.', 'Confirm or cancel the order with the buttons above.'],
  ['Bu tugma eskirgan. Buyurtmani qaytadan boshlang.', 'This button has expired. Please start the order again.'],
  ['Profilingizda username yo‘q. Username’ni qo‘lda yozing.', 'Your profile has no username. Please type it in.'],
  ['Bu buyurtma muddati tugagan. Qaytadan boshlang.', 'This order has timed out. Please start again.'],
  ['Tanlangan mahsulotlardan biri endi sotuvda yo‘q. 🧺 Savatni qaytadan oching.', 'One of the products is no longer for sale. Please open the 🧺 cart again.'],
  ['Sizda {0} ta yakunlanmagan buyurtma bor. Avval ularni yakunlang yoki bekor qiling.', 'You have {0} unfinished orders. Complete or cancel them first.'],
  ['Mahsulot sozlamasi o‘zgargan. Buyurtmani qaytadan boshlang.', 'The product settings have changed. Please start the order again.'],
  ['{0} noto‘g‘ri kiritildi. Namuna: {1}', '{0} is not valid. Example: {1}'],
  ['🔒 Parol yoki maxfiy kodlarni bu yerga yozmang!', '🔒 Do not write passwords or secret codes here!'],

  // --- What the customer has to provide
  ['Player ID', 'Player ID'],
  ['PUBG Mobile <b>Player ID</b> raqamingizni yuboring.', 'Send your PUBG Mobile <b>Player ID</b>.'],
  ['Player Tag', 'Player Tag'],
  ['Brawl Stars <b>Player Tag</b>ingizni yuboring (profilingizda, ismingiz ostida yozilgan).', 'Send your Brawl Stars <b>Player Tag</b> (shown in your profile under your name).'],
  ['Supercell ID (Gmail)', 'Supercell ID (Gmail)'],
  [
    'Brawl Stars akkauntingiz ulangan <b>Supercell ID email</b> (Gmail) manzilini yuboring.\n\nℹ️ Kirish kodi shu Gmail’ga keladi, admin uni kerakli paytda shu bot orqali so‘raydi. Gmail parolingiz kerak emas.',
    'Send the <b>Supercell ID email</b> (Gmail) your Brawl Stars account is linked to.\n\nℹ️ The login code will arrive at this Gmail; the admin will ask for it through this bot when it is needed. Your Gmail password is not needed.',
  ],
  ['Standoff 2 ID', 'Standoff 2 ID'],
  ['Standoff 2 <b>ID</b> raqamingizni yuboring (o‘yindagi profilingizda ko‘rsatilgan).', 'Send your Standoff 2 <b>ID</b> (shown in your in-game profile).'],
  ['Roblox username', 'Roblox username'],
  ['Roblox <b>username</b>ingizni yuboring (display name emas).', 'Send your Roblox <b>username</b> (not the display name).'],
  ['Steam akkaunt', 'Steam account'],
  ['Steam <b>login</b>ingizni yoki profil havolangizni yuboring.', 'Send your Steam <b>login</b> or a link to your profile.'],
  ['Qabul qiluvchi', 'Recipient'],
  ['Qabul qiluvchining Telegram <b>username</b>ini yuboring.', 'Send the recipient’s Telegram <b>username</b>.'],
  ['Telegram raqam', 'Telegram number'],
  [
    '⚠️ <b>Diqqat:</b> Stars/Premium akkauntingizga <b>kirib</b> to‘ldiriladi. Shuning uchun keyin <b>kirish kodi</b> va (akkauntingizda bo‘lsa) <b>2-bosqichli parol</b> ham so‘raladi. Faqat o‘zingizning akkauntingiz uchun davom eting.\n\nTelegram akkauntingiz <b>telefon raqamini</b> xalqaro ko‘rinishda yuboring, masalan: <code>+998901234567</code>.',
    '⚠️ <b>Please note:</b> to deliver Stars/Premium, the admin <b>logs in</b> to your account. You will therefore be asked later for the <b>login code</b> and (if you have one) your <b>two-step verification password</b>. Continue only with your own account.\n\nSend the <b>phone number</b> of your Telegram account in international format, for example: <code>+998901234567</code>.',
  ],
  ['O‘yin ID', 'Game ID'],
  ['O‘yindagi <b>ID</b>ingizni yuboring.', 'Send your <b>ID</b> in the game.'],
  ['Yetkazish ma’lumoti', 'Delivery details'],
  ['Buyurtmani yetkazish uchun kerakli ma’lumotni yuboring (ID, username yoki telefon raqam).', 'Send the details needed to deliver your order (ID, username or phone number).'],

  // --- Payment
  [
    `💳 <b>Buyurtma {0}: to‘lov</b>

Summa: <b>{1}</b>

To‘lov ma’lumotlari:
{2}

1. Aynan shu summani o‘tkazing.
2. To‘lov cheki rasmini (skrinshot) shu yerga yuboring.

🔒 Karta PIN-kodi, CVV yoki SMS-kodni hech kimga yubormang.`,
    `💳 <b>Order {0}: payment</b>

Amount: <b>{1}</b>

Payment details:
{2}

1. Transfer exactly this amount.
2. Send a picture of the receipt (screenshot) here.

🔒 Never send anyone your card PIN, CVV or SMS code.`,
  ],
  ['💳 To‘lov qilish / chek yuborish', '💳 Pay / send the receipt'],
  ['❌ Buyurtmani bekor qilish', '❌ Cancel the order'],
  ['❌ Ha, bekor qilish', '❌ Yes, cancel it'],
  ['💳 Yo‘q, to‘lovga qaytish', '💳 No, back to payment'],
  ['❓ <b>{0}</b> bekor qilinsinmi?\n\n⚠️ Pul o‘tkazgan bo‘lsangiz, bekor qilmang, chekni yuboring.', '❓ Cancel order <b>{0}</b>?\n\n⚠️ If you have already transferred the money, do not cancel, send the receipt instead.'],
  ['✅ <b>Chek qabul qilindi!</b> Oxirgi qadam:\n\n', '✅ <b>Receipt accepted!</b> Last step:\n\n'],
  ['✅ <b>Chek qabul qilindi!</b>\n\n{0}', '✅ <b>Receipt accepted!</b>\n\n{0}'],
  ['🧾 Chek: {0}', '🧾 Receipt: {0}'],
  ['🧾 Bu chek qaysi buyurtma uchun? Buyurtmani tanlang va chekni qayta yuboring.', '🧾 Which order is this receipt for? Choose the order and send the receipt again.'],
  ['To‘lov ma’lumotlari hozircha yo‘q. Adminga yozing.', 'There are no payment details yet. Please message the admin.'],
  ['Bu buyurtma uchun to‘lov kutilmayapti.', 'This order is not waiting for a payment.'],
  ['To‘lov chekining rasmini yuboring (skrinshot yoki PDF).', 'Please send a picture of the payment receipt (screenshot or PDF).'],
  ['Bu buyurtmani endi bekor qilib bo‘lmaydi. Adminga yozing.', 'This order can no longer be cancelled. Please message the admin.'],
  ['Bu buyurtma uchun chek kutilmayapti. 📦 Mening buyurtmalarim bo‘limini tekshiring.', 'This order does not need a receipt. Please check 📦 My orders.'],
  ['Faqat rasm (JPG/PNG) yoki PDF yuboring.', 'Please send only an image (JPG/PNG) or a PDF.'],
  ['Chek fayli bo‘sh.', 'The receipt file is empty.'],
  ['Chekni yuklab bo‘lmadi. Botni oching va chekni chatga yuboring.', 'The receipt could not be uploaded. Open the bot and send it in the chat.'],
  [
    '⏰ <b>Buyurtmangiz to‘lovni kutmoqda</b>\n\nTo‘lagan bo‘lsangiz, chek rasmini yuboring. Fikringizdan qaytgan bo‘lsangiz, bekor qiling.\n\n{0}',
    '⏰ <b>Your order is waiting for payment</b>\n\nIf you have paid, send a picture of the receipt. If you changed your mind, cancel the order.\n\n{0}',
  ],

  // --- Orders
  ['📦 <b>Mening buyurtmalarim</b>\n\nSizda hali buyurtma yo‘q.', '📦 <b>My orders</b>\n\nYou have no orders yet.'],
  ['📦 <b>Mening buyurtmalarim</b>\n\nJami: {0}\nBatafsil ko‘rish uchun buyurtmani tanlang 👇', '📦 <b>My orders</b>\n\nTotal: {0}\nChoose an order to see its details 👇'],
  ['🧾 <b>Buyurtma {0}</b>', '🧾 <b>Order {0}</b>'],
  ['💰 Jami: <b>{0}</b>', '💰 Total: <b>{0}</b>'],
  ['🗑 Akkaunt ma’lumotlari o‘chirilgan', '🗑 Account details deleted'],
  ['📌 Holat: <b>{0}</b>', '📌 Status: <b>{0}</b>'],
  ['💳 To‘lov: {0}', '💳 Payment: {0}'],
  ['🕒 Sana: {0}', '🕒 Date: {0}'],
  ['⏳ Kutilmoqda', '⏳ Pending'],
  ['✅ Tasdiqlangan', '✅ Confirmed'],
  ['⚙️ Bajarilmoqda', '⚙️ In progress'],
  ['🎉 Bajarilgan', '🎉 Completed'],
  ['❌ Bekor qilingan', '❌ Cancelled'],
  ['🧪 DEMO (to‘lov olinmagan)', '🧪 DEMO (no payment taken)'],
  ['⏳ To‘lov kutilmoqda', '⏳ Awaiting payment'],
  ['🧾 Chek tekshirilmoqda', '🧾 Checking the receipt'],
  ['✅ To‘lov tasdiqlangan', '✅ Payment confirmed'],
  ['⚠️ To‘lov topilmadi', '⚠️ Payment not found'],
  ['↩️ Qaytarilgan', '↩️ Refunded'],
  ['⌛️ To‘lov cheki o‘z vaqtida kelmagani uchun buyurtma bekor bo‘ldi. Pul o‘tkazgan bo‘lsangiz, adminga yozing.', '⌛️ The order was cancelled because the receipt did not arrive in time. If you transferred the money, message the admin.'],
  ['💬 To‘lovingiz bo‘yicha adminga yozing.', '💬 Please message the admin about your payment.'],
  ['🔐 Parol bergan bo‘lsangiz, uni endi almashtirib qo‘ying.', '🔐 If you shared a password, change it now.'],
  ['👉 To‘lovni amalga oshirib, chek rasmini yuboring. 2 kun ichida to‘lanmasa, buyurtma o‘zi bekor bo‘ladi.', '👉 Make the payment and send a picture of the receipt. Without payment, the order is cancelled automatically after 2 days.'],
  ['Admin to‘lovni tekshirmoqda. Natija haqida xabar beramiz.', 'The admin is checking your payment. We will let you know the result.'],
  ['👉 Admin to‘lovni topa olmadi. To‘lovni tekshirib, to‘g‘ri chekni yuboring yoki adminga yozing.', '👉 The admin could not find your payment. Check the transfer and send the correct receipt, or message the admin.'],
  ['🔄 Holatni yangilash', '🔄 Refresh status'],
  ['Buyurtma topilmadi.', 'Order not found.'],
  ['🎉 <b>Buyurtmangiz bajarildi!</b>\n\n✅ Iltimos, akkauntingizni yoki mahsulotni tekshirib ko‘ring.', '🎉 <b>Your order is complete!</b>\n\n✅ Please check your account or product.'],
  ['🔔 <b>Buyurtmangiz holati o‘zgardi</b>', '🔔 <b>Your order status has changed</b>'],

  // --- Login data
  [
    `🔑 <b>Buyurtma {0}</b>

{1}

🔐 Ma’lumot shifrlab saqlanadi, uni faqat admin ko‘radi. Buyurtma tugashi bilan o‘chiriladi, yuborgan xabaringiz ham chatdan o‘chadi.
⚠️ Buyurtma bajarilgach, parolingizni almashtirib qo‘ying.`,
    `🔑 <b>Order {0}</b>

{1}

🔐 Your details are stored encrypted and only the admin can see them. They are deleted once the order is finished, and your message disappears from the chat too.
⚠️ Change your password after the order is done.`,
  ],
  ['🔑 <b>Buyurtma {0}</b>', '🔑 <b>Order {0}</b>'],
  ['{0}ni kiritish', 'Enter: {0}'],
  ['⏭ Keyinroq', '⏭ Later'],
  ['❓ Kod kelmadi / menda yo‘q', '❓ No code arrived / I don’t have one'],
  ['❌ Menda bunday parol yo‘q', '❌ I don’t have this password'],
  ['⚠️ Oldin yuborgan ma’lumotingiz to‘g‘ri kelmadi yoki eskirdi. ', '⚠️ What you sent earlier did not work or has expired. '],
  ['{0}\n\nKodni shu yerga yozing 👇', '{0}\n\nType the code here 👇'],
  ['Admin buyurtmangizni bajarmoqda va sizdan {0}<b>{1}</b> kerak. Tugmani bosib kiriting 👇', 'The admin is working on your order. Please enter {0}<b>{1}</b> by tapping the button 👇'],
  ['yangi ', 'once again: '],
  ['✅ <b>Qabul qilindi va shifrlandi.</b> Xabaringiz chatdan o‘chirildi.\n\n', '✅ <b>Received and encrypted.</b> Your message was deleted from the chat.\n\n'],
  ['Bu buyurtma uchun ma’lumot endi kerak emas.', 'This order no longer needs these details.'],
  ['🔑 Bu qaysi buyurtma uchun? Tanlang va qayta yuboring. Xabaringiz chatdan o‘chirildi.', '🔑 Which order is this for? Choose it and send the details again. Your message was deleted from the chat.'],
  ['📨 <b>Adminga xabar berdik.</b>\n\nU boshqa usulni tanlaydi yoki qayta so‘raydi. Shu orada kodni topsangiz, shu yerga yozing.', '📨 <b>We have told the admin.</b>\n\nThey will choose another way or ask again. If you find the code in the meantime, type it here.'],
  ['Roblox parol', 'Roblox password'],
  [
    'Roblox akkauntingiz <b>parolini</b> yuboring.\n\nℹ️ Roblox kirishda kod yoki telefoningizda tasdiqlash (Approve) so‘rasa, shu bot orqali xabar beramiz. Xabarlarni kuzatib turing.',
    'Send the <b>password</b> of your Roblox account.\n\nℹ️ If Roblox asks for a code or a confirmation on your phone (Approve) during login, we will tell you through this bot. Please keep an eye on your messages.',
  ],
  ['Parol 6–100 ta belgidan iborat bo‘lishi kerak.', 'The password must be 6–100 characters long.'],
  ['Roblox email kod', 'Roblox email code'],
  [
    'Admin hozir akkauntingizga kiryapti va Roblox <b>emailingizga</b> 6 xonali kod yubordi. Emailni oching (kelmasa, <b>Spam</b> papkasini ham ko‘ring) va <b>Roblox kodini</b> darhol yuboring. Kod tez eskiradi.',
    'The admin is logging in to your account now, and Roblox has sent a 6-digit code to your <b>email</b>. Open your email (check the <b>Spam</b> folder too) and send the <b>Roblox code</b> right away. It expires quickly.',
  ],
  ['Kod 6 ta raqamdan iborat bo‘lishi kerak, masalan: 123456', 'The code must have 6 digits, for example: 123456'],
  ['Roblox authenticator kod', 'Roblox authenticator code'],
  [
    'Admin hozir akkauntingizga kiryapti. <b>Autentifikator ilovangizni</b> (masalan, Google Authenticator) oching va Roblox qatoridagi 6 xonali <b>kodni</b> darhol yuboring. Kod har 30 soniyada almashadi, shuning uchun endigina yangilangan kodni yuboring.',
    'The admin is logging in to your account now. Open your <b>authenticator app</b> (for example, Google Authenticator) and send the 6-digit <b>code</b> next to Roblox right away. It changes every 30 seconds, so send one that has just been refreshed.',
  ],
  ['Roblox zaxira kod', 'Roblox backup code'],
  [
    'Admin hozir akkauntingizga kiryapti. Roblox’da saqlab qo‘ygan zaxira kodlaringizdan (<b>Backup Codes</b>) faqat <b>bittasini</b> yuboring. U bir marta ishlaydi.\n\n⚠️ Qolgan kodlarni hech kimga, shu botga ham yubormang.',
    'The admin is logging in to your account now. Of the <b>Backup Codes</b> you saved in Roblox, send only <b>one</b>. It works once.\n\n⚠️ Do not send the other codes to anyone, not even to this bot.',
  ],
  ['Faqat bitta zaxira kodni yuboring (8–12 ta harf va raqam).', 'Send only one backup code (8–12 letters and digits).'],
  ['Telegram kod', 'Telegram code'],
  [
    'Admin hozir akkauntingizga kirmoqda. Telegram <b>ilovangizga</b> (yoki SMS orqali) 5 xonali <b>kod</b> keldi. Uni <b>darhol</b> yuboring, kod tez eskiradi.\n\n⚠️ Telegram kodini odatda hech kimga bermaysiz. Buni faqat hozir, biz yetkazishni boshlaganimiz uchun yuboryapsiz. Buyurtma tugagach, Telegram → Sozlamalar → Qurilmalar bo‘limidan boshqa sessiyalarni yopib qo‘ying.',
    'The admin is logging in to your account now. A 5-digit <b>code</b> has arrived in your Telegram <b>app</b> (or by SMS). Send it <b>right away</b>, it expires quickly.\n\n⚠️ Normally you should never give your Telegram code to anyone. You are sending it only now, because we have started your delivery. When the order is done, end the other sessions in Telegram → Settings → Devices.',
  ],
  ['Kod 5 ta raqamdan iborat bo‘lishi kerak, masalan: 12345', 'The code must have 5 digits, for example: 12345'],
  ['Telegram 2-bosqich parol', 'Telegram two-step password'],
  [
    'Akkauntingizda <b>2-bosqichli tasdiqlash (cloud password)</b> yoqilgan bo‘lsa, Telegram hozir shu <b>parolni</b> so‘rayapti. Uni yuboring.\n\nAgar bunday parolingiz bo‘lmasa, pastdagi tugmani bosing.\n\n⚠️ Bu — Telegramdagi 2-bosqich parolingiz, akkauntingiz PIN-kodi emas. Buyurtma tugagach, uni almashtirib qo‘yishingizni tavsiya qilamiz.',
    'If your account has <b>two-step verification (cloud password)</b>, Telegram is asking for that <b>password</b> now. Please send it.\n\nIf you don’t have one, tap the button below.\n\n⚠️ This is your Telegram two-step verification password, not the passcode of the app. We recommend changing it when the order is done.',
  ],
  ['Parolni bitta qatorda yuboring (1–256 belgi).', 'Send the password on one line (1–256 characters).'],
  ['Supercell kod', 'Supercell code'],
  ['Emailingizga kelgan 6 xonali <b>Supercell ID kodini</b> darhol yuboring. Kod tez eskiradi.', 'Send the 6-digit <b>Supercell ID code</b> from your email right away. It expires quickly.'],
  [
    `🔐 <b>Buyurtma {0}</b>

Admin akkauntingizga kirmoqda. Yetkazish uchun 2 narsa kerak:

1️⃣ <b>Kirish kodi</b> — Telegram ilovangizga (yoki SMS orqali) kelgan 5 xonali kod. Uni shu yerga yozsangiz ham bo‘ladi.
2️⃣ <b>2-bosqichli parol</b> — akkauntingizda shunday parol bo‘lsa, tugma orqali yuboring. Bo‘lmasa, «Menda bunday parol yo‘q» tugmasini bosing.

🔐 Hammasi shifrlanadi, faqat admin ko‘radi va buyurtma tugashi bilan o‘chadi.`,
    `🔐 <b>Order {0}</b>

The admin is logging in to your account. Two things are needed for the delivery:

1️⃣ <b>Login code</b> — the 5-digit code sent to your Telegram app (or by SMS). You can simply type it here.
2️⃣ <b>Two-step verification password</b> — if your account has one, send it with the button. If not, tap “I don’t have this password”.

🔐 Everything is encrypted, only the admin can see it, and it is deleted once the order is finished.`,
  ],
  ['Bu so‘rov eskirgan.', 'This request has expired.'],
  ['Bu so‘rov eskirgan. Kerak bo‘lsa, admin qayta so‘raydi.', 'This request has expired. The admin will ask again if needed.'],

  // --- Roblox: approving the login, picking the games
  ['Roblox kirishini tasdiqlash', 'Approve the Roblox login'],
  [
    `📲 <b>Buyurtma {0}: kirishni tasdiqlang</b>

Admin hozir buyurtmangizni bajarish uchun Roblox akkauntingizga kiryapti. Telefoningizda <b>Roblox ilovasini oching</b>: «Are you trying to log in to a new device?» degan oyna chiqadi.

1. <b>Approve</b> tugmasini bosing.
2. Shu yerga qaytib, pastdagi yashil tugmani bosing.

🔒 Faqat shu xabardan keyin, hozir chiqqan bitta oynani tasdiqlang. Bot so‘ramagan paytda chiqsa, <b>Deny</b> bosing va parolingizni almashtiring.`,
    `📲 <b>Order {0}: approve the login</b>

The admin is logging in to your Roblox account now to complete your order. <b>Open the Roblox app</b> on your phone: a window saying “Are you trying to log in to a new device?” will appear.

1. Tap <b>Approve</b>.
2. Come back here and tap the green button below.

🔒 Approve only the one window that appears now, after this message. If it appears when the bot has not asked, tap <b>Deny</b> and change your password.`,
  ],
  ['✅ «Approve»ni bosdim', '✅ I tapped “Approve”'],
  ['❓ Bunday oyna chiqmadi', '❓ No such window appeared'],
  ['✅ <b>Rahmat! Adminga xabar berdik.</b>\n\n{0}', '✅ <b>Thank you! We have told the admin.</b>\n\n{0}'],
  [
    `❓ <b>Oyna chiqmadimi?</b>

1. Roblox ilovasini to‘liq yopib, qayta oching.
2. Unda <b>shu buyurtmadagi akkauntga</b> kirganingizni tekshiring.
3. Oyna chiqsa, <b>Approve</b> tugmasini bosing va bu yerga qaytib tasdiqlang.

Adminga ham xabar berdik. U qayta kirib ko‘radi yoki sizdan kod so‘raydi.`,
    `❓ <b>No window?</b>

1. Close the Roblox app completely and open it again.
2. Check that you are logged in to the <b>account from this order</b>.
3. When the window appears, tap <b>Approve</b>, come back here and confirm.

We have told the admin too. They will try to log in again or ask you for a code.`,
  ],
  ['Roblox: 6 o‘yindan 3 tasini tanlash', 'Roblox: choose 3 of 6 games'],
  ['🎮 <b>Buyurtma {0}: qaysi o‘yinlarni o‘ynagansiz?</b>\n\nRoblox xavfsizlik uchun so‘rayapti. Rasmda 6 ta o‘yin bor (1–6).', '🎮 <b>Order {0}: which games have you played?</b>\n\nRoblox asks this for security. The picture shows 6 games (1–6).'],
  ['👇 Rasmdagi o‘yinlardan oxirgi 7 kunda <b>o‘zingiz o‘ynagan 3 tasini</b> tanlang:', '👇 From the picture, choose the <b>3 games you have played</b> in the last 7 days:'],
  ['Faqat 3 ta tanlang. Avval bittasini olib tashlang.', 'You can choose only 3. Remove one of them first.'],
  ['Avval aynan 3 ta o‘yinni tanlang.', 'Choose exactly 3 games first.'],
  ['✅ <b>Rahmat!</b> Tanlovingiz ({0}) adminga yuborildi.\n\n{1}', '✅ <b>Thank you!</b> Your choice ({0}) was sent to the admin.\n\n{1}'],

  // --- Reviews
  ['⭐ <b>Mijozlar fikri</b>', '⭐ <b>Customer reviews</b>'],
  ['Hali fikrlar yo‘q. Birinchi bo‘lib siz yozing!', 'No reviews yet. Be the first to write one!'],
  ['📊 O‘rtacha baho: <b>{0}</b> / 5 ({1} ta)', '📊 Average rating: <b>{0}</b> / 5 (ratings: {1})'],
  ['📊 Hali baho yo‘q', '📊 No ratings yet'],
  ['Mijoz', 'Customer'],
  ['⭐ <b>Xizmatimiz yoqdimi?</b>\n\n{0} buyurtmasini baholang 👇', '⭐ <b>Did you like our service?</b>\n\nRate order {0} 👇'],
  ['⭐ <b>Buyurtma {0}</b>\n\nXizmatimizni baholang 👇', '⭐ <b>Order {0}</b>\n\nRate our service 👇'],
  ['⭐ Baholash', '⭐ Rate'],
  ['✍️ Fikr yozish', '✍️ Write a review'],
  [
    `{0}
<b>Rahmat, bahoingiz saqlandi!</b>

✍️ Endi ikki og‘iz fikr yozing (500 belgigacha). Yozmasangiz ham bo‘ladi.

📢 Admin tasdiqlasa, fikringiz botda va @{1} kanalida <b>{2}</b> chiqadi. Parol, telefon yoki karta raqamini yozmang.`,
    `{0}
<b>Thank you, your rating is saved!</b>

✍️ Now write a few words (up to 500 characters). This is optional.

📢 Once the admin approves it, your review appears in the bot and in the @{1} channel <b>{2}</b>. Do not include a password, phone or card number.`,
  ],
  ['ismingizsiz', 'without your name'],
  ['ismingiz bilan', 'with your name'],
  ['👤 Ismim ko‘rinsin', '👤 Show my name'],
  ['🙈 Ismim ko‘rinmasin', '🙈 Hide my name'],
  ['⏭ Fikrsiz tugatish', '⏭ Finish without a review'],
  ['Fikr', 'Review'],
  ['{0} {1}–{2} ta belgidan iborat bo‘lishi kerak.', '{0}: {1}–{2} characters are required.'],
  ['✅ <b>Fikringiz uchun rahmat!</b>\n\n{0}', '✅ <b>Thank you for your review!</b>\n\n{0}'],
  ['Buyurtma bajarilgach baholaysiz.', 'You can rate the order once it is completed.'],
  ['Bu buyurtma allaqachon baholangan yoki hali bajarilmagan.', 'This order has already been rated or is not completed yet.'],
  ['Bu buyurtma uchun fikr allaqachon yuborilgan.', 'A review for this order has already been sent.'],

  // --- Problems
  ['Bu tugma eskirgan.', 'This button has expired.'],
  ['Bu tugma eskirgan. /start buyrug‘ini yuboring.', 'This button has expired. Please send /start.'],
  ['⌛️ Oldingi amal muddati tugagan. Qaytadan boshlang.', '⌛️ The previous action has timed out. Please start again.'],
  ['Avval joriy amalni yakunlang yoki /cancel yuboring.', 'Finish the current action first or send /cancel.'],
  ['Iltimos, matn yuboring.', 'Please send text.'],
  ['😔 Kutilmagan xatolik yuz berdi. Birozdan so‘ng qayta urinib ko‘ring.', '😔 Something went wrong. Please try again in a moment.'],
  ['Kutilmagan xatolik. Birozdan so‘ng urinib ko‘ring.', 'Something went wrong. Please try again in a moment.'],
  ['🐢 Juda tez! Bir necha soniya kuting.', '🐢 Too fast! Please wait a few seconds.'],
  ['Juda tez-tez buyurtma qilyapsiz. Biroz kuting.', 'You are placing orders too often. Please wait a little.'],
  ['Juda ko‘p urinish. Biroz kuting.', 'Too many attempts. Please wait a little.'],
  ['⛔️ Ruxsat yo‘q.', '⛔️ No access.'],
  ['⛔️ Sizda bu bo‘limga kirish huquqi yo‘q.', '⛔️ You do not have access to this section.'],
  ['🚫 Siz bloklangansiz. Sababini admindan so‘rang.', '🚫 You are blocked. Ask the admin for the reason.'],
  ['🚫 <b>Siz bloklangansiz</b> va botdan foydalana olmaysiz.\n\nXato deb hisoblasangiz, <a href="tg://user?id={0}">adminga</a> yozing.', '🚫 <b>You are blocked</b> and cannot use the bot.\n\nIf you think this is a mistake, message the <a href="tg://user?id={0}">admin</a>.'],
  ['Akkauntingiz bloklangan. Admin bilan bog‘laning.', 'Your account is blocked. Please contact the admin.'],
  ['✅ Siz blokdan chiqarildingiz. Botdan yana foydalanishingiz mumkin: /start', '✅ You have been unblocked. You can use the bot again: /start'],
  ['Ma’lumot noto‘g‘ri yuborildi.', 'The data was not sent correctly.'],
  ['Buyurtmani qaytadan boshlang.', 'Please start the order again.'],
  ['Savat bo‘sh yoki juda katta.', 'The cart is empty or too large.'],
  ['Savat ma’lumotlari noto‘g‘ri. Savatni qaytadan oching.', 'The cart data is not valid. Please open the cart again.'],
  ['Narx yoki mahsulot o‘zgardi. Savatni qaytadan oching.', 'A price or product has changed. Please open the cart again.'],
  ['Rasm topilmadi.', 'Picture not found.'],
  ['Rasmni yuklab bo‘lmadi.', 'The picture could not be loaded.'],
]);
