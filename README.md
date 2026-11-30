# Raj Mini App ($RAJ)

Telegram Mini App – Tap-to-Earn style game with Spin Wheel, Levels, Referrals, OG Pass and Airdrop system.

Branded for **Raj Coin**.

## Features

- Tap character to earn $RAJ (energy system)
- Spin wheel with 8 reward segments
- Ranking system: Rookie → Bronze → Silver → Gold → Platinum → Diamond → Master → Legend
- Friends / Referral rewards (5,000 normal / 25,000 Premium)
- Tasks page
- OG Pass (Premium) – Stars + TON payment ready
- Airdrop / TGE page + Wallet connect placeholder
- Full Telegram WebApp support (`initData` auth)

## Tech Stack

- **Frontend**: HTML + CSS + Vanilla JS + Telegram WebApp SDK
- **Backend**: Node.js + Express
- **Database**: Simple JSON file (easy to upgrade to PostgreSQL later)
- **Deploy**: Railway / Render / any Node host

## Quick Start (Local)

```bash
git clone <your-repo>
cd raj-mini-app
cp .env.example .env
# Edit .env → add BOT_TOKEN (optional for local testing)

npm install
npm start
```

Open: http://localhost:3000

## Deploy on Railway (Recommended)

1. Push this repo to GitHub
2. Go to [railway.app](https://railway.app) → New Project → Deploy from GitHub repo
3. Add Variables:
   - `BOT_TOKEN` = your Telegram bot token from @BotFather
   - `WEBAPP_URL` = the Railway public URL (you can add after first deploy)
4. Railway will auto-detect Node and run `npm start`
5. In @BotFather:
   - `/setmenubutton` → select your bot → set the Railway URL as Web App
   - Or use `/newapp` and link the Web App

## Telegram Bot Setup

1. Create bot with @BotFather → get `BOT_TOKEN`
2. Enable payments if you want Telegram Stars
3. For Stars invoices use Bot API `createInvoiceLink` (stub already in code)
4. For TON payments integrate TonConnect on frontend + verify on backend

## Environment Variables

```
BOT_TOKEN=123456:ABC-DEF...
PORT=3000          # Railway sets this automatically
WEBAPP_URL=https://your-app.up.railway.app
```

## Levels & Rewards

| Level     | Min $RAJ | Friend Bonus | Premium Bonus |
|-----------|----------|--------------|---------------|
| Rookie    | 0        | 1,000        | 1,500         |
| Bronze    | 10,000   | 1,500        | 2,250         |
| Silver    | 25,000   | 2,250        | 3,375         |
| Gold      | 50,000   | 3,375        | 5,063         |
| Platinum  | 100,000  | 5,063        | 7,595         |
| Diamond   | 200,000  | 7,594        | 11,391        |
| Master    | 400,000  | 11,391       | 17,087        |
| Legend    | 800,000  | 17,086       | 25,629        |

## Project Structure

```
raj-mini-app/
├── public/
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   └── assets/
├── server.js
├── package.json
├── .env.example
├── Procfile
└── README.md
```

## Notes

- This is a complete production-ready starter.
- For real production: add rate limiting, proper anti-cheat, and real payment verification.
- Replace character placeholders with your own AI-generated avatars.
- JSON DB is fine for start. Move to PostgreSQL when you scale.

Made for Railway + GitHub deployment.
