# FUZZY PAY

A Telegram bot shop for game top-ups and digital products. Customers order and the Super Admin manages the
whole shop inside Telegram. The interface is in Uzbek (Latin). There is no website and no Mini App.

> **DEMO mode.** The bot accepts orders but takes no payments and delivers nothing automatically.
> The admin processes every order by hand. See [Payments](#payments).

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
| `PORT` | no | Health-check port, default `3000` |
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
- The "Biz haqimizda" text is the `about_text` value in the `settings` collection.

## Payments

Payment providers live in `src/services/payment/`; today there is only `demo`, which never marks an order as paid. Before
adding a real one (`PAYMENT_PROVIDER`):

- check the provider's documentation and that your business is eligible to use it;
- verify the signature of every callback, and compare order, amount and currency with the database on the server;
- store the provider's transaction ID with a unique index, so a repeated callback changes nothing;
- set `paymentStatus: 'paid'` only from such a verified callback;
- keep the keys in environment variables.

## How it works

```
src/
  server.js      process lifecycle: health check, database, polling lock, polling, graceful shutdown
  bot.js         middleware order and handler registration
  config/        environment, constants, database, customer information types and their validation
  models/        Mongoose schemas and indexes
  services/      business rules and database access (no Telegram formatting)
  handlers/      one file per part of the interface
  keyboards/     inline keyboards; callback data prefixes are explained in common.keyboard.js
  middlewares/   admin guard, user registration, rate limit, conversation state, errors
  seeds/         initial catalog
```

- **Orders** are created from current database values. If a price changed while the customer was ordering, they see the new
  price and confirm again. Name, amount and price are immutable snapshots.
- **Duplicates** are impossible: each confirmation screen has a token with a unique index in `orders`.
- **Statuses:** `pending → confirmed → processing → completed`; every unfinished order can be cancelled. Completed and
  cancelled are final.
- **Conversations** are stored in MongoDB (`sessions`), survive restarts and expire after 30 minutes.
- **Deleting** a category or product only hides it, so order history stays intact.
- **Broadcasts** run in the background in batches. If a restart interrupts one, the admin gets a button to continue it.
- Two collections were added to the seven in the specification: `sessions` and `broadcasts`.
