try { require('dotenv').config(); } catch (e) {}
const express = require('express');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const BOT_TOKEN = process.env.BOT_TOKEN || '9179636275:AAHRMtrnlHIQSnqB_H-DFyXROoPEA-CkFy8';
const ADMIN_IDS = (process.env.ADMIN_IDS || '8990854464').split(',').map(s => s.trim());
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
  const { method, tx } = req.body;
  let tgUser = validateInitData(req.body.initData);
  if (!tgUser) tgUser = { id: 123456789 };
  const user = getOrCreateUser(tgUser);
  if (method === 'ton' && tx) {
    user.is_premium = true;
    user.spins = (user.spins || 0) + 20;
    user.per_tap = (user.per_tap || 1) + 2;
    saveDB(db);
    return res.json({ success: true, message: 'OG Pass activated (TON)' });
  }
  res.json({ success: true, message: 'Payment recorded' });
});

// Real Telegram Stars invoice
app.post('/api/create-stars-invoice', async (req, res) => {
  const { amount = 100 } = req.body;
  if (!BOT_TOKEN) {
    return res.json({ success: false, message: 'BOT_TOKEN not set on server' });
  }
  try {
    const payload = {
      title: 'Raj OG Pass',
      description: 'Unlock 2x hourly, +2 per tap, 20 spins, premium badge and more',
      payload: 'og_pass_' + Date.now(),
      currency: 'XTR',
      prices: [{ label: 'OG Pass', amount: Number(amount) }]
    };
    const response = await fetch('https://api.telegram.org/bot' + BOT_TOKEN + '/createInvoiceLink', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (data.ok && data.result) {
      return res.json({ success: true, invoice_link: data.result });
    }
    res.json({ success: false, message: data.description || 'Failed to create invoice' });
  } catch (e) {
    res.json({ success: false, message: e.message });
  }
});

app.get('/api/friends/:userId', (req, res) => {
  const refs = db.referrals.filter(r => r.referrer_id === req.params.userId);
  const total = refs.reduce((s, r) => s + r.reward, 0);
  res.json({ friends: refs, total_earned: total });
});

app.get('/api/levels', (req, res) => res.json(LEVELS));
app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));


// ========== ADMIN ==========
function isAdmin(tgUser) {
  if (!tgUser || !tgUser.id) return false;
  return ADMIN_IDS.includes(String(tgUser.id));
}

app.post('/api/admin/check', (req, res) => {
  let tgUser = validateInitData(req.body.initData);
  if (!tgUser) tgUser = { id: 123456789 };
  res.json({ isAdmin: isAdmin(tgUser) });
});

app.post('/api/admin/stats', (req, res) => {
  let tgUser = validateInitData(req.body.initData);
  if (!tgUser) tgUser = { id: 123456789 };
  if (!isAdmin(tgUser)) return res.status(403).json({ error: 'Forbidden' });

  const users = Object.values(db.users);
  const totalBalance = users.reduce((s, u) => s + (u.balance || 0), 0);
  const premiumCount = users.filter(u => u.is_premium).length;
  const totalSpins = users.reduce((s, u) => s + (u.spins || 0), 0);

  res.json({
    totalUsers: users.length,
    totalBalance,
    premiumCount,
    totalSpins,
    totalReferrals: db.referrals.length,
    totalSpinsDone: db.spins.length
  });
});

app.post('/api/admin/users', (req, res) => {
  let tgUser = validateInitData(req.body.initData);
  if (!tgUser) tgUser = { id: 123456789 };
  if (!isAdmin(tgUser)) return res.status(403).json({ error: 'Forbidden' });

  const users = Object.values(db.users).map(u => ({
    id: u.id,
    username: u.username,
    first_name: u.first_name,
    balance: u.balance,
    energy: u.energy,
    spins: u.spins,
    level: u.level,
    is_premium: u.is_premium,
    per_tap: u.per_tap,
    total_earned: u.total_earned,
    referral_code: u.referral_code,
    created_at: u.created_at
  })).sort((a, b) => (b.balance || 0) - (a.balance || 0));

  res.json({ users });
});

app.post('/api/admin/update-user', (req, res) => {
  let tgUser = validateInitData(req.body.initData);
  if (!tgUser) tgUser = { id: 123456789 };
  if (!isAdmin(tgUser)) return res.status(403).json({ error: 'Forbidden' });

  const { targetId, balance, energy, spins, is_premium, per_tap } = req.body;
  const target = db.users[String(targetId)];
  if (!target) return res.json({ success: false, error: 'User not found' });

  if (balance !== undefined) target.balance = Number(balance);
  if (energy !== undefined) target.energy = Number(energy);
  if (spins !== undefined) target.spins = Number(spins);
  if (is_premium !== undefined) target.is_premium = !!is_premium;
  if (per_tap !== undefined) target.per_tap = Number(per_tap);

  // update level
  const lvl = getLevel(target.balance);
  target.level = lvl.name;
  saveDB(db);

  res.json({ success: true, user: target });
});

app.post('/api/admin/give', (req, res) => {
  let tgUser = validateInitData(req.body.initData);
  if (!tgUser) tgUser = { id: 123456789 };
  if (!isAdmin(tgUser)) return res.status(403).json({ error: 'Forbidden' });

  const { targetId, balance = 0, spins = 0, energy = 0 } = req.body;
  const target = db.users[String(targetId)];
  if (!target) return res.json({ success: false, error: 'User not found' });

  target.balance = (target.balance || 0) + Number(balance);
  target.spins = (target.spins || 0) + Number(spins);
  target.energy = Math.min(target.max_energy || 100, (target.energy || 0) + Number(energy));
  target.total_earned = (target.total_earned || 0) + Number(balance);

  const lvl = getLevel(target.balance);
  target.level = lvl.name;
  saveDB(db);

  res.json({ success: true, user: target });
});


app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`🚀 Raj Mini App running on http://localhost:${PORT}`);
});
