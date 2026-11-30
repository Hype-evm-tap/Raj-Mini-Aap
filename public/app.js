(function () {
  const tg = window.Telegram?.WebApp;
  if (tg) {
    tg.ready();
    tg.expand();
    tg.setHeaderColor('#0b0a1f');
    tg.setBackgroundColor('#0b0a1f');
  }

  // ========== CONFIG (OWNER SETTINGS) ==========
  const OWNER_TON_ADDRESS = 'UQAmNEgAkUaJFRKF0wLeqrbKbpGlTtdTWzT_YoCEowW-ob2c';
  const OG_PASS_TON_AMOUNT = '1000000000'; // 1 TON in nanotons
  const OG_PASS_STARS = 100;

  // State
  let user = null;
  let isSpinning = false;
  let tapQueue = 0;
  let tapTimer = null;
  let tonConnectUI = null;
  let connectedWallet = null;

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
    shop: $('#screen-home'),
    admin: $('#screen-admin')
  };

  // ========== TONCONNECT ==========
  function initTonConnect() {
    if (!window.TON_CONNECT_UI) {
      console.warn('TonConnect UI not loaded');
      return;
    }
    try {
      tonConnectUI = new TON_CONNECT_UI.TonConnectUI({
        manifestUrl: window.location.origin + '/tonconnect-manifest.json',
        buttonRootId: null
      });

      tonConnectUI.onStatusChange(wallet => {
        connectedWallet = wallet;
        updateWalletUI();
      });
    } catch (e) {
      console.error('TonConnect init error', e);
    }
  }

  function updateWalletUI() {
    const btn = $('#btn-wallet');
    if (connectedWallet) {
      btn.classList.add('connected');
      btn.title = 'Wallet Connected';
    } else {
      btn.classList.remove('connected');
      btn.title = 'Connect Wallet';
    }
  }

  async function connectWallet() {
    if (!tonConnectUI) {
      showError('TonConnect loading... try again');
      return;
    }
    try {
      if (connectedWallet) {
        await tonConnectUI.disconnect();
        connectedWallet = null;
        updateWalletUI();
        showError('Wallet disconnected');
      } else {
        await tonConnectUI.connectWallet();
      }
    } catch (e) {
      showError('Wallet connect cancelled or failed');
    }
  }

  async function payWithTON() {
    if (!tonConnectUI) {
      showError('TonConnect not ready');
      return;
    }
    try {
      if (!connectedWallet) {
        await tonConnectUI.connectWallet();
      }

      const transaction = {
        validUntil: Math.floor(Date.now() / 1000) + 600,
        messages: [
          {
            address: OWNER_TON_ADDRESS,
            amount: OG_PASS_TON_AMOUNT
          }
        ]
      };

      const result = await tonConnectUI.sendTransaction(transaction);
      if (result) {
        // Notify backend
        await api('/api/buy-premium', { method: 'ton', tx: result.boc || result });
        showError('Payment sent! OG Pass will activate after confirmation.');
        $('#modal-ogpass').classList.remove('show');
        // Optionally refresh user
        loadUser();
      }
    } catch (e) {
      console.error(e);
      showError('TON payment cancelled or failed');
    }
  }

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

    const progress = user.to_next_level > 0
      ? Math.min(100, ((user.balance % 10000) / 10000) * 100)
      : 100;
    $('#xp-fill').style.width = `${progress}%`;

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
      user = {
        balance: 0, energy: 100, max_energy: 100, per_tap: 1, per_hour: 0,
        level: 'Rookie', spins: 1, to_next_level: 10000,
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

    const coin = document.createElement('div');
    coin.className = 'floating-coin';
    coin.textContent = `+${user.per_tap}`;
    coin.style.left = (e.offsetX || 90) + 'px';
    coin.style.top = (e.offsetY || 100) + 'px';
    character.appendChild(coin);
    setTimeout(() => coin.remove(), 800);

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

    const segmentAngles = {
      x: 0, battery: 45, hand: 90, watch: 135,
      lightning: 180, coin: 225, wheel: 270, premium: 315
    };

    const target = segmentAngles[res.segment] || 0;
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

  wheel.addEventListener('click', doSpin);
  $('#buy-spin')?.addEventListener('click', () => {
    openOGPass();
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

  $$('.side-item').forEach(item => {
    item.addEventListener('click', () => {
      const action = item.dataset.action;
      if (action === 'spin') {
        showScreen('spin');
        $$('.nav-item').forEach(b => b.classList.remove('active'));
        $$('.nav-item[data-screen="spin"]')[0]?.classList.add('active');
      }
      if (action === 'ogpass') openOGPass();
      if (action === 'daily') showError('Daily reward claimed!');
    });
  });

  function showScreen(name) {
    Object.values(screens).forEach(s => s?.classList.remove('active'));
    if (screens[name]) screens[name].classList.add('active');
  }

  // ========== OG PASS ==========
  function openOGPass() {
    $('#modal-ogpass').classList.add('show');
  }

  $('#close-ogpass')?.addEventListener('click', () => {
    $('#modal-ogpass').classList.remove('show');
  });

  // Real Stars payment
  $('#pay-stars')?.addEventListener('click', async () => {
    const res = await api('/api/create-stars-invoice', { amount: OG_PASS_STARS });
    if (res?.invoice_link) {
      if (tg?.openInvoice) {
        tg.openInvoice(res.invoice_link, (status) => {
          if (status === 'paid') {
            showError('Stars payment successful! OG Pass activated.');
            $('#modal-ogpass').classList.remove('show');
            loadUser();
          } else {
            showError('Payment ' + status);
          }
        });
      } else {
        window.open(res.invoice_link, '_blank');
      }
    } else {
      showError(res?.message || 'Stars invoice failed. Check BOT_TOKEN on server.');
    }
  });

  // Real TON payment
  $('#pay-ton')?.addEventListener('click', () => {
    payWithTON();
  });

  // Wallet buttons
  $('#btn-wallet')?.addEventListener('click', connectWallet);
  $('#connect-wallet')?.addEventListener('click', connectWallet);

  // Invite
  $('#invite-btn')?.addEventListener('click', () => {
    const botUsername = 'YourBotUsername'; // change this
    const link = `https://t.me/${botUsername}?start=${user?.referral_code || 'RAJ'}`;
    if (tg?.openTelegramLink) {
      tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent('Join Raj Mini App and earn $RAJ with me!')}`);
    } else {
      navigator.clipboard?.writeText(link);
      showError('Invite link copied!');
    }
  });

  // Error toast
  function showError(msg) {
    const toast = $('#error-toast');
    if (!toast) return;
    $('#error-msg').textContent = msg;
    toast.style.display = 'flex';
    setTimeout(() => { toast.style.display = 'none'; }, 3500);
  }


  // ========== ADMIN ==========
  let isAdminUser = false;

  async function checkAdmin() {
    const res = await api('/api/admin/check');
    isAdminUser = !!res?.isAdmin;
    if (isAdminUser) {
      // Add secret long-press on avatar or level to open admin
      const trigger = $('#header-avatar') || $('.avatar-circle');
      if (trigger) {
        let pressTimer;
        trigger.addEventListener('pointerdown', () => {
          pressTimer = setTimeout(() => openAdmin(), 800);
        });
        trigger.addEventListener('pointerup', () => clearTimeout(pressTimer));
        trigger.addEventListener('pointerleave', () => clearTimeout(pressTimer));
      }
      // Also allow triple tap on player level
      let taps = 0;
      $('#player-level')?.addEventListener('click', () => {
        taps++;
        setTimeout(() => taps = 0, 600);
        if (taps >= 3) openAdmin();
      });
    }
  }

  async function openAdmin() {
    if (!isAdminUser) return;
    showScreen('admin');
    await loadAdminData();
  }

  async function loadAdminData() {
    const stats = await api('/api/admin/stats');
    if (stats) {
      $('#a-users').textContent = stats.totalUsers || 0;
      $('#a-balance').textContent = formatNum(stats.totalBalance || 0);
      $('#a-premium').textContent = stats.premiumCount || 0;
      $('#a-spins').textContent = stats.totalSpins || 0;
    }
    const list = await api('/api/admin/users');
    renderAdminUsers(list?.users || []);
  }

  function renderAdminUsers(users) {
    const box = $('#admin-users-list');
    if (!box) return;
    const q = ($('#admin-search')?.value || '').toLowerCase();
    const filtered = users.filter(u =>
      !q || String(u.id).includes(q) || (u.username || '').toLowerCase().includes(q) || (u.first_name || '').toLowerCase().includes(q)
    );
    box.innerHTML = filtered.slice(0, 50).map(u => `
      <div class="admin-user-card" data-id="${u.id}">
        <div><b>${u.first_name || 'User'}</b> @${u.username || '-'} <span class="uid">${u.id}</span></div>
        <div class="row">
          <span>$RAJ: <b>${formatNum(u.balance)}</b></span>
          <span>Spins: ${u.spins}</span>
          <span>${u.level}</span>
          <span>${u.is_premium ? 'PREMIUM' : ''}</span>
        </div>
        <button onclick="window.__adminEdit('${u.id}', ${u.balance}, ${u.spins}, ${u.is_premium})">Edit</button>
        <button class="premium-btn" onclick="window.__adminTogglePremium('${u.id}', ${!u.is_premium})">${u.is_premium ? 'Remove Premium' : 'Make Premium'}</button>
      </div>
    `).join('') || '<p style="color:#9e9bb8;text-align:center">No users</p>';
  }

  window.__adminEdit = async (id, balance, spins, premium) => {
    const newBal = prompt('New balance', balance);
    if (newBal === null) return;
    const newSpins = prompt('New spins', spins);
    if (newSpins === null) return;
    await api('/api/admin/update-user', {
      targetId: id,
      balance: Number(newBal),
      spins: Number(newSpins)
    });
    loadAdminData();
    showError('User updated');
  };

  window.__adminTogglePremium = async (id, makePremium) => {
    await api('/api/admin/update-user', { targetId: id, is_premium: makePremium });
    loadAdminData();
    showError(makePremium ? 'Premium given' : 'Premium removed');
  };

  $('#admin-close')?.addEventListener('click', () => showScreen('home'));
  $('#admin-refresh')?.addEventListener('click', loadAdminData);
  $('#admin-search')?.addEventListener('input', async () => {
    const list = await api('/api/admin/users');
    renderAdminUsers(list?.users || []);
  });
  $('#btn-give')?.addEventListener('click', async () => {
    const id = $('#give-id')?.value?.trim();
    const bal = Number($('#give-balance')?.value || 0);
    const sp = Number($('#give-spins')?.value || 0);
    if (!id) return showError('Enter user ID');
    const res = await api('/api/admin/give', { targetId: id, balance: bal, spins: sp });
    if (res?.success) {
      showError('Given successfully');
      loadAdminData();
      $('#give-id').value = '';
      $('#give-balance').value = '';
      $('#give-spins').value = '';
    } else {
      showError(res?.error || 'Failed');
    }
  });

  // Init
  initTonConnect();
  loadUser();
  checkAdmin();

  // Speech bubble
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
