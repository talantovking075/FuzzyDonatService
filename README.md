# FUZZY PAY

A Telegram bot shop for game top-ups and digital products. Customers order and the Super Admin manages the
whole shop inside Telegram. The interface is in Uzbek (Latin). There is also an optional
[Mini App](#mini-app): the same shop as a web page inside Telegram, served by the same server.

> **Payments are checked by hand.** Customers transfer money to the shop's card and send a picture of the receipt; the
> admin confirms it and delivers the order. Until the admin enters a card, the bot runs in DEMO mode and takes orders
> without payment. See [Payments](#payments).

## Setup

You need Node.js 24+, a bot token from [@BotFather](https://t.me/BotFather), your numeric Telegram ID
(ask [@userinfobot](https://t.me/userinfobot)) and a [MongoDB Atlas](https://www.mongodb.com/atlas) cluster (the free tier works).

In Atlas, create a database user and allow access under **Network Access**. Railway has no fixed outgoing IP address by
default, so allow `0.0.0.0/0` there and use a long random database password.

```bash
npm install
```

```bash
cp .env.example .env
```

Fill in `.env`, then:

```bash
npm run dev
```

| Variable | Required | Meaning |
| --- | --- | --- |
| `BOT_TOKEN` | yes | Token from @BotFather |
| `MONGODB_URI` | yes | Atlas connection string, including the database name (`…mongodb.net/fuzzy_pay?…`) |
| `ADMIN_TELEGRAM_ID` | yes | Numeric ID of the only Super Admin |
| `PAYMENT_DETAILS` | no | Card shown to customers, `\|` starts a new line. A new or changed value is applied once at the next start; later changes in `/admin` stay |
| `PORT` | no | Port for the health check, the Mini App API and its static files, default `3000` |
| `WEBAPP_URL` | no | Public `https://` address of this server (the Railway domain). Set it to turn on the [Mini App](#mini-app); without it the Mini App is not offered |
| `NODE_ENV` | no | `production` on the server |

| Script | |
| --- | --- |
| `npm run dev` | Start and restart on file changes |
| `npm start` | Start |
| `npm run seed` | Add missing categories and products. Never changes a price. The bot does the same on every start, so this is optional |
| `npm test` | Tests. The end-to-end part needs `TEST_MONGODB_URI`, a throwaway replica set (it creates and drops `fuzzy_pay_test_*` databases) |

A local MongoDB must run as a replica set, because price and status changes use transactions. Atlas always does.

**The admin has to send `/start` to the bot once**, otherwise Telegram does not let the bot write to them.

## Deploying to Railway

1. Push this repository to GitHub and create a Railway service from it.
2. Set `BOT_TOKEN`, `MONGODB_URI`, `ADMIN_TELEGRAM_ID` and `NODE_ENV=production` in **Variables**. Railway sets `PORT` itself.
3. Deploy. `railway.json` starts the bot and configures the `/health` check. On its first start the bot fills the catalog itself.
4. Recommended: in the service's deploy settings give the old deployment about 20 seconds to drain, so it can shut down cleanly.

Keep **one replica**. If two instances overlap anyway (during every deployment), a lock in MongoDB makes the new one wait
until the old one has stopped. After a crash the lock expires within 30 seconds. The lock works per database: do not run
the bot locally with the production token.

## Before real sales

- The seeded prices were checked by the project owner on 2026-12-22. Prices that nobody checked are marked ⚠️ in
  `/admin` → 📦 Mahsulotlar, where the admin can confirm or change them.
- The standalone Standoff 2 **Battle Pass** is not in the catalog, because its price is not confirmed. Add it in the admin panel.
- A customer can be banned from an order or in `/admin` → 👥 Mijozlar (`User.bannedAt`; `isBlocked` means that the
  customer stopped the bot). Their open orders stay and have to be settled by the admin.
- The rules (📜 Qoidalar) are edited in `/admin` → 📋 Qoidalar.
- The "Biz haqimizda" text is the `about_text` value in the `settings` collection.

## Payments

The admin enters the card in `/admin` → 💳 To‘lov ma’lumotlari. From then on:

1. The customer confirms the cart, sees the card and the total, and sends the receipt as a photo or PDF.
2. The admin gets the receipt with the order, **checks in the bank app that the money arrived** and presses
   *Pul tushdi, tasdiqlash* or *Pul tushmagan* (the customer can then send another receipt). A picture that was already
   used for another order is flagged, but an edited one is not: only the bank account is proof.
3. Refunds are made by hand.

The bot never asks for card PINs, CVV or bank codes.

## Telegram Stars and Premium by login

All Telegram Stars and Premium orders are delivered by logging in to the customer's own account (a one-time migration,
`migration:telegram-login`, moves the seeded products from the username field to **Telegram raqam**; the admin can still
switch a single product back under 👤 *Mijoz ma'lumoti*).

Flow:

1. When the order starts the customer sends the account's **phone number**, after a clear warning that the account will
   be logged in to and that a code and a two-step password may be asked for.
2. The admin enters the phone in Telegram, then presses one button, **🔓 Kirdim — kod va parol so'rash**.
3. The customer gets a single message asking for the **5-digit login code** and the **two-step (cloud) password**, with
   a **«Menda bunday parol yo'q»** button for accounts without one.

Both secrets are encrypted, expire on their own and are erased when the order ends, like the Roblox data.

> **The login route is far riskier than a game login.** The Telegram code and cloud password give full access to the
> account: private chats, contacts, and any other service that verifies through that number. Telegram itself tells users
> never to share login codes. Use it only for the customer's own account, with their understanding, and keep the admin
> Telegram account and the server locked down. The customer is told to end other sessions and change the cloud password
> once the order is done.

## Reminders and reviews

- An unpaid order is reminded after 1 hour and cancelled after 2 days (at least a day after the reminder). A receipt that the
  admin has not looked at for 15 minutes is reminded once. Times are in `REMINDERS` in `src/config/constants.js`.
- A completed order can be rated with 1–5 stars and a text. The average counts every rating. A text is only shown after the
  admin approved it in `/admin` → ⭐ Fikrlar; it is then also posted to the first channel in `src/config/channels.js`.
  **The bot must be an admin of that channel** with the right to post messages. Customers can hide their name.

## Login data

Two deliveries need access to the customer's account: a Roblox password (asked after the username, before
the payment) and a Supercell ID code
(requested by the admin with a button). Rules in `src/config/secretFields.js`:

- encrypted with AES-256-GCM; the key is derived from `BOT_TOKEN`, so a leaked database alone is useless. Replacing the
  token makes stored values unreadable, the admin then asks the customer again;
- the customer's message is deleted from the chat, the admin sees the value in a message that disappears after 2 minutes,
  and every view is logged (without the value);
- the admin can also request the Roblox login code (two-step verification) with a button;
- a requested code is accepted from the button, or simply typed into the chat. The button stays on the order until the code
  arrives, and an old value is only forgotten once the customer was reached;
- a Roblox account can be protected in several ways. The admin opens 🛡 *Roblox tasdiqlash so‘rayapti* and picks what the login
  screen shows: approval on the phone, a code by email, an authenticator code or a saved backup code. The customer gets matching
  instructions and can answer that there is no such code. A passkey or security key cannot be passed on, another way has to be
  chosen on the login screen. See [Roblox's help](https://en.help.roblox.com/hc/articles/212459863);
- for Roblox's "Which experiences have you joined in the last 7 days?" the admin opens 🎮 *Experiences*, sends a screenshot
  of the six games, and the customer taps the three they have played; the chosen numbers come back to the admin;
- for "Are you trying to log in to a new device?" (approval on the phone)
  the customer gets a picture of that screen and answers with a button within 15 minutes; the admin is told the answer. It
  is the customer's word, the bot cannot see what Roblox recorded;
- a Supercell code expires after 30 minutes, a Roblox code after 15 minutes, a password after 3 days;
- when an order is completed or cancelled, the login data **and** the account data (ID, username, email) are erased. A
  completed order also loses the reference to its receipt; only a fingerprint stays, to recognize a reused receipt.

This limits the damage of a leak, it does not remove it: whoever controls the admin's Telegram account or the Railway
project can read the data of open orders. Protect both with two-step verification. Sharing passwords also violates the
terms of Roblox and Supercell, so accounts may be restricted.

Providers live in `src/services/payment/`. Before adding an automatic one:

- check the provider's documentation and that your business is eligible to use it;
- verify the signature of every callback, and compare order, amount and currency with the database on the server;
- store the provider's transaction ID with a unique index, so a repeated callback changes nothing;
- set `paymentStatus: 'paid'` only from such a verified callback;
- keep the keys in environment variables.

## Mini App

The same shop as a web page that opens inside Telegram: browse the catalog, fill a cart, place an order,
upload the payment receipt and follow **Buyurtmalarim** — all without leaving Telegram. It is additive; the bot
chat keeps working exactly as before.

To turn it on, set `WEBAPP_URL` to this server's public `https://` address (the Railway domain). On the next
start the bot points its chat **menu button** at the Mini App for every user, and the main menu shows a
**🛍 Do‘konni ochish (ilova)** button. You can also set the same URL by hand in
[@BotFather](https://t.me/BotFather) → *Bot Settings* → *Menu Button*.

How it is built:

- The Express server (`src/server.js`) serves the static front-end from `public/` and a small JSON API from
  `src/api/`. No separate host is needed.
- Every API request carries Telegram's signed `initData`. The server recomputes the HMAC with the bot token
  (`src/utils/initData.js`) and rejects anything whose signature or age is wrong. **The bot token never reaches
  the browser.** Requests are rate-limited per user and the signature expires after 24 hours.
- The API reuses the bot's own services: the catalog, the order state machine, idempotency, the price-change
  check and the receipt pipeline are the same code, so the Mini App and the bot can never disagree. A receipt
  uploaded in the Mini App is sent to Telegram to obtain a `file_id`, then goes through the usual admin review.
- **Login data stays in the bot chat on purpose.** Passwords, one-time codes, the Roblox phone approval and the
  "which experiences" screen are encrypted and short-lived; the Mini App only shows that such a step is pending
  and offers a button to continue in the chat.

## Languages

Customers use the bot and the Mini App in Uzbek, Russian or English. They choose with the last buttons of the main
menu or at the top of the Mini App; until then customers with a Russian Telegram see Russian, everybody else Uzbek. The admin panel is always Uzbek.

The texts in the code are Uzbek and marked with `t`; the translations are in `src/locales/` (bot, server)
and `public/ru.js`, `public/en.js` (Mini App). `tests/i18n.test.js` fails if one is missing. Texts the admin writes (category descriptions,
rules, broadcasts) are shown as written.

## How it works

```
src/
  server.js      process lifecycle: health check + Mini App server, database, polling lock, polling, shutdown
  bot.js         middleware order and handler registration
  api/           the Mini App's signed HTTP API and its JSON serializers
  config/        environment, constants, database, customer information types and their validation
  models/        Mongoose schemas and indexes
  services/      business rules and database access (no Telegram formatting)
  handlers/      one file per part of the interface
  keyboards/     inline keyboards; callback data prefixes are explained in common.keyboard.js
  middlewares/   admin guard, user registration, rate limit, conversation state, errors
  seeds/         initial catalog
  assets/        welcome picture
public/          the Mini App front-end (static HTML, CSS and JS)
```

- **Orders** are created from current database values. If a price changed while the customer was ordering, they see the new
  price and confirm again. Name, amount and price are immutable snapshots.
- **Cart:** up to 10 different products, 20 of each. It is stored in MongoDB for 7 days and never contains prices.
- **Duplicates** are impossible: each confirmation screen has a token with a unique index in `orders`.
- **Statuses:** `pending → confirmed → processing → completed`; every unfinished order can be cancelled. Completed and
  cancelled are final.
- **Welcome picture:** `src/assets/welcome.jpg`. Replace the file to change it (JPEG, under 10 MB).
- **Conversations** are stored in MongoDB (`sessions`), survive restarts and expire after 30 minutes.
- **Deleting** a category or product only hides it, so order history stays intact.
- **Broadcasts** run in the background in batches. If a restart interrupts one, the admin gets a button to continue it.
- Three collections were added to the seven in the specification: `carts`, `sessions` and `broadcasts`.
