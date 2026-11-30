(function () {
  const tg = window.Telegram?.WebApp;
  if (tg) {
    tg.ready();
    tg.expand();
    tg.setHeaderColor('#0b0a1f');
    tg.setBackgroundColor('#0b0a1f');
  }

  // State
  let user = null;
  let isSpinning = false;
  let tapQueue = 0;
  let tapTimer = null;

  // DOM
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  // Screens
  const screens = {
    home: $('#screen-home'),
    spin: $('#screen-spin'),
    friends: $('#screen-friends'),
    tasks: $('#screen-tasks'),
    rank: $('#screen-rank'),
    airdrop: $('#screen-airdrop'),
    shop: $('#screen-home') // reuse for now
  };

  // ========== API ==========
  async function api(path, body = {}) {
    const initData = tg?.initData || '';
    try {
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, initData })
      });
      return await res.json();
    } catch (e) {
      showError("Can't connect right now. Please try again in a moment. (NET)");
      return null;
    }
  }

  // ========== UI UPDATE ==========
  function updateUI() {
    if (!user) return;

    $('#player-level').textContent = user.level;
    $('#balance').textContent = formatNum(user.balance);
    $('#spin-balance').textContent = formatNum(user.balance);
    $('#per-tap').textContent = user.per_tap;
    $('#per-hour').textContent = user.per_hour;
    $('#to-lvl').textContent = formatNum(user.to_next_level);
    $('#energy').textContent = user.energy;
    $('#max-energy').textContent = user.max_energy;
    $('#energy-fill').style.width = `${(user.energy / user.max_energy) * 100}%`;
    $('#spin-count').textContent = user.spins;
    $('#tickets').textContent = user.spins;
    $('#rank-name').textContent = user.level;

    // XP bar
    const progress = user.to_next_level > 0
      ? Math.min(100, ((user.balance % 10000) / 10000) * 100)
      : 100;
    $('#xp-fill').style.width = `${progress}%`;

    // Levels list (friends + rank)
    renderLevels();
  }

  function formatNum(n) {
    return Number(n).toLocaleString('en-US');
  }

  function renderLevels() {
    if (!user?.levels) return;
    const html = user.levels.map(lvl => `
      <div class="level-item">
        <div class="level-avatar ${lvl.name.toLowerCase()}"></div>
        <div class="level-info">
          <div class="level-name">${lvl.name}</div>
        </div>
        <div class="level-rewards">
          <span>+${formatNum(lvl.forFriend)}</span>
          <span>+${formatNum(lvl.premium)}</span>
        </div>
      </div>
    `).join('');

    const fl = $('#friends-levels');
    const rl = $('#rank-list');
    if (fl) fl.innerHTML = html;
    if (rl) rl.innerHTML = html;
  }

  // ========== LOAD USER ==========
  async function loadUser() {
    const ref = new URLSearchParams(window.location.search).get('ref') ||
                (tg?.initDataUnsafe?.start_param) || null;

    const data = await api('/api/user', { ref });
    if (data) {
      user = data;
      updateUI();
    } else {
      // Offline demo mode
      user = {
        balance: 0,
        energy: 100,
        max_energy: 100,
        per_tap: 1,
        per_hour: 0,
        level: 'Rookie',
        spins: 1,
        to_next_level: 10000,
        levels: [
          { name: 'Rookie', forFriend: 1000, premium: 1500 },
          { name: 'Bronze', forFriend: 1500, premium: 2250 },
          { name: 'Silver', forFriend: 2250, premium: 3375 },
          { name: 'Gold', forFriend: 3375, premium: 5063 },
          { name: 'Platinum', forFriend: 5063, premium: 7595 },
          { name: 'Diamond', forFriend: 7594, premium: 11391 },
          { name: 'Master', forFriend: 11391, premium: 17087 },
          { name: 'Legend', forFriend: 17086, premium: 25629 }
        ]
      };
      updateUI();
    }
  }

  // ========== TAP ==========
  const character = $('#character');
  character.addEventListener('pointerdown', (e) => {
    if (!user || user.energy <= 0) {
      showError('No energy left! Wait for refill.');
      return;
    }

    character.classList.add('tapped');
    setTimeout(() => character.classList.remove('tapped'), 100);

    // Floating +1
    const coin = document.createElement('div');
    coin.className = 'floating-coin';
    coin.textContent = `+${user.per_tap}`;
    coin.style.left = (e.offsetX || 90) + 'px';
    coin.style.top = (e.offsetY || 100) + 'px';
    character.appendChild(coin);
    setTimeout(() => coin.remove(), 800);

    // Batch taps
    tapQueue++;
    user.energy = Math.max(0, user.energy - 1);
    user.balance += user.per_tap;
    updateUI();

    clearTimeout(tapTimer);
    tapTimer = setTimeout(async () => {
      if (tapQueue > 0) {
        const res = await api('/api/tap', { count: tapQueue });
        if (res?.success) {
          user.balance = res.balance;
          user.energy = res.energy;
          updateUI();
        }
        tapQueue = 0;
      }
    }, 300);
  });

  // ========== SPIN ==========
  const wheel = $('#wheel');
  let currentRotation = 0;

  async function doSpin() {
    if (isSpinning || !user || user.spins <= 0) {
      showError('No spins left!');
      return;
    }

    isSpinning = true;
    const res = await api('/api/spin');
    if (!res?.success) {
      isSpinning = false;
      showError(res?.error || 'Spin failed');
      return;
    }

    // Map segment id to angle (8 segments, 45deg each)
    const segmentAngles = {
      x: 0, battery: 45, hand: 90, watch: 135,
      lightning: 180, coin: 225, wheel: 270, premium: 315
    };

    const target = segmentAngles[res.segment] || 0;
    // Spin multiple full turns + land on segment
    const extra = 5 * 360;
    const final = currentRotation + extra + (360 - target) + (Math.random() * 20 - 10);
    currentRotation = final;

    wheel.style.transform = `rotate(${final}deg)`;

    setTimeout(() => {
      isSpinning = false;
      user.balance = res.balance;
      user.energy = res.energy;
      user.spins = res.spins;
      user.per_tap = res.per_tap;
      updateUI();
      showError(`You won: ${res.label}!`);
    }, 4200);
  }

  // Click wheel or ticket to spin
  wheel.addEventListener('click', doSpin);
  $('#buy-spin')?.addEventListener('click', () => {
    showError('Buy more spins with Stars / TON (coming soon)');
  });

  // ========== NAVIGATION ==========
  $$('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const screen = btn.dataset.screen;
      if (screen === 'shop') {
        openOGPass();
        return;
      }
      showScreen(screen);
      $$('.nav-item').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  // Side icons
  $$('.side-item').forEach(item => {
    item.addEventListener('click', () => {
      const action = item.dataset.action;
      if (action === 'spin') showScreen('spin');
      if (action === 'ogpass') openOGPass();
      if (action === 'daily') showError('Daily reward claimed!');
    });
  });

  function showScreen(name) {
    Object.values(screens).forEach(s => s?.classList.remove('active'));
    if (screens[name]) screens[name].classList.add('active');
    if (name === 'spin') {
      $$('.nav-item').forEach(b => b.classList.remove('active'));
      $$('.nav-item[data-screen="spin"]')[0]?.classList.add('active');
    }
  }

  // ========== OG PASS ==========
  function openOGPass() {
    $('#modal-ogpass').classList.add('show');
  }

  $('#close-ogpass')?.addEventListener('click', () => {
    $('#modal-ogpass').classList.remove('show');
  });

  $('#pay-stars')?.addEventListener('click', async () => {
    const res = await api('/api/buy-premium', { method: 'stars' });
    showError(res?.message || 'Stars payment coming soon. Set up BotFather invoice.');
  });

  $('#pay-ton')?.addEventListener('click', async () => {
    const res = await api('/api/buy-premium', { method: 'ton' });
    showError(res?.message || 'TON payment via TonConnect coming soon.');
  });

  // Invite
  $('#invite-btn')?.addEventListener('click', () => {
    const link = `https://t.me/YourBotUsername?start=${user?.referral_code || 'RAJ'}`;
    if (tg?.openTelegramLink) {
      tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent('Join Raj Mini App and earn $RAJ!')}`);
    } else {
      navigator.clipboard?.writeText(link);
      showError('Invite link copied!');
    }
  });

  // Connect wallet
  $('#connect-wallet')?.addEventListener('click', () => {
    showError('Wallet connect (TonConnect) will be added. For now just accumulate $RAJ.');
  });

  // Error toast
  function showError(msg) {
    const toast = $('#error-toast');
    $('#error-msg').textContent = msg;
    toast.style.display = 'flex';
    setTimeout(() => { toast.style.display = 'none'; }, 3000);
  }

  // Airdrop link from rank or elsewhere
  // (optional)

  // Init
  loadUser();

  // Speech bubble random messages
  const speeches = [
    'Tap like nobody is watching.',
    'Keep stacking $RAJ!',
    'TGE is coming soon...',
    'Invite friends for bonuses!',
    'Spin the wheel!'
  ];
  setInterval(() => {
    const bubble = $('#speech');
    if (bubble) bubble.textContent = speeches[Math.floor(Math.random() * speeches.length)];
  }, 8000);

})();
