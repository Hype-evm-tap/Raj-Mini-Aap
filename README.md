# Raj Mini App ($RAJ)

Real Telegram Mini App – Tap-to-Earn + Spin + Levels + Referrals + OG Pass + Admin Panel.

## Already Configured

- **BOT_TOKEN**: set
- **ADMIN_IDS**: 8990854464 (only you can open Admin Panel)
- **TON Receive Address**: UQAmNEgAkUaJFRKF0wLeqrbKbpGlTtdTWzT_YoCEowW-ob2c
- TonConnect + Telegram Stars payments ready

## Deploy on Railway (5 minutes)

1. Upload this folder to a **private** GitHub repo
2. Go to https://railway.app → New Project → Deploy from GitHub
3. Add Variables (recommended even though defaults exist):
   ```
   BOT_TOKEN=9179636275:AAHRMtrnlHIQSnqB_H-DFyXROoPEA-CkFy8
   ADMIN_IDS=8990854464
   ```
4. After deploy, copy your Railway URL (e.g. https://xxx.up.railway.app)
5. Open @BotFather:
   - `/setmenubutton` → choose your bot → set Web App URL = your Railway URL
   - `/mybots` → Bot Settings → Payments → enable if needed for Stars
6. Open the bot in Telegram and test

## Admin Panel (only your ID)

- Long-press the orange avatar circle (top right), **OR**
- Triple-tap on your level name (Rookie / etc.)

You can:
- See all users + balances
- Edit any user’s $RAJ / spins
- Give premium
- Give $RAJ + spins to any user ID

## Local run

```bash
npm install
npm start
```

Open http://localhost:3000

## TonConnect manifest

After you get Railway URL, edit `public/tonconnect-manifest.json` and put the real URL (optional but recommended).

## Security note

Keep the GitHub repo **private**. The bot token is inside the project.
