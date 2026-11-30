try { require('dotenv').config(); } catch (e) {}
const express = require('express');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const BOT_TOKEN = process.env.BOT_TOKEN || '';
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ========== SIMPLE JSON DB ==========
const DB_FILE = path.join(__dirname, 'data.json');

function loadDB() {
  try {
    if (fs.existsSync(DB_FILE)) {
      return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    }
  } catch (e) {}
  return { users: {}, referrals: [], spins: [] };
}

function saveDB(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

let db = loadDB();

// ========== LEVELS ==========
const LEVELS = [
  { name: 'Rookie',   min: 0,       forFriend: 1000,  premium: 1500 },
  { name: 'Bronze',   min: 10000,   forFriend: 1500,  premium: 2250 },
  { name: 'Silver',   min: 25000,   forFriend: 2250,  premium: 3375 },
  { name: 'Gold',     min: 50000,   forFriend: 3375,  premium: 5063 },
  { name: 'Platinum', min: 100000,  forFriend: 5063,  premium: 7595 },
  { name: 'Diamond',  min: 200000,  forFriend: 7594,  premium: 11391 },
  { name: 'Master',   min: 400000,  forFriend: 11391, premium: 17087 },
  { name: 'Legend',   min: 800000,  forFriend: 17086, premium: 25629 }
];

function getLevel(balance) {
  let current = LEVELS[0];
  for (const lvl of LEVELS) {
    if (balance >= lvl.min) current = lvl;
  }
  return current;
}

function getNextLevel(balance) {
  for (const lvl of LEVELS) {
    if (balance < lvl.min) return lvl;
  }
  return null;
}

// ========== TELEGRAM AUTH ==========
function validateInitData(initData) {
  if (!BOT_TOKEN || !initData) return null;
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    params.delete('hash');
    const dataCheckString = Array.from(params.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join('\n');
    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
    const calculated = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
    if (calculated !== hash) return null;
    return JSON.parse(params.get('user') || '{}');
  } catch (e) {
    return null;
  }
}

// ========== USER HELPERS ==========
function getOrCreateUser(tgUser, refCode = null) {
  const id = String(tgUser.id);
  let user = db.users[id];
  const now = Date.now();

  if (!user) {
    const referralCode = 'RAJ' + id.slice(-6) + Math.random().toString(36).slice(2, 5).toUpperCase();
    user = {
      id,
      username: tgUser.username || null,
      first_name: tgUser.first_name || 'Player',
      balance: 0,
      energy: 100,
      max_energy: 100,
      per_tap: 1,
      per_hour: 0,
      level: 'Rookie',
      is_premium: false,
      spins: 1,
      referral_code: referralCode,
      referred_by: refCode || null,
      total_earned: 0,
      last_energy_update: now,
      created_at: now
    };
    db.users[id] = user;

    // Referral reward
    if (refCode) {
      const referrer = Object.values(db.users).find(u => u.referral_code === refCode);
      if (referrer) {
        const reward = referrer.is_premium ? 25000 : 5000;
        referrer.balance += reward;
        referrer.total_earned += reward;
        db.referrals.push({
          referrer_id: referrer.id,
          referred_id: id,
          reward,
          created_at: now
        });
      }
    }
    saveDB(db);
  }

  // Energy regen ~1 per 30s
  const elapsed = Math.floor((now - (user.last_energy_update || now)) / 30000);
  if (elapsed > 0 && user.energy < user.max_energy) {
    user.energy = Math.min(user.max_energy, user.energy + elapsed);
    user.last_energy_update = now;
    saveDB(db);
  }

  // Update level
  const lvl = getLevel(user.balance);
  if (lvl.name !== user.level) {
    user.level = lvl.name;
    saveDB(db);
  }

  return user;
}

// ========== ROUTES ==========
app.post('/api/user', (req, res) => {
  const { initData, ref } = req.body;
  let tgUser = validateInitData(initData);
  if (!tgUser) {
    // Local / demo fallback
    tgUser = { id: 123456789, username: 'rajplayer', first_name: 'Raj Player' };
  }

  const user = getOrCreateUser(tgUser, ref);
  const nextLvl = getNextLevel(user.balance);

  res.json({
    id: user.id,
    username: user.username,
    first_name: user.first_name,
    balance: user.balance,
    energy: user.energy,
    max_energy: user.max_energy,
    per_tap: user.per_tap + (user.is_premium ? 2 : 0),
    per_hour: user.per_hour,
    level: user.level,
    is_premium: !!user.is_premium,
    spins: user.spins,
    referral_code: user.referral_code,
    total_earned: user.total_earned,
    to_next_level: nextLvl ? nextLvl.min - user.balance : 0,
    next_level_name: nextLvl ? nextLvl.name : 'MAX',
    levels: LEVELS
  });
});

app.post('/api/tap', (req, res) => {
  const { initData, count = 1 } = req.body;
  let tgUser = validateInitData(initData);
  if (!tgUser) tgUser = { id: 123456789 };

  const user = getOrCreateUser(tgUser);
  const taps = Math.min(Number(count) || 1, user.energy, 50);
  if (taps <= 0) return res.json({ success: false, error: 'No energy' });

  const perTap = user.per_tap + (user.is_premium ? 2 : 0);
  const earned = taps * perTap;

  user.balance += earned;
  user.energy -= taps;
  user.total_earned += earned;
  user.last_energy_update = Date.now();
  saveDB(db);

  res.json({ success: true, earned, balance: user.balance, energy: user.energy });
});

app.post('/api/spin', (req, res) => {
  const { initData } = req.body;
  let tgUser = validateInitData(initData);
  if (!tgUser) tgUser = { id: 123456789 };

  const user = getOrCreateUser(tgUser);
  if (user.spins <= 0) return res.json({ success: false, error: 'No spins left' });

  const segments = [
    { id: 'x', label: 'Nothing', reward: 0, weight: 15 },
    { id: 'battery', label: 'Energy +50', reward: 0, energy: 50, weight: 20 },
    { id: 'hand', label: 'Per Tap +1', reward: 0, per_tap: 1, weight: 10 },
    { id: 'watch', label: '500 $RAJ', reward: 500, weight: 18 },
    { id: 'lightning', label: '1000 $RAJ', reward: 1000, weight: 12 },
    { id: 'coin', label: '2500 $RAJ', reward: 2500, weight: 8 },
    { id: 'wheel', label: 'Extra Spin', reward: 0, spins: 1, weight: 10 },
    { id: 'premium', label: 'Premium Boost 5000', reward: 5000, weight: 7 }
  ];

  const totalWeight = segments.reduce((s, seg) => s + seg.weight, 0);
  let rand = Math.random() * totalWeight;
  let selected = segments[0];
  for (const seg of segments) {
    rand -= seg.weight;
    if (rand <= 0) { selected = seg; break; }
  }

  user.spins -= 1;
  if (selected.reward) {
    user.balance += selected.reward;
    user.total_earned += selected.reward;
  }
  if (selected.energy) user.energy = Math.min(user.max_energy, user.energy + selected.energy);
  if (selected.per_tap) user.per_tap += selected.per_tap;
  if (selected.spins) user.spins += selected.spins;

  db.spins.push({ user_id: user.id, reward: selected.id, amount: selected.reward || 0, at: Date.now() });
  saveDB(db);

  res.json({
    success: true,
    segment: selected.id,
    label: selected.label,
    reward: selected.reward || 0,
    balance: user.balance,
    energy: user.energy,
    spins: user.spins,
    per_tap: user.per_tap + (user.is_premium ? 2 : 0)
  });
});

app.post('/api/buy-premium', (req, res) => {
  const { method } = req.body;
  res.json({
    success: true,
    message: method === 'stars'
      ? 'Create Telegram Stars invoice via Bot API (100 XTR). See README.'
      : 'Integrate TonConnect for 1 TON payment. See README.',
    invoice_link: null
  });
});

app.get('/api/friends/:userId', (req, res) => {
  const refs = db.referrals.filter(r => r.referrer_id === req.params.userId);
  const total = refs.reduce((s, r) => s + r.reward, 0);
  res.json({ friends: refs, total_earned: total });
});

app.get('/api/levels', (req, res) => res.json(LEVELS));
app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`🚀 Raj Mini App running on http://localhost:${PORT}`);
});
