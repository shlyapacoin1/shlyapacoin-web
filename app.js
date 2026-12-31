const SUPABASE_URL = 'https://djhzcmaeygxbwkdyftxm.supabase.co';
const SUPABASE_KEY = 'sb_publishable_THliToLHdXT1jnRInfaong_FaEBt_N8';

const GAME_API = `${SUPABASE_URL}/functions/v1/game-api`;

const $ = (id) => document.getElementById(id);

const tg = window.Telegram?.WebApp;
tg?.ready();
const setSkyActive = (() => {
  // Scatter once. CSS changes only the opacity of these small points.
  const sky = document.querySelector('.sc-sky');
  const cols = Math.max(4, Math.round(Math.min(innerWidth, 480) / 61));
  const rows = Math.min(15, Math.max(7, Math.round(innerHeight / 68)));
  const dots = document.createDocumentFragment();
  const offset = (cell, total) => ((cell + .1 + .8 * Math.random()) * 100 / total).toFixed(2) + '%';
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (Math.random() < .15) continue;
      const dot = document.createElement('i');
      const period = 6300 + Math.floor(Math.random() * 5200);
      dot.style.left = offset(x, cols);
      dot.style.top = offset(y, rows);
      dot.style.setProperty('--period', period + 'ms');
      dot.style.setProperty('--phase', -Math.floor(Math.random() * period) + 'ms');
      dots.appendChild(dot);
    }
  }
  sky.appendChild(dots);
  let awake=tg?.isActive !== false;
  const update=(active=awake)=>{
    awake=active;
    sky.classList.toggle('is-paused', !awake || document.hidden);
  };
  update();
  tg?.onEvent?.('deactivated', () => { update(false); suspendTaps(); });
  window.addEventListener('pageshow',()=>update(tg?.isActive !== false));
  return update;
})();

const prefs = {
  getItem(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {}
  },
};
// Short taps are local. Only a final, verified write response can signal success.
const vibrationKey = 'shlyapa_vibration';
let vibrationEnabled = prefs.getItem(vibrationKey) !== 'false';
let lastPress = -Infinity;
function haptic(kind) {
  if (!vibrationEnabled || document.hidden) return;
  try {
    const h = tg?.HapticFeedback;
    if (!h || (typeof tg.isVersionAtLeast === 'function' && !tg.isVersionAtLeast('6.1'))) return;
    if (kind === 'select' || kind === 'press') {
      const now = performance.now();
      if (now - lastPress < 80) return;
      lastPress = now;
      if (kind === 'select') h.selectionChanged?.();
      else h.impactOccurred?.('light');
    } else h.notificationOccurred?.(kind);
  } catch { /* Missing or old native WebApp bridge. */ }
}
const tactileWrites = new Set([
  'secret_claim','admin_drop_publish','admin_drop_close',
  'claim_task','channel_claim','ad_claim','ad_submit','buy_status','buy_item','equip_skin',
  'set_gift','claim_calendar','buy_voucher','new_request','exchange','admin_reply','admin_adjust',
  'admin_block','admin_save_task','admin_toggle_task','admin_save_ad','admin_review',
  'admin_save_economy','admin_ad_status','admin_save_exchange_prices'
]);
function operationFeedback(action, data, result) {
  if (result?.success !== true || !tactileWrites.has(action)) return;
  if (action==='secret_claim' && (result.replayed || !result.claimed || result.secret?.version!==71 ||
      (data.kind!=='drop' && (!result.player || !(Number(result.reward)>0))))) return;
  if (['admin_drop_publish','admin_drop_close'].includes(action) && (result.replayed || !result.saved)) return;
  if (['claim_task','channel_claim','ad_claim','claim_calendar'].includes(action) &&
      !(Number(result.reward) > 0 && result.player)) return;
  if (action === 'buy_status' && result.status?.[data.status] !== true) return;
  if (['buy_item','equip_skin'].includes(action) && !Array.isArray(result.inventory)) return;
  if (action === 'buy_item' && !result.inventory.some(row => row?.id === data.item)) return;
  if (action === 'buy_voucher' && !(Number(result.spent) > 0 && result.player)) return;
  if (action === 'admin_save_exchange_prices' && (result.savedRevision !== data.revision+1 ||
      !livePrices(result.catalog) || result.catalog.revision < result.savedRevision)) return;
  if (action === 'exchange' && (!result.order_id || result.asset !== data.asset.slice(3) ||
      result.qty !== data.qty || result.cost !== data.expected || result.inverse !== false ||
      !['pending','approved'].includes(result.order_state))) return;
  haptic('success');
}
function failureFeedback(err) {
  haptic(['FUNDS','INSUFFICIENT_FUNDS','MINIMUM','TASK_NOT_READY','ALREADY_CLAIMED','COOLDOWN',
    'MEMBERSHIP_REQUIRED','CW_INPUT','TIME','INVALID','OUTDATED','DIRECTION_DISABLED','INVALID_PRICE','PRICE_CONFLICT'].includes(err?.code) ? 'warning' : 'error');
}
// Capture once before the screen changes. Ignore synthetic navigation and all hat events.
document.addEventListener('click', event => {
  if (!vibrationEnabled || !event.isTrusted) return;
  const b = event.target.closest('button,[role="button"],#settingsScreen .settings-item[id]');
  if (!b || b.closest('#hat,#vibrationToggle,[disabled],[aria-busy="true"],[inert]')) return;
  if (b.matches('nav button,.leaderboard-period,.valor-period,#caTabs button,#xpTabs button,.xp-switch,.language-buttons button,.settings-toggle,.header-action')) {
    if (!b.matches('.active,.selected,#caTabs [aria-pressed=true],#xpTabs [aria-pressed=true]')) haptic('select');
  } else if (!b.matches('#srPublish,#srEnd,.sr-take,#xpSave,[data-claim],[data-nft-id],[data-skin-id],#buyMemberCard,#buyEliteStatus,#voucherBuy,#auctionScreen form button[type=submit],.caBid button')) {
    haptic('press');
  }
}, true);

let currentLanguage = prefs.getItem('shlyapa_language') === 'en' ? 'en' : 'ru';

let state = {
  balance: 0,
  energy: 10000,
  reward: 0.20,
  maxEnergy: 10000,
  updatedAt: Date.now(),
  energyUpdatedAt: Date.now(),
  serverTimeOffset: 0,
};

/* REFERRAL LINK */

const referralToggle = $('referralToggle');
const referralPanel = $('referralPanel');
function setReferralOpen(open) {
  referralToggle.setAttribute('aria-expanded', String(open));
  referralPanel.hidden = !open;
  if (!open) $('scCopyGuide').hidden = true;
}
// Read the existing club snapshot. Expanding this panel does not call the API.
onBtn(referralToggle, () => setReferralOpen(referralPanel.hidden));

const referralLinkInput = $('referralLink');
const referralCopyButton = $('referralCopyButton');

function updateReferralLink() {
  if (!referralLinkInput) return;
  const link = club?.invite ? 'https://t.me/ShlyapaCoin_GameBot?startapp=ref_' + club.invite : '';
  if (referralLinkInput.value !== link) referralLinkInput.value = link;
}

let copyLabelTimer;
referralCopyButton?.addEventListener('click', async () => {
  const link = referralLinkInput.value;
  if (!link) {
    report(referralLinkInput.placeholder);
    return;
  }
  const ru = currentLanguage === 'ru';
  const reset = () => {
    referralCopyButton.textContent = currentLanguage === 'ru' ? 'СКОПИРОВАТЬ ССЫЛКУ' : 'COPY LINK';
  };
  clearTimeout(copyLabelTimer);
  $('scCopyGuide').hidden = true;
  let ok = false;
  try {
    await navigator.clipboard.writeText(link);
    ok = true;
  } catch {
    referralLinkInput.focus({ preventScroll: true });
    referralLinkInput.select();
    referralLinkInput.setSelectionRange(0, link.length);
    try {
      ok = document.execCommand('copy');
    } catch {}
  }
  if (ok) {
    referralCopyButton.textContent = ru ? 'ССЫЛКА СКОПИРОВАНА ✓' : 'LINK COPIED ✓';
    copyLabelTimer = setTimeout(reset, 2000);
  } else {
    reset();
    put(
      'scCopyGuide',
      ru
        ? 'Ссылка выделена. Удерживай текст и выбери «Скопировать».'
        : 'Touch and hold the selected link and choose Copy.',
    );
    $('scCopyGuide').hidden = false;
  }
});
onBtn($('scReferralRefresh'), async () => {
  if (!ready) return report(referralLinkInput.placeholder);
  await refreshClub();
  report(currentLanguage === 'ru' ? 'Статистика обновлена' : 'Statistics updated');
});
let playerData = null, approvalReady = false;
const effectStyles = document.createElement('style');

effectStyles.textContent = `
  .tap-reward {
    position: absolute;
    z-index: 10;
    left: var(--tap-x);
    top: var(--tap-y);
    transform: translate(-50%, -50%);
    color: #ffe49a;
    font-size: 17px;
    font-weight: bold;
    white-space: nowrap;
    pointer-events: none;
    text-shadow: 0 0 8px #dca83e, 0 0 20px #dca83e;
    animation: rewardFloat 0.85s ease-out forwards;
  }

  .tap-particle {
    position: absolute;
    z-index: 9;
    left: var(--tap-x);
    top: var(--tap-y);
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #f5d477;
    box-shadow: 0 0 10px #e6b94e;
    pointer-events: none;
    animation: particleBurst 0.65s ease-out forwards;
  }

  @keyframes rewardFloat {
    0% {
      opacity: 0;
      transform: translate(-50%, 10px) scale(0.8);
    }
    20% { opacity: 1; }
    100% {
      opacity: 0;
      transform: translate(-50%, -65px) scale(1.15);
    }
  }

  @keyframes particleBurst {
    0% {
      opacity: 1;
      transform: translate(0, 0) scale(1);
    }
    100% {
      opacity: 0;
      transform: translate(var(--move-x), var(--move-y)) scale(0.2);
    }
  }
`;

document.head.appendChild(effectStyles);
// One observer for both shelves. The browser's native lazy threshold can cover the entire store.
function useCardImage(img, src, fallback) {
  img.onerror = fallback ? () => { img.onerror = null; img.src = fallback; } : null;
  img.src = src;
}
function startStoreImage(img) {
  const { preview, fallback } = img.dataset;
  if (!preview) return;
  storeImages?.unobserve(img);
  delete img.dataset.preview;
  if (storeImages) img.loading = 'eager';
  useCardImage(img, preview, fallback);
}
const storeImages = typeof IntersectionObserver === 'function'
  ? new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting && e.target.isConnected) startStoreImage(e.target);
    }, { rootMargin: '220px 0px' })
  : null;
function clearShelf(container) {
  if (storeImages) for (const img of container.querySelectorAll('img[data-preview]')) storeImages.unobserve(img);
  container.replaceChildren();
}
function storeImage(card, product) {
  const img = card.querySelector('.store-product-image img');
  img.dataset.preview = product.image;
  if (product.fallback || product.equippedImage) img.dataset.fallback = product.fallback || product.equippedImage;
  if (storeImages) storeImages.observe(img);
  else startStoreImage(img);
}
const nftProducts = [
  {
    id: 'nft-001',
    name: 'OBSIDIAN CROWN',
    rarity: 'LEGENDARY',
    price: 50000,
    image: 'noir-crown-b3493fb8.webp',
    fallback: 'noir-crown-3dbc9a04.jpg',
  },
  {
    id: 'nft-002',
    name: 'MIDNIGHT WATCH',
    rarity: 'EPIC',
    price: 100000,
    image: 'noir-watch-65ba8d37.webp',
    fallback: 'noir-watch-3818f93f.jpg',
  },
  {
    id: 'nft-003',
    name: 'BLACK DIAMOND',
    rarity: 'RARE',
    price: 200000,
    image: 'noir-diamond-698b4259.webp',
    fallback: 'noir-diamond-51efb119.jpg',
  },
  {
    id: 'nft-004',
    name: 'IMPERIAL SIGNET',
    rarity: 'RARE',
    price: 300000,
    image: 'noir-signet-dd1fab6c.webp',
    fallback: 'noir-signet-a00b3ac3.jpg',
  },
  {
    id: 'nft-005',
    name: 'SOVEREIGN KEY',
    rarity: 'COMMON',
    price: 500000,
    image: 'noir-key-9f4b338f.webp',
    fallback: 'noir-key-6e7a94aa.jpg',
  },
];

let nftOwned = [], ownedHatSkins = [], equippedHatSkin = '';
function renderNftProducts() {
  const container = $('nftProducts');
  if (!container) return;
  const stamp = JSON.stringify([currentLanguage, nftOwned, nftProducts.map((p) => p.price)]);
  if (container.dataset.stamp === stamp && container.childElementCount) return;
  container.dataset.stamp = stamp;

  clearShelf(container);

  const ru = currentLanguage === 'ru';
  nftProducts.forEach((product) => {
    const owned = nftOwned.includes(product.id);

    const card = document.createElement('div');
    card.className = 'store-product-card';

    card.innerHTML = `
      <div class="store-product-image">
        <img loading="lazy" decoding="async" alt="${product.name}">
      </div>

      <div class="store-product-info">
        <div class="store-product-badge">${product.rarity}</div>
        <h4>${product.name}</h4>
        <p>${
      product.price.toLocaleString(currentLanguage === 'ru' ? 'ru-RU' : 'en-US', {
        maximumFractionDigits: 2,
      })
    } CW</p>

        <div class="store-product-timer" id="timer-${product.id}" hidden></div>

        <button
          class="store-product-action"
          data-nft-id="${product.id}"
          ${owned ? 'disabled' : ''}>
          ${owned ? (ru ? 'В КОЛЛЕКЦИИ' : 'OWNED') : (ru ? 'КУПИТЬ' : 'BUY')}
        </button>
      </div>
    `;

    container.appendChild(card);
    storeImage(card, product);
  });
}
renderNftProducts();

// =========================
// CROWN STORE — HAT SKINS
// =========================

const hatSkins = [
  {
    id: 'skin-001',
    name: 'GOLDEN CLASSIC',
    price: 100000,
    image: 'skin-classic-card-7a398284.webp',
    equippedImage: 'skin-classic-34c65089.webp',
    fallback: 'assets/skin-classic.png.PNG',
    days: 7,
  },
  {
    id: 'skin-002',
    name: 'CRIMSON ROYALE',
    price: 200000,
    image: 'assets/skin-crimson-royale-card.webp',
    equippedImage: 'assets/skin-crimson-royale.webp',
  },
  {
    id: 'skin-003',
    name: 'FROST DIAMOND',
    price: 300000,
    image: 'assets/skin-frost-diamond-card.webp',
    equippedImage: 'assets/skin-frost-diamond.webp',
  },
  {
    id: 'skin-004',
    name: 'IMPERIAL AMETHYST',
    price: 500000,
    image: 'assets/skin-imperial-amethyst-card.webp',
    equippedImage: 'assets/skin-imperial-amethyst.webp',
  },
  {
    id: 'skin-005',
    name: 'ETERNAL MONARCH',
    price: 1000000,
    image: 'assets/skin-eternal-monarch-card.webp',
    equippedImage: 'assets/skin-eternal-monarch.webp',
  },
];
const mainHatImage = document.querySelector('#hat .hat-image');
const classicPNG = 'assets/hat-3d.png';
const defaultHatImage = mainHatImage?.getAttribute('src') || classicPNG;
const defaultHatAlt = mainHatImage?.alt;

// Wait for the complete bitmap. A superseded decode must not reveal a different skin.
function revealHat(img, paths, alt) {
  if (!img) return;
  const sources = [...new Set(paths.filter(Boolean))];
  img.setAttribute('data-hat-loading', '');
  let n = 0;
  function next() {
    const path = sources[n++];
    const current = () => img.onload === loaded && img.getAttribute('src') === path;
    function failed() {
      if (!current()) return;
      if (n < sources.length) return next();
      img.onload = img.onerror = null;
      img.removeAttribute('data-hat-loading');
    }
    async function loaded() {
      if (!current() || !img.complete) return;
      if (!img.naturalWidth) return failed();
      try { await img.decode?.(); } catch { /* Older WebViews can reject decode on a complete image. */ }
      if (!current() || !img.complete) return;
      if (!img.naturalWidth) return failed();
      img.onload = img.onerror = null;
      img.removeAttribute('data-hat-loading');
    }
    img.alt = img === mainHatImage && (path === defaultHatImage || path === classicPNG) ? defaultHatAlt : alt;
    img.onload = loaded;
    img.onerror = failed;
    if (img.getAttribute('src') !== path) img.src = path;
    if (img.complete) loaded();
  }
  next();
}
function applyEquippedHatSkin() {
  const skin = hatSkins.find((item) => item.id === equippedHatSkin);
  revealHat(mainHatImage, [skin?.equippedImage, skin?.image, skin?.fallback, defaultHatImage, classicPNG], skin?.name || defaultHatAlt);
}
applyEquippedHatSkin();
revealHat(document.querySelector('#scWelcome .welcome-hat'), [defaultHatImage, classicPNG], '');

function renderHatSkins() {
  const container = $('hatSkinProducts');
  if (!container) return;
  const stamp = JSON.stringify([currentLanguage, equippedHatSkin, ownedHatSkins, hatSkins.map((p) => p.price)]);
  if (container.dataset.stamp === stamp && container.childElementCount) return;
  container.dataset.stamp = stamp;

  clearShelf(container);
  const defaultEquipped = equippedHatSkin === '';
  const ru = currentLanguage === 'ru';
  const equippedLabel = ru ? 'НАДЕТО' : 'EQUIPPED';
  const equipLabel = ru ? 'НАДЕТЬ' : 'EQUIP';

  const defaultCard = document.createElement('div');
  defaultCard.className = 'store-product-card';

  defaultCard.innerHTML = `
  <div class="store-product-image">
    <img decoding="async" alt="CLASSIC BLACK">
  </div>
  <div class="store-product-info">
    <div class="store-product-badge">${ru ? 'БАЗОВЫЙ' : 'CLASSIC'}</div>
    <h4>CLASSIC BLACK</h4>
    <p>${ru ? 'Бесплатно' : 'Free'}</p>
    <button class="store-product-action" data-skin-id="default" ${defaultEquipped ? 'disabled' : ''}>
      ${defaultEquipped ? equippedLabel : equipLabel}
    </button>
  </div>
`;

  container.appendChild(defaultCard);
  useCardImage(defaultCard.querySelector('img'), defaultHatImage, classicPNG);
  hatSkins.forEach((skin) => {
    const owned = ownedHatSkins.includes(skin.id);
    const equipped = equippedHatSkin === skin.id;

    const card = document.createElement('div');
    card.className = 'store-product-card';

    card.innerHTML = `
      <div class="store-product-image">
        <img loading="lazy" decoding="async" alt="${skin.name}">
      </div>

      <div class="store-product-info">
        <div class="store-product-badge">${owned ? (ru ? 'В КОЛЛЕКЦИИ' : 'OWNED') : (ru ? 'НАВСЕГДА' : 'PERMANENT')}</div>
        <h4>${skin.name}</h4>
        <p>${cw(skin.price, Number.isInteger(skin.price) ? 0 : 2)} CW</p>
        <button
          class="store-product-action"
          data-skin-id="${skin.id}"
          ${equipped ? 'disabled' : ''}
        >
          ${equipped ? equippedLabel : owned ? equipLabel : (ru ? 'КУПИТЬ' : 'BUY')}
        </button>
      </div>
    `;

    container.appendChild(card);
    storeImage(card, skin);
  });
}

function getEnergy() {
  const maxEnergy = Number(state.maxEnergy) || 10000;
  const currentEnergy = Number(state.energy) || 0;

  const regenDuration = (state.energySeconds || 25200) * 1000;
  const serverNow = Date.now() + (state.serverTimeOffset || 0);

  const updatedAt = Number(state.energyUpdatedAt) ||
    Number(state.updatedAt) ||
    serverNow;

  const elapsed = Math.max(0, serverNow - updatedAt);

  const regenerated = Math.floor(
    elapsed * maxEnergy / regenDuration,
  );

  return Math.min(maxEnergy, currentEnergy + regenerated);
}

function renderProfile() {
  const user = tg?.initDataUnsafe?.user;

  const name = user ? [user.first_name, user.last_name].filter(Boolean).join(' ') : 'PLAYER';

  $('profileName').textContent = name || 'PLAYER';
  $('profileUsername').textContent = user?.username ? '@' + user.username : (currentLanguage === 'ru' ? 'Username не указан' : 'No username');

  $('profileId').textContent = 'TELEGRAM ID: ' + (user?.id || '—');

  const avatar = $('profileAvatar');

  if (user?.photo_url) {
    avatar.textContent = '';
    avatar.style.backgroundImage = `url("${user.photo_url}")`;
    avatar.style.backgroundSize = 'cover';
    avatar.style.backgroundPosition = 'center';
  } else {
    avatar.textContent = '♛';
    avatar.style.backgroundImage = 'none';
  }

  $('profileBalance').textContent = cw(state.balance) + ' CW';

  $('profileEnergy').textContent = `${getEnergy()} / ${state.maxEnergy}`;

  $('profilePower').textContent = Number(state.reward).toFixed(2) + ' CW';

  if (playerData?.created_at) {
    const date = new Date(playerData.created_at);

    $('profileDate').textContent = date.toLocaleDateString(
      currentLanguage === 'ru' ? 'ru-RU' : 'en-US',
    );
  } else {
    $('profileDate').textContent = '—';
  }
}

function showTapEffect(event) {
  const hat = $('hat');
  const rect = event.bounds || hat.getBoundingClientRect();

  const x = Math.max(
    0,
    Math.min(rect.width, event.clientX - rect.left),
  );

  const y = Math.max(
    0,
    Math.min(rect.height, event.clientY - rect.top),
  );

  const now = performance.now();
  if (
    lastBurst?.node.isConnected && (
      now-lastBurst.at<48 || hat.querySelectorAll('.tap-reward').length>=8 ||
      (now-lastBurst.at<90 && Math.abs(lastBurst.x-x)<78 && Math.abs(lastBurst.y-y)<50)
    )
  ) {
    lastBurst.node.textContent = '+' + Number(state.reward).toFixed(2) + ' CW × ' + (++lastBurst.count);
    return;
  }
  const image = hat.querySelector('.hat-image');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce && image?.animate) {
    const from = hatMotion?.playState === 'running' ? 'scale(.982)' : 'scale(1)';
    hatMotion?.cancel();
    hatMotion = image.animate([{ transform: from }, {
      transform: 'scale(.966) translateY(1px)',
      offset: .3,
    }, { transform: 'scale(1)' }], { duration: 155, easing: 'ease-out' });
  }

  const reward = document.createElement('span');

  reward.className = 'tap-reward';

  reward.textContent = `+${Number(state.reward).toFixed(2)} CW`;

  reward.style.setProperty('--tap-x', `${x}px`);
  reward.style.setProperty('--tap-y', `${y}px`);

  lastBurst = { at: now, node: reward, count: 1, x, y };
  reward.setAttribute('aria-hidden', 'true');
  hat.appendChild(reward);
  if (reduce) {
    setTimeout(() => reward.remove(), 250);
    return;
  }

  const burst = document.createDocumentFragment();
  const particles = Math.min(queue.length > 15 ? 3 : 6,
    Math.max(0,32-hat.querySelectorAll('.tap-particle').length));
  for (let i = 0; i < particles; i++) {
    const particle = document.createElement('span');

    particle.className = 'tap-particle';
    particle.setAttribute('aria-hidden','true');

    particle.style.setProperty('--tap-x', `${x}px`);
    particle.style.setProperty('--tap-y', `${y}px`);

    const angle = Math.PI * 2 * i / particles;
    const distance = 35 + Math.random() * 35;

    particle.style.setProperty(
      '--move-x',
      `${Math.cos(angle) * distance}px`,
    );

    particle.style.setProperty(
      '--move-y',
      `${Math.sin(angle) * distance}px`,
    );

    burst.appendChild(particle);
  }
  // One fallback for the whole burst when a WebView skips animationend.
  const nodes = [reward, ...burst.children];
  hat.appendChild(burst);
  setTimeout(() => { for (const node of nodes) if (node.parentNode === hat) node.remove(); }, 800);
}
function createTapRequestId() {
  if (typeof crypto?.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  if (typeof crypto?.getRandomValues === 'function') {
    const bytes = crypto.getRandomValues(new Uint8Array(16));

    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;

    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

    return [
      hex.slice(0, 8),
      hex.slice(8, 12),
      hex.slice(12, 16),
      hex.slice(16, 20),
      hex.slice(20),
    ].join('-');
  }

  throw new Error('UUID generation is unavailable.');
}
// 3.8 · Server snapshots and a per-account outbox. Only the home HUD projects pending taps.
let isAdmin = false,
  ready = false,
  queue = [],
  pendingRestore = 0,
  sending = false,
  syncTimer,
  retry = 0;
let storageKey = '', busyInit = false, latestTasks = 0, tasks = [], pendingNotice = '', noticeId;
let memberCardActive = false, eliteStatusActive = false, settings = {};
const ui = (tag, cls = '', text = '') => {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  return el;
};
const put = (id, t) => {
  const el = $(id);
  if (el && el.textContent !== String(t)) el.textContent = t;
};
const fmtCache = {};
function cw(n, dp = 2) {
  const lang = currentLanguage === 'ru' ? 'ru-RU' : 'en-US', key = lang + dp;
  return (fmtCache[key] ??= new Intl.NumberFormat(lang, {
    minimumFractionDigits: dp,
    maximumFractionDigits: dp,
  })).format(Number(n) || 0);
}
function report(x, scoped = false) {
  const bar = $('scMessage');
  if (!bar) return;
  bar.hidden = false;
  bar.toggleAttribute('data-scoped', scoped === true);
  bar.textContent = x?.message || String(x);
  clearTimeout(noticeId);
  noticeId = setTimeout(() => bar.hidden = true, scoped === true ? 2100 : 3200);
}
function taskButton(label, action) {
  const btn = ui('button', 'sc-ctl', label);
  btn.type = 'button';
  onBtn(btn, action);
  return btn;
}
function onBtn(btn, action) {
  if (!btn) return;
  btn.addEventListener('click', async (ev) => {
    if (btn.dataset.busy) return;
    btn.dataset.busy = '1';
    btn.setAttribute('aria-busy', 'true');
    try {
      await action(ev);
    } catch (err) {
      report(err);
    } finally {
      delete btn.dataset.busy;
      btn.removeAttribute('aria-busy');
    }
  });
}
function setAdmin(flag) {
  isAdmin = flag === true;
  if (!isAdmin) { secretPanel.revoke(); crownAuction.revoke(); if (!$('adminExchangeScreen').hidden || !$('xpEditor').hidden) priceEditor.reset(); }
  $('adminPanelOpen').hidden = !isAdmin;
  if (!isAdmin) { put('scWithdrawBadge','—'); put('scWithdrawTotal',''); }
  if (!isAdmin) {
    ++playerCardRevision;
    if (document.querySelector('[id^="admin"]:not(#administrationScreen)[id$="Screen"]:not([hidden])')) {
      showScreen('settings');
    }
    for (
      const field of document.querySelectorAll(
        '[id^="admin"][id$="Screen"] input,[id^="admin"][id$="Screen"] textarea',
      )
    ) field.value = '';
    for (
      const id of [
        'adminOrders',
        'scStats',
        'scPlayerList',
        'adminPlayerResult',
        'adminRequestsList',
        'adminTasksList',
        'communityAccessResult',
        'adCampaignList',
        'scReviewList',
        'scNftCosts',
        'scSkinCosts',
        'scLog',
      ]
    ) $(id)?.replaceChildren();
  }
}
async function gameRequest(action, params = {}) {
  if (!tg?.initData) throw Object.assign(new Error('Открой игру в Telegram'), { code: 'UNAUTHORIZED' });
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 13000);
  try {
    const res = await fetch(GAME_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
      body: JSON.stringify({ ...params, action, initData: tg.initData }),
      signal: ctrl.signal,
      keepalive: action === 'tap_batch',
    });
    let r;
    try {
      r = await res.json();
    } catch {
      throw new Error('Нет ответа сервера');
    }
    if (!res.ok || r?.success !== true) {
      const err = Object.assign(
        new Error(typeof r?.error === 'string' ? r.error : r?.error?.message || 'Ошибка сервера'),
        { code: r?.code || 'API_ERROR', status: res.status },
      );
      if (action === 'secret_claim' && r?.secret?.version===71) {
        err.secret=r.secret;
        if (r.player) err.player=r.player;
      }
      if (action === 'exchange' && livePrices(r?.catalog)) err.catalog=r.catalog;
      err.message = ({
        MEMBERSHIP_REQUIRED: 'Сначала подпишись на канал',
        COOLDOWN: 'Награда уже получена. Дождись окончания таймера.',
        UNKNOWN_TASK: 'Задание сейчас недоступно',
        TASK_NOT_READY: 'Условие пока не выполнено',
        ALREADY_CLAIMED: 'Награда уже получена',
      })[err.code] || err.message;
      if (['UNAUTHORIZED', 'FORBIDDEN', 'SUSPENDED'].includes(err.code)) setAdmin(false);
      if (['SUSPENDED', 'UNAUTHORIZED'].includes(err.code)) {
        ready = false;
        $('hat').disabled = true;
        showSync(err.message);
      }
      throw err;
    }
    if (action === 'init' || action === 'exchange_history') approvalReady = r.orders_version === 391;
    return r;
  } finally {
    clearTimeout(timer);
  }
}
function canRetry(err) {
  return !err.status || err.status >= 500 || err.status === 429 || err.status === 408;
}
let serial = Promise.resolve();
function ordered(fn) {
  const promise = serial.then(fn, fn);
  serial = promise.catch(() => {});
  return promise;
}
async function command(action, data = {}) {
  const params = { ...data, requestId: createTapRequestId() };
  let result;
  try {
    try {
      result = await gameRequest(action, params);
    } catch (e) {
      if (!canRetry(e) || e.code === 'UNAUTHORIZED') throw e;
      await new Promise((resolve) => setTimeout(resolve, 350));
      result = await gameRequest(action, params);
    }
  } catch (e) {
    if (tactileWrites.has(action)) failureFeedback(e);
    throw e;
  }
  operationFeedback(action, data, result);
  return result;
}
async function changePlayer(action, data) {
  try {
    await waitForTaps();
  } catch (e) {
    if (tactileWrites.has(action)) failureFeedback(e);
    throw e;
  }
  return ordered(async () => {
    let r;
    try {
      r = await command(action, data);
    } catch (e) {
      // A claim on another device can return an updated snapshot with the rejection.
      if (action === 'secret_claim' && e.player) updatePlayer(e.player, e.secret?.now);
      throw e;
    }
    if (r.player) updatePlayer(r.player, r.server_time);
    if (r.status) applyStatus(r.status);
    if (r.club) acceptClub(r);
    if (Array.isArray(r.tasks)) {
      // Render the state from the same commit, before any subsequent server round trip.
      ++latestTasks;
      taskLoading = false;
      $('scTasksRetry').hidden = true;
      showTasks(r, false);
    }
    return r;
  });
}
function showSync(message) {
  pendingNotice = message || '';
  put('scSync', pendingNotice);
  $('scSync').hidden = !pendingNotice;
}
function storeOutbox() {
  if (!storageKey) return;
  try {
    if (queue.length) localStorage.setItem(storageKey, JSON.stringify({ time: Date.now(), ids: queue }));
    else localStorage.removeItem(storageKey);
  } catch { /* private mode: retain in RAM */ }
}
function renderHUD() {
  const pending = Math.max(0, queue.length - pendingRestore);
  const visible = (Math.round(state.balance * 100) + pending * Math.round(state.reward * 100)) / 100;
  const energy = Math.max(0, getEnergy() - pending);
  const label = cw(visible);
  put('balance', label);
  $('balance').toggleAttribute('data-long', label.length > 10);
  $('balance').toggleAttribute('data-compact', label.length > 15);
  put('energy', energy + ' / ' + state.maxEnergy);
  put('reward', Number(state.reward).toFixed(2));
  $('energybar').style.transform = 'scaleX(' + Math.min(1, energy / state.maxEnergy) + ')';
  $('balance').toggleAttribute('data-pending', pending > 0);
  if (ready && !retry && pendingNotice) showSync('');
}
function render() {
  renderHUD();
  for (const id of ['storeBalance', 'tasksBalance']) put(id, cw(state.balance) + ' CROWNS');
  put('profileBalance', cw(state.balance) + ' CW');
  put('srPoints', cw(state.balance) + ' CW');
  put('exchangeBalance', cw(state.balance));
  for (const id of ['starsBalance', 'giftsBalance', 'gamesBalance', 'gamesRequestBalance']) {
    put(id, cw(state.balance) + ' CW');
  }
}

function updatePlayer(p, serverTime) {
  if (
    !p ||
    ![p.crowns, p.energy, p.max_energy, p.tap_reward].every((v) => v != null && Number.isFinite(+v)) ||
    +p.max_energy <= 0 || +p.tap_reward <= 0
  ) throw new Error('Проверь версию game-api');
  playerData = p;
  state.balance = +p.crowns;
  state.energy = +p.energy;
  state.maxEnergy = +p.max_energy;
  state.reward = +p.tap_reward;
  state.updatedAt = Date.parse(p.updated_at) || Date.now();
  state.energyUpdatedAt = Date.parse(p.energy_updated_at) || state.updatedAt;
  if (Number.isFinite(Date.parse(serverTime))) {
    state.serverTimeOffset = Date.parse(serverTime) - Date.now();
  }
  render();
  if (!$('profileScreen').hidden) renderProfile();
}
async function loadPlayer() {
  if (busyInit) return;
  busyInit = true;
  if (!ready) showSync('Подключение…');
  try {
    await ordered(async () => {
      const r = await gameRequest('init');
      if (r.release !== 37 || r.api_version !== 32 || !r.player || r.edge_patch !== 38) {
        throw new Error('Нужна версия game-api 3.8');
      }
      if (r.patch !== 38 || r.energy_seconds !== 25200) {
        throw new Error('Сначала выполни обновление базы 3.8');
      }
      state.energySeconds = r.energy_seconds;
      const key = 'shlyapa:pending31:' + String(r.player.telegram_id);
      if (storageKey !== key) {
        ++adVersion;
        feedFetched = -Infinity;
        feedRead = null;
        feedKey = '';
        storageKey = key;
        queue = [];
        try {
          const saved = JSON.parse(localStorage.getItem(key) || 'null');
          if (saved && Date.now() - saved.time < 86400000 && Array.isArray(saved.ids)) {
            queue = [
              ...new Set(saved.ids.filter((i) =>
                typeof i === 'string' &&
                /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(i)
              )),
            ].slice(0, 1000);
          }
        } catch {}
        pendingRestore = queue.length;
      }
      retry = 0;
      setAdmin(r.is_admin);
      installEconomy(r.economy);
      applyStatus(r.status);
      ready = true;
      updatePlayer(r.player, r.server_time);
      applyInventory(r.inventory);
      acceptClub(r, true);
      renderProfile();
      $('hat').disabled = false;
      resumeCommunity();
    });
    scheduleSend(0);
    const active = document.querySelector('.app [id$="Screen"]:not([hidden])')?.id.slice(0, -6);
    // Backgrounding Telegram must not clear an unsaved administrator form.
    if (active && isAdmin && adminTabs.some((name) => active === 'admin' + name)) return;
    if (active && active !== 'home') enterScreen(active).catch(report);
    else loadFeed(true).catch(() => {});
  } catch (err) {
    ready = false;
    $('hat').disabled = true;
    setAdmin(false);
    showSync((err.name === 'AbortError' ? 'Нет ответа сервера' : err.message) + ' · Повторить');
  } finally {
    busyInit = false;
  }
}
// CW7.1: visual feedback remains immediate. Batch only the transport, never rewards.
const TAP_LIMIT = 32, TAP_PAUSE_MS = 420, TAP_WINDOW_MS = 2400, TAP_RETRIES = 5;
let flushBy = 0, lastQueuedAt = 0, tapSuspended = false;
function cancelSend() {
  clearTimeout(syncTimer);
  syncTimer = undefined;
}
function scheduleSend(delay) {
  if (sending || !queue.length || !ready) return;
  if (delay === undefined) {
    // A new tap must never bypass the network backoff.
    if (retry) return;
    const urgent = queue.length >= TAP_LIMIT || pendingRestore || tapWaiters.size ||
      tapSuspended || document.hidden || homeScreen.hidden;
    delay = urgent ? 0 : Math.min(flushBy, lastQueuedAt + TAP_PAUSE_MS) - performance.now();
  }
  cancelSend();
  syncTimer = setTimeout(flushTaps, Math.max(0, delay));
}
async function flushTaps() {
  cancelSend();
  if (!queue.length || sending || !ready) return;
  if (navigator.onLine === false) {
    storeOutbox();
    retry = Math.max(1, retry);
    showSync('Нет сети · ' + queue.length + ' · Повторить');
    return;
  }
  sending = true;
  flushBy = 0;
  const ids = queue.slice(0, TAP_LIMIT);
  const owner = storageKey;
  try {
    await ordered(async () => {
      if (owner !== storageKey || !ready) return;
      const r = await gameRequest('tap_batch', { ids });
      if (
        !r.player || ![r.accepted, r.duplicates, r.rejected].every((v) =>
          Number.isInteger(v) && v >= 0
        ) ||
        r.accepted + r.duplicates + r.rejected !== ids.length || !Number.isFinite(+r.player.crowns)
      ) throw new Error('Нет подтверждения');
      queue.splice(0, ids.length);
      pendingRestore = Math.max(0, pendingRestore - ids.length);
      storeOutbox();
      retry = 0;
      updatePlayer(r.player, r.server_time);
      if (r.rejected) report('Недостаточно энергии. Баланс уточнён.');
    });
    if (!queue.length && !$('tasksScreen').hidden && !taskLoading) refreshTasks().catch(report);
  } catch (e) {
    if (!ready || owner !== storageKey) return;
    if (!canRetry(e)) {
      queue.splice(0, ids.length);
      pendingRestore = Math.max(0, pendingRestore - ids.length);
      storeOutbox();
      retry = 0;
      report(e);
      renderHUD();
    } else {
      retry++;
      showSync('Нет подтверждения · ' + queue.length + ' · Повторить');
    }
  } finally {
    sending = false;
    if (!queue.length || !ready) {
      for (const complete of [...tapWaiters]) complete();
    }
    if (!retry) scheduleSend();
    else if (retry <= TAP_RETRIES && !tapSuspended && !document.hidden && navigator.onLine !== false) {
      // Keep outstanding IDs after the last automatic retry. A manual retry, resume or
      // online event restarts delivery. Jitter prevents a synchronized recovery wave.
      const backoff = Math.min(15000, 400 * 2 ** retry);
      scheduleSend(backoff + Math.floor(Math.random() * 350));
    }
  }
}
function wake() {
  if (sending) return;
  cancelSend();
  if (!ready) loadPlayer();
  else if (queue.length) {
    retry = 0;
    flushTaps();
  }
}
function suspendTaps() {
  tapSuspended = true;
  cancelSend();
  storeOutbox();
  if (!retry) flushTaps();
}
function resumeTaps() {
  tapSuspended = false;
  if (queue.length && !document.hidden) wake();
}
let storeFrame = 0, frameBounds = null;
function tapHat(event) {
  if (!ready || event.button > 0) return;
  if (queue.length >= 1000) {
    showSync('Проверь соединение · Повторить');
    return;
  }
  if (getEnergy() <= queue.length) {
    report('Недостаточно энергии');
    return;
  }
  const id = createTapRequestId();
  const bounds = frameBounds ??= tapTarget.getBoundingClientRect();
  queue.push(id);
  lastQueuedAt = performance.now();
  if (!flushBy) flushBy = lastQueuedAt + TAP_WINDOW_MS;
  renderHUD();
  showTapEffect({ bounds, clientX: event.clientX, clientY: event.clientY });
  feedbackSound();
  if (!storeFrame) {
    storeFrame = requestAnimationFrame(() => {
      storeFrame = 0;
      frameBounds = null;
      storeOutbox();
    });
  }
  scheduleSend();
}
const tapTarget = $('hat');
tapTarget.addEventListener('animationend', ({ target }) => {
  if (target.parentNode === tapTarget && target.matches('.tap-particle, .tap-reward')) target.remove();
});
if (window.PointerEvent) {
  tapTarget.addEventListener('pointerdown', tapHat, { passive: true });
  tapTarget.addEventListener('click', (event) => {
    if (event.detail === 0 && !event.pointerType) {
      const b = tapTarget.getBoundingClientRect();
      tapHat({ clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, button: 0 });
    }
  });
} else tapTarget.addEventListener('click', tapHat);
$('scSync').addEventListener('click', wake);
window.addEventListener('online', wake);
window.addEventListener('pagehide', () => {
  setSkyActive(false);
  suspendTaps();
});
window.addEventListener('pageshow', (e) => { if (e.persisted) resumeTaps(); });
document.addEventListener('visibilitychange', () => {
  setSkyActive();
  if (document.hidden) suspendTaps();
  else {
    tapSuspended = false;
    if (!ready || queue.length) wake();
    else loadPlayer();
  }
});

const settingsNav = $('settingsNav'), homeNav = $('homeNav'), tasksNav = $('tasksNav');
const homeScreen = $('homeScreen');
const settingsScreen = $('settingsScreen');
const profileScreen = $('profileScreen');
const tasksScreen = $('tasksScreen');
const valorScreen = $('valorScreen');
const valorNav = $('valorNav');
const leaderboardScreen = $('leaderboardScreen');
const clubScreen = $('clubScreen');
const administrationScreen = $('administrationScreen');
const supportOpen = $('supportOpen');
const administrationBack = $('administrationBack');
const memberCard = $('memberCard');
const aboutScreen = $('aboutScreen');
// MEMBER BENEFITS SCREENS
const exclusiveStatusScreen = $('exclusiveStatusScreen');
const privateAccessScreen = $('privateAccessScreen');
const secretRewardsScreen = $('secretRewardsScreen');

for (const route of ['exclusiveStatus', 'privateAccess', 'secretRewards', 'about']) {
  onBtn($(route + 'Open'), () => showScreen(route));
  onBtn($(route + 'Back'), () => showScreen(route === 'about' ? 'settings' : 'club'));
}
$('tasksClubLink')?.addEventListener('click', () => {
  showScreen('club');
});
// Only a transition requested by Exchange gets the timed reveal.
let revealTimer;
function cancelReveal() {
  clearTimeout(revealTimer);
  revealTimer = undefined;
  memberCard.classList.remove('sc-reveal');
}
function openMemberCard(reveal) {
  memberCard.classList.add('sc-reset');
  flipMember(false);
  const rect = memberCard.getBoundingClientRect();
  memberCard.classList.remove('sc-reset');
  if (!reveal) return;
  if (rect.bottom > document.querySelector('nav.premium-nav').getBoundingClientRect().top - 10) {
    memberCard.scrollIntoView({block:'nearest',behavior:'instant'});
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    flipMember(true);
    return;
  }
  revealTimer = setTimeout(() => {
    revealTimer = undefined;
    if (clubScreen.hidden || clubScreen.classList.contains('screen-exit') || document.hidden) return;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) memberCard.classList.add('sc-reveal');
    flipMember(true);
  }, 450);
}
function flipMember(back) {
  memberCard.classList.toggle('flipped', back);
  memberCard.setAttribute('aria-pressed', String(back));
  memberCard.querySelector('.member-card-front').inert = back;
  memberCard.querySelector('.member-card-back').inert = !back;
}
memberCard?.addEventListener('click', (event) => {
  if (event.target.closest('#buyMemberCard')) return;

  cancelReveal();
  flipMember(!memberCard.classList.contains('flipped'));
});
const storeScreen = $('storeScreen');
const privateEventsButton = $('privateEventsButton');
const storeBack = $('storeBack');
const clubNav = $('clubNav');
const leaderboardNav = $('leaderboardNav');
const leaderboardBack = $('leaderboardBack');
const profileOpen = $('profileOpen');
const profileBack = $('profileBack');
const settingsBack = $('settingsBack');
let screenTransitionTimer = null;
const nativeBack = tg?.isVersionAtLeast?.('6.1') ? tg.BackButton : null;
nativeBack?.onClick?.(() => {
  if (!$('scWelcome').hidden) return;
  if (!$('wheelWinOverlay').hidden) {
    closeReceipt();
    return;
  }
  const screen = document.querySelector('.app [id$="Screen"]:not([hidden])');
  const back = screen?.querySelector('button[id$="Back"]');
  if (back) back.click();
  else if (screen?.id !== 'homeScreen') showScreen('home');
});

function showScreen(screen, revealCard = false) {
  if (adminTabs.some((name) => 'admin' + name === screen) && !isAdmin) return;
  if (screen !== 'adminExchange' && !priceEditor.canLeave()) return;
  const screens = document.querySelectorAll(
    '.app [id$="Screen"]',
  );

  const target = document.getElementById(screen + 'Screen');

  if (!target) return;
  if (screen !== 'home' && !homeScreen.hidden && queue.length && !retry) flushTaps();
  if ($('scMessage').hasAttribute('data-scoped')) $('scMessage').hidden = true;
  clearTimeout(screenTransitionTimer);
  cancelReveal();
  secretPanel.leave();

  screens.forEach((item) => {
    item.classList.remove('screen-exit');
  });

  const current = Array.from(screens).find(
    (item) => !item.hidden && item !== target,
  );

  if (current) {
    current.classList.add('screen-exit');
  }

  screenTransitionTimer = setTimeout(() => {
    screens.forEach((item) => {
      item.hidden = item !== target;
      item.classList.remove('screen-exit');
    });

    if (adminTabs.some((name) => 'admin' + name === screen) && !isAdmin) {
      target.hidden = true;
      $('settingsScreen').hidden = false;
      return;
    }
    target.hidden = false;
    crownAuction.screenChanged(screen);
    if (screen === 'home') nativeBack?.hide?.();
    else nativeBack?.show?.();
    if (screen !== 'profile') $('scActivity').open = false;
    if (screen !== 'tasks' && referralPanel && !referralPanel.hidden) setReferralOpen(false);
    if (screen !== 'adminPlayers') ++playerCardRevision;
    window.scrollTo(0, 0);
    if (screen === 'club') openMemberCard(revealCard === true);
    if (ready) enterScreen(screen).catch(report);
  }, current && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 85 : 0);

  homeNav?.classList.toggle('active', screen === 'home');
  clubNav?.classList.toggle('active', screen === 'club');
  tasksNav?.classList.toggle('active', screen === 'tasks');
  valorNav?.classList.toggle('active', screen === 'valor');

  $('exchangeNav').classList.toggle(
    'active',
    ['exchange', 'stars', 'gifts', 'games', 'gamesRequest'].includes(screen),
  );
  if (screen !== 'wheel' && wheelTurn) {
    wheelTurn.left = true;
    wheelTurn.cancel?.();
  }
  if (screen !== 'wheel' && !$('wheelWinOverlay').hidden) closeReceipt();
  if (screen !== 'exchange') focusOrder = '';
  if (screen !== 'gifts') $('giftAnimation').hidden = true;
  if (screen !== 'valor') {
    ++valorVersion;
    cancelAnimationFrame(valorAnimationFrame);
  }
  settingsNav?.classList.toggle(
    'active',
    screen === 'settings' || screen === 'profile',
  );
}

privateEventsButton?.addEventListener('click', () => {
  showScreen('store');
});
const clubChallengesButton = document.getElementById('clubChallengesButton');
const clubChallengesScreen = document.getElementById('clubChallengesScreen');

clubChallengesButton?.addEventListener('click', () => {
  showScreen('clubChallenges');
});
const clubChallengesBack = document.getElementById('clubChallengesBack');

clubChallengesBack?.addEventListener('click', () => {
  showScreen('club');
});
storeBack?.addEventListener('click', () => {
  showScreen('club');
});

onBtn(homeNav, () => showScreen('home'));
onBtn(tasksNav, () => showScreen('tasks'));

onBtn($('scRankRefresh'), () => loadLeaderboard(leaderboardCurrentPeriod));
// VALOR follows aggregate club balances. Percentages use the first point in the selected period.
let valorVersion = 0, valorActivePeriod = '1H', valorAnimationFrame = 0;
let valorDisplayPoints = Array(13).fill(50), roadmap = Date.parse('2027-11-27T00:00:00+03:00');
let valorSamples = null, selectedPoint = 12;
const plot = $('scPlot');
let activePlotPointer = null, plotSelection = null;
const dateFormat = Object.fromEntries(
  ['ru', 'en'].map((lang) => [
    lang,
    new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }),
  ]),
);

function signedChange(value) {
  const size = Math.abs(value);
  if (size < 1e-10) return '0.00%';
  return (value > 0 ? '+' : '−') + (size < .005 ? '<0.01' : size.toFixed(2)) + '%';
}
function paintChange(el, value) {
  el.textContent = signedChange(value);
  el.dataset.sign = value > 0 ? 'plus' : value < 0 ? 'minus' : 'equal';
}
function showValue(value, change, selected = false) {
  const ru = currentLanguage === 'ru';
  put(
    'scIndexTitle',
    selected ? (ru ? 'ВЫБРАННАЯ ТОЧКА' : 'SELECTED POINT') : (ru ? 'ТЕКУЩИЙ ИНДЕКС' : 'CURRENT INDEX'),
  );
  put('valorPrice', value.toFixed(3));
  paintChange($('valorChange'), change);
  $('scValorNow').hidden = !selected;
  put('scValorNow', ru ? 'Сейчас' : 'Now');
}
function hideValorPoint() {
  plotSelection = null;
  activePlotPointer = null;
  $('scPlotMarker').hidden = true;
  $('scPlotReadout').hidden = true;
  $('scValorNow').hidden = true;
  selectedPoint = 12;
  plot.setAttribute('aria-valuenow', '12');
  if (valorSamples) {
    showValue(valorSamples.points[12], valorSamples.change);
    plot.setAttribute(
      'aria-valuetext',
      valorSamples.points[12].toFixed(6) + ' · ' + signedChange(valorSamples.change),
    );
  }
}
// Interpolate with the same tangents as the visible SVG. A released finger settles on a real sample.
function sampleCurve(samples, x) {
  const i = Math.floor(x);
  if (x === i) return samples[i];
  const t = x - i, u = 1 - t;
  const a = samples[i], b = samples[i + 1];
  return a * u * u * (1 + 2 * t) + b * t * t * (3 - 2 * t) +
    t * u * (u * curveSlope(samples, i) - t * curveSlope(samples, i + 1));
}
function placeMarker() {
  if (plotSelection === null) return;
  const marker = $('scPlotMarker');
  marker.style.left = 100 * plotSelection / 12 + '%';
  const y = 75 - 1.16 * (sampleCurve(valorDisplayPoints, plotSelection) - 50);
  marker.style.setProperty('--pos', 100 * y / 150 + '%');
  $('scPlotReadout').classList.toggle('sc-invert', plotSelection > 6);
  $('scPlotReadout').classList.toggle('sc-lower', y < 68);
}
function moveValorPoint(i) {
  if (!valorSamples) return;
  const x = plotSelection = Math.max(0, Math.min(12, i));
  selectedPoint = Math.round(x);
  const { period, points, updated } = valorSamples;
  const minutes = ({ '1H': 60, '24H': 1440, '7D': 10080, '30D': 43200 })[period];
  const stamp = Date.parse(updated) - (12 - x) * minutes * 5000;
  const time = (dateFormat[currentLanguage] || dateFormat.ru).format(stamp);
  const v = sampleCurve(points, x);
  const change = 100 * (v - points[0]) / points[0];
  const value = (Number.isInteger(x) ? '' : '≈ ') + v.toFixed(6);
  $('scPlotMarker').hidden = false;
  $('scPlotReadout').hidden = false;
  put('scReadTime', time);
  put('scReadValue', value);
  paintChange($('scReadPct'), change);
  placeMarker();
  showValue(v, change, true);
  plot.setAttribute('aria-valuenow', String(selectedPoint));
  plot.setAttribute('aria-valuetext', time + ' · ' + value + ' · ' + signedChange(change));
}
function pickValorPoint(event, release = false) {
  const r = plot.getBoundingClientRect();
  if (!r.width) return;
  const x = 12 * (event.clientX - r.left) / r.width;
  moveValorPoint(release ? Math.round(x) : x);
}
plot.addEventListener('pointerdown', (event) => {
  if (event.button > 0 || !event.isPrimary || !valorSamples) return;
  activePlotPointer = event.pointerId;
  try {
    plot.setPointerCapture(event.pointerId);
  } catch {}
  pickValorPoint(event);
}, { passive: true });
plot.addEventListener('pointermove', (event) => {
  if (event.pointerId === activePlotPointer) pickValorPoint(event);
}, { passive: true });
plot.addEventListener('pointerup', (event) => {
  if (event.pointerId !== activePlotPointer) return;
  activePlotPointer = null;
  pickValorPoint(event, true);
}, { passive: true });
plot.addEventListener('pointercancel', (event) => {
  if (event.pointerId === activePlotPointer) hideValorPoint();
});
plot.addEventListener('lostpointercapture', (event) => {
  if (event.pointerId === activePlotPointer) {
    activePlotPointer = null;
    moveValorPoint(selectedPoint);
  }
});
onBtn($('scValorNow'), () => {
  hideValorPoint();
  if (valorSamples && Date.now() + state.serverTimeOffset - Date.parse(valorSamples.updated) > 60000) {
    return renderValor();
  }
});
plot.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    hideValorPoint();
    return;
  }
  const idx = ({
    Home: 0,
    End: 12,
    ArrowRight: selectedPoint + 1,
    ArrowUp: selectedPoint + 1,
    ArrowLeft: selectedPoint - 1,
    ArrowDown: selectedPoint - 1,
  })[event.key];
  if (typeof idx === 'number') {
    event.preventDefault();
    moveValorPoint(idx);
  }
});
// Keep the exact samples. Vertical padding stops a single sparse interval from filling the chart.
function scaleIndex(points) {
  const lo = Math.min(...points), hi = Math.max(...points), span = hi - lo;
  let steepest = 0;
  for (let i = 1; i < points.length; i++) {
    steepest = Math.max(steepest, Math.abs(points[i] - points[i - 1]));
  }
  const range = Math.max(span, steepest * 2.85, .0005);
  return points.map((y) => 50 + 68 * ((y - lo) - span / 2) / range);
}
// Monotone cubic Hermite segments. Flat intervals remain flat, including the last one.
function curveSlope(values, i) {
  const n = values.length - 1;
  if (i === 0) return values[1] - values[0];
  if (i === n) return values[n] - values[n - 1];
  const a = values[i] - values[i - 1], b = values[i + 1] - values[i];
  return a * b <= 0 ? 0 : 2 * a * b / (a + b);
}
function indexPaths(values) {
  const y = values.map((value) => 75 - 1.16 * (value - 50));
  const n = y.length - 1, dx = 320 / n;
  const tangent = (i) => curveSlope(y, i);
  const pos = (i, v) => (dx * i).toFixed(3) + ' ' + v.toFixed(3);
  const parts = ['M' + pos(0, y[0])];
  for (let i = 0; i < n; i++) {
    parts.push(
      'C' + pos(i + 1 / 3, y[i] + tangent(i) / 3) + ' ' +
        pos(i + 2 / 3, y[i + 1] - tangent(i + 1) / 3) + ' ' + pos(i + 1, y[i + 1]),
    );
  }
  return {
    main: parts.slice(0, -1).join(' '),
    end: 'M' + pos(n - 1, y[n - 1]) + ' ' + parts.at(-1),
    area: parts.join(' ') + ' L320 150 L0 150 Z',
    tip: y[n],
  };
}
function drawIndex(values) {
  const path = indexPaths(values);
  $('valorLine').setAttribute('d', path.main);
  $('valorTip').setAttribute('d', path.end);
  $('valorArea').setAttribute('d', path.area);
  $('valorSpot').setAttribute('cy', String(path.tip));
  $('valorSpot').setAttribute('opacity', '1');
  const base = 75 - 1.16 * (values[0] - 50);
  $('valorBase').setAttribute('d', 'M0 ' + base + 'H320');
  $('scBaseLabel').setAttribute('y', String(base + (values[1] > values[0] ? 14 : -7)));
  $('scBaseLabel').setAttribute('opacity', '1');
  placeMarker();
}
async function renderValor(period = valorActivePeriod) {
  const version = ++valorVersion;
  valorActivePeriod = period;
  hideValorPoint();
  valorSamples = null;
  document.querySelectorAll('.valor-period').forEach((b) =>
    b.classList.toggle('active', b.dataset.period === period)
  );
  put('valorAsOf', 'Обновление…');
  try {
    await waitForTaps();
    const { valor: v } = await gameRequest('get_valor', { period });
    if (version !== valorVersion || v.period !== period) return;
    if (
      !Array.isArray(v.points) || v.points.length !== 13 || !v.points.every((v) =>
        Number.isFinite(v) && v > 0
      ) || !Number.isFinite(v.change)
    ) {
      throw new Error('Данные индекса недоступны');
    }
    valorSamples = v;
    selectedPoint = 12;
    plot.setAttribute('aria-valuenow', '12');
    plot.setAttribute('aria-valuetext', v.points[12].toFixed(6) + ' · ' + signedChange(v.change));
    roadmap = Date.parse(v.roadmap);
    const from = [...valorDisplayPoints], dest = scaleIndex(v.points);
    showValue(v.points.at(-1), v.change);
    const events = document.querySelectorAll('.valor-event-data strong');
    events[0].textContent = v.launch.toFixed(3);
    paintChange(events[1], v.change);
    events[2].textContent = period;
    put('valorAsOf', 'Обновлено в ' + new Date(v.updated).toLocaleTimeString('ru-RU'));
    cancelAnimationFrame(valorAnimationFrame);
    const start = performance.now(), reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frame = (now) => {
      if (version !== valorVersion || valorScreen.hidden) return;
      const t = reduce ? 1 : Math.max(0, Math.min(1, (now - start) / 580));
      valorDisplayPoints = dest.map((y, i) => from[i] + (y - from[i]) * (t * t * (3 - 2 * t)));
      drawIndex(valorDisplayPoints);
      if (t < 1) valorAnimationFrame = requestAnimationFrame(frame);
    };
    valorAnimationFrame = requestAnimationFrame(frame);
  } catch (e) {
    if (version === valorVersion) {
      if (valorActivePeriod === period) {
        $('valorLine').setAttribute('d', '');
        $('valorArea').setAttribute('d', '');
        $('valorTip').setAttribute('d', '');
        $('valorSpot').setAttribute('opacity', '0');
        $('scBaseLabel').setAttribute('opacity', '0');
        $('valorBase').setAttribute('d', '');
        plot.removeAttribute('aria-valuetext');
        delete $('valorChange').dataset.sign;
        put('valorPrice', '—');
        put('valorChange', '—');
        const legend = document.querySelectorAll('.valor-event-data strong');
        legend[1].textContent = '—';
        legend[2].textContent = period;
      }
      put('valorAsOf', 'Не удалось обновить');
      report(e);
    }
  }
}
document.querySelectorAll('.valor-period').forEach((b) => onBtn(b, () => renderValor(b.dataset.period)));
onBtn($('refreshValor'), () => renderValor());
setInterval(() => {
  if (ready && !document.hidden && !valorScreen.hidden && plotSelection === null) renderValor();
}, 60000);

settingsNav?.addEventListener('click', () => showScreen('settings'));
supportOpen?.addEventListener('click', () => {
  showScreen('administration');
});

administrationBack?.addEventListener('click', () => {
  showScreen('settings');
});
settingsBack?.addEventListener('click', () => showScreen('home'));

/* =========================
   SERVER LEADERBOARD
========================= */

const leaderboardPageSize = 10;

let leaderboardCurrentPeriod = 'week';
let leaderboardPlayers = [];
let leaderboardHasMore = false;
let leaderboardIsLoading = false;
let leaderboardRequestVersion = 0;

const leaderboardList = $('leaderboardList');
const myLeaderboardName = $('myLeaderboardName');
const myLeaderboardRank = $('myLeaderboardRank');
const myLeaderboardCrowns = $('myLeaderboardCrowns');

function formatLeaderboardCrowns(value) {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return '0.00';
  }

  return amount.toLocaleString(currentLanguage === 'ru' ? 'ru-RU' : 'en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function setLeaderboardPodiumPlace(selector, player, fallbackName) {
  const place = document.querySelector(selector);

  if (!place) return;

  const nameElement = place.querySelector('.podium-name');
  const crownsElement = place.querySelector('.podium-crowns');

  if (nameElement) {
    const username = player?.username ? String(player.username).replace(/^@/, '') : '';

    nameElement.textContent = username ? '@' + username : player ? fallbackName : '—';
  }

  if (crownsElement) {
    crownsElement.textContent = player ? formatLeaderboardCrowns(player.crowns) + ' CW' : '';
  }
}

function renderLeaderboardPodium() {
  setLeaderboardPodiumPlace(
    '.podium-place.second',
    leaderboardPlayers[1],
    'PLAYER 2',
  );

  setLeaderboardPodiumPlace(
    '.podium-place.first',
    leaderboardPlayers[0],
    'PLAYER 1',
  );

  setLeaderboardPodiumPlace(
    '.podium-place.third',
    leaderboardPlayers[2],
    'PLAYER 3',
  );
}

function renderLeaderboardMyPosition(me) {
  const panel = document.querySelector('.leaderboard-my-position');
  if (panel) panel.hidden = !me || me.excluded === true;

  if (myLeaderboardName) {
    const username = me?.username ? String(me.username).replace(/^@/, '') : '';

    myLeaderboardName.textContent = username ? '@' + username : 'PLAYER';
  }

  if (myLeaderboardRank) {
    myLeaderboardRank.textContent = me?.rank === null || me?.rank === undefined ? '—' : String(me.rank);
  }

  if (myLeaderboardCrowns) {
    myLeaderboardCrowns.textContent = formatLeaderboardCrowns(me?.crowns) + ' CW';
  }
}

function createLeaderboardRow(player) {
  const row = document.createElement('div');
  row.className = 'leaderboard-row';

  const rank = document.createElement('span');
  rank.className = 'leaderboard-rank';
  rank.textContent = String(player.rank).padStart(2, '0');

  const identity = document.createElement('div');
  identity.className = 'leaderboard-player';

  const name = document.createElement('b');

  const username = player.username ? String(player.username).replace(/^@/, '') : '';

  name.textContent = username ? '@' + username : 'PLAYER';

  const member = document.createElement('small');
  member.textContent = currentLanguage === 'ru' ? 'ИГРОК' : 'PLAYER';

  identity.append(name, member);

  const crowns = document.createElement('strong');

  crowns.appendChild(
    document.createTextNode(
      formatLeaderboardCrowns(player.crowns) + ' ',
    ),
  );

  const currency = document.createElement('small');
  currency.textContent = 'CW';

  crowns.appendChild(currency);

  row.append(rank, identity, crowns);

  return row;
}

function renderLeaderboard() {
  if (!leaderboardList) return;

  leaderboardList.replaceChildren();

  renderLeaderboardPodium();

  leaderboardPlayers.slice(3).forEach((player) => {
    leaderboardList.appendChild(
      createLeaderboardRow(player),
    );
  });

  if (leaderboardPlayers.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'leaderboard-empty';
    empty.textContent = currentLanguage === 'ru'
      ? 'В этом периоде пока нет игроков.'
      : 'No players in this period yet.';
    leaderboardList.appendChild(empty);
  }

  if (leaderboardHasMore) {
    const loadMore = document.createElement('button');

    loadMore.type = 'button';
    loadMore.className = 'leaderboard-load-more';
    loadMore.textContent = currentLanguage === 'ru'
      ? (leaderboardIsLoading ? 'ЗАГРУЗКА…' : 'ПОКАЗАТЬ ЕЩЁ')
      : (leaderboardIsLoading ? 'LOADING…' : 'LOAD MORE');

    loadMore.disabled = leaderboardIsLoading;

    loadMore.style.cssText = `
      display: block;
      width: 100%;
      padding: 14px;
      margin-top: 12px;
      border: 1px solid #b99550;
      border-radius: 10px;
      background: #17130c;
      color: #e7c77f;
      font-weight: 700;
      cursor: pointer;
    `;

    loadMore.addEventListener('click', () => {
      loadLeaderboard(leaderboardCurrentPeriod, true);
    });

    leaderboardList.appendChild(loadMore);
  }
}

function showLeaderboardMessage(message) {
  if (!leaderboardList) return;

  leaderboardList.replaceChildren();

  const status = document.createElement('p');
  status.className = 'leaderboard-empty';
  status.textContent = message;

  leaderboardList.appendChild(status);
}

async function loadLeaderboard(
  period = leaderboardCurrentPeriod,
  append = false,
) {
  if (!['week', 'month', 'all'].includes(period)) {
    console.error('Недопустимый период лидерборда:', period);
    return;
  }

  if (append && leaderboardIsLoading) {
    return;
  }

  leaderboardCurrentPeriod = period;

  const requestVersion = ++leaderboardRequestVersion;

  leaderboardIsLoading = true;

  if (!append) {
    leaderboardPlayers = [];
    leaderboardHasMore = false;

    renderLeaderboardMyPosition(null);
    renderLeaderboardPodium();
    put('scRankCount', '…');
    showLeaderboardMessage(currentLanguage === 'ru' ? 'ЗАГРУЗКА…' : 'LOADING…');
  } else {
    renderLeaderboard();
  }

  const offset = append ? leaderboardPlayers.length : 0;

  try {
    await waitForTaps();
    const result = await gameRequest('get_leaderboard', {
      period,
      limit: leaderboardPageSize,
      offset,
    });

    if (requestVersion !== leaderboardRequestVersion) {
      return;
    }

    if (
      !result ||
      !Array.isArray(result.players) ||
      !result.pagination ||
      typeof result.pagination !== 'object' ||
      !result.me ||
      typeof result.me !== 'object'
    ) {
      throw new Error(
        'Сервер вернул ответ лидерборда неправильного формата.',
      );
    }

    const validPlayers = result.players.every((player) =>
      player &&
      typeof player === 'object' &&
      Number.isFinite(Number(player.rank)) &&
      player.crowns !== undefined
    );

    if (!validPlayers) {
      throw new Error(
        'В списке лидерборда обнаружены некорректные данные.',
      );
    }

    put(
      'scRankCount',
      (currentLanguage === 'ru' ? 'Игроков · ' : 'Players · ') + result.pagination.total,
    );
    const sortedPlayers = result.players
      .slice()
      .sort((a, b) => Number(a.rank) - Number(b.rank));

    leaderboardPlayers = append ? leaderboardPlayers.concat(sortedPlayers) : sortedPlayers;

    leaderboardHasMore = result.pagination.has_more === true &&
      sortedPlayers.length > 0;

    leaderboardIsLoading = false;

    renderLeaderboard();
    renderLeaderboardMyPosition(result.me);
  } catch (error) {
    if (requestVersion !== leaderboardRequestVersion) {
      return;
    }

    leaderboardIsLoading = false;

    console.error('Ошибка загрузки лидерборда:', error);

    if (append) {
      renderLeaderboard();
    } else {
      renderLeaderboardPodium();
      renderLeaderboardMyPosition(null);

      showLeaderboardMessage(
        currentLanguage === 'ru'
          ? 'Не удалось загрузить рейтинг. Попробуй ещё раз.'
          : 'Unable to load ranking. Please try again.',
      );

      const retryButton = document.createElement('button');

      retryButton.type = 'button';
      retryButton.className = 'leaderboard-load-more';
      retryButton.textContent = currentLanguage === 'ru' ? 'ПОВТОРИТЬ' : 'RETRY';

      retryButton.addEventListener('click', () => {
        loadLeaderboard(leaderboardCurrentPeriod);
      });

      retryButton.style.cssText = `
        display: block;
        width: 100%;
        padding: 14px;
        margin-top: 12px;
        border: 1px solid #b99550;
        border-radius: 10px;
        background: #17130c;
        color: #e7c77f;
        font-weight: 700;
      `;

      leaderboardList?.appendChild(retryButton);
    }
  } finally {
    if (requestVersion === leaderboardRequestVersion) {
      leaderboardIsLoading = false;
    }
  }
}

// Открытие лидерборда
leaderboardNav?.addEventListener('click', () => {
  showScreen('leaderboard');
});

// Навигация Club — СОХРАНЯЕМ
clubNav?.addEventListener('click', () => {
  showScreen('club');
});

// Возврат из лидерборда
leaderboardBack?.addEventListener('click', () => {
  showScreen('home');
});

// Переключение периодов
document.querySelectorAll('.leaderboard-period').forEach((button) => {
  button.addEventListener('click', () => {
    const period = button.dataset.period;

    if (!['week', 'month', 'all'].includes(period)) {
      return;
    }

    document.querySelectorAll('.leaderboard-period').forEach((item) => {
      item.classList.toggle('active', item === button);
    });

    loadLeaderboard(period);
  });
});

profileOpen?.addEventListener('click', () => {
  renderProfile();
  showScreen('profile');
});

profileBack?.addEventListener('click', () => {
  showScreen('settings');
});

// LANGUAGE

const langRu = $('langRu');
const langEn = $('langEn');

const navLabels = document.querySelectorAll('nav button small');
const translations = {
  ru: {
    join: 'ВСТУПИТЬ В СООБЩЕСТВО ›',
    balance: 'ВАШ БАЛАНС',
    crowns: 'КОРОНЫ',
    energy: '⚡ ЭНЕРГИЯ',
    tap: 'НАЖМИ НА ШЛЯПУ',
    hint: 'НАЖИМАЙ И ПОЛУЧАЙ CROWNS',
    back: '← НАЗАД',
    home: 'ГЛАВНАЯ',
    tasks: 'ЗАДАНИЯ',
    currentRate: 'Текущий курс',

    requestHistory: 'ИСТОРИЯ ЗАЯВОК',

    rewards: 'НАГРАДЫ',
    settings: 'НАСТРОЙКИ',
    settingsTitle: 'НАСТРОЙКИ',
    settingsDescription: 'Настройки приложения',
    account: 'АККАУНТ',
    profile: 'ПРОФИЛЬ',
    profileDescription: 'Профиль игрока',
    preferences: 'ПРЕДПОЧТЕНИЯ',
    language: 'ЯЗЫК',
    languageDescription: 'Язык приложения',
    sound: 'ЗВУК',
    soundDescription: 'Звуковые эффекты',
    vibration: 'Вибрация', vibrationHint: 'Отклик на кнопки и действия',
    notifications: 'УВЕДОМЛЕНИЯ',
    notificationsDescription: 'Игровые уведомления',
    information: 'ИНФОРМАЦИЯ',
    support: 'ПОДДЕРЖКА',
    supportDescription: 'Связаться с поддержкой',
    about: 'О SHLYAPACOIN',
    aboutDescription: 'Информация о проекте',
    on: 'ВКЛ',
    off: 'ВЫКЛ',
  },

  en: {
    join: 'JOIN COMMUNITY ›',
    balance: 'YOUR BALANCE',
    crowns: 'CROWNS',
    energy: '⚡ ENERGY',
    tap: 'TAP THE HAT',
    hint: 'TAP TO EARN CROWNS',
    back: '← BACK',
    home: 'HOME',
    tasks: 'TASKS',
    currentRate: 'Current rate',

    requestHistory: 'REQUEST HISTORY',

    rewards: 'REWARDS',
    settings: 'SETTINGS',
    settingsTitle: 'SETTINGS',
    settingsDescription: 'Application settings',
    account: 'ACCOUNT',
    profile: 'PROFILE',
    profileDescription: 'Player profile',
    preferences: 'PREFERENCES',
    language: 'LANGUAGE',
    languageDescription: 'Application language',
    sound: 'SOUND',
    soundDescription: 'Sound effects',
    vibration: 'Vibration', vibrationHint: 'Feedback for buttons and actions',
    notifications: 'NOTIFICATIONS',
    notificationsDescription: 'Game notifications',
    information: 'INFORMATION',
    support: 'SUPPORT',
    supportDescription: 'Contact support',
    about: 'ABOUT SHLYAPACOIN',
    aboutDescription: 'Project information',
    on: 'ON',
    off: 'OFF',
  },
};

function setText(selector, value) {
  const element = document.querySelector(selector);
  if (element) element.textContent = value;
}

function applyLanguage() {
  priceEditor.language();
  secretPanel.language();
  crownAuction.translate();
  const t = translations[currentLanguage];

  document.documentElement.lang = currentLanguage;
  put('scListingLabel', currentLanguage === 'ru' ? 'ДО ЛИСТИНГА ОСТАЛОСЬ' : 'TIME UNTIL LISTING');
  put(
    'scActivityTitle',
    currentLanguage === 'ru' ? 'История начислений и покупок' : 'Rewards and purchases',
  );

  setText('#storeNftDescription',
    currentLanguage === 'ru' ? 'NOIR COLLECTION · 5 предметов для профиля' : 'NOIR COLLECTION · 5 items for your profile');
  setText('#storeHatDescription',
    currentLanguage === 'ru' ? 'Одна покупка. Скин остаётся навсегда.' : 'Every skin is yours to keep.');
  renderHatSkins();
  renderNftProducts();
  collectionClock();
  setText('.join', t.join);
  setText('.stats > div:first-child small', t.balance);
  setText('.stats > div:first-child span', t.crowns);
  setText('.energy small', t.energy);
  setText('.hint', t.hint);

  const tapnote = document.querySelector('.tapnote');
  if (tapnote) {
    const textNode = [...tapnote.childNodes].find((node) => node.nodeType === 3);
    if (textNode) textNode.textContent = t.tap + ' ';
  }

  const ru = currentLanguage === 'ru';
  setText('#settingsBack', t.back);
  setText('#leaderboardBack', t.back);
  setText('#wheelBack', t.back);
  setText('#leaderboardScreen .leaderboard-heading h2', ru ? 'РЕЙТИНГ' : 'LEADERBOARD');
  setText(
    '#leaderboardScreen .leaderboard-heading p',
    ru ? 'Лучшие игроки SHLYAPACOIN' : 'Top SHLYAPACOIN players',
  );
  setText('.leaderboard-my-position > small', ru ? 'ТВОЯ ПОЗИЦИЯ' : 'YOUR POSITION');
  setText('.leaderboard-my-identity span', ru ? 'ТЫ' : 'YOU');
  setText('#myLeaderboardRank + span', ru ? 'МЕСТО' : 'YOUR RANK');
  put('scRankRefresh', ru ? 'Обновить' : 'Refresh');
  put('wheelUntil', ru ? 'ДО СЛЕДУЮЩЕЙ НАГРАДЫ' : 'NEXT REWARD IN');
  put('wheelWinClaim', ru ? 'ГОТОВО' : 'DONE');
  setText('#wheelWinOverlay h2', ru ? 'ПОЗДРАВЛЯЕМ!' : 'CONGRATULATIONS!');
  setText('.wheel-win-subtitle', ru ? 'ЗАЧИСЛЕНО НА БАЛАНС' : 'CREDITED TO YOUR BALANCE');

  setText('#leaderboardNav small', ru ? 'РЕЙТИНГ' : 'RANKING');
  setText('#settingsNav small', t.settings);
  setText('#wheelBanner b', ru ? 'Колесо наград' : 'Daily wheel');
  put('referralTitle', ru ? 'Реферальная система' : 'Referral program');
  put('referralHint', ru ? 'Твоя ссылка и статистика' : 'Your link and statistics');
  put('referralLinkLabel', ru ? 'ТВОЯ ССЫЛКА ДЛЯ ПРИГЛАШЕНИЙ' : 'YOUR PERSONAL INVITE LINK');
  referralLinkInput.placeholder = ru ? 'Ссылка появится после подключения' : 'Your link will appear once connected';
  put('referralRewardLabel', ru ? 'ЗА ДРУГА' : 'INVITE REWARD');
  put('referralRewardNote', ru ? 'За первый вход друга по твоей ссылке' : 'When a friend first joins using your link');
  put('referralBonusLabel', ru ? 'БОНУС' : 'BONUS');
  put('referralBonusNote', ru ? 'От его игровых начислений без бонусов за приглашения' : 'Of their game earnings, excluding referral bonuses');
  put('referralStatsTitle', ru ? 'СТАТИСТИКА ПРИГЛАШЕНИЙ' : 'YOUR REFERRAL STATISTICS');
  put('referralCountLabel', ru ? 'Приглашённых участников' : 'Friends invited');
  put('referralCreditLabel', ru ? 'За приглашения' : 'Invite rewards');
  put('referralShareLabel', ru ? 'Бонус 3%' : '3% bonus');
  put('referralTotalLabel', ru ? 'Всего получено' : 'Total earned');
  put('scReferralRefresh', ru ? 'Обновить статистику' : 'Refresh statistics');
  put('referralCopyButton', ru ? 'СКОПИРОВАТЬ ССЫЛКУ' : 'COPY LINK');
  put(
    'scIndexGuide',
    ru
      ? 'Проведи пальцем по графику. Изменение показано с начала периода.'
      : 'Drag along the line. Change is measured from the start of the period.',
  );
  setText('#settingsScreen .settings-heading h2', t.settingsTitle);
  setText('#settingsScreen .settings-heading p', t.settingsDescription);
  const navTexts = [
    t.home,
    t.tasks,
    currentLanguage === 'ru' ? 'ОБМЕН' : 'EXCHANGE',
    'CLUB',
    'VALOR',
  ];

  navLabels.forEach((element, index) => {
    if (navTexts[index]) element.textContent = navTexts[index];
  });

  const cards = document.querySelectorAll('#settingsScreen .settings-card');
  const cardTitles = [t.account, t.preferences, t.information];

  cards.forEach((card, index) => {
    const heading = card.querySelector(':scope > small');
    if (heading && cardTitles[index]) {
      heading.textContent = cardTitles[index];
    }
  });

  const rows = document.querySelectorAll('#settingsScreen .settings-item');
  const rowTexts = [
    [t.profile, t.profileDescription],
    [t.language, t.languageDescription],
    [t.sound, t.soundDescription],
    ...(vibrationToggle ? [[t.vibration, t.vibrationHint]] : []),
    [t.notifications, t.notificationsDescription],
    [t.support, t.supportDescription],
    [t.about, t.aboutDescription],
    ru
      ? ['ПОЛИТИКА КОНФИДЕНЦИАЛЬНОСТИ', 'Обработка и защита данных']
      : ['PRIVACY POLICY', 'How your data is handled'],
    ru
      ? ['ОБРАЩЕНИЯ', 'Написать администрации и увидеть ответы']
      : ['INBOX', 'Contact the team and read replies'],
    ['ADMIN PANEL', ru ? 'Управление SHLYAPACOIN' : 'Manage SHLYAPACOIN'],
  ];

  rows.forEach((row, index) => {
    const title = row.querySelector('b');
    const description = row.querySelector('p');

    if (title && rowTexts[index]) title.textContent = rowTexts[index][0];
    if (description && rowTexts[index]) description.textContent = rowTexts[index][1];
  });

  langRu?.classList.toggle('selected', currentLanguage === 'ru');
  langEn?.classList.toggle('selected', currentLanguage === 'en');

  updateToggleLabels();
  renderHUD();
  if (club) {
    paintClub();
    showCollection();
  }
}

langRu?.addEventListener('click', () => {
  currentLanguage = 'ru';
  prefs.setItem('shlyapa_language', 'ru');
  applyLanguage();
  updatePreferences();
});

langEn?.addEventListener('click', () => {
  currentLanguage = 'en';
  prefs.setItem('shlyapa_language', 'en');
  applyLanguage();
  updatePreferences();
});

// SOUND AND NOTIFICATIONS

const vibrationToggle = $('vibrationToggle');
vibrationToggle?.addEventListener('click', () => {
  vibrationEnabled = !vibrationEnabled;
  prefs.setItem(vibrationKey, String(vibrationEnabled));
  updateToggleLabels();
  if (vibrationEnabled) haptic('select');
});
const soundToggle = $('soundToggle');
const notificationsToggle = $('notificationsToggle');

let soundEnabled = prefs.getItem('shlyapa_sound') === 'true';
let notificationsEnabled = prefs.getItem('shlyapa_notifications') === 'true';

function updateToggleLabels() {
  vibrationToggle?.setAttribute('aria-checked', String(vibrationEnabled));
  const t = translations[currentLanguage];

  if (soundToggle) {
    soundToggle.textContent = soundEnabled ? t.on : t.off;
    soundToggle.classList.toggle('enabled', soundEnabled);
    soundToggle.setAttribute('aria-pressed', String(soundEnabled));
  }

  if (notificationsToggle) {
    notificationsToggle.textContent = notificationsEnabled ? t.on : t.off;
    notificationsToggle.classList.toggle('enabled', notificationsEnabled);
    notificationsToggle.setAttribute('aria-pressed', String(notificationsEnabled));
  }
}

soundToggle?.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  if (soundEnabled) feedbackSound();
  prefs.setItem('shlyapa_sound', String(soundEnabled));
  updateToggleLabels();
  renderHUD();
  if (club) {
    paintClub();
    showCollection();
  }
  updatePreferences();
});

notificationsToggle?.addEventListener('click', () => {
  notificationsEnabled = !notificationsEnabled;
  prefs.setItem('shlyapa_notifications', String(notificationsEnabled));
  updateToggleLabels();
  renderHUD();
  if (club) {
    paintClub();
    showCollection();
  }
  updatePreferences();
});

// VALOR LISTING COUNTDOWN

(function () {
  function updateListingCountdown() {
    const daysElement = document.getElementById('countDays');
    const hoursElement = document.getElementById('countHours');
    const minutesElement = document.getElementById('countMinutes');
    const secondsElement = document.getElementById('countSeconds');

    if (!daysElement || !hoursElement || !minutesElement || !secondsElement) {
      return;
    }

    let remaining = Math.max(0, roadmap - Date.now() - state.serverTimeOffset);

    const days = Math.floor(remaining / 86400000);
    remaining %= 86400000;

    const hours = Math.floor(remaining / 3600000);
    remaining %= 3600000;

    const minutes = Math.floor(remaining / 60000);
    const seconds = Math.floor((remaining % 60000) / 1000);

    daysElement.textContent = String(days).padStart(3, '0');
    hoursElement.textContent = String(hours).padStart(2, '0');
    minutesElement.textContent = String(minutes).padStart(2, '0');
    secondsElement.textContent = String(seconds).padStart(2, '0');
  }

  updateListingCountdown();
  setInterval(() => {
    if (!document.hidden && !valorScreen.hidden) updateListingCountdown();
  }, 1000);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) updateListingCountdown();
  });
})();
// Community membership is checked on the server. A link visit alone never earns CW.
const communityJoinButton = $('communityJoinButton');
const communityClaim = $('communityClaimButton');
let communityBusy = false, communityTimer, pendingVisit = '';
function communityMessage(text = '') {
  put('communityStatus', text);
  $('communityStatus').hidden = !text;
}
function communityPendingKey() {
  return 'sc:community:' + (playerData?.telegram_id || '');
}
function markVisit(open) {
  pendingVisit = open ? String(Date.now()) : '';
  prefs.setItem(communityPendingKey(), pendingVisit);
}
function visitPending() {
  const age = Date.now() - Number(pendingVisit || prefs.getItem(communityPendingKey()));
  return age >= 0 && age < 15 * 60 * 1000;
}
function communityDone() {
  return tasks.some(t => t.code === 'community' && t.last_claim_at && !t.next_claim_at);
}
function displayCommunityClaim() {
  const task = tasks.find(t => t.code === 'community');
  const done = communityDone();
  communityClaim.disabled = communityBusy || done || !(task?.needs_verification || task?.can_claim);
  communityClaim.textContent = done ? 'ПОЛУЧЕНО ✓' : communityBusy ? 'ПРОВЕРКА…' : 'ПРОВЕРИТЬ';
  if (done) {
    markVisit(false);
    if (!$('communityStatus').textContent.includes('Подписка подтверждена')) {
      communityMessage('Награда за подписку уже в истории начислений.');
    }
  }
}
async function checkCommunity() {
  if (!ready || communityBusy) return;
  clearTimeout(communityTimer);
  markVisit(false);
  communityBusy = true;
  if (!$('tasksScreen').hidden) $('scMessage').hidden = true;
  displayCommunityClaim();
  try {
    if (!tasks.length) await refreshTasks();
    const t = tasks.find(t => t.code === 'community');
    if (!t || communityDone()) return;
    communityMessage('Проверяем подписку в Telegram…');
    const result = await changePlayer('claim_task', { task: t.code, expected: t.reward, target: t.target });
    if (!Array.isArray(result.tasks)) await refreshTasks();
    const msg = 'Подписка подтверждена · +' + cw(result.reward) + ' CW';
    communityMessage(msg);
    if ($('tasksScreen').hidden) report(msg);
    if (!$('clubChallengesScreen').hidden) historyView().catch(report);
  } catch (e) {
    if (['ALREADY_CLAIMED','TASK_CHANGED','UNKNOWN_TASK'].includes(e.code) || canRetry(e)) {
      try { await refreshTasks(); } catch { $('scTasksRetry').hidden = false; }
    }
    if (!communityDone()) {
      const msg = {
        MEMBERSHIP_REQUIRED: 'Подписка пока не подтверждена. Подпишись на канал и нажми «Проверить» ещё раз.',
        MEMBERSHIP_UNAVAILABLE: 'Telegram пока не ответил. Нажми «Проверить» немного позже.',
        CHANNEL_ACCESS: isAdmin ? 'Проверь доступ бота в ADMIN PANEL → TASKS.' : 'Проверка временно недоступна. Сообщи администратору игры.',
      }[e.code] || e.message || 'Не удалось проверить подписку. Попробуй ещё раз.';
      communityMessage(msg);
      if ($('tasksScreen').hidden) report(msg);
    }
  } finally {
    communityBusy = false;
    displayCommunityClaim();
  }
}
function resumeCommunity() {
  if (document.hidden || !ready || !visitPending() || communityBusy) return;
  clearTimeout(communityTimer);
  communityTimer = setTimeout(() => {
    if (!document.hidden && ready && visitPending()) checkCommunity().catch(report);
  }, 720);
}
document.addEventListener('visibilitychange', resumeCommunity);
window.addEventListener('pageshow', resumeCommunity);
window.addEventListener('focus', resumeCommunity);
tg?.onEvent?.('activated', () => { setSkyActive(true); resumeTaps(); resumeCommunity(); });
onBtn(communityJoinButton, () => {
  if (!channelURL) {
    const msg = 'Ссылка на канал не настроена. Сообщи администратору игры.';
    if (!$('tasksScreen').hidden) communityMessage(msg);
    else report(msg);
    return;
  }
  if (!$('tasksScreen').hidden && ready && !communityDone() && !communityBusy) {
    $('scMessage').hidden = true;
    markVisit(true);
    communityMessage('Подпишись и вернись в игру. Если награда не появилась, нажми «Проверить».');
  }
  if (tg?.openTelegramLink) {
    try {
      tg.openTelegramLink(channelURL);
      return;
    } catch { /* Older clients may only support ordinary links. */ }
  }
  window.open(channelURL, '_blank', 'noopener,noreferrer');
});
onBtn($('checkCommunityAccess'), async () => {
  if (!isAdmin) return;
  const panel = $('communityAccessResult');
  panel.hidden = false;
  panel.textContent = 'Проверяем права бота…';
  try {
    const r = await gameRequest('admin_community');
    if (!isAdmin) return;
    panel.textContent = r.can_verify
      ? '@' + r.bot + ' — администратор ' + r.channel + '. Проверка подписок доступна.'
      : 'Добавь @' + r.bot + ' в администраторы канала ' + r.channel + ' и повтори проверку.';
  } catch (e) {
    if (isAdmin) panel.textContent = e.message;
  }
});
function applyStatus(flags = {}) {
  memberCardActive = !!flags.member;
  eliteStatusActive = !!flags.elite;
  $('elitePlayerBadge').hidden = !eliteStatusActive;
  $('scMemberBadge').hidden = !memberCardActive;
  $('goMembership').hidden = memberCardActive;
  memberCard.toggleAttribute('data-owned', memberCardActive);
  memberCard.querySelector('.club-card-top span:last-child').textContent = memberCardActive
    ? '✓ ACTIVE'
    : '♛';
  memberCard.querySelector('.member-card-back h3').textContent = memberCardActive
    ? 'CLUB MEMBER'
    : 'MEMBERSHIP ACCESS';
  put('scEliteSummary', eliteStatusActive ? '♛ ELITE PLAYER · ACTIVE' : 'Особый статус участника клуба');
  put('scEliteLabel', eliteStatusActive ? 'ELITE PLAYER' : 'STATUS PRICE');
  $('scElitePrice').hidden = eliteStatusActive;
  for (
    const [kind, id, owned, selector] of [
      ['member', 'buyMemberCard', memberCardActive, '.member-card-price strong'],
      [
        'elite',
        'buyEliteStatus',
        eliteStatusActive,
        '#scElitePrice',
      ],
    ]
  ) {
    const price = settings[kind + 'Price'];
    const label = document.querySelector(selector);
    if (label && price) {
      label.textContent = cw(price, Number.isInteger(+price) ? 0 : 2) + (kind === 'elite' ? ' CW' : '');
    }
    $(id).disabled = owned || !price;
    put(id, owned ? '✓ ACTIVE' : kind === 'member' ? 'PURCHASE MEMBERSHIP' : 'PURCHASE ELITE STATUS');
  }
}
for (const [kind, id] of [['member', 'buyMemberCard'], ['elite', 'buyEliteStatus']]) {
  onBtn($(id), async () => {
    const expected = settings[kind + 'Price'];
    if (expected && confirm('Подтвердить покупку за ' + cw(expected) + ' CW?')) {
      try {
        await changePlayer('buy_status', { status: kind, expected });
        report(kind === 'member' ? 'Карта клуба активна' : 'Статус Elite Player активен');
      } catch (e) {
        await loadPlayer();
        throw e;
      }
    }
  });
}
function requireMemberCard() {
  if (memberCardActive) return true;
  haptic('warning');
  report('Требуется MEMBER CARD · ' + cw(settings.memberPrice) + ' CW');
  showScreen('club', true);
  return false;
}
const fixedTasks = {
  daily_login: 'dailyLoginClaim',
  active_100: 'activePlayerClaim',
  community: 'communityClaimButton',
  balance_10000: 'first10000Claim',
  balance_100000: 'first100000Claim',
  balance_500000: 'first500000Claim',
};
let refreshAt = 0, taskLoading = false;
function taskClock() {
  if ($('tasksScreen').hidden) return;
  const time = Date.now() + state.serverTimeOffset;
  let reload = false;
  for (const t of tasks) {
    const button = $(fixedTasks[t.code] || t.code);
    if (!button) continue;
    const next = Date.parse(t.next_claim_at), diff = next - time;
    if (diff > 0) button.textContent = clockLabel(diff);
    else if (next && next > refreshAt) reload = true;
  }
  if (reload) {
    refreshAt = time;
    refreshTasks().catch(report);
  }
}
async function refreshTasks() {
  const version = ++latestTasks;
  taskLoading = true;
  let r;
  try {
    await waitForTaps();
    await ordered(async () => {
      if (version !== latestTasks) return;
      r = await gameRequest('get_tasks');
      if (version !== latestTasks) return;
      if (r.player) updatePlayer(r.player, r.server_time);
      if (r.club) acceptClub(r);
      $('scTasksRetry').hidden = true;
    });
  } catch (error) {
    if (version === latestTasks) $('scTasksRetry').hidden = false;
    throw error;
  } finally {
    if (version === latestTasks) taskLoading = false;
  }
  if (version !== latestTasks) return;
  showTasks(r, true);
}
function showTasks(r, notifyReady) {
  tasks = r.tasks;
  refreshAt = Date.parse(r.server_time);
  const extra = $('scExtraTasks');
  extra.replaceChildren();
  for (const [code, id] of Object.entries(fixedTasks)) {
    $(id).closest('.task-card').hidden = !tasks.some((t) => t.code === code);
  }
  for (const t of tasks) {
    let b = $(fixedTasks[t.code] || t.code);
    if (!b) {
      const card = ui('div', 'task-card'), info = ui('div');
      info.append(ui('b'), ui('p'), ui('strong'));
      b = ui('button', 'task-action');
      b.id = t.code;
      card.append(info, b);
      extra.append(card);
    }
    b.dataset.claim = t.code;
    const card = b.closest('.task-card');
    card.querySelector('b').textContent = t.title;
    card.querySelector('strong').textContent = '+' + cw(t.reward) + ' CW';
    if (t.kind === 'taps') card.querySelector('p').textContent = cw(t.target, 0) + ' нажатий за 24 часа';
    if (t.kind === 'balance') {
      card.querySelector('p').textContent = 'Накопи ' + cw(t.target, 0) + ' CW';
      card.querySelector('[id$="ProgressFill"]').style.width =
        Math.min(100, t.progress / t.target * 100) + '%';
      card.querySelector('[id$="ProgressText"]').textContent = cw(t.progress) + ' / ' + cw(t.target, 0) +
        ' CW';
    }
    const done = !!t.last_claim_at && !t.next_claim_at;
    b.textContent = done
      ? 'ПОЛУЧЕНО ✓'
      : t.needs_verification
      ? 'ПРОВЕРИТЬ'
      : t.can_claim
      ? 'ПОЛУЧИТЬ'
      : cw(t.progress, 0) + ' / ' + cw(t.target, 0);
    b.disabled = !(t.can_claim || t.needs_verification);
    b.classList.toggle('claimed', done);
  }
  displayCommunityClaim();
  for (const section of document.querySelectorAll('#tasksScreen .tasks-section:not(.voucher-section)')) {
    section.hidden = !section.querySelector('.task-card:not([hidden])');
  }
  extra.hidden = !extra.childElementCount;
  taskClock();
  if (notifyReady && notificationsEnabled && !$('tasksScreen').hidden) {
    const can = tasks.filter((t) => t.can_claim).map((t) => t.code).join('|');
    const key = 'sc:notice:' + playerData.telegram_id;
    if (can && prefs.getItem(key) !== can) {
      report(
        (currentLanguage === 'ru' ? 'Доступные награды · ' : 'Rewards available · ') +
          tasks.filter((t) => t.can_claim).length,
        true,
      );
    }
    prefs.setItem(key, can);
  }
  renderSpecialTasks();
}
for (const id of Object.values(fixedTasks)) $(id).disabled = true;
onBtn($('scTasksRetry'), () => refreshTasks());
$('tasksScreen').addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-claim]');
  if (!button || button.disabled) return;
  if (button === communityClaim) {
    await checkCommunity().catch(report);
    return;
  }
  button.disabled = true;
  try {
    const t = tasks.find((t) => t.code === button.dataset.claim);
    if (!t) return;
    const result = await changePlayer('claim_task', {
      task: t.code,
      expected: t.reward,
      target: t.target,
    });
    report('+' + cw(result.reward) + ' CW');
    if (!Array.isArray(result.tasks)) await refreshTasks();
    if (!$('clubChallengesScreen').hidden) historyView().catch(report);
  } catch (e) {
    report(e);
    try {
      await refreshTasks();
    } catch {
      $('scTasksRetry').hidden = false;
    }
  }
});
async function historyView() {
  const r = await gameRequest('get_history');
  const list = $('missionHistoryList');
  list.replaceChildren(...r.history.map((o) => {
    const box = ui('div', 'settings-card');
    box.append(
      ui('b', '', o.title),
      ui('p', '', '+' + cw(o.reward) + ' CW'),
      ui('small', '', new Date(o.created_at).toLocaleString('ru-RU')),
    );
    return box;
  }));
  if (!list.childElementCount) list.textContent = 'Здесь появятся выполненные задания';
}
function renderSpecialTasks() {
  const list = $('specialChallengesList');
  list.replaceChildren();
  for (const t of tasks.filter((t) => t.kind === 'balance' || t.code.startsWith('custom_'))) {
    const row = ui('div', 'sc-row');
    const done = !!t.last_claim_at && !t.next_claim_at;
    row.append(
      ui('b', '', t.title + ' · +' + cw(t.reward) + ' CW'),
      ui(
        'small',
        '',
        done ? 'Получено ✓' : (cw(t.progress, t.kind === 'balance' ? 2 : 0) + ' / ' + cw(t.target, 0) +
          (t.kind === 'balance' ? ' CW' : ' нажатий')),
      ),
    );
    const b = taskButton(t.can_claim ? 'Получить' : 'К заданию', () => {
      if (t.can_claim) $(fixedTasks[t.code] || t.code).click();
      else showScreen('tasks');
    });
    if (!done) row.append(b);
    list.append(row);
  }
}
async function enterScreen(screen) {
  if (screen === 'exchange') {
    // A confirmed request already contains the updated balance and club snapshot.
    if (focusOrder && focusOrder !== 'latest') {
      scrollToOrders();
      await showOrders(false);
    } else await Promise.all([showOrders(false),refreshClub()]);
    return;
  }
  if (screen === 'leaderboard') await loadLeaderboard(leaderboardCurrentPeriod);
  if (screen === 'valor') await renderValor();
  if (screen === 'privateAccess') await loadAccess();
  if (
    [
      'stars',
      'gifts',
      'games',
      'gamesRequest',
      'profile',
      'store',
      'club',
      'exclusiveStatus',
      'wheel',
    ].includes(
      screen,
    )
  ) await refreshClub(screen === 'club');
  if (screen === 'profile' && $('scActivity').open) await reloadActivity();
  if (screen === 'profile') showCloset();
  if (screen === 'store') collectionClock();
  if (screen === 'stars') starsQuote();
  if (screen === 'adminExchange') await priceEditor.load();
  if (screen === 'secretRewards' || screen === 'adminDrops') await secretPanel.load(screen === 'adminDrops');
  if (screen === 'adminWithdrawals') await viewQueue(false);
  if (screen === 'tasks') await refreshTasks();
  if (screen === 'clubChallenges') await Promise.all([historyView(), refreshTasks()]);
  if (screen === 'settings') {
    if (ready) {
      const r = await gameRequest('admin_check');
      setAdmin(r.is_admin);
    }
  }
  if (screen === 'adminPanel') {
    const r = await gameRequest('admin_check');
    setAdmin(r.is_admin);
    if (isAdmin) await renderLog();
  }
  if (screen === 'adminPlayers') {
    ++playerCardRevision;
    $('adminPlayerResult').textContent = 'Выбери игрока в списке';
    await playerList();
  }
  if (screen === 'adminEconomy') await loadEconomy();
  if (screen === 'adminTasks') {
    resetTask();
    await adminTaskList();
  }
  if (screen === 'adminRequests') await tickets(true);
  if (screen === 'adminAdvertising') {
    const open = quickMission;
    quickMission = false;
    adForm(open, open ? { type: 'channel', placement: 'challenges' } : {});
    if (open) $('adCreateToggle').scrollIntoView({ block: 'start' });
    await adminAds();
  }
  if (screen === 'inbox') await tickets(false);
  if (ready && ['tasks', 'home', 'club', 'clubChallenges', 'store'].includes(screen)) await loadFeed(true);
}
// CW7.1. The server verifies each achievement. All CW use the normal task balance.
const secretPanel = (() => {
  const t=(ru,en)=>currentLanguage==='ru'?ru:en;
  let revision=0, loading=false, saving=false, release=null, current=null, rollover=null;
  const stamp=date=>new Date(date).toLocaleDateString(t('ru-RU','en-GB'),{year:'numeric',month:'short',day:'numeric'});
  function language(){
    put('srLabel',t('ВАШ БАЛАНС','YOUR BALANCE'));
    put('srBenefit',t('Клубные награды и коллекция подарков','Club rewards and gift collection'));
    put('srRetry',t('Обновить','Refresh'));
    put('srCommunity',t('СООБЩЕСТВО КЛУБА ›','JOIN OUR COMMUNITY ›'));
    put('secretTasks',t('Перейти к заданиям ›','Go to tasks ›'));
    put('secretRewardsBack',t('← НАЗАД','← BACK'));
    put('adminDropsBack',t('← НАЗАД','← BACK'));
    put('srAdminHint',t('Коллекционные подарки клуба','Club collectibles'));
    put('srAdminIntro',t('Один активный выпуск для всех игроков. Подарок остаётся в коллекции после закрытия выпуска.','One live release for all players. Claimed gifts stay in the collection when the release closes.'));
    put('srNameLabel',t('Название подарка','Gift name'));
    put('srTextLabel',t('Текст на карточке','Gift message'));
    put('srAdminRefresh',t('Обновить','Refresh'));
    put('srPublish',t('ОПУБЛИКОВАТЬ','PUBLISH'));
    put('srLiveLabel',t('ДОСТУПЕН ИГРОКАМ','AVAILABLE TO PLAYERS'));
    put('srEnd',t('Завершить выдачу','Close release'));
    put('srStoreLabel',t('Магазин клуба','Club shop'));
    put('srMissionHint',t('Эксклюзивные задания и испытания','Exclusive missions and challenges'));
    put('srMissionCW',t('ЗАРАБАТЫВАЙ БОЛЬШЕ CROWNS','EARN MORE CROWNS'));
    put('srStoreHint',t('Эксклюзивный магазин THE CROWN CLUB','Exclusive items from THE CROWN CLUB'));
  }
  function gift(g){
    const row=ui('article','sr-gift');
    if(g.claimed_at || g.published)row.append(ui('small','',g.claimed_at?
      t('Получено · ','Collected · ')+stamp(g.claimed_at):stamp(g.published)+(g.closed?' — '+stamp(g.closed):'')));
    row.append(ui('h3','',g.title),ui('p','',g.message));
    return row;
  }
  function card(kind,title,data,description,status,limit=0){
    const active=!!data?.token, collected=!!data?.claimed;
    const a=ui('article','sr-item'+(active?' sr-ready':collected?' sr-claimed':''));
    a.dataset.reward=kind;
    const head=ui('div','sr-top');
    head.append(ui('h3','',title));
    if(data?.points)head.append(ui('strong','', '+'+cw(data.points,0)+' CW'));
    if(kind==='drop')head.append($('srAccount').querySelector('svg').cloneNode(true));
    a.append(head);
    if(kind==='drop' && data)a.append(gift(data));
    else a.append(ui('p','',description));
    if(limit){
      const meter=ui('div','sr-meter');
      meter.setAttribute('role','progressbar');
      meter.setAttribute('aria-label',title);
      for(const [k,v] of Object.entries({min:0,max:limit,now:data.progress}))meter.setAttribute('aria-value'+k,String(v));
      for(let i=0;i<limit;++i)meter.append(ui('i',i<data.progress?'sr-lit':''));
      a.append(meter);
    }
    const foot=ui('div','sr-foot');
    foot.append(ui('span','sr-state',collected?t('✓ Получено','✓ Collected'):status));
    if(active){
      const take=ui('button','sr-take',t('ЗАБРАТЬ','CLAIM'));
      take.type='button';
      take.dataset.rewardKind=kind;
      take.setAttribute('aria-label',t('Забрать ','Claim ')+title);
      foot.append(take);
    }
    a.append(foot);
    return a;
  }
  function enabled(){
    for(const b of document.querySelectorAll('#srCards button,#srGifts button,#srRetry,#srAdminRefresh,#srPublish,#srEnd,#srTitle,#srNote')){
      b.disabled=saving||loading;
    }
  }
  function renderSecret(data){
    if(data?.version!==71 || !data.triple)throw new Error(t('Нужна серверная версия CW7.1','CW7.1 server required'));
    current=data;
    const l=data.loyalty, r=data.royal;
    const m=data.triple;
    $('srCards').replaceChildren(
      card('triple','TRIPLE CROWN',m,t('Забери награды за три разных задания в TASKS. Бонус выдаётся один раз.',
       'Claim three different rewards in TASKS. One-time bonus.'),
       m.progress+t(' из 3 заданий',' of 3 tasks'),3),
      card('loyalty','LOYALTY REWARD',l,t('За каждые 7 дней входа подряд.','For every 7 consecutive login days.')+
       (l.collected?t(' Получено наград · ',' Rewards collected · ')+l.collected:''),
       l.pending?t('Доступно · ','Ready · ')+l.pending:l.progress+t(' из 7 дней',' of 7 days'),7),
      card('royal','ROYAL ACHIEVEMENT',r,t('За три победы в CROWN AUCTION. Учитываются выданные предметы. Награда выдаётся один раз.','Win three lots in CROWN AUCTION. Only delivered items count. One-time reward.'),
       r.progress+t(' из 3 побед',' of 3 wins'),3),
      card('drop','EXCLUSIVE DROP',data.drop,t('Новые подарки от команды клуба появятся здесь.','New gifts from the club will appear here.'),
       data.drop?t('Подарок клуба','Club gift'):t('Нет активного выпуска','No active release'))
    );
    const holder=$('srGifts');
    holder.replaceChildren();
    holder.hidden=!data.collection.length&&!data.offset;
    if(!holder.hidden){
      holder.append(ui('h3','',t('МОЯ КОЛЛЕКЦИЯ','MY COLLECTION')),...data.collection.map(gift));
      if(data.offset||data.more){
        const nav=ui('div','sr-foot');
        if(data.offset)nav.append(taskButton(t('Назад','Previous'),()=>load(false,Math.max(0,data.offset-8))));
        if(data.more)nav.append(taskButton(t('Далее','Next'),()=>load(false,data.offset+8)));
        holder.append(nav);
      }
    }
    clearTimeout(rollover);
    const delay=Date.parse(data.nextDay)-Date.parse(data.now);
    if(delay>=0 && delay<=86400000 && !secretRewardsScreen.hidden){
      rollover=setTimeout(()=>{
        if(!document.hidden&&!secretRewardsScreen.hidden&&!saving&&!loading)load(false);
      },delay+400);
    }
  }
  function renderAdmin(r){
    release=r.drop;
    $('srForm').hidden=!!release;
    $('srActive').hidden=!release;
    $('srCurrent').replaceChildren(...(release?[gift(release)]:[]));
    const box=$('srArchive');
    box.replaceChildren();
    if(r.history.length)box.append(ui('h3','',t('ПОСЛЕДНИЕ ВЫПУСКИ','RECENT RELEASES')),...r.history.map(gift));
  }
  function leave(){
    ++revision;loading=false;clearTimeout(rollover);
  }
  function revoke(){
    release=null;
    $('srForm').hidden=true;$('srActive').hidden=true;
    $('srArchive').replaceChildren();$('srCurrent').replaceChildren();
  }
  async function load(admin,offset=0){
    if(!ready||saving||loading||(admin&&!isAdmin))return;
    const token=++revision;
    const id=admin?'srAdminStatus':'srStatus';
    loading=true;
    put(id,t('Загрузка…','Loading…'));
    if(!admin){
      $('srRetry').hidden=true;
      if(!offset&&!current?.offset){
        current=null;$('srCards').replaceChildren();$('srGifts').hidden=true;
      }
    }
    enabled();
    try{
      const data=await gameRequest(admin?'admin_drops':'secret_rewards',admin?{}:{offset});
      if(token!==revision || (admin&&!isAdmin))return;
      put(id,'');
      if(admin)renderAdmin(data);
      else {
        const move=!!(offset || current?.offset);
        renderSecret(data.secret);
        if(move)$('srGifts').scrollIntoView({block:'start'});
      }
    }catch(e){
      if(token===revision){
        put(id,e.message);
        if(!admin)$('srRetry').hidden=false;
      }
    }finally{
      if(token===revision){loading=false;enabled()}
    }
  }
  async function save(action,body){
    if(!ready||saving||loading)return;
    const admin=action!=='secret_claim';
    if(admin&&!isAdmin)return;
    const id=admin?'srAdminStatus':'srStatus', token=revision;
    saving=true;enabled();put(id,'');
    try{
      const data=admin?await command(action,body):await changePlayer(action,body);
      if(!admin && body.kind!=='drop' && (!data.player || !data.claimed || !(Number(data.reward)>0)))
        throw new Error(t('Обнови список наград','Refresh rewards'));
      if(admin){
        if(!isAdmin || !data.saved)return;
        if(action==='admin_drop_publish')$('srForm').reset();
        if(token===revision)renderAdmin(data);
      }else if(token===revision)renderSecret(data.secret);
      if(token===revision){
        const msg=admin?(action==='admin_drop_publish'?t('Подарок опубликован','Gift published'):t('Выдача завершена','Release closed')):
         data.replayed?t('Награда уже получена','Already collected'):
         body.kind==='drop'?t('Подарок в коллекции','Gift added to your collection'):
         '+'+cw(data.reward,0)+' CW';
        report(msg,true);
      }
    }catch(e){
      if(token===revision){
        if(!admin && e.secret)renderSecret(e.secret);
        else if(!admin)$('srRetry').hidden=false;
        const msg=e.code==='REWARD_CHANGED'?t('Условия изменились. Проверь прогресс.','Check your progress again.'):
          e.code==='ALREADY_CLAIMED'?t('Награда уже получена','Already claimed'):
          e.code==='DROP_CHANGED'?t('Выпуск изменился. Обнови список.','Release changed. Refresh the list.'):e.message;
        put(id,msg);report(msg,true);
      }
    }finally{
      saving=false;enabled();
      if(token!==revision){
        if(!secretRewardsScreen.hidden&&!secretRewardsScreen.classList.contains('screen-exit'))load(false);
        if(!$('adminDropsScreen').hidden&&!$('adminDropsScreen').classList.contains('screen-exit'))load(true);
      }
    }
  }
  $('srCards').addEventListener('click',e=>{
    const button=e.target.closest('button[data-reward-kind]');
    const kind=button?.dataset.rewardKind, token=current?.[kind]?.token;
    if(!button || button.disabled || !token)return;
    save('secret_claim',{kind,token}).catch(report);
  });
  onBtn($('srRetry'),()=>load(false));
  onBtn($('srAdminRefresh'),()=>load(true));
  $('srForm').addEventListener('submit',e=>{
    e.preventDefault();
    if(!isAdmin||saving||loading||release)return;
    const title=$('srTitle').value.trim(),message=$('srNote').value.trim();
    if(!title||!message)return report(t('Заполни оба поля','Complete both fields'));
    if(confirm(t('Открыть всем игрокам подарок «','Publish for all players · “')+title+t('»?','”?')))
      save('admin_drop_publish',{title,message}).catch(report);
  });
  onBtn($('srEnd'),()=>{
    if(isAdmin&&release&&confirm(t('Завершить выдачу? Полученные подарки останутся в коллекциях.','Close this release? Claimed gifts will be kept.')))
      return save('admin_drop_close',{token:release.token});
  });
  return {load,leave,language,revoke};
})();
const adminTabs = ['Panel', 'Drops', 'Exchange', 'Withdrawals', 'Players', 'Requests', 'Economy', 'Tasks', 'Advertising'];
for (const name of adminTabs) {
  onBtn($('admin' + name + 'Open'), async () => {
    if (!isAdmin) return;
    showScreen('admin' + name);
  });
  onBtn($('admin' + name + 'Back'), () => showScreen(name === 'Panel' ? 'settings' : 'adminPanel'));
}

// Admin. No server-supplied values go into HTML strings.
const valueOf = (id) => $(id).value.trim();
const topics = {
  private_access: 'Private Access',
  game: 'Игра',
  tasks: 'Задания',
  feedback: 'Предложение',
  support: 'Поддержка',
};
const ticketState = { new: 'Новое', review: 'На проверке', resolved: 'Решено', declined: 'Отклонено' };
const line = (label, v) => {
  const box = ui('div', 'admin-player-data-row');
  box.append(ui('span', '', label), ui('strong', '', v));
  return box;
};
async function renderLog() {
  const r = await gameRequest('admin_log');
  if (!isAdmin) return;
  put('scWithdrawBadge',String(r.pending_count ?? '—'));
  $('scStats').replaceChildren();
  const list = $('scLog');
  list.replaceChildren(ui('summary', '', 'Журнал действий · ' + r.entries.length));
  for (
    const [key, label] of Object.entries({
      players: 'Игроки',
      tasks: 'Активные задания',
      campaigns: 'Реклама в эфире',
      messages: 'Новые обращения',
    })
  ) {
    const tile = ui('div');
    tile.append(ui('small', '', label), ui('strong', '', cw(r.counts[key], 0)));
    $('scStats').append(tile);
  }
  const names = {
    admin_adjust: 'Корректировка',
    admin_save_task: 'Изменение задания',
    admin_toggle_task: 'Публикация задания',
    admin_block: 'Статус игрока',
    admin_exchange: 'Решение по заявке на вывод',
    admin_reply: 'Ответ на обращение',
    admin_save_ad: 'Изменение рекламы',
    admin_ad_status: 'Статус рекламы',
    admin_review: 'Проверка партнёрского задания',
    admin_save_exchange_prices: orderText('Цены обмена','Exchange rates'),
    admin_save_economy: 'Экономика',
  };
  for (const row of r.entries) {
    list.append(
      ui(
        'p',
        '',
        new Date(row.created_at).toLocaleString('ru-RU') + ' · ' + row.actor + ' · ' +
          (names[row.operation] || row.operation) + (row.target ? ' · ' + row.target : '') +
          (row.adjustment
            ? ' · ' + row.adjustment.before + ' → ' + row.adjustment.after + ' CW · ' +
              row.adjustment.reason
            : ''),
      ),
    );
  }
}
function setupActivity(details, user) {
  const panel = ui('div', 'sc-lines');
  const admin = user != null;
  let revision = 0;
  details.append(panel);
  function label(r) {
    switch (r.kind) {
      case 'exchange_hold': return 'Резерв · ' + assetName(r.label);
      case 'exchange_refund': return 'Возврат · ' + assetName(r.label);
      case 'exchange':
        return 'Обмен · ' + assetName(r.label);
      case 'buy_status':
        return r.label === 'elite' ? 'Elite Player' : 'Member Card';
      case 'buy_item':
        return [...hatSkins, ...nftProducts].find((p) => p.id === r.label)?.name || 'Crown Store';
      case 'buy_voucher':
        return 'Покупка ваучера';
      default:
        return r.label;
    }
  }
  async function load(offset = 0, asOf) {
    const req = ++revision;
    const valid = () => req === revision && details.isConnected && details.open && (!admin || isAdmin);
    panel.setAttribute('aria-busy', 'true');
    try {
      if (!admin) await waitForTaps();
      if (!valid()) return;
      const data = await gameRequest(admin ? 'admin_activity' : 'get_activity', { user, offset, asOf });
      if (!valid()) return;
      const fragment = document.createDocumentFragment();
      const ru = currentLanguage === 'ru';
      const loc = ru ? 'ru-RU' : 'en-US';
      const dt = new Intl.DateTimeFormat(loc, {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
      function add(title, amount, meta) {
        const row = ui('div', 'sc-receipt');
        const col = ui('div');
        col.append(ui('b', '', title), ui('small', '', meta));
        const score = ui(
          'strong',
          Number(amount) < 0 ? 'sc-debit' : '',
          (Number(amount) > 0 ? '+' : '') + cw(amount) + ' CW',
        );
        row.append(col, score);
        fragment.append(row);
      }
      add(
        (ru ? 'Нажатия · ' : 'Taps · ') + cw(data.taps.count, 0),
        data.taps.amount,
        ru ? 'Последние 24 часа' : 'Last 24 hours',
      );
      for (const row of data.entries) add(label(row), row.amount, dt.format(new Date(row.created_at)));
      if (!data.entries.length) {
        fragment.append(ui('p', 'sc-help', ru ? 'Других операций пока нет' : 'No other activity yet'));
      }
      const actions = ui('div', 'sc-activity-nav');
      if (offset) {
        actions.append(
          taskButton(ru ? 'Назад' : 'Previous', () => load(Math.max(0, offset - 15), data.asOf)),
        );
      }
      actions.append(taskButton(ru ? 'Обновить' : 'Refresh', () => load()));
      if (data.has_more) {
        actions.append(
          taskButton(ru ? 'Далее' : 'Next', () => load(offset + data.entries.length, data.asOf)),
        );
      }
      fragment.append(actions);
      panel.replaceChildren(fragment);
    } catch (error) {
      if (valid()) {
        panel.replaceChildren(
          ui('p', 'sc-help', error.message),
          taskButton('Повторить', () => load(offset, asOf)),
        );
      }
    } finally {
      if (req === revision) panel.removeAttribute('aria-busy');
    }
  }
  details.addEventListener('toggle', () => {
    if (details.open) load();
    else {
      revision++;
      panel.replaceChildren();
      panel.removeAttribute('aria-busy');
    }
  });
  return load;
}
const reloadActivity = setupActivity($('scActivity'));

let playerCardRevision = 0;
function addPlayerTools(box, a, revision) {
  const valid = () => isAdmin && revision === playerCardRevision && !$('adminPlayersScreen').hidden;
  const tools = ui('div', 'sc-player-tools');
  const edit = ui('div');
  edit.id = 'scEditPlayer';
  edit.hidden = true;
  const status = ui('div', 'sc-help');
  status.id = 'scEditingStatus';
  status.setAttribute('role','status');
  const actions = [
    ['credit', 'Начислить CW', 'scCredit'],
    ['debit', 'Списать CW', 'scDebit'],
    ['block', a.blocked ? 'Разблокировать' : 'Заблокировать', 'scBlock'],
  ];
  let saving = false;
  function reset() {
    edit.replaceChildren();
    edit.hidden = true;
    for (const b of tools.children) b.setAttribute('aria-pressed', 'false');
    status.textContent = '';
  }
  function select(kind, label, active) {
    if (!valid() || saving) return;
    reset();
    $('scMessage').hidden = true;
    active.setAttribute('aria-pressed', 'true');
    const block = kind === 'block', debit = kind === 'debit';
    const target = a.username ? '@' + a.username + ' · ID ' + a.telegram_id : 'ID ' + a.telegram_id;
    const hint = ui('div', 'sc-help', (block ? label + ' игрока ' : '') + target + (block ? '?' : ''));
    edit.append(hint);
    const delta = ui('input'), reason = ui('input');
    const amount = () => delta.value.trim().replace(',', '.');
    const isAmount = () => /^\d{1,8}([.]\d{1,2})?$/.test(amount()) && Number(amount()) > 0;
    const title = () => block ? 'Подтвердить' :
      (debit ? 'Списать ' : 'Начислить ') + (isAmount() ? cw(amount()) + ' ' : '') + 'CW';
    if (!block) {
      const field = ui('label', '', 'Сумма в CROWNS');
      const detail = ui('label', '', 'Причина для журнала');
      delta.id = 'scAdjustAmount';
      delta.type = 'text';
      delta.inputMode = 'decimal';
      delta.placeholder = 'Сумма CW';
      delta.maxLength = 11;
      reason.id = 'scAdjustReason';
      reason.placeholder = 'Причина изменения';
      reason.maxLength = 180;
      field.append(delta);
      detail.append(reason);
      edit.append(field, detail);
    }
    const save = taskButton(title(), async () => {
      if (!valid() || saving) return;
      const value = amount(), detail = reason.value.trim();
      if (!block) {
        if (!isAmount()) {
          status.textContent = 'Введи положительную сумму с точностью до 0,01 CW.';
          delta.focus();
          return;
        }
        if (debit && Number(value) > Number(a.crowns)) {
          status.textContent = 'Сумма списания превышает баланс игрока.';
          delta.focus();
          return;
        }
        if (detail.length < 3) {
          status.textContent = 'Укажи причину изменения, минимум 3 символа.';
          reason.focus();
          return;
        }
      }
      saving = true;
      for (const el of [...tools.children, save, cancel, delta, reason]) el.disabled = true;
      status.textContent = 'Сохраняю…';
      try {
        try {
          if (block) {
            await command('admin_block', {user: a.telegram_id, blocked: !a.blocked});
          } else {
            await command('admin_adjust', {
              user: a.telegram_id, amount: (debit ? '-' : '') + value,
              expected: a.crowns, reason: detail,
            });
          }
        } catch (e) {
          if (!valid()) return;
          if (e.code === 'OUTDATED' || canRetry(e)) {
            const msg = e.code === 'OUTDATED' ? 'Баланс изменился. Проверь сумму заново.' :
              'Не удалось подтвердить действие. Проверь историю перед повтором.';
            report(msg);
            await searchPlayer(a.telegram_id);
            return;
          }
          status.textContent = e.message;
          return;
        }
        if (!valid()) return;
        const success = block ? (a.blocked ? 'Игрок разблокирован' : 'Игрок заблокирован') :
          'Баланс скорректирован · ' + (debit ? '−' : '+') + cw(value) + ' CW';
        report(success);
        await searchPlayer(a.telegram_id);
        if (isAdmin && !$('adminPlayersScreen').hidden) await playerList(playerPage);
      } finally {
        saving = false;
        for (const el of [...tools.children, save, cancel, delta, reason]) el.disabled = false;
      }
    });
    save.id = 'scApplyPlayer';
    save.classList.add((debit || (block && !a.blocked)) ? 'danger' : 'primary');
    const cancel = taskButton('Отмена', reset);
    delta.addEventListener('input', () => { save.textContent = title(); status.textContent = ''; });
    reason.addEventListener('input', () => { status.textContent = ''; });
    edit.append(status, save, cancel);
    edit.hidden = false;
    if (!block) delta.focus({ preventScroll: true });
    edit.scrollIntoView({block:'center'});
  }
  for (const [kind,label,id] of actions) {
    const control = taskButton(label, () => select(kind,label,control));
    control.setAttribute('aria-pressed', 'false');
    control.setAttribute('aria-controls', edit.id);
    control.id = id;
    if (kind === 'block' && !a.blocked) control.classList.add('danger');
    tools.append(control);
  }
  box.append(tools, edit);
}

async function searchPlayer(user) {
  const request = ++playerCardRevision;
  const box = $('adminPlayerResult');
  box.textContent = 'Поиск…';
  try {
    const { account: a } = await gameRequest('admin_find', { user });
    if (request !== playerCardRevision || !isAdmin) return;
    if (String(a?.telegram_id) !== String(user)) throw new Error('Обнови список игроков');
    box.replaceChildren(
      ui('small', '', a.admin ? 'АДМИНИСТРАТОР' : a.blocked ? 'ЗАБЛОКИРОВАН' : 'ИГРОК'),
      ui('div', 'sc-player-name', a.username ? '@' + a.username : 'PLAYER'),
      ui('div', 'sc-help', 'Telegram ID · ' + a.telegram_id),
      ui('div', 'sc-player-balance', cw(a.crowns) + ' CW'),
    );
    box.append(crownAuction.playerButton(a.telegram_id));
    if (a.admin === false && String(a.telegram_id) !== String(playerData.telegram_id)) {
      addPlayerTools(box, a, request);
    } else {
      box.append(ui('p','sc-help','Для аккаунтов администраторов доступен только просмотр.'));
    }
    box.append(
      line('Энергия', a.energy + ' / ' + a.max_energy),
      line('Member Card', a.member ? 'Да' : 'Нет'),
      line('Elite Player', a.elite ? 'Да' : 'Нет'),
      line('Статус', a.admin ? 'Администратор' : a.blocked ? 'Заблокирован' : 'Активен'),
    );
    const history = ui('details', 'sc-log sc-activity');
    history.id = 'scAdminActivity';
    history.append(ui('summary', '', 'История начислений и покупок'));
    setupActivity(history, a.telegram_id);
    box.append(history);
  } catch (e) {
    if (request !== playerCardRevision || !isAdmin) return;
    box.textContent = e.message;
    throw e;
  }
}
let listVersion = 0, playerPage = 0;
async function playerList(offset = 0) {
  const version = ++listVersion, list = $('scPlayerList');
  const query = valueOf('adminPlayerSearch');
  const r = await gameRequest('admin_players', { query, offset });
  if (version !== listVersion || !isAdmin) return;
  playerPage = offset;
  list.replaceChildren(ui('small', '', 'ИГРОКИ · ' + r.total));
  for (const a of r.players) {
    const button = taskButton('', async () => {
      await searchPlayer(a.telegram_id);
      $('adminPlayerResult').scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    button.classList.add('sc-person');
    button.append(
      ui('b', '', (a.username ? '@' + a.username : 'PLAYER') + (a.blocked ? ' · заблокирован' : '')),
      ui('span', '', 'ID ' + a.telegram_id + ' · ' + cw(a.crowns) + ' CW'),
      ui('strong', '', a.admin ? 'Администратор · просмотр ›' : 'Управлять ›'),
    );
    list.append(button);
  }
  if (!r.total) list.append(ui('p', '', 'Игроки не найдены'));
  if (offset) list.append(taskButton('Назад', () => playerList(offset - 20)));
  if (offset + 20 < r.total) list.append(taskButton('Далее', () => playerList(offset + 20)));
  return r;

}
onBtn($('adminPlayerSearchButton'), async () => {
  const q = valueOf('adminPlayerSearch');
  $('adminPlayerSearch').blur();
  const rev = ++playerCardRevision;
  const box = $('adminPlayerResult');
  box.textContent = 'Выбери игрока в списке';
  const r = await playerList();
  if (!r || rev !== playerCardRevision || !isAdmin || !q) return;
  const numeric = /^[1-9]\d{0,17}$/.test(q);
  const target = numeric ? r.players.find((a) => a.telegram_id === q) :
    r.players.find((a) => a.username?.toLowerCase() === q.replace(/^@/,'').toLowerCase());
  if (target || (!numeric && r.total === 1)) {
    await searchPlayer((target || r.players[0]).telegram_id);
    if (isAdmin) box.scrollIntoView({block:'start',behavior:'smooth'});
  } else if (numeric && r.total > 20) {
    await searchPlayer(q);
  } else if (!r.total) {
    box.textContent = 'Игрок не найден. Проверь ID или имя.';
  }
});
$('adminPlayerSearch').addEventListener('input', () => {
  ++playerCardRevision;
  ++listVersion;
  $('adminPlayerResult').textContent = 'Нажми «Найти игрока»';
  $('scPlayerList').replaceChildren();
});
$('adminPlayerSearch').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('adminPlayerSearchButton').click();
});
const ecoFields = ['TapReward', 'DailyReward', 'ActiveReward', 'MemberPrice', 'ElitePrice'];
function dateInput(iso) {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
onBtn($('adminCollectionClear'), () => {
  $('adminCollectionEnd').value = '';
});
const products = [...nftProducts, ...hatSkins];
let economyRevision = '';
function installEconomy(data) {
  if (
    !data?.prices ||
    !products.every(({ id }) => Number.isFinite(+data.prices[id]) && +data.prices[id] > 0)
  ) {
    throw new Error('Временно нет цен магазина. Обнови игру.');
  }
  const changed = products.some((item) => item.price !== +data.prices[item.id]);
  for (const item of products) item.price = Number(data.prices[item.id]);
  settings = data;
  if (changed) {
    renderNftProducts();
    renderHatSkins();
    collectionClock();
  }
}
function drawPrices(holder, items, data) {
  const box = $(holder);
  box.replaceChildren();
  for (const item of items) {
    const row = ui('label', 'sc-cost');
    const icon = ui('img');
    icon.decoding = 'async';
    useCardImage(icon, item.image, item.fallback || item.equippedImage);
    icon.alt = '';
    const name = ui('span', '', item.name);
    name.append(ui('small', '', item.id.startsWith('skin') ? 'Навсегда · CW' : 'Коллекция · CW'));
    const field = ui('input');
    field.id = 'scPrice-' + item.id;
    field.type = 'text';
    field.inputMode = 'decimal';
    field.autocomplete = 'off';
    field.maxLength = 11;
    field.value = String(data.prices[item.id]);
    row.htmlFor = field.id;
    row.append(icon, name, field);
    box.append(row);
  }
}
function pickRate() {
  const v = Number(valueOf('adminTapReward').replace(',', '.'));
  for (const b of document.querySelectorAll('#scRates button')) {
    b.setAttribute('aria-pressed', String(Number(b.dataset.rate) === v));
  }
}
$('adminTapReward').addEventListener('input', pickRate);
for (const b of document.querySelectorAll('#scRates button')) {
  onBtn(b, () => {
    $('adminTapReward').value = b.dataset.rate;
    pickRate();
  });
}
function fillEconomy(data) {
  installEconomy(data);
  economyRevision = data.revision;
  $('adminCollectionEnd').value = dateInput(data.collectionEnd);
  for (const key of ecoFields) {
    const field = $('admin' + key);
    field.min = '0.01';
    field.step = '0.01';
    field.value = data[key[0].toLowerCase() + key.slice(1)];
  }
  pickRate();
  drawPrices('scNftCosts', nftProducts, data);
  drawPrices('scSkinCosts', hatSkins, data);
  $('adminEconomySave').disabled = false;
}
async function loadEconomy() {
  $('adminEconomySave').disabled = true;
  const r = await gameRequest('admin_economy');
  if (isAdmin && !$('adminEconomyScreen').hidden) fillEconomy(r.economy);
}
function inputPrice(id) {
  const field = $(id);
  const x = field.value.replace(/\s+/g, '').replace(',', '.');
  if (!/^[0-9]{1,8}([.][0-9]{1,2})?$/.test(x) || Number(x) <= 0) {
    const box = field.closest('details');
    if (box) box.open = true;
    field.focus();
    throw new Error('Укажи цену от 0,01 CW, до двух знаков после запятой.');
  }
  return x;
}
onBtn($('adminEconomySave'), async () => {
  const data = { prices: {}, revision: economyRevision };
  for (const key of ecoFields) data[key[0].toLowerCase() + key.slice(1)] = inputPrice('admin' + key);
  for (const item of products) data.prices[item.id] = inputPrice('scPrice-' + item.id);
  const until = valueOf('adminCollectionEnd');
  data.collectionEnd = until ? new Date(until).toISOString() : '';
  if (!confirm('Сохранить цены и награды для всех игроков? Ранее купленные предметы сохранятся.')) return;
  await command('admin_save_economy', data);
  await loadPlayer();
  await loadEconomy();
  report('Настройки сохранены');
});
function resetTask() {
  for (const id of ['adminTaskTitle', 'adminTaskGoal', 'adminTaskReward']) $(id).value = '';
  $('adminTaskGoal').disabled = false;
  delete $('adminTaskCreate').dataset.code;
  put('adminTaskCreate', 'СОЗДАТЬ ЗАДАНИЕ');
  $('adminTaskGoal').placeholder = 'Число нажатий';
  $('scTaskHint').textContent =
    'Засчитываются нажатия после публикации за последние 24 часа. Повторное получение через 24 часа.';
  $('scCancelTask').hidden = true;
}
onBtn($('scCancelTask'), resetTask);
async function adminTaskList() {
  const r = await gameRequest('admin_tasks'), list = $('adminTasksList');
  list.replaceChildren(ui('small', '', 'ЗАДАНИЯ · ' + r.tasks.length));
  for (const t of r.tasks) {
    const card = ui('div', 'sc-row');
    card.append(
      ui('b', '', t.title),
      ui(
        'p',
        '',
        (t.kind === 'taps'
          ? t.target + ' нажатий · '
          : t.kind === 'balance'
          ? cw(t.target, 0) + ' CW · '
          : '') + cw(t.reward) + ' CW · ' + (t.enabled ? 'Включено' : 'Приостановлено'),
      ),
      taskButton('Изменить', () => {
        $('adminTaskTitle').value = t.title;
        $('adminTaskGoal').value = t.target;
        $('adminTaskReward').value = t.reward;
        $('adminTaskGoal').disabled = ['community', 'daily'].includes(t.kind);
        $('adminTaskGoal').placeholder = t.kind === 'balance' ? 'Баланс CW' : 'Число нажатий';
        $('scTaskHint').textContent = ({
          daily: 'Награда раз в 24 часа',
          taps: 'Цель в нажатиях за 24 часа',
          community: 'Подписка на сообщество, один раз',
          balance: 'Цель по балансу CW, один раз',
        })[t.kind] + '. Изменения не сбросят историю получения.';
        $('adminTaskCreate').dataset.code = t.code;
        put('adminTaskCreate', 'СОХРАНИТЬ');
        $('scCancelTask').hidden = false;
        $('adminTaskTitle').scrollIntoView({ block: 'center' });
      }),
      taskButton(t.enabled ? 'Отключить' : 'Включить', async () => {
        await command('admin_toggle_task', { code: t.code, enabled: !t.enabled });
        await adminTaskList();
        refreshTasks().catch(report);
      }),
    );
    list.append(card);
  }
}
onBtn($('adminTaskCreate'), async () => {
  await command('admin_save_task', {
    title: valueOf('adminTaskTitle'),
    target: valueOf('adminTaskGoal'),
    reward: valueOf('adminTaskReward').replace(',', '.'),
    code: $('adminTaskCreate').dataset.code || '',
  });
  resetTask();
  await adminTaskList();
  refreshTasks().catch(report);
  report('Задание сохранено');
});
let reqVersion = 0;
async function tickets(asAdmin, offset = 0) {
  const version = ++reqVersion;
  const list = $(asAdmin ? 'adminRequestsList' : 'scMyRequests');
  const topic = asAdmin ? valueOf('scTopic') : '';
  const result = await gameRequest(asAdmin ? 'admin_requests' : 'my_requests', { topic, offset });
  if (version !== reqVersion) return;
  list.replaceChildren(ui('small', '', asAdmin ? 'ОБРАЩЕНИЯ' : 'МОИ ОБРАЩЕНИЯ'));
  for (const item of result.tickets) {
    const card = ui('div', 'sc-row');
    const access = item.topic === 'private_access';
    card.append(
      ui('b', '', topics[item.topic] + ' · ' + (access ? accessStates : ticketState)[item.status]),
      ui(
        'small',
        '',
        (item.sender ? item.sender + ' · ' : '') + new Date(item.created_at).toLocaleString('ru-RU'),
      ),
      ui('p', '', item.body),
    );
    if (item.response) card.append(ui('strong', '', 'Ответ'), ui('p', '', item.response));
    if (access) accessControls(card, item, asAdmin, offset);
    else if (asAdmin && ['new', 'review'].includes(item.status)) {
      const input = ui('textarea');
      input.placeholder = 'Ответ игроку';
      input.maxLength = 700;
      input.value = item.response || '';
      card.append(input);
      for (const state of ['review', 'resolved', 'declined']) {
        card.append(taskButton(ticketState[state], async () => {
          await command('admin_reply', {
            id: item.id,
            status: state,
            response: input.value,
            version: item.updated_at,
          });
          await tickets(true, offset);
        }));
      }
    }
    list.append(card);
  }
  if (!result.tickets.length) list.append(ui('p', '', 'Обращений нет'));
  if (offset) list.append(taskButton('Назад', () => tickets(asAdmin, offset - 40)));
  if (result.tickets.length === 40) {
    list.append(taskButton('Далее', () => tickets(asAdmin, offset + 40)));
  }
}
for (const [key, title] of Object.entries(topics)) {
  $('scTopic').append(new Option(title, key));
  if (key !== 'private_access') $('scNewTopic').append(new Option(title, key));
}
$('scNewTopic').value = 'support';
$('scTopic').addEventListener('change', () => tickets(true).catch(report));
onBtn($('scReqRefresh'), () => tickets(true));
onBtn($('scMyRefresh'), () => tickets(false));
onBtn($('scOpenInbox'), () => showScreen('inbox'));
onBtn($('scInboxBack'), () => showScreen('settings'));
onBtn($('scSend'), async () => {
  const body = valueOf('scBody');
  if (!body) throw new Error('Напиши сообщение');
  await command('new_request', { topic: valueOf('scNewTopic'), body });
  $('scBody').value = '';
  await tickets(false);
  report('Отправлено администрации');
});

function passiveAd(c) {
  return ['banner', 'video'].includes(c.type) && !(+c.reward > 0) &&
    (c.displayOnly === true || (c.displayOnly == null && c.placement === 'home' && !c.link));
}
function adInputs() {
  const kind = valueOf('adCampaignType');
  const video = kind === 'video',
    channel = kind === 'channel',
    manual = kind === 'manual',
    partner = channel || manual;
  if (partner && !['challenges', 'specialChallenges'].includes(valueOf('adCampaignPlacement'))) {
    $('adCampaignPlacement').value = 'challenges';
  }
  for (const option of $('adCampaignPlacement').options) {
    option.disabled = partner && !['challenges', 'specialChallenges'].includes(option.value);
  }
  $('scChannelFields').hidden = !channel;
  $('scVideoFields').hidden = !video;
  $('scMediaFields').hidden = partner;
  const mission = ['challenges', 'specialChallenges'].includes(valueOf('adCampaignPlacement'));
  const eligible = (kind === 'banner' || video) && !mission;
  $('scPassiveFields').hidden = !eligible;
  const passive = eligible && $('adDisplayOnly').checked;
  $('scLinkFields').hidden = passive;
  $('adCampaignLink').disabled = passive;
  $('scRewardFields').hidden = !(partner || (mission && video));
  put(
    'adPassiveHint',
    passive
      ? (video
        ? 'Видео повторяется без звука, кнопок и переходов.'
        : 'Баннер без кнопок и переходов. Прокрутка страницы остаётся доступной.')
      : 'Можно добавить ссылку для перехода к партнёру.',
  );
  put(
    'scMediaLabel',
    kind === 'carousel'
      ? 'Ссылки на изображения HTTPS через |'
      : video
      ? 'Прямая ссылка на видео · HTTPS'
      : kind === 'banner'
      ? 'Прямая ссылка на баннер · HTTPS'
      : 'Изображение · HTTPS',
  );
  put(
    'scMissionLabel',
    channel
      ? 'Канал Telegram · подписка'
      : manual
      ? 'Партнёр · проверка заявки'
      : 'Видео · зачтённые просмотры',
  );
  put(
    'scMissionHint',
    channel
      ? 'Подписку подтверждает Telegram. Добавь бота администратором канала. Ссылка может вести на приглашение этого канала.'
      : manual
      ? 'Укажи условие и способ сверки с партнёром. Выполнение подтверждается в разделе «Заявки партнёров».'
      : 'Для задания выбери Club Challenges или Special Challenges. Укажи прямую ссылку на видео, его длительность и общую награду. Для обычной рекламы оставь награду 0.',
  );
  $('adCampaignMissionDetails').placeholder = manual
    ? 'Что нужно выполнить и какой публичный код указать'
    : channel
    ? 'Подписаться на канал и нажать «Проверить»'
    : 'Условия задания для игрока';
  $('adCampaignLink').placeholder = channel ? 'https://t.me/...' : 'https://...';
}
for (const id of ['adCampaignType', 'adCampaignPlacement', 'adDisplayOnly']) {
  $(id).addEventListener('change', adInputs);
}
let quickMission = false;
onBtn($('scPartnerShortcut'), () => {
  if (!isAdmin) return;
  quickMission = true;
  showScreen('adminAdvertising');
});
function normalizeAd(data) {
  if (data.start && data.end && data.start >= data.end) throw new Error('Проверь время окончания');
  if (!data.name) throw new Error('Укажи название');
  const partner = ['channel', 'manual'].includes(data.type);
  if (data.type !== 'channel') data.channel = '';
  if (partner) data.media = '';
  if (data.type !== 'video') {
    data.seconds = '0';
    data.goal = '10';
    if (!partner) data.reward = '0';
  }
  data.reward = (data.reward || '0').replace(/\s+/g, '').replace(',', '.');
  if (data.type === 'channel') {
    const chat = data.channel.replace(/^https:\/\/t\.me\/([a-z0-9_]+)\/?$/i, '@$1');
    data.channel = /^[a-zA-Z]/.test(chat) ? '@' + chat : chat;
    if (!/^(@[a-zA-Z][a-zA-Z0-9_]{3,31}|-100[0-9]{5,15})$/.test(data.channel)) {
      throw new Error('Укажи @имя канала или числовой ID канала');
    }
    if (!data.link && data.channel.startsWith('@')) data.link = 'https://t.me/' + data.channel.slice(1);
    if (!/^https:\/\/t\.me\/[^\s]+$/i.test(data.link)) {
      throw new Error('Нужна ссылка на канал в Telegram');
    }
  }
  if (data.type === 'manual' && (data.missionDetails.length < 2 || data.missionDetails.length > 480)) {
    throw new Error('Опиши условие и подтверждение, до 480 символов');
  }
  if (partner && (!secureLink(data.link) || !(+data.reward > 0))) {
    throw new Error('Укажи ссылку HTTPS и сумму награды');
  }
  if (!/^\d{1,8}([.]\d{1,2})?$/.test(data.reward)) throw new Error('Проверь сумму награды в CW');
  if (+data.reward > 0 && !['challenges', 'specialChallenges'].includes(data.placement)) {
    throw new Error('Выбери CLUB CHALLENGES или SPECIAL CHALLENGES');
  }
  if (data.type === 'video' && +data.reward > 0) {
    if (!(+data.seconds >= 1 && +data.seconds <= 3600 && Number.isInteger(+data.seconds))) {
      throw new Error('Укажи длительность ролика от 1 до 3600 секунд');
    }
    if (!/^(?:[1-9]\d?|100)$/.test(data.goal)) throw new Error('Укажи от 1 до 100 просмотров');
  }
  if (data.type === 'video' && !+data.reward) data.goal = '10';
}
let reviewVersion = 0;
async function reviewList(offset = 0) {
  const stamp = ++reviewVersion;
  const out = await gameRequest('admin_reviews', { offset });
  if (!isAdmin || stamp !== reviewVersion) return;
  const dest = $('scReviewList');
  dest.replaceChildren();
  put('scReviewCount', out.total);
  if (!out.total) dest.append(ui('p', 'sc-help', 'Новых заявок пока нет.'));
  for (const item of out.reviews) {
    const card = ui('div', 'sc-review sc-row');
    const sender = item.username ? '@' + item.username + ' · ' + item.account : item.account;
    const comment = ui('input');
    comment.maxLength = 240;
    comment.placeholder = 'Комментарий к решению';
    comment.setAttribute('aria-label', 'Комментарий к решению');
    card.append(
      ui('small', '', sender),
      ui('b', '', item.name + ' · ' + cw(item.reward) + ' CW'),
      ui('p', '', item.terms),
      ui('p', 'sc-proof', item.proof),
      ui('small', '', new Date(item.submitted_at).toLocaleString('ru-RU')),
    );
    if (item.self) card.append(ui('p', 'sc-help', 'Свою заявку может проверить другой администратор.'));
    else {
      const review = async (decision) => {
        const reply = comment.value.trim();
        if (decision === 'declined' && reply.length < 2) {
          throw new Error('Укажи, что нужно исправить игроку.');
        }
        if (
          decision === 'approved' &&
          !confirm(
            'Условие проверено у партнёра? Начислить ' + cw(item.reward) + ' CW игроку ' + sender + '?',
          )
        ) return;
        if (card.dataset.locked) return;
        card.dataset.locked = '1';
        try {
          const r = await command('admin_review', { submission: item.submission, decision, reply });
          report(r.reward ? 'Игроку начислено ' + cw(r.reward) + ' CW' : 'Заявка возвращена игроку');
          await adminAds();
          await loadFeed();
        } finally {
          delete card.dataset.locked;
        }
      };
      card.append(
        comment,
        taskButton('Подтвердить', () => review('approved')),
        taskButton('Вернуть', () => review('declined')),
      );
    }
    dest.append(card);
  }
  if (offset > 0) dest.append(taskButton('Назад', () => reviewList(Math.max(0, offset - 15))));
  if (offset + 15 < out.total) dest.append(taskButton('Далее', () => reviewList(offset + 15)));
}
function campaignStats(c) {
  const summary = ui('div', 'sc-ad-stats');
  const rows = [['Показы', c.impressions + (c.limit ? ' / ' + c.limit : '')], ['Переходы', c.clicks]];
  if (+c.reward > 0) {
    if (c.type === 'video') rows.push(['Досмотры', c.finishes]);
    rows.push(['Участники', c.participants], ['Начисления', c.paid]);
    if (c.type === 'manual') rows.push(['Ожидают', c.pending]);
  }
  for (const [name, value] of rows) {
    const tile = ui('div');
    tile.append(ui('small', '', name), ui('strong', '', String(value ?? 0)));
    summary.append(tile);
  }
  if (+c.reward > 0) {
    summary.append(
      ui(
        'p',
        '',
        (c.type === 'video' ? 'Цель · ' + (c.goal || 10) + ' просмотров  /  ' : 'Награда · ') +
          cw(c.reward) + ' CW',
      ),
    );
  }
  return summary;
}
const adFields = {
  Name: 'name',
  Description: 'description',
  Type: 'type',
  Media: 'media',
  Link: 'link',
  Placement: 'placement',
  Start: 'start',
  End: 'end',
  ImpressionLimit: 'limit',
  Advertiser: 'advertiser',
  MissionDetails: 'missionDetails',
  Reward: 'reward',
  Seconds: 'seconds',
  Goal: 'goal',
  Channel: 'channel',
};
function adForm(open, campaign = {}) {
  $('adCreateCard').classList.toggle('ad-form-open', open);
  put('adCreateToggle', open ? '− ЗАКРЫТЬ ФОРМУ' : '+ НОВАЯ КАМПАНИЯ');
  $('adCampaignCreate').dataset.edit = campaign.id || '';
  put('adCampaignCreate', campaign.id ? 'СОХРАНИТЬ' : 'СОЗДАТЬ КАМПАНИЮ');
  for (const [suffix, prop] of Object.entries(adFields)) {
    const el = $('adCampaign' + suffix);
    let v = campaign[prop] ?? (prop === 'goal' ? 10 : undefined);
    if (v && el.type === 'datetime-local') {
      const time = new Date(v);
      v = new Date(time.getTime() - time.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    }
    el.value = v ?? (el.options?.[0]?.value || '');
  }
  $('adDisplayOnly').checked = campaign.id ? passiveAd(campaign) : true;
  adInputs();
}
onBtn($('adCreateToggle'), () => adForm(!$('adCreateCard').classList.contains('ad-form-open')));
onBtn($('adCampaignCreate'), async () => {
  const data = { id: $('adCampaignCreate').dataset.edit || '' };
  for (const [suffix, prop] of Object.entries(adFields)) {
    const el = $('adCampaign' + suffix);
    let v = el.value.trim();
    if (v && el.type === 'datetime-local') v = new Date(v).toISOString();
    if (!v && el.type === 'number') v = '0';
    data[prop] = v;
  }
  data.displayOnly = !$('scPassiveFields').hidden && $('adDisplayOnly').checked;
  if (data.displayOnly) data.link = '';
  if ($('scRewardFields').hidden) {
    data.reward = '0';
    data.seconds = '0';
    data.goal = '10';
    data.missionDetails = '';
  }
  if (['video', 'banner'].includes(data.type) && !secureLink(data.media)) {
    throw new Error('Вставь прямую HTTPS-ссылку на файл');
  }
  normalizeAd(data);
  await command('admin_save_ad', data);
  adForm(false);
  await adminAds();
  await loadFeed();
  report('Кампания сохранена');
});
function adStatus(c) {
  const now = Date.now() + state.serverTimeOffset;
  if (c.status !== 'active') return 'На паузе';
  if (c.end && Date.parse(c.end) <= now) return 'Завершено';
  if (c.start && Date.parse(c.start) > now) return 'Запланировано';
  if (c.limit > 0 && c.impressions >= c.limit) return 'Лимит исчерпан';
  return 'В эфире';
}
async function adminAds() {
  const [{ campaigns }] = await Promise.all([gameRequest('admin_ads'), reviewList()]);
  if (!isAdmin) return;
  const list = $('adCampaignList');
  list.replaceChildren();
  const count = campaigns.filter((c) => adStatus(c) === 'В эфире').length;
  put('adTotalCampaigns', campaigns.length);
  put('adActiveCampaigns', count);
  put('adPausedCampaigns', campaigns.filter((c) => c.status === 'paused').length);
  for (const key of ['Impressions', 'Clicks']) {
    put(
      'adTotal' + key,
      campaigns.reduce((sum, c) => sum + Number(c[key.toLowerCase()]), 0),
    );
  }
  if (!campaigns.length) list.textContent = 'Кампаний пока нет';
  for (const c of campaigns) {
    const card = ui('div', 'settings-card sc-row');
    const status = async (status) => {
      if (status === 'archived' && !confirm('Убрать кампанию в архив?')) return;
      await command('admin_ad_status', { id: c.id, status });
      await adminAds();
      await loadFeed();
    };
    card.append(
      ui(
        'small',
        '',
        c.placement + ' · ' + c.type + ' · ' + adStatus(c) + (passiveAd(c) ? ' · Только показ' : ''),
      ),
      ui('b', '', c.name),
      campaignStats(c),
      taskButton(
        c.status === 'active' ? 'Пауза' : 'Запуск',
        () => status(c.status === 'active' ? 'paused' : 'active'),
      ),
      taskButton('Изменить', () => {
        adForm(true, c);
        $('adCreateToggle').scrollIntoView({ block: 'center' });
      }),
      taskButton('В архив', () => status('archived')),
    );
    list.append(card);
  }
}
const placements = {
  home: ['homeAdvertising', 'homeAdContent'],
  club: ['clubAdvertising', 'clubAdContent'],
  store: ['storeAdvertising', 'storeAdContent'],
  specialChallenges: ['specialChallengesAdvertising', 'specialChallengesAdContent'],
  tasks: ['scAds', 'scAdsList'],
  challenges: ['partnerMissionsList', 'partnerMissionsList'],
};
let adVersion = 0, adObserver, feedKey = '';
const visibleAds = new Map();
function syncVisibleAds() {
  for (const [card, show] of visibleAds) {
    if (!card.isConnected) {
      visibleAds.delete(card);
      continue;
    }
    if (document.hidden || card.closest('[hidden]')) card.querySelector('video')?.pause();
    else show();
  }
}
document.addEventListener('visibilitychange', syncVisibleAds);
window.addEventListener('pageshow', syncVisibleAds);
window.addEventListener('pagehide', () => {
  for (const el of visibleAds.keys()) el.querySelector('video')?.pause();
});
function secureLink(v) {
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !u.username && !u.password ? u.href : '';
  } catch {
    return '';
  }
}
function partnerCard(card, c, shown) {
  const channel = c.type === 'channel';
  const paid = !!c.claimed;
  const waiting = c.review === 'pending';
  const status = paid
    ? 'Начислено ✓'
    : waiting
    ? 'На проверке'
    : channel
    ? 'Подписка на канал'
    : 'По подтверждению партнёра';
  const top = ui('div', 'sc-mission-summary');
  top.append(ui('span', '', status), ui('strong', '', '+' + cw(c.reward) + ' CW'));
  card.append(top);
  if (c.missionDetails) card.append(ui('p', 'sc-help', c.missionDetails));
  if (c.reply) card.append(ui('p', 'sc-proof', c.reply));
  if (paid) return;
  if (waiting) {
    card.append(
      ui('p', 'sc-help', 'После подтверждения награда поступит на баланс.'),
      taskButton('Проверить статус', async () => {
        await Promise.all([loadFeed(), refreshClub(), historyView()]);
      }),
    );
    return;
  }
  const params = { id: c.id, expected: c.reward, link: c.link, terms: c.missionDetails || '' };
  if (channel) {
    card.append(
      ui(
        'p',
        'sc-help',
        'Telegram проверит подписку · ' + (c.channel.startsWith('@') ? c.channel : 'закрытый канал'),
      ),
    );
    const check = taskButton('Проверить подписку', async () => {
      await shown();
      const r = await changePlayer('channel_claim', params);
      check.disabled = true;
      check.textContent = 'Начислено ✓';
      report('+' + cw(r.reward) + ' CW');
      await Promise.all([loadFeed(), historyView()]);
    });
    check.classList.add('sc-action');
    card.append(check);
    return;
  }
  const label = ui('label', 'sc-confirm-label', 'Подтверждение для администратора');
  const code = ui('input', 'sc-evidence');
  code.maxLength = 240;
  code.autocomplete = 'off';
  code.placeholder = 'Имя или номер заявки';
  label.append(code);
  const submit = taskButton(
    c.review === 'declined' ? 'Отправить повторно' : 'Отправить на проверку',
    async () => {
      const proof = code.value.trim();
      if (proof.length < 2) throw new Error('Введи публичное имя или номер заявки');
      await shown();
      await command('ad_submit', { ...params, proof });
      submit.disabled = true;
      submit.textContent = 'На проверке';
      code.value = '';
      report('Заявка на проверке');
      feedKey = '';
      await loadFeed();
    },
  );
  submit.classList.add('sc-action');
  card.append(
    label,
    ui('p', 'sc-help', 'Укажи только публичные данные. Пароли и коды входа здесь не нужны.'),
    submit,
  );
}
let feedRead = null, feedFetched = -Infinity;
function loadFeed(navigation = false) {
  if (navigation) {
    if (feedRead) return feedRead;
    const age = performance.now() - feedFetched;
    if (age < (feedKey === '[]' ? 10000 : 350)) return Promise.resolve();
  }
  feedFetched = -Infinity;
  const flight = readFeed().finally(() => {
    if (flight === feedRead) feedRead = null;
  });
  feedRead = flight;
  return flight;
}
async function readFeed() {
  const version = ++adVersion;
  const { campaigns } = await gameRequest('feed');
  if (version !== adVersion) return;
  const key = JSON.stringify(campaigns);
  feedFetched = performance.now();
  if (key === feedKey) return;
  if (
    [...document.querySelectorAll('.sc-ad .sc-evidence')].some((el) =>
      (el.value || el === document.activeElement) && el.getClientRects().length
    )
  ) return;
  // Do not tear down the media element while a player is watching a mission.
  if (
    Array.from(document.querySelectorAll('.sc-ad video[data-mission]')).some((v) =>
      v.dataset.finishing || (!v.ended && (!v.paused || v.currentTime > 0) && v.getClientRects().length)
    )
  ) return;
  feedKey = key;
  adObserver?.disconnect();
  for (const el of visibleAds.keys()) el.querySelector('video')?.pause();
  visibleAds.clear();
  const track = new WeakMap();
  adObserver = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const elem = e.target.closest('.sc-ad');
      if (!elem) continue;
      if (e.intersectionRatio >= .5 && e.isIntersecting && elem.isConnected && track.has(elem)) {
        const show = track.get(elem);
        visibleAds.set(elem, show);
        if (!document.hidden) show();
      } else {
        visibleAds.delete(elem);
        delete elem.dataset.seen;
        elem.querySelector('video')?.pause();
      }
    }
  }, {
    threshold: [0, 0.5],
    rootMargin: '0px 0px -' +
      Math.ceil(document.querySelector('nav.premium-nav')?.getBoundingClientRect().height || 0) +
      'px 0px',
  });
  for (const [placement, [outer, node]] of Object.entries(placements)) {
    const holder = $(outer), dest = $(node), items = campaigns.filter((c) => c.placement === placement);
    holder.hidden = !items.length && placement !== 'challenges';
    dest.replaceChildren();
    if (!items.length && placement === 'challenges') dest.textContent = 'Активных кампаний пока нет';
    for (const c of items) {
      const card = ui('div', 'settings-card sc-ad');
      const passive = passiveAd(c);
      if (passive) {
        card.dataset.passive = 'true';
        card.inert = true;
        card.draggable = false;
      }
      card.append(
        ui('small', 'home-ad-label', 'РЕКЛАМА · ' + (c.advertiser || 'PARTNER')),
        ui('h3', 'home-ad-title', c.name),
        ui('p', 'home-ad-description', c.description || ''),
      );
      const record = (act) => command(act, { id: c.id });
      let receipt, recorded = 0;
      const shown = () => {
        if (Date.now() - recorded >= 30000) {
          receipt = null;
          recorded = Date.now();
        }
        return receipt ??= record('ad_show').catch((e) => {
          receipt = null;
          if (e.code === 'NOT_FOUND' || e.code === 'OUTDATED') {
            visibleAds.delete(card);
            card.querySelector('video')?.pause();
            card.remove();
          }
          throw e;
        });
      };
      const visible = () =>
        !document.hidden && $('scWelcome').hidden && card.isConnected && visibleAds.has(card) &&
        !card.closest('[hidden]');
      const seen = () => {
        if (!visible() || (passive && card.dataset.seen)) return;
        if (passive) card.dataset.seen = '1';
        shown().catch(() => {
          delete card.dataset.seen;
        });
      };
      const broken = () => {
        if (!passive) return;
        visibleAds.delete(card);
        adObserver?.unobserve(card.querySelector('.home-ad-media') || card);
        card.hidden = true;
        if (!dest.querySelector('.sc-ad:not([hidden])')) holder.hidden = true;
      };
      track.set(card, () => {
        if (!visible()) return;
        const clip = card.querySelector('video:not([data-mission])');
        if (clip?.muted) clip.play().catch(() => {});
        const pic = card.querySelector('img');
        if (
          !passive || (pic?.complete && pic.naturalWidth) ||
          (clip && !clip.paused && clip.readyState >= 2)
        ) seen();
      });
      const media = String(c.media || '').split('|').map(secureLink).filter(Boolean);
      if (media.length && c.type === 'video') {
        const video = ui('video', 'home-ad-media');
        video.controls = !passive;
        if (passive) {
          video.defaultMuted = true;
          video.setAttribute('muted', '');
          video.setAttribute('playsinline', '');
          video.setAttribute('webkit-playsinline', '');
          video.setAttribute('disablepictureinpicture', '');
          video.setAttribute('disableremoteplayback', '');
          video.disablePictureInPicture = true;
          video.disableRemotePlayback = true;
          video.draggable = false;
          video.tabIndex = -1;
          video.addEventListener('error', broken, { once: true });
          video.addEventListener('playing', () => {
            if (visible()) seen();
            else video.pause();
          });
        }
        video.playsInline = true;
        video.muted = true;
        video.preload = 'metadata';
        video.src = media[0];
        card.append(video);
        if (['challenges', 'specialChallenges'].includes(placement) && +c.reward > 0) {
          video.dataset.mission = '1';
          const goal = Number(c.goal) || 10;
          const note = ui(
            'p',
            '',
            [c.missionDetails, 'Цель · ' + goal + ' полных просмотров'].filter(Boolean).join(' · '),
          );
          const badge = ui('span');
          const summary = ui('div', 'sc-mission-summary');
          summary.append(badge, ui('strong', '', '+' + cw(c.reward) + ' CW'));
          const bar = ui('progress');
          bar.max = goal;
          bar.setAttribute('aria-label', 'Полные просмотры');
          let claimed = c.claimed, views = c.views, start = null;
          const btn = taskButton('Получить ' + cw(c.reward) + ' CW', async () => {
            const r = await changePlayer('ad_claim', { id: c.id });
            claimed = r.claimed;
            report('+' + cw(r.reward) + ' CW');
            refresh();
            historyView().catch(report);
          });
          function refresh() {
            badge.textContent = 'Досмотры · ' + views + ' / ' + goal;
            bar.value = views;
            btn.disabled = claimed || views < goal;
            if (claimed) btn.textContent = 'Получено ✓';
          }
          btn.classList.add('sc-action');
          card.append(note, summary, bar, btn);
          refresh();
          let previous = 0, watched = 0, startedAt = 0;
          video.addEventListener('timeupdate', () => {
            const elapsed = video.currentTime - previous;
            if (!video.seeking && !document.hidden && elapsed > 0 && elapsed < 1.6) watched += elapsed;
            previous = video.currentTime;
          });
          video.addEventListener('seeking', () => {
            previous = video.currentTime;
          });
          video.addEventListener('play', () => {
            if (video.dataset.finishing) {
              video.pause();
              return;
            }
            if (!start && !claimed && views < goal) {
              previous = 0;
              watched = 0;
              startedAt = 0;
              video.playbackRate = 1;
              start = shown().then(() => record('ad_start')).then((r) => {
                startedAt = Date.now();
                return r;
              }).catch((e) => {
                report(e);
                start = null;
                return false;
              });
            }
          });
          video.addEventListener('ended', async () => {
            const old = start;
            if (!old || video.dataset.finishing) return;
            video.dataset.finishing = '1';
            badge.textContent = 'Проверяем просмотр…';
            try {
              if (!(await old)) return;
              if (
                Number.isFinite(video.duration) &&
                watched < video.duration - Math.min(1, video.duration * .1)
              ) {
                report('Для зачёта посмотри ролик без перемотки');
                return;
              }
              const wait = Math.max(
                0,
                startedAt + Math.max(1, Number(c.seconds) || 1) * 1000 - Date.now(),
              );
              if (wait > 3500) throw new Error('Продолжительность ролика отличается от условия задания');
              if (wait > 0) await sleep(wait + 60);
              const r = await record('ad_finish');
              views = r.views;
            } catch (e) {
              report(e);
            } finally {
              start = null;
              delete video.dataset.finishing;
              refresh();
            }
          });
        } else {
          video.loop = true;
        }
      } else if (media.length) {
        const roll = ui('div', 'sc-slides');
        for (const url of c.type === 'carousel' ? media : media.slice(0, 1)) {
          const image = ui('img', 'home-ad-media');
          if (passive) {
            image.draggable = false;
            image.addEventListener('load', seen, { once: true });
            image.addEventListener('error', broken, { once: true });
          }
          image.src = url;
          image.loading = 'lazy';
          image.alt = c.name;
          roll.append(image);
        }
        card.append(roll);
      }
      const url = passive ? '' : secureLink(c.link);
      if (url) {
        const link = ui(
          'a',
          'home-ad-link',
          c.type === 'channel'
            ? 'Открыть канал ›'
            : c.type === 'manual'
            ? 'Перейти к партнёру ›'
            : 'Подробнее ›',
        );
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.addEventListener('click', () => shown().then(() => record('ad_click')).catch(() => {}));
        card.append(link);
      }
      if (['channel', 'manual'].includes(c.type)) partnerCard(card, c, shown);
      dest.append(card);
      const target = passive ? card.querySelector('.home-ad-media') : card;
      if (target) adObserver.observe(target);
    }
  }
}
setInterval(() => {
  if (!ready || document.hidden) return;
  if (['home', 'club', 'tasks', 'clubChallenges', 'store'].some((key) => !$(key + 'Screen').hidden)) {
    loadFeed().catch(() => {});
  }
  if (!$('tasksScreen').hidden || !$('clubChallengesScreen').hidden) refreshTasks().catch(() => {});
  if (
    ['home', 'store', 'wheel', 'exchange', 'stars', 'gifts', 'games', 'gamesRequest'].some((x) =>
      !$(x + 'Screen').hidden
    ) && !queue.length && !sending && !wheelTurn
  ) {
    refreshClub().catch(() => {});
  }
}, 60000);
onBtn($('scAdRefresh'), adminAds);

function collectionClock() {
  const until = Date.parse(settings?.collectionEnd || '');
  const left = until - Date.now() - state.serverTimeOffset;
  const closed = Number.isFinite(until) && left <= 0;
  const ru = currentLanguage === 'ru';
  for (const product of nftProducts) {
    const el = $('timer-' + product.id);
    if (!el) continue;
    const btn = el.parentElement.querySelector('[data-nft-id]');
    const owned = nftOwned.includes(product.id);
    el.hidden = !Number.isFinite(until) || owned;
    if (closed && !owned) {
      if (!btn.dataset.expired) btn.textContent = ru ? 'ЗАВЕРШЕНО' : 'CLOSED';
      btn.disabled = true;
      btn.dataset.expired = '1';
    } else if (btn.dataset.expired) {
      delete btn.dataset.expired;
      btn.textContent = owned ? (ru ? 'В КОЛЛЕКЦИИ' : 'OWNED') : (ru ? 'КУПИТЬ' : 'BUY');
      btn.disabled = owned;
    }
    if (!el.hidden) {
      put(
        el.id,
        closed
          ? (ru ? 'ВЫПУСК ЗАВЕРШЁН' : 'DROP ENDED')
          : (ru ? 'ОСТАЛОСЬ ' : 'ENDS IN ') + Math.floor(left / 86400000) + (ru ? ' ДН. ' : 'D ') +
            clockLabel(left % 86400000),
      );
    }
  }
}
let closet = [];
function showCloset() {
  const ru = currentLanguage === 'ru';
  const panel = $('scCloset');
  panel.hidden = !closet.length;
  const container = $('scOwned');
  container.replaceChildren();
  put('scClosetTitle', (ru ? 'Моя коллекция · ' : 'My collection · ') + closet.length);
  for (const item of products) {
    const owned = closet.find((x) => x.id === item.id);
    if (!owned) continue;
    const row = ui('div', 'sc-owned-row');
    const icon = ui('img');
    icon.loading = 'lazy';
    icon.alt = '';
    icon.decoding = 'async';
    useCardImage(icon, item.image, item.fallback || item.equippedImage);
    const name = ui('b', '', item.name);
    const subtitle = item.id.startsWith('skin-')
      ? (owned.equipped ? (ru ? 'Надето · ' : 'Equipped · ') : (ru ? 'Скин · ' : 'Skin · ')) +
        (ru ? 'навсегда' : 'permanent')
      : (ru ? 'Предмет · бессрочно' : 'Item · permanent');
    name.append(ui('small', '', subtitle));
    row.append(icon, name);
    container.append(row);
  }
}
function applyInventory(list) {
  closet = list.filter((item) => products.some((product) => product.id === item.id));
  nftOwned = closet.filter((i) => i.id.startsWith('nft-')).map((i) => i.id);
  ownedHatSkins = closet.filter((i) => i.id.startsWith('skin-')).map((i) => i.id);
  showCloset();
  const chosen = closet.find((i) => i.equipped && ownedHatSkins.includes(i.id))?.id || '';
  if (chosen !== equippedHatSkin) {
    equippedHatSkin = chosen;
    applyEquippedHatSkin();
  }
  renderNftProducts();
  collectionClock();
  renderHatSkins();
}
$('storeScreen').addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-nft-id],button[data-skin-id]');
  if (!button || button.disabled || !ready) return;
  const item = button.dataset.skinId || button.dataset.nftId;
  const equip = item === 'default' || ownedHatSkins.includes(item);
  const entry = [...hatSkins, ...nftProducts].find((e) => e.id === item);
  if (
    !equip &&
    (!entry ||
      !confirm(
        entry.name + (item.startsWith('skin') ? (currentLanguage === 'ru' ? ' · навсегда' : ' · permanent') : '') + ' · ' + cw(entry.price) + ' CW?',
      ))
  ) return;
  button.disabled = true;
  try {
    const r = await changePlayer(
      equip ? 'equip_skin' : 'buy_item',
      equip ? { item } : { item, expected: entry.price },
    );
    applyInventory(r.inventory);
    report(equip ? 'Шляпа выбрана' : 'Добавлено в коллекцию');
  } catch (e) {
    button.disabled = false;
    if (['PRICE_CHANGED', 'ALREADY_OWNED', 'COLLECTION_CLOSED'].includes(e.code)) {
      await refreshClub().catch(() => {});
    }
    report(e);
  }
});

let hatMotion, lastBurst;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const tapWaiters = new Set();
async function waitForTaps() {
  if (!queue.length && !sending) return;
  if (ready && !sending) wake();
  if (ready && (queue.length || sending)) {
    await new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        tapWaiters.delete(done);
        resolve();
      };
      const timer = setTimeout(done, 4500);
      tapWaiters.add(done);
    });
  }
  if (queue.length || sending) throw new Error('Сначала дождись синхронизации нажатий');
}
function clockLabel(diff) {
  const sec = Math.max(0, Math.ceil(diff / 1000));
  return [Math.floor(sec / 3600), Math.floor(sec % 3600 / 60), sec % 60].map((n) =>
    String(n).padStart(2, '0')
  ).join(':');
}
// Server snapshots · CROWN CLUB
let club = null, channelURL = 'https://t.me/shlyapacoin_channel', refreshingClub = null;
let lastClubRead = null;
let lastCheck = 0, dailyReady = null, pointsPack = 0, prefVersion = 0;
const giftNames = ['Обычный', 'Редкий', 'Премиальный', 'Эпический', 'Легендарный'];
const marks = ['✧', '❖', '✦', '♜', '♛'];
const currencies = {
  robux: { title: 'ROBLOX', label: 'Robux' },
  diamonds: { title: 'FREE FIRE', label: 'Diamonds' },
  gold: { title: 'STANDOFF 2', label: 'Gold' },
};
let selectedCurrency = '';
function assetName(id) {
  if (id === 'stars') return 'Stars';
  if (id === 'points') return 'CP';
  if (Object.hasOwn(currencies, id)) return currencies[id].label;
  const n = Number(String(id).slice(-1)) - 1;
  return marks[n] ? marks[n] + ' Gift · ' + giftTitle(n) : 'Gift';
}
const clubNow = () => Date.now() + state.serverTimeOffset;
function showCollection() {
  showRates();
  const rates = catalog();
  updateOrderControls();
  put('scReloadOrders', currentLanguage === 'ru' ? 'Обновить' : 'Refresh');
  const values = club?.collection || {};
  const bag = [];
  if (club?.active_gift) bag.push(assetName(club.active_gift));
  if (values.stars) bag.push('⭐ ' + cw(values.stars, 0));
  for (const id of Object.keys(currencies)) {
    if (values[id]) bag.push(cw(values[id], 0) + ' ' + assetName(id));
  }
  if (values.points) bag.push('◈ ' + cw(values.points, 0) + ' CP');
  $('profileClub').hidden = !bag.length;
  put('profileClub', bag.join('  ·  '));
  put('starsHistoryList', cw(values.stars || 0, 0) + ' ✦');
  const list = $('giftHistoryList');
  list.replaceChildren();
  document.querySelectorAll('#giftsScreen .gift-level').forEach((btn, n) => {
    const id = 'gift' + (n + 1), owned = !!values[id], active = id === club?.active_gift;
    const queued = club?.pending_gifts?.includes(id);
    const rate = rates?.items[id];
    btn.disabled = owned || queued || !rate?.enabled;
    btn.querySelector('b').textContent = giftTitle(n).toUpperCase();
    btn.querySelector('span').textContent = marks[n];
    btn.querySelector('small').textContent = queued ? orderStatus('pending') : owned
      ? (active ? orderText('В ПРОФИЛЕ','IN PROFILE') : orderText('В КОЛЛЕКЦИИ','IN COLLECTION'))
      : rate?.enabled ? cw(rate.price, 0) + ' CROWNS' : rate ? exchangeOff() : '—';
    if (owned) {
      list.append(taskButton(assetName(id) + (active ? ' · Снять' : ' · Надеть'), async () => {
        await changePlayer('set_gift', { asset: active ? 'default' : id });
        $('giftAnimation').hidden = true;
        report('Профиль обновлён');
      }));
    }
  });
  if (!list.children.length) list.append(ui('p', 'sc-help', 'Здесь появятся твои подарки'));
  put('referralInvitedCount', cw(club?.count, 0));
  put('scInviteReward', cw(club?.inviteCredit) + ' CW');
  put('scInviteShare', cw(club?.shareCredit) + ' CW');
  put('referralEarnedCrowns', cw(club?.bonus) + ' CW');
  $('goMembership').hidden = memberCardActive;
  updateReferralLink();
}
function acceptClub(r, preferences = false) {
  if (!r.club) return;
  const current=catalog();
  club = r.club;
  if (current && livePrices(club.catalog) && current.revision>club.catalog.revision) club.catalog=current;
  if (Object.hasOwn(r, 'channel')) {
    channelURL = /^https:\/\/t\.me\/(?:[A-Za-z][A-Za-z0-9_]{3,31}|\+[A-Za-z0-9_-]{1,128})$/.test(r.channel || '') ? r.channel : '';
  }
  if (preferences && club.prefs?.language) {
    currentLanguage = club.prefs.language;
    soundEnabled = club.prefs.sound === true;
    notificationsEnabled = club.prefs.notifications === true;
    prefs.setItem('shlyapa_language', currentLanguage);
    prefs.setItem('shlyapa_sound', String(soundEnabled));
    prefs.setItem('shlyapa_notifications', String(notificationsEnabled));
    applyLanguage();
  }
  showCollection();
  paintClub();
  if (+r.settled > 0) report('Daily Crown Voucher · +' + cw(r.settled) + ' CW');
}
async function refreshClub(quickReturn = false) {
  if (!ready) return;
  if (refreshingClub) return refreshingClub;
  if (quickReturn && lastClubRead && !queue.length && !sending &&
      lastClubRead.player === playerData && lastClubRead.club === club &&
      performance.now() - lastClubRead.at < 4000) return;
  lastCheck = Date.now();
  lastClubRead = null;
  const read = async () => {
    await waitForTaps();
    await ordered(async () => {
      const r = await gameRequest('get_club');
      installEconomy(r.economy);
      applyStatus(r.status);
      setAdmin(r.is_admin);
      updatePlayer(r.player, r.server_time);
      acceptClub(r);
      if (JSON.stringify(r.inventory) !== JSON.stringify(closet)) applyInventory(r.inventory);
      lastClubRead = { player: playerData, club, at: performance.now() };
    });
  };
  refreshingClub = read().finally(() => { refreshingClub = null; });
  return refreshingClub;
}
// Daily club bonus. No balance is spent. The server returns the credited CW only after the claim.
let wheelTurn = null;
const disk = $('wheelCircle');
const sectors = $('wheelLabels');
let numberFaces = [];
let parkedIndex = -1;
const mod360 = (degrees) => (degrees % 360 + 360) % 360;

function rotateWheel(angle) {
  disk.style.transform = 'rotate(' + angle + 'deg)';
  const reverse = 'rotate(' + (-angle) + 'deg)';
  for (const face of numberFaces) face.style.transform = reverse;
}
function wheelAt(index) {
  if (index === parkedIndex) return;
  parkedIndex = index;
  rotateWheel(-360 * index / numberFaces.length);
}
function wheelPosition() {
  const idx = club.daily.indexOf(club.last);
  return idx < 0 ? 0 : idx;
}
// Integral of smoothstep. Velocity and acceleration match at both ends of each phase.
const travel = (t) => t * t * t * (1 - t / 2);
function startMotion(turn) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduce.matches || document.hidden || turn.left) return Promise.resolve();
  const start = performance.now(), ramp = 820, speed = .48;
  const from = -360 * turn.start / numberFaces.length;
  const glide = (t) => from + speed * (t - ramp / 2);
  let stopAt, braking, distance, duration, raf;
  parkedIndex = -1;
  disk.dataset.moving = '1';
  return new Promise((resolve) => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(raf);
      delete disk.dataset.moving;
      document.removeEventListener('visibilitychange', onHide);
      resolve();
    };
    const onHide = () => {
      if (document.hidden) finish();
    };
    turn.cancel = finish;
    document.addEventListener('visibilitychange', onHide);
    const frame = (stamp) => {
      if (turn.left || reduce.matches || document.hidden) return finish();
      const elapsed = Math.max(0, stamp - start);
      if (turn.target !== null && braking === undefined) {
        // Keep turning at one speed while the network is busy. Enter the coast from that exact angle.
        braking = Math.max(elapsed, ramp + 200);
        const here = glide(braking), end = -360 * turn.target / numberFaces.length;
        distance = 584 + mod360(end - here - 584);
        stopAt = here + distance;
        duration = 2 * distance / speed;
      }
      let angle;
      if (elapsed < ramp) angle = from + speed * ramp * travel(elapsed / ramp);
      else if (braking === undefined || elapsed < braking) angle = glide(elapsed);
      else {
        const t = Math.min(1, (elapsed - braking) / duration);
        angle = stopAt - 2 * distance * travel(1 - t);
        if (t === 1) {
          rotateWheel(stopAt);
          return finish();
        }
      }
      rotateWheel(angle);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  });
}
function paintDaily(ru, due, left) {
  if (!Array.isArray(club.daily) || club.daily.length !== 10) {
    $('spinButton').disabled = true;
    return;
  }
  if (numberFaces.length !== club.daily.length) {
    numberFaces = club.daily.map((value) => ui('b', '', String(value)));
    sectors.replaceChildren(...numberFaces.map((face) => {
      const slot = ui('span', '');
      slot.append(face);
      return slot;
    }));
    parkedIndex = -1;
  }
  const busy = !!wheelTurn;
  if (!busy) wheelAt(wheelPosition());
  $('wheelTimer').hidden = busy || due;
  put('wheelCountdown', clockLabel(left));
  put(
    'spinButton',
    busy
      ? (ru ? 'ВРАЩЕНИЕ…' : 'SPINNING…')
      : due
      ? (ru ? 'КРУТИТЬ' : 'SPIN')
      : (ru ? 'НАГРАДА ПОЛУЧЕНА' : 'CLAIMED'),
  );
  $('spinButton').disabled = !ready || !due || busy;
  disk.toggleAttribute('data-landed', !busy && !due);
}
function paintClub() {
  if (!club) return;
  const ru = currentLanguage === 'ru';
  const left = Math.max(0, (Date.parse(club.next) || 0) - clubNow()), due = left === 0;
  put('wheelBannerDay', ru ? 'Раз в 24 часа' : 'Once every 24 hours');
  put('wheelBannerAction', wheelTurn ? '…' : due ? (ru ? 'КРУТИТЬ ›' : 'SPIN ›') : clockLabel(left));
  paintDaily(ru, due, left);
  if (dailyReady === false && due && notificationsEnabled) {
    report(ru ? 'Открыта награда дня' : 'Daily reward available');
  }
  dailyReady = due;
  const v = club.voucher, active = !!v.start && v.paid < 30;
  const remaining = Date.parse(v.next) - clubNow();
  put('voucherProgressText', v.paid + ' / 30 ' + (ru ? 'ДНЕЙ' : 'DAYS'));
  $('voucherProgressFill').style.width = (v.paid / 30 * 100) + '%';
  $('voucherTimer').hidden = !active;
  $('voucherTimer').querySelector('strong').textContent = active ? clockLabel(remaining) : '24:00:00';
  $('voucherBuy').disabled = !ready || active;
  put(
    'voucherBuy',
    active
      ? (ru ? 'ВАУЧЕР ДЕЙСТВУЕТ' : 'ACTIVE')
      : (ru ? 'КУПИТЬ ЗА ' : 'PURCHASE · ') + cw(10000, 0) + ' CW',
  );
  put(
    'voucherStatus',
    v.start
      ? (ru ? 'Начислено ' : 'Credited ') + cw(v.paid * 700, 0) + ' / ' + cw(21000, 0) + ' CW'
      : (ru ? 'Первая награда через 24 часа после активации' : 'First reward 24 hours after activation'),
  );
  if (active && remaining <= 0 && Date.now() - lastCheck > 10000) {
    refreshClub().then(() => {
      if (!$('tasksScreen').hidden) return refreshTasks();
    }).catch(report);
  }
}
onBtn($('wheelBanner'), () => showScreen('wheel'));
onBtn($('wheelBack'), () => showScreen('home'));
onBtn($('spinButton'), async () => {
  if (!club || !ready || wheelTurn || (Date.parse(club.next) || 0) > clubNow()) return;
  const turn = { days: club.days, start: wheelPosition(), target: null, left: false, cancel: null };
  wheelTurn = turn;
  paintClub();
  const motion = startMotion(turn);
  let result;
  try {
    result = await changePlayer('claim_calendar', { days: turn.days });
    const index = club.daily.indexOf(Number(result.reward));
    if (
      index < 0 || result.days !== turn.days + 1 || club.days !== result.days ||
      Number(result.reward) !== club.last
    ) {
      throw new Error(
        currentLanguage === 'ru' ? 'Проверь награду в истории начислений' : 'Check your activity history',
      );
    }
    turn.target = index;
    await motion;
  } catch (e) {
    turn.cancel?.();
    try {
      await refreshClub();
    } catch { /* Show the original error. */ }
    throw e;
  } finally {
    turn.cancel?.();
    wheelTurn = null;
    paintClub();
  }
  const receipt = '+' + cw(result.reward, 0) + ' CROWNS';
  if (turn.left || $('wheelScreen').hidden) {
    report(receipt);
    return;
  }
  feedbackSound();
  await new Promise((resolve) =>
    setTimeout(resolve, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 280)
  );
  if ($('wheelScreen').hidden || $('wheelScreen').classList.contains('screen-exit')) {
    report(receipt);
    return;
  }
  put('wheelWinPrizeName', receipt);
  $('wheelWinOverlay').hidden = false;
  document.querySelector('main').inert = true;
  $('wheelWinClaim').focus({ preventScroll: true });
});
function closeReceipt() {
  $('wheelWinOverlay').hidden = true;
  document.querySelector('main').inert = !$('scWelcome').hidden;
}
onBtn($('wheelWinClaim'), closeReceipt);
$('wheelWinOverlay').addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeReceipt();
});
onBtn($('voucherBuy'), async () => {
  if (!ready || !confirm('Активировать ваучер за 10 000 CW? За 30 дней на баланс поступит 21 000 CW.')) {
    return;
  }
  try {
    const done = await changePlayer('buy_voucher', { expected: 10000 });
    if (!Array.isArray(done.tasks)) await refreshTasks();
    report('Ваучер активирован', true);
  } catch (e) {
    await refreshTasks().catch(() => {});
    throw e;
  }
});
onBtn($('exchangeNav'), () => showScreen('exchange'));
onBtn($('exchangeBack'), () => showScreen('home'));
onBtn($('goMembership'), () => {
  showScreen('club', true);
});
for (const part of ['Stars', 'Gifts', 'Games']) {
  onBtn($('exchange' + part), () => {
    if (ready && requireMemberCard()) showScreen(part.toLowerCase());
  });
  onBtn($(part.toLowerCase() + 'Back'), () => showScreen('exchange'));
}
// CW6. Only the server snapshot can supply live prices.
let catalogKey = '', converting = false;
const gameKeys = ['robux','gold','diamonds'];
const presentKeys = marks.map((_,i) => 'gift' + (i+1));
const rateKeys = ['stars', ...presentKeys, ...gameKeys];
const giftTitle = n => orderText(giftNames[n], ['Common','Rare','Premium','Epic','Legendary'][n]);
const rateTitle = id => id==='stars' ? 'Telegram Stars' :
  (currencies[id]?.label || giftTitle(presentKeys.indexOf(id)));
const exchangeOff = () => orderText('Отключено','Unavailable');
const rateLimit = (id, field) => field !== 'price' ? 999999 : presentKeys.includes(id) ? 2147483647 : 1000000;
const rateNumber = (n, limit) => Number.isSafeInteger(n) && n > 0 && n <= limit;
function livePrices(x) {
  return rateNumber(x?.revision,2147483647) && rateKeys.every(id=>{
    const row = x.items?.[id];
    if (typeof row?.enabled !== 'boolean' || !rateNumber(row.price,rateLimit(id,'price'))) return false;
    if (id==='stars') return rateNumber(row.min,999999) && rateNumber(row.max,999999) && row.min<=row.max;
    if (presentKeys.includes(id)) return true;
    return Array.isArray(row.packs) && row.packs.length>0 && row.packs.length<=25 &&
      row.packs.every((v,i,a)=>rateNumber(v,999999) && (!i || v>a[i-1]));
  });
}
function catalog() {
  return livePrices(club?.catalog) ? club.catalog : null;
}
function mergePrices(x) {
  if (!livePrices(x) || !club || x.revision < (catalog()?.revision || 0)) return false;
  club.catalog = x;
  showCollection();
  return true;
}
function showRates() {
  const x = catalog(), rows = x?.items, s = rows?.stars;
  const games = gameKeys.filter(id=>rows?.[id].enabled);
  const gifts = presentKeys.filter(id=>rows?.[id].enabled);
  const off = x ? exchangeOff() : '—';
  function choice(button,enabled,label) {
    button.disabled = !enabled;
    button.querySelector('p').textContent = enabled ? label : off;
  }
  choice($('exchangeStars'),s?.enabled,orderText('Обмен CROWNS на Stars','Exchange CROWNS for Stars'));
  // Keep the existing collection accessible even if all new gifts are paused.
  const collection = presentKeys.some(id=>club?.collection?.[id] || club?.pending_gifts?.includes(id));
  choice($('exchangeGifts'),gifts.length || collection,orderText('Подарки для профиля','Gifts for your profile'));
  choice($('exchangeGames'),games.length,games.map(rateTitle).join(' · '));
  for (const b of document.querySelectorAll('#gamesScreen [data-asset]')) {
    const id=b.dataset.asset, row=rows?.[id];
    b.disabled=!row?.enabled;
    b.querySelector('p').textContent = rateTitle(id) + ' · ' + (row?.enabled ? cw(row.price,0)+' CW' : off);
  }
  const span=s?.enabled ? cw(s.min,0)+' – '+cw(s.max,0)+' Stars' : off;
  put('exchangeRate',s?.enabled ? '1 Star = '+cw(s.price,0)+' CW' : off);
  put('exchangeGiftRate',gifts.length ?
    orderText('от ','from ')+cw(Math.min(...gifts.map(id=>rows[id].price)),0)+' CW' : off);
  put('exchangeMinimum',span);
  put('exchangeGameRate',games.length ? games.map(id=>rateTitle(id)+' · '+cw(rows[id].price,0)+' CW').join('\n') : off);
  put('scStarUnit',s?.enabled ? cw(s.price,0)+' CROWNS = 1 Star' : off);
  put('scStarMinimum',s?.enabled ? cw(s.min,0)+' Stars' : off);
  put('scStarMaximum',s?.enabled ? cw(s.max,0)+' Stars' : off);
  const input=$('starsAmount');
  input.disabled=!s?.enabled;
  const key=currentLanguage+':'+(x?.revision || 0);
  if (key!==catalogKey) {
    const first=!catalogKey || !input.min;
    input.min=s ? String(s.min) : '';
    input.max=s ? String(s.max) : '';
    input.placeholder=input.min;
    if (first) input.value=input.min;
    if (!$('gamesRequestScreen').hidden && selectedCurrency) drawPacks();
    else { pointsPack=0; $('gamePackages').replaceChildren(); }
    catalogKey=key;
  }
  starsQuote();
}
function starsQuote() {
  const x=catalog()?.items.stars;
  const raw=$('starsAmount').value;
  const q=/^[1-9][0-9]{0,5}$/.test(raw) ? Number(raw) : 0;
  const valid=x?.enabled && q>=x.min && q<=x.max;
  put('starsCost',!x ? '—' : !x.enabled ? exchangeOff() : valid ? cw(q*x.price,0)+' CROWNS' :
    cw(x.min,0)+' – '+cw(x.max,0)+' Stars');
  $('starsRequest').disabled=!valid || converting;
  return valid ? q : 0;
}
$('starsAmount').addEventListener('input', starsQuote);
async function revisedQuote(err,asset,qty,origin) {
  if (!mergePrices(err.catalog)) await refreshClub().catch(()=>{});
  if ($(origin).hidden) return;
  const item=catalog()?.items[asset];
  const eligible=item?.enabled && (item.packs ? item.packs.includes(qty) :
    asset!=='stars' || qty>=item.min && qty<=item.max);
  const line = !item?.enabled ? orderText('Направление отключено.','This item is unavailable.') :
    eligible ? orderText('Проверь и подтверди снова · ','Review and confirm again · ') + cw(qty*item.price,0)+' CW' :
    orderText('Выбери другое количество.','Choose another quantity.');
  const msg=orderText('Условия изменились. ','Terms changed. ')+line;
  if (gameKeys.includes(asset) && selectedCurrency===asset) {
    drawPacks();
    put('gameOrderSummary',msg);
  }
  report(msg);
}
// 3.9.2 · A request is informational until an administrator approves both sides of the exchange.
let focusOrder = '', reviewing = false, archiveOpen = false;
const orderVersion = [0, 0], orderOffset = [0, 0], orderBusy = [false,false];
let playerWaiting = false, lastPlayerOrders = '', lastAdminOrders = '';
const orderText = (ru, en) => currentLanguage === 'ru' ? ru : en;
const orderStatus = (state) => ({
  pending: orderText('В рассмотрении', 'Under review'),
  approved: orderText('Одобрено', 'Approved'),
  declined: orderText('Отказ', 'Declined'),
})[state] || '—';
const orderDate = (time) => new Date(time).toLocaleString(currentLanguage === 'ru' ? 'ru-RU' : 'en-GB',
  {day:'2-digit', month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
function orderSides(asset, qty, cost, inverse) {
  const product = (asset.startsWith('gift') ? '' : cw(qty, 0) + ' ') + assetName(asset);
  const crowns = cw(cost, 0) + ' CW';
  return inverse ? [product, crowns] : [crowns, product];
}
function robuxAvailable() {
  const balance = Number(club?.collection?.robux || 0);
  return Number.isSafeInteger(balance) && balance >= 0 ? balance : 0;
}
function updateOrderControls() {
  const isRobux = selectedCurrency === 'robux';
  $('scRobuxBalance').hidden = !isRobux;
  put('scRobuxBalance', orderText('В профиле · ', 'In profile · ') + cw(robuxAvailable(),0) + ' Robux');
  const send = orderText('ОТПРАВИТЬ ЗАЯВКУ','SUBMIT REQUEST');
  put('gameRequestSubmit',send);
  put('starsRequest',send);
  put('scHistoryTitle',orderText('ИСТОРИЯ ОБМЕНА','EXCHANGE HISTORY'));
  const enabled = catalog()?.items[selectedCurrency]?.enabled;
  for (const b of $('gamePackages').children) {
    b.disabled = converting || !enabled;
  }
  $('gameRequestSubmit').disabled = converting || !pointsPack || !enabled;
  put('scOrderHint',orderText('Списание только при одобрении заявки.', 'Your balance changes only upon approval.'));
}
async function convert(asset, qty, expected) {
  const quote=catalog();
  if (!ready || !qty || !quote?.items[asset]?.enabled || !requireMemberCard() || converting ||
      !Number.isSafeInteger(expected) || expected<=0) return;
  if (!approvalReady) throw new Error(orderText('Обнови базу до 3.9.1 и заново открой игру.', 'Database update 3.9.1 required. Reopen the app.'));
  const [from,to] = orderSides(asset,qty,expected,false);
  const prompt = orderText(
    'Отправить заявку на обмен?\n' + from + ' → ' + to + '\n\n' + from +
      ' спишутся только при одобрении. При отказе баланс не изменится. Обмен внутри профиля SHLYAPACOIN. Переводов на внешние аккаунты нет.',
    'Submit request?\n' + from + ' → ' + to + '\n\n' + from +
      ' will be debited only upon approval. No charge if declined. SHLYAPACOIN profile only. No external transfers.');
  if (!confirm(prompt)) return;
  converting = true;
  starsQuote();
  updateOrderControls();
  const origin = asset==='stars' ? 'starsScreen' : asset.startsWith('gift') ? 'giftsScreen' : 'gamesRequestScreen';
  try {
    const result = await changePlayer('exchange',{asset:'cw:'+asset,qty,expected,catalogRevision:quote.revision});
    if (!result.order_id || result.asset!==asset || result.qty!==qty || result.cost!==expected ||
        result.inverse!==false || !['pending','approved','declined'].includes(result.order_state)) {
      throw new Error(orderText('Проверь историю обмена','Check exchange history'));
    }
    const here = !$(origin).hidden && !$(origin).classList.contains('screen-exit');
    if (here || !$('exchangeScreen').hidden) {
      const list=$('clubOrders');
      ++orderVersion[0];
      orderBusy[0]=false;
      lastPlayerOrders='';
      playerWaiting = playerWaiting || result.order_state === 'pending';
      if (result.order_state === 'pending') {
        $('scMyPending').hidden=false;
        put('scMyPending',orderText('В процессе','In progress'));
      }
      const receipt=orderRow({...result,id:result.order_id,state:result.order_state,spent:result.cost},false);
      const old=Array.from(list.querySelectorAll('.sc-order')).filter(row=>row.dataset.num!==receipt.dataset.num);
      list.replaceChildren(receipt,...(orderOffset[0]===0 ? old.slice(0,19) : []));
      orderOffset[0]=0;
      focusOrder = result.order_id;
      if (here) showScreen('exchange');
      else {
        scrollToOrders();
        await showOrders(false).catch(report);
      }
    } else {
      report('№ '+result.num+' · '+orderStatus(result.order_state));
    }
  } catch (e) {
    if (e.code==='OUTDATED' || e.code==='DIRECTION_DISABLED') return await revisedQuote(e,asset,qty,origin);
    await refreshClub().catch(()=>{});
    if (e.code==='ORDER_PENDING' || canRetry(e)) {
      if (!$(origin).hidden) {
        focusOrder = 'latest';
        showScreen('exchange');
      }
      if (canRetry(e)) throw new Error(orderText('Проверь историю обмена перед повтором.', 'Check your history before retrying.'));
    }
    throw e;
  } finally {
    converting=false;
    starsQuote();
    updateOrderControls();
  }
}
onBtn($('starsRequest'), () => {
  const q = starsQuote();
  if (q) return convert('stars',q,catalog().items.stars.price*q);
});
document.querySelectorAll('#giftsScreen .gift-level').forEach((b,i) =>
  onBtn(b,()=>convert('gift'+(i+1),1,catalog()?.items['gift'+(i+1)]?.price)));
function drawPacks() {
  const x = catalog()?.items[selectedCurrency];
  pointsPack=0;
  if (!Object.hasOwn(currencies,selectedCurrency)) return;
  put('gamesRequestTitle',currencies[selectedCurrency].title);
  put('gameOrderSummary',x?.enabled ? orderText('Выбери пакет','Select a package') : exchangeOff());
  put('xpGamesHeading',x?.enabled ? '1 '+rateTitle(selectedCurrency)+' = '+cw(x.price,0)+' CW' : exchangeOff());
  $('gamePackages').replaceChildren(...(x?.enabled ? x.packs : []).map((q)=>{
    const [from,to]=orderSides(selectedCurrency,q,q*x.price,false);
    const b=taskButton(to,()=>{
      for (const row of $('gamePackages').children) {
        row.classList.toggle('selected',row===b);
        row.setAttribute('aria-pressed',String(row===b));
      }
      pointsPack=q;
      put('gameOrderSummary',from+'  →  '+to);
      updateOrderControls();
    });
    b.dataset.units=String(q);
    b.setAttribute('aria-pressed','false');
    b.append(ui('span','sc-pack-cost',from.replace(' CW',' CROWNS')));
    return b;
  }));
  updateOrderControls();
}
for (const option of document.querySelectorAll('#gamesScreen [data-asset]')) {
  onBtn(option,()=>{
    if (!catalog()?.items[option.dataset.asset]?.enabled || converting || !Object.hasOwn(currencies,option.dataset.asset)) return;
    selectedCurrency=option.dataset.asset;
    drawPacks();
    showScreen('gamesRequest');
  });
}
onBtn($('gamesRequestBack'),()=>showScreen('games'));
onBtn($('gameRequestSubmit'),()=>{
  const x=catalog()?.items[selectedCurrency];
  if (x?.enabled && x.packs.includes(pointsPack) && Object.hasOwn(currencies,selectedCurrency)) {
    return convert(selectedCurrency,pointsPack,pointsPack*x.price);
  }
});
// CW6 · exchange editor. No catalog or admin history in browser storage.
const priceEditor = (() => {
  const t = orderText, root = $('adminExchangeScreen'), form = $('xpEditor');
  const tabs = $('xpTabs'), panels = $('xpPanels'), save = $('xpSave'), reload = $('xpRefresh');
  let base=null, epoch=0, section='stars', dirty=false, conflict=false, saving=false, cursor=0;
  const groups = {stars:['stars'],gifts:presentKeys,games:gameKeys,history:[]};
  const cards = new Map();
  const amount = n=>cw(n,0)+' CW';
  const stateLabel = on=>on ? t('Вкл','On') : t('Выкл','Off');
  const caption = key=>({
    stars:'Stars',gifts:t('Подарки','Gifts'),games:t('Валюты','Games'),history:t('История','History'),
  })[key];
  function language() {
    const title=t('ОБМЕН','EXCHANGE');
    put('xpHeading',title);
    put('xpMenu',title);
    put('xpMenuHint',t('Stars, подарки и игровые валюты','Stars, gifts and game currencies'));
    put('xpSubtitle',t('Курсы и доступность в профиле','Rates and availability in the profile'));
    put('xpRefresh',t('Обновить','Refresh'));
    put('xpSave',t('СОХРАНИТЬ ИЗМЕНЕНИЯ','SAVE CHANGES'));
    tabs.setAttribute('aria-label',title);
    put('xpLimits',t('Лимиты Stars','Stars limits'));
    put('xpUnitLabel',t('Курс за единицу','Rate per unit'));
    put('xpStarCeiling',t('Максимальный обмен','Maximum amount'));
    put('xpGamesHeading',t('Выбери пакет','Select a package'));
  }
  function message(text='',warning=false) {
    put('xpMessage',text);
    $('xpMessage').classList.toggle('xp-warning',warning);
  }
  function reset() {
    epoch++;
    base=null; dirty=conflict=saving=false;
    section='stars'; cursor=0;
    form.hidden=true; form.disabled=reload.disabled=false;
    save.disabled=true;
    cards.clear(); panels.replaceChildren(); tabs.replaceChildren();
    message(); put('xpRevision','—'); put('xpHint','');
  }
  function button(label,css,fn) {
    const el=taskButton(label,fn);
    el.className=css;
    return el;
  }
  function select(key) {
    section=key;
    for (const b of tabs.children) b.setAttribute('aria-pressed',String(b.dataset.group===key));
    for (const panel of panels.children) panel.hidden=panel.dataset.group!==key;
    $('xpActions').hidden=key==='history';
  }
  function field(row,key,label,value) {
    const box=ui('label','xp-field');
    const el=ui('input');
    box.append(ui('span','',label),el);
    el.type='text'; el.inputMode='numeric'; el.pattern='[0-9]*'; el.autocomplete='off';
    el.enterKeyHint='done'; el.value=String(value); el.dataset.field=key;
    el.setAttribute('aria-label',rateTitle(row.dataset.id)+' · '+label);
    return box;
  }
  function pack(row,value) {
    const line=ui('div','xp-pack');
    const box=field(row,'packs',t('Единиц','Units'),value);
    const remove=button('−','xp-minus',()=>{
      line.remove();
      edited();
    });
    remove.setAttribute('aria-label',t('Удалить пакет ','Remove package ')+rateTitle(row.dataset.id));
    line.append(box,ui('output'),remove);
    row.querySelector('.xp-packs').append(line);
    return box.querySelector('input');
  }
  function card(id) {
    const item=base.items[id], gift=presentKeys.includes(id), star=id==='stars';
    const row=ui('article','settings-card xp-card'), head=ui('div','xp-head');
    row.dataset.id=id;
    if (gift || star) {
      const icon=ui('span','xp-icon',star ? '★' : marks[presentKeys.indexOf(id)]);
      icon.setAttribute('aria-hidden','true');
      head.append(icon);
    }
    const label=ui('div','xp-title');
    if (item.packs) label.append(ui('span','',currencies[id].title));
    label.append(ui('b','',rateTitle(id)));
    const toggle=button('','xp-switch',()=>{
      setState(toggle.getAttribute('aria-checked')!=='true');
      edited();
    });
    toggle.setAttribute('role','switch'); toggle.setAttribute('aria-label',rateTitle(id));
    function setState(on) {
      toggle.setAttribute('aria-checked',String(on));
      toggle.textContent=stateLabel(on);
    }
    setState(item.enabled);
    head.append(label,toggle);
    row.append(head,field(row,'price',gift ? t('Стоимость, CW','Cost, CW') :
      t('Цена за 1 ','Price per ')+(star ? 'Star' : rateTitle(id))+', CW',item.price));
    if (star) {
      const limits=ui('div','xp-limits');
      limits.append(field(row,'min',t('Мин. Stars','Min. Stars'),item.min),field(row,'max',t('Макс. Stars','Max. Stars'),item.max));
      row.append(limits,ui('div','xp-total'));
    }
    if (item.packs) {
      const add=button(t('+ Добавить пакет','+ Add package'),'sc-ctl xp-add',()=>{
        if (row.querySelectorAll('.xp-pack').length>=25) return;
        const el=pack(row,'');
        edited();
        el.focus();
      });
      row.append(ui('div','xp-pack-heading',t('Пакеты · по возрастанию','Packages · ascending order')),ui('div','xp-packs'),add);
      for (const n of item.packs) pack(row,n);
    }
    cards.set(id,row);
    return row;
  }
  function diff(id,a,b) {
    const result=[];
    if (a.price!==b.price) result.push(amount(a.price)+' → '+amount(b.price));
    if (a.enabled!==b.enabled) result.push(stateLabel(a.enabled)+' → '+stateLabel(b.enabled));
    if (a.min!==b.min || a.max!==b.max) result.push(cw(a.min,0)+'–'+cw(a.max,0)+' → '+cw(b.min,0)+'–'+cw(b.max,0)+' Stars');
    if (a.packs && a.packs.join()!==b.packs.join()) result.push(t('Пакеты ','Packages ')+a.packs.join(', ')+' → '+b.packs.join(', '));
    return result.length ? rateTitle(id)+' · '+result.join(' · ') : '';
  }
  function readForm() {
    const items={}, changes=[];
    let issue=null;
    for (const [id,row] of cards) {
      const obj=items[id]={enabled:row.querySelector('.xp-switch').getAttribute('aria-checked')==='true'};
      function check(el,bad,reason) {
        el.setAttribute('aria-invalid',String(!!bad));
        if (bad && !issue) issue={el,text:rateTitle(id)+' · '+reason};
      }
      const fields=row.querySelectorAll('input');
      for (const el of fields) {
        const key=el.dataset.field, max=rateLimit(id,key);
        const n=/^[1-9][0-9]{0,9}$/.test(el.value) && rateNumber(Number(el.value),max) ? Number(el.value) : 0;
        if (key==='packs') {
          const packs=obj.packs ||= [];
          const invalid=packs.length && n<=packs[packs.length-1];
          check(el,!n || invalid,n ? t('Пакеты по возрастанию, без повторов','Packages must be in ascending order, no repeats') :
            t('Введи от 1 до 999 999 единиц','Enter 1 to 999,999 units'));
          packs.push(n);
          el.closest('.xp-pack').querySelector('output').textContent=n && obj.price ? amount(n*obj.price) : '—';
        } else {
          check(el,!n,t('Нужно целое число от 1 до ','Enter a whole number from 1 to ')+cw(max,0));
          obj[key]=n;
        }
      }
      if (id==='stars') {
        if (obj.min>obj.max) check(fields[2],true,t('Максимум ниже минимума','Maximum is below minimum'));
        row.querySelector('.xp-total').textContent=obj.price && obj.min && obj.min<=obj.max ?
          t('Итого от ','Total from ')+amount(obj.price*obj.min)+t(' до ',' to ')+amount(obj.price*obj.max) : '—';
      }
      if (obj.packs) {
        row.querySelector('.xp-add').disabled=obj.packs.length>=25;
        for (const b of row.querySelectorAll('.xp-minus')) b.disabled=obj.packs.length<=1;
      }
      const line=diff(id,base.items[id],obj);
      if (line) changes.push(line);
    }
    dirty=!!issue || changes.length>0;
    save.disabled=!dirty || conflict || saving;
    put('xpHint',conflict ? t('Загрузи свежую версию цен','Reload the latest prices') :
      issue?.text || (dirty ? t('Изменено позиций · ','Items changed · ')+changes.length :
      t('Изменения затронут только новые заявки','Changes apply only to new requests')));
    $('xpHint').classList.toggle('xp-warning',!!issue || conflict);
    return {items,changes,issue};
  }
  function edited() {
    if (!base || saving) return;
    if (!conflict) message();
    readForm();
  }
  form.addEventListener('input',edited);
  form.addEventListener('keydown',e=>{
    if (e.key==='Enter' && e.target.matches('input')) { e.preventDefault(); e.target.blur(); }
  });
  form.addEventListener('focusin',e=>{
    if (!e.target.matches('input')) return;
    setTimeout(()=>{
      if (document.activeElement===e.target && !root.hidden) {
        const r=e.target.getBoundingClientRect(), v=window.visualViewport;
        if (r.bottom>(v ? v.height+v.offsetTop : innerHeight)-90 || r.top<(v?.offsetTop||0)+24)
          e.target.scrollIntoView({block:'center'});
      }
    },320);
  });
  function appendHistory(payload,panel) {
    if (!payload.history.length && !cursor)
      panel.append(ui('p','xp-empty',t('Цены ещё не менялись','No price changes yet')));
    for (const e of payload.history) {
      const row=ui('article','settings-card xp-history');
      const actor=(e.username ? '@'+e.username.replace(/^@/,'')+' · ' : '')+'ID '+e.actor;
      row.append(ui('b','','№ '+e.revision+' · '+orderDate(e.at)),ui('div','xp-actor',actor));
      for (const [id,change] of Object.entries(e.changes))
        row.append(ui('p','',diff(id,change.old,change.new)));
      panel.append(row);
      cursor=e.revision;
    }
    if (payload.more && cursor>1) {
      const more=button(t('Показать ещё','Load more'),'sc-ctl xp-more',async()=>{
        const job=epoch;
        const data=await gameRequest('admin_exchange_prices',{before:cursor});
        if (!valid(job) || !more.isConnected) return;
        if (data.catalog?.revision>base.revision) {
          mergePrices(data.catalog);
          markConflict();
        }
        more.remove();
        appendHistory(data,panel);
      });
      panel.append(more);
    }
  }
  function render(payload) {
    if (!livePrices(payload.catalog) || !Array.isArray(payload.history))
      throw new Error(t('Не удалось проверить каталог CW6','Could not verify the CW6 catalog'));
    base=payload.catalog;
    mergePrices(base);
    put('xpRevision',t('Версия ','Version ')+base.revision);
    conflict=false;
    cards.clear(); tabs.replaceChildren(); panels.replaceChildren();
    cursor=0;
    for (const [key,ids] of Object.entries(groups)) {
      const b=button(caption(key),'xp-tab',()=>select(key));
      const panel=ui('div','xp-panel');
      panel.id='xp-'+key;
      b.dataset.group=panel.dataset.group=key;
      b.setAttribute('aria-controls',panel.id);
      tabs.append(b); panels.append(panel);
      for (const id of ids) panel.append(card(id));
      if (key==='history') appendHistory(payload,panel);
    }
    select(section);
    form.hidden=false;
    readForm();
    if (catalog()?.revision>base.revision) markConflict();
  }
  function valid(job) { return isAdmin && job===epoch && !root.hidden; }
  function markConflict() {
    conflict=true; readForm();
    const text=t('Цены уже изменились. Правки на экране сохранены как черновик до нажатия «Обновить».',
      'Prices changed. Your edits remain on this screen until you refresh.');
    message(text,true); report(text);
  }
  const discard = ()=>!dirty || confirm(t('Сбросить несохранённые правки?','Discard unsaved edits?'));
  async function load(refresh=false) {
    if (!isAdmin || root.hidden || saving) return;
    if (refresh && !discard()) return;
    if (!refresh) reset();
    const job=++epoch;
    form.disabled=reload.disabled=true;
    message(t('Загрузка цен…','Loading prices…'));
    try {
      const result=await gameRequest('admin_exchange_prices');
      if (!valid(job)) return;
      message(); render(result);
    } catch (e) {
      if (valid(job)) message(t('Цены не загружены. Нажми «Обновить».','Could not load prices. Tap Refresh.'),true);
      throw e;
    } finally {
      if (job===epoch) form.disabled=reload.disabled=false;
    }
  }
  onBtn(reload,()=>load(true));
  onBtn(save,async()=>{
    if (!base || !isAdmin || saving || conflict || root.hidden) return;
    const {items,changes,issue}=readForm();
    if (issue) {
      select(issue.el.closest('.xp-panel').dataset.group);
      issue.el.focus(); issue.el.scrollIntoView({block:'center'});
      report(issue.text); haptic('warning'); return;
    }
    if (!changes.length || !confirm(t('Изменить условия новых заявок?','Change rates for new requests?')+'\n\n'+changes.join('\n'))) return;
    const job=epoch, revision=base.revision;
    saving=form.disabled=reload.disabled=true;
    message(t('Сохранение…','Saving…'));
    try {
      const data=await command('admin_save_exchange_prices',{revision,items});
      if (!valid(job)) return;
      if (data.savedRevision!==revision+1 || !livePrices(data.catalog) || data.catalog.revision<data.savedRevision)
        throw new Error(t('Обнови каталог и проверь историю','Refresh the catalog and check history'));
      render(data);
      if (!conflict) {
        const text=t('Сохранена версия ','Saved version ')+data.savedRevision+
          (data.catalog.revision>data.savedRevision ? t('. Уже есть более новая.','. A newer version is already active.') : '');
        message(text); report(text);
      }
    } catch (e) {
      if (!valid(job)) return;
      if (e.code==='PRICE_CONFLICT') return markConflict();
      const text=canRetry(e) ? t('Нет подтверждения. Обнови цены и проверь историю.','Save unconfirmed. Refresh and check history.') :
        e.code==='INVALID_PRICE' ? t('Проверь цены, лимиты и пакеты','Check prices, limits and packages') : e.message;
      message(text,true); report(text);
    } finally {
      if (job===epoch) {
        saving=form.disabled=reload.disabled=false;
        if (base) readForm();
      }
    }
  });
  function canLeave() {
    if (root.hidden || !isAdmin) return true;
    if (saving) { report(t('Сохранение…','Saving…')); return false; }
    if (!discard()) return false;
    epoch++; dirty=false;
    return true;
  }
  return {load,reset,language,canLeave};
})();

function addDecision(row,entry,from,to) {
  const actions=ui('div','sc-act');
  const box=ui('div','sc-confirm');
  box.hidden=true;
  const close=()=>{box.replaceChildren();box.hidden=true;actions.hidden=false;};
  function select(accept) {
    if (reviewing || !isAdmin || !row.isConnected) return;
    actions.hidden=true;
    const message = accept
      ? 'Списать '+from+' и зачислить '+to+' игроку '+entry.sender+'?'
      : 'Отклонить заявку № '+entry.num+' без списания со счёта игрока '+entry.sender+'?';
    const label=ui('label','','Комментарий для игрока · по желанию');
    const note=ui('input');
    note.type='text';
    note.maxLength=180;
    note.placeholder='До 180 символов';
    label.append(note);
    const buttons=ui('div','sc-act');
    const cancel=taskButton('Отмена',close);
    const save=taskButton(accept?'Подтвердить':'Подтвердить отказ',async()=>{
      if (reviewing || !isAdmin || !row.isConnected || $('adminWithdrawalsScreen').hidden) return;
      reviewing=true;
      ++orderVersion[1];
      orderBusy[1]=false;
      for (const el of [note,cancel,save,$('scArchive'),$('scInProgress'),$('scWithdrawRefresh')]) el.disabled=true;
      let reload=false;
      try {
        const res=await changePlayer('admin_reply',{id:entry.id,version:String(entry.num),
          status:accept?'exchange_approve':'exchange_decline',response:note.value.trim()});
        reload=true;
        if (isAdmin) report('№ '+entry.num+' · '+orderStatus(res.order_state),true);
      } catch(e) {
        reload=e.code==='ORDER_CLOSED' || canRetry(e);
        report(canRetry(e)?'Проверь статус заявки в списке перед повтором.':e);
      } finally {
        reviewing=false;
        for (const el of [note,cancel,save,$('scArchive'),$('scInProgress'),$('scWithdrawRefresh')]) el.disabled=false;
      }
      if (reload && isAdmin) {
        close();
        row.querySelectorAll('button').forEach(b=>b.disabled=true);
        if (!$('adminWithdrawalsScreen').hidden) await showOrders(true,orderOffset[1]);
        else if (!$('adminPanelScreen').hidden) await renderLog();
      }
    });
    save.classList.add(accept?'primary':'danger');
    save.dataset.decision=accept?'approve':'decline';
    buttons.append(cancel,save);
    box.replaceChildren(ui('p','',message),label,buttons);
    box.hidden=false;
    box.scrollIntoView({block:'nearest'});
  }
  const yes=taskButton('Одобрить',()=>select(true)),no=taskButton('Отклонить',()=>select(false));
  yes.classList.add('primary');
  no.classList.add('danger');
  if (entry.inverse) {
    actions.style.gridTemplateColumns='1fr';
    actions.append(no);
  } else actions.append(yes,no);
  row.append(actions,box);
}
function orderRow(entry,admin) {
  const row=ui('article','sc-row sc-order');
  row.dataset.state=entry.state;
  row.dataset.num=String(entry.num);
  const head=ui('div','sc-order-head');
  head.append(ui('span','','№ '+entry.num),ui('span','sc-state',orderStatus(entry.state)));
  const [from,to]=orderSides(entry.asset,entry.qty,entry.spent,entry.inverse);
  const time=ui('time','',orderDate(entry.created_at));
  time.dateTime=entry.created_at;
  row.append(head,ui('b','sc-route',from+' → '+to));
  if (admin) {
    row.append(ui('div','sc-sender',(entry.username?'@'+entry.username+' · ':'')+'ID '+entry.sender));
  }
  row.append(time);
  if (entry.state==='pending') {
    const note = entry.inverse
      ? orderText('Обратный обмен отключён. Заявку можно только отклонить без списания.', 'Reverse exchange is disabled. This request can only be declined without a charge.')
      : orderText('Списание только при одобрении', 'Debited only upon approval');
    row.append(ui('div','sc-other',note));
    if (admin) addDecision(row,entry,from,to);
  } else if (entry.id) {
    row.append(ui('div','sc-other',(entry.state==='declined'
      ? orderText('Без списания','No charge')
      : orderText('Зачислено · ','Credited · ')+to)+' · '+orderDate(entry.reviewed)));
    if (admin && entry.reviewer) row.append(ui('div','sc-other','Администратор · '+entry.reviewer));
    if (entry.note) row.append(ui('p','sc-reply',entry.note));
  }
  return row;
}
function scrollToOrders() {
  focusOrder='';
  requestAnimationFrame(()=>{
    if ($('exchangeScreen').hidden) return;
    $('scExchangeHistory').scrollIntoView({block:'start',behavior:
      matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  });
}
function viewQueue(archive) {
  if (reviewing || !isAdmin) return;
  archiveOpen=archive;
  $('scInProgress').setAttribute('aria-pressed',String(!archive));
  $('scArchive').setAttribute('aria-pressed',String(archive));
  $('adminOrders').replaceChildren(ui('p','sc-help','Загрузка…'));
  return showOrders(true);
}
async function showOrders(admin, offset=0, automatic=false) {
  const k=Number(admin), list=$(admin?'adminOrders':'clubOrders');
  if (admin && (!isAdmin || reviewing)) return;
  if (automatic && (orderBusy[k] || list.querySelector('.sc-confirm:not([hidden])'))) return;
  const revision=++orderVersion[k];
  orderBusy[k]=true;
  const waiting=admin && !archiveOpen;
  try {
    const data=await gameRequest(admin?'admin_exchanges':'exchange_history',{offset});
    if (revision!==orderVersion[k] || (admin && !isAdmin)) return;
    if (data.orders_version!==391) throw new Error('Нужно обновить базу до 3.9.1');
    const entries=waiting?data.pending:data.entries;
    const more=waiting?data.pending_more:data.has_more;
    if (!entries.length && offset>0) return await showOrders(admin,Math.max(0,offset-20));
    if (admin) {
      put('scWithdrawBadge',String(data.pending_count));
      put('scWithdrawTotal','В процессе · '+data.pending_count);
    } else {
      playerWaiting=data.pending_count>0;
      $('scMyPending').hidden=!playerWaiting;
      put('scMyPending',orderText('В процессе · ','In progress · ')+data.pending_count);
    }
    const hash=JSON.stringify([entries,offset,more,currentLanguage,waiting]);
    if (automatic && (hash===(admin?lastAdminOrders:lastPlayerOrders) ||
        list.querySelector('.sc-confirm:not([hidden])'))) return;
    if (admin) lastAdminOrders=hash;
    else lastPlayerOrders=hash;
    orderOffset[k]=offset;
    const fragment=document.createDocumentFragment();
    for (const entry of entries) fragment.append(orderRow(entry,admin));
    if (!entries.length) fragment.append(ui('p','sc-help',waiting?'Новых заявок нет':
      orderText('История пока пуста','Your history is empty')));
    if (offset || more) {
      const nav=ui('div','sc-pages');
      const move=async(n)=>{
        await showOrders(admin,n);
        $(admin?'scWithdrawToolbar':'scExchangeHistory').scrollIntoView({block:'start'});
      };
      if (offset) nav.append(taskButton(orderText('Назад','Back'),()=>move(offset-20)));
      nav.append(ui('span','',''+(offset+1)+'–'+(offset+entries.length)));
      if (more) nav.append(taskButton(orderText('Далее','Next'),()=>move(offset+20)));
      fragment.append(nav);
    }
    list.replaceChildren(fragment);
    if (!admin && focusOrder && !$('exchangeScreen').hidden) scrollToOrders();
    if (!admin && automatic) {
      try { await refreshClub(); }
      catch (e) { playerWaiting=true; lastPlayerOrders=''; throw e; }
    }
  } catch(e) {
    if (revision!==orderVersion[k] || (admin && !isAdmin)) return;
    if (!automatic) {
      if (admin) {
        put('scWithdrawTotal','Нет свежих данных');
        lastAdminOrders='';
      } else {
        playerWaiting=true;
        lastPlayerOrders='';
      }
      const warning=ui('p','sc-help sc-history-error',orderText('Не удалось обновить историю. Нажми «Обновить».','History is out of date. Tap Refresh.'));
      if (!admin && list.querySelector('.sc-order')) {
        list.querySelector('.sc-history-error')?.remove();
        list.append(warning);
      } else list.replaceChildren(warning);
      // The inline warning already explains recoverable network errors.
      if (e.code || !canRetry(e)) throw e;
    }
  } finally {
    if (revision===orderVersion[k]) orderBusy[k]=false;
  }
}
onBtn($('scReloadOrders'),async()=>{
  await refreshClub();
  await showOrders(false);
});
onBtn($('scWithdrawLink'),()=>showScreen('adminWithdrawals'));
onBtn($('scWithdrawRefresh'),()=>showOrders(true));
onBtn($('scInProgress'),()=>viewQueue(false));
onBtn($('scArchive'),()=>viewQueue(true));
function pollOrders() {
  if (!ready || document.hidden) return;
  if (isAdmin && !$('adminWithdrawalsScreen').hidden && !reviewing) {
    showOrders(true,orderOffset[1],true).catch(()=>{});
  } else if (playerWaiting && !$('exchangeScreen').hidden) {
    showOrders(false,orderOffset[0],true).catch(()=>{});
  }
}
setInterval(pollOrders,12000);
document.addEventListener('visibilitychange',pollOrders);
onBtn($('allChallenges'), () => showScreen('tasks'));
onBtn($('secretTasks'), () => showScreen('tasks'));
onBtn($('clubNews'), () => communityJoinButton.click());
const accessStates = {
  new: 'Заявка отправлена',
  review: 'На рассмотрении',
  resolved: 'Доступ одобрен',
  declined: 'Заявка отклонена',
};
const invitePattern = /^https:\/\/t\.me\/(?:\+|joinchat\/)[A-Za-z0-9_-]{1,128}$/;
function openInvitation(event) {
  const href = event.currentTarget.getAttribute('href');
  if (!invitePattern.test(href || '')) {
    event.preventDefault();
    return;
  }
  if (tg?.openTelegramLink) {
    try {
      tg.openTelegramLink(href);
      event.preventDefault();
    } catch {}
  }
}
function accessControls(card, item, asAdmin, offset) {
  if (!asAdmin) {
    if (item.status === 'resolved' && invitePattern.test(item.inviteUrl)) {
      const open = ui('a', 'sc-ctl sc-access-url', 'Открыть приглашение ›');
      open.href = item.inviteUrl;
      open.target = '_blank';
      open.rel = 'noopener noreferrer';
      open.addEventListener('click', openInvitation);
      card.append(open);
    }
    return;
  }
  if (item.status === 'declined') return;
  const approved = item.status === 'resolved';
  const form = ui(approved ? 'details' : 'div', 'sc-access-admin');
  if (approved) form.append(ui('summary', '', 'Заменить приглашение'));
  const memo = ui('textarea');
  memo.maxLength = 700;
  memo.placeholder = 'Комментарий для игрока';
  memo.setAttribute('aria-label', memo.placeholder);
  memo.value = item.response || '';
  const url = ui('input', 'sc-invite-field');
  url.type = 'url';
  url.inputMode = 'url';
  url.autocomplete = 'off';
  url.spellcheck = false;
  url.maxLength = 160;
  url.placeholder = 'https://t.me/+…';
  const label = ui('label', '', 'Приглашение в закрытый канал');
  label.append(url);
  const hint = ui('p', 'sc-help', 'Для одобрения вставь индивидуальную ссылку из Telegram.');
  form.append(memo, label, hint);
  const decide = async (status) => {
    if (form.dataset.sending) return;
    const args = { id: item.id, status, response: memo.value.trim(), version: item.updated_at };
    if (status === 'resolved') {
      args.inviteUrl = url.value.trim();
      if (!invitePattern.test(args.inviteUrl)) {
        url.focus();
        throw new Error('Вставь ссылку-приглашение вида https://t.me/+…');
      }
    }
    form.dataset.sending = '1';
    try {
      await command('admin_reply', args);
      url.value = '';
      await tickets(true, offset);
      report(approved ? 'Приглашение обновлено' : accessStates[status]);
    } finally {
      delete form.dataset.sending;
    }
  };
  if (item.status === 'new') form.append(taskButton('На рассмотрение', () => decide('review')));
  form.append(taskButton(approved ? 'Сохранить ссылку' : 'Одобрить', () => decide('resolved')));
  if (!approved) form.append(taskButton('Отклонить', () => decide('declined')));
  card.append(form);
}
let accessVersion = 0;
function paintAccess(ticket) {
  const state = ticket?.status;
  const open = $('scAccessJoin');
  const apply = !ticket || state === 'declined';
  open.hidden = true;
  open.removeAttribute('href');
  const messages = {
    new: 'Заявка поступила администрации. Ответ появится здесь и в разделе «Обращения».',
    review: 'Администрация проверяет заявку. Отправлять её повторно не нужно.',
    resolved: 'Приглашение в Telegram готово. Если срок ссылки истёк, напиши в поддержку.',
    declined: 'Можно дополнить описание своего вклада и отправить новую заявку.',
  };
  put('scAccessStatus', accessStates[state] || 'Заявка в закрытый канал');
  put(
    'scAccessInfo',
    messages[state] || 'После одобрения здесь появится приглашение в канал разработчиков.',
  );
  put('scAccessReply', ticket?.response || '');
  $('scAccessReply').hidden = !ticket?.response;
  $('scAccessForm').hidden = !apply;
  put('accessApply', state === 'declined' ? 'Подать заново' : 'Подать заявку');
  if (state === 'resolved' && invitePattern.test(ticket.inviteUrl)) {
    open.href = ticket.inviteUrl;
    open.hidden = false;
  }
}
async function loadAccess() {
  const version = ++accessVersion;
  $('scAccessRefresh').disabled = true;
  $('accessApply').disabled = true;
  $('scAccessJoin').hidden = true;
  $('scAccessJoin').removeAttribute('href');
  try {
    const r = await gameRequest('my_requests', { topic: 'private_access' });
    if (version !== accessVersion) return;
    paintAccess(r.tickets.find((t) => t.topic === 'private_access'));
  } catch (error) {
    if (version !== accessVersion) return;
    put('scAccessStatus', 'Не удалось проверить статус');
    put('scAccessInfo', 'Обнови статус, когда соединение восстановится.');
    $('scAccessReply').hidden = true;
    $('scAccessForm').hidden = true;
    throw error;
  } finally {
    if (version === accessVersion) {
      $('scAccessRefresh').disabled = false;
      $('accessApply').disabled = false;
    }
  }
}
$('scAccessJoin').addEventListener('click', openInvitation);
onBtn($('scAccessRefresh'), loadAccess);
onBtn($('accessApply'), async () => {
  const text = $('scContribution'), body = text.value.trim();
  if (!body) {
    text.focus();
    throw new Error('Коротко расскажи о своём вкладе');
  }
  text.readOnly = true;
  $('scAccessRefresh').disabled = true;
  try {
    try {
      await command('new_request', { topic: 'private_access', body });
    } catch (e) {
      if (e.code !== 'ACCESS_EXISTS' && !canRetry(e)) throw e;
      await loadAccess();
      if (!$('scAccessForm').hidden) throw e;
      text.value = '';
      return;
    }
    text.value = '';
    await loadAccess();
    $('scAccessCard').scrollIntoView({ block: 'center' });
  } finally {
    text.readOnly = false;
    $('scAccessRefresh').disabled = false;
  }
});
['exclusiveStatusOpen', 'privateAccessOpen', 'secretRewardsOpen', 'memberCard'].forEach((id) => {
  $(id).tabIndex = 0;
  $(id).setAttribute('role', 'button');
});
document.addEventListener('keydown', (e) => {
  if (e.target.matches('[role="button"]') && ['Enter', ' '].includes(e.key)) {
    e.preventDefault();
    e.target.click();
  }
});
function updatePreferences() {
  if (!ready) return;
  const version = ++prefVersion;
  const data = { language: currentLanguage, sound: soundEnabled, notifications: notificationsEnabled };
  ordered(async () => {
    if (version !== prefVersion) return;
    await command('save_prefs', data);
  }).catch(() => report('Пока удалось сохранить настройки только на устройстве'));
}
let soundContext;
function feedbackSound() {
  if (!soundEnabled) return;
  try {
    soundContext ??= new (window.AudioContext || window.webkitAudioContext)();
    const ctx = soundContext;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const note = ctx.createOscillator(), gain = ctx.createGain(), now = ctx.currentTime;
    note.frequency.setValueAtTime(930, now);
    note.frequency.exponentialRampToValueAtTime(620, now + .07);
    gain.gain.setValueAtTime(.026, now);
    gain.gain.exponentialRampToValueAtTime(.0001, now + .075);
    note.connect(gain);
    gain.connect(ctx.destination);
    note.start();
    note.stop(now + .08);
    note.onended = () => {
      note.disconnect();
      gain.disconnect();
    };
  } catch {}
}
const firstEntry = !prefs.getItem('shlyapa_welcome_seen') && !prefs.getItem('shlyapa_welcome_shown') &&
  !new URLSearchParams(location.search).has('screen');
if (firstEntry) {
  $('scWelcome').hidden = false;
  document.querySelector('main').inert = true;
  $('scWelcomeStart').focus({ preventScroll: true });
}
onBtn($('scWelcomeStart'), () => {
  prefs.setItem('shlyapa_welcome_seen', '1');
  $('scWelcome').hidden = true;
  syncVisibleAds();
  document.querySelector('main').inert = false;
});
onBtn(valorNav, () => showScreen('valor'));
setInterval(() => {
  if (!document.hidden && ready) {
    if (!$('homeScreen').hidden) {
      renderHUD();
      // The tap and voucher views share the same server clock.
    }
    if (!$('profileScreen').hidden) put('profileEnergy', getEnergy() + ' / ' + state.maxEnergy);
    if (
      club && (['home', 'wheel', 'tasks'].some((screen) => !$(screen + 'Screen').hidden) ||
        (club.voucher?.next && Date.parse(club.voucher.next) <= clubNow()))
    ) paintClub();
    if (!$('storeScreen').hidden) collectionClock();
    taskClock();
  }
}, 1000);
// CROWN AUCTION CW v2. The server owns balances, lot state, permissions and deadlines.
const crownAuction = (() => {
  const t = (ru, en) => currentLanguage === "ru" ? ru : en;
  const labels = {
    active: ["Активные", "Live"],
    mine: ["Мои приобретения", "My items"],
    closed: ["Завершённые", "Ended"],
    drafts: ["Черновики", "Drafts"],
    running: ["Торги", "Open"],
    archive: ["Итоги", "Results"],
    sent: ["Рассылки", "Messages"],
    bulletins: ["Рассылка", "Announcements"],
    NOTE_CHANGED: ["Объявление уже изменено или опубликовано. Открой его заново.", "Announcement changed or went live. Reopen it."],
    NOTE_TIME: ["Выбери будущее время публикации.", "Choose a future publication time."],
    history: ["История предложений", "Offer history"],
    notes: ["Уведомления", "Notifications"],
    edit: ["Карточка лота", "Lot details"],
    send: ["Сообщение", "Message"],
    draft: ["Черновик", "Draft"],
    scheduled: ["Запланирован", "Scheduled"],
    settling: ["Подводим итоги", "Settling"],
    cancelled: ["Отменён", "Cancelled"],
    hat: ["Шляпа", "Hat"],
    crown: ["Корона", "Crown"],
    card: ["Карточка", "Card"],
    badge: ["Значок", "Badge"],
    other: ["Другое", "Other"],
    common: ["Обычный", "Common"],
    rare: ["Редкий", "Rare"],
    epic: ["Эпический", "Epic"],
    legendary: ["Легендарный", "Legendary"],
    unique: ["Уникальный", "Unique"],
    broadcast: ["Объявление", "Announcement"],
    personal: ["Личное сообщение", "Personal message"],
    won: ["Вы победили", "You won"],
    delivered: ["Предмет в коллекции", "Item delivered"],
    ended: ["Торги завершены", "Auction ended"],
    outbid: ["Ваше предложение перебили", "Outbid"],
    cancelNote: ["Аукцион отменён", "Auction cancelled"],
    MINIMUM: [
      "Цена изменилась. Проверь новый минимум.",
      "The price changed. Check the new minimum.",
    ],
    CLOSED: ["Торги недоступны или уже завершены.", "Bidding is not open."],
    FUNDS: [
      "Недостаточно CROWNS на основном балансе.",
      "Not enough CROWNS in your balance.",
    ],
    TIME: ["Проверь время начала и окончания.", "Check both dates."],
    NO_PLAYER: ["Игрок не найден.", "Player not found."],
    STALE: ["Лот уже изменён. Открой его заново.", "Lot changed. Reopen it."],
    PHOTO: [
      "Не удалось загрузить фото. Выбери JPEG или PNG.",
      "Image failed. Try a JPEG or PNG.",
    ],
    CW_INPUT: [
      "Введи сумму в CROWNS, до двух знаков после запятой.",
      "Enter a CROWNS amount with up to two decimals.",
    ],
    CW_SYNC: [
      "Дождись подтверждения нажатий и повтори.",
      "Wait for taps to sync and try again.",
    ],
    FORBIDDEN: ["Нет прав администратора.", "Administrator access required."],
    PAUSED: ["Аукцион приостановлен.", "Auction paused."],
    INVALID: ["Проверь заполнение полей.", "Check all fields."],
    UNAUTHORIZED: ["Заново открой игру.", "Reopen the app."],
    SUSPENDED: ["Доступ ограничен.", "Access suspended."],
    MISSING: ["Лот недоступен.", "Lot unavailable."],
  };
  const tr = (k) => labels[k] ? t(...labels[k]) : k;
  const userTabs = ["active", "mine", "closed", "notes"],
    adminViews = ["drafts", "running", "archive", "sent"];
  const list = $("caList"),
    screen = $("auctionScreen"),
    tools = $("caTools"),
    tabs = $("caTabs"),
    pager = $("caPager");
  const staff = () => !userTabs.includes(view);
  const localDate = (s) =>
    new Date(s).toLocaleString(t("ru-RU", "en-GB"), {
      dateStyle: "short",
      timeStyle: "short",
    });
  const el = ui,
    add = (box, ...kids) => {
      box.append(...kids);
      return box;
    };
  const btn = (title, fn, cls = "") => {
    const b = el("button", cls, title);
    b.type = "button";
    onBtn(b, fn);
    return b;
  };
  // Keep the offer as text all the way to PostgreSQL numeric(18,2).
  function decimalText(value) {
    const raw = String(value).trim().replace(",", ".");
    if (!/^[0-9]{1,16}([.][0-9]{1,2})?$/.test(raw)) return null;
    const [digits, part = ""] = raw.split(".");
    const result = digits.replace(/^0+(?=[0-9])/, "") + "." +
      part.padEnd(2, "0");
    return result === "0.00" ? null : result;
  }
  function cents(value) {
    return BigInt(String(value).replace(".", ""));
  }
  function amountLabel(value) {
    const [whole, part = ""] = String(value).split(".");
    const head = BigInt(whole).toLocaleString(t("ru-RU", "en-US"));
    return head +
      (part && part !== "00" ? t(",", ".") + part.padEnd(2, "0") : "") + " CW";
  }
  function moneyInput(input) {
    input.inputMode = "decimal";
    input.maxLength = 19;
    input.autocomplete = "off";
    input.autocapitalize = "off";
    input.spellcheck = false;
  }
  // An older poll must not overwrite a newer player snapshot or a tap still in flight.
  function syncBalance(r, snapshot) {
    if (
      !ready || !snapshot || playerData !== snapshot || sending ||
      queue.length ||
      r.currency !== "CROWNS" ||
      !/^[0-9]{1,16}[.][0-9]{2}$/.test(r.balance?.free || "")
    ) return;
    if (
      String(playerData.crowns) === r.balance.free &&
      state.balance === Number(r.balance.free)
    ) return;
    playerData = { ...playerData, crowns: r.balance.free };
    state.balance = Number(r.balance.free);
    render();
  }
  const compact = (n) => n > 99 ? "99+" : String(n);
  let view = "active",
    page = 0,
    context = {},
    source = "home",
    previous = "running",
    generation = 0,
    serialNo = 0;
  let next = 0,
    last = "",
    stamp = 0,
    fetching = false,
    failures = 0,
    sendingNow = false,
    lastUnread = -1,
    noticeTimer;
  const now = () => stamp + performance.now();
  function notify(s = "", bad = false) {
    clearTimeout(noticeTimer);
    $("caStatus").dataset.error = String(bad);
    put("caStatus", s);
    if (s && !bad) noticeTimer = setTimeout(() => put("caStatus", ""), 4500);
  }
  function message(e) {
    return labels[e.code] ? tr(e.code) : t(
      "Нет ответа сервера. Повтори попытку.",
      "Server unavailable. Try again.",
    );
  }
  function translate() {
    put("caLabel", t("АУКЦИОН", "AUCTION"));
    put("caBack", t("← Назад", "← Back"));
    put("caRefresh", t("↻ Обновить", "↻ Refresh"));
    $("caBell").ariaLabel = tr("notes");
    put("caAdminLabel", t("Аукцион", "Auction"));
    put("caNewsTitle",tr("bulletins"));
    put("caNewsHint",t("Объявления для всех игроков","Messages for all players"));
    put(
      "caAdminHint",
      t("Лоты, победители и уведомления", "Lots, winners and messages"),
    );
    lastUnread = -1;
    next = 0;
  }
  // Broadcast reads are local, partitioned by the verified player. The existing
  // receipt path stays authoritative for personal messages and serves as fallback.
  let readVersion = 0, notesSnapshot = null, reading = false, localState, localKey;
  function reads() {
    const key = "shlyapa:news:1:" + String(playerData?.telegram_id || "guest");
    if (key !== localKey) {
      localKey = key;
      notesSnapshot = null;
      let saved;
      try { saved = JSON.parse(prefs.getItem(key)); } catch {}
      localState = {
        through: /^[0-9]{15,17}$/.test(saved?.through) ? String(saved.through) : "",
        ids: Array.isArray(saved?.ids) ? [...new Set(saved.ids.map(String)
          .filter(v => /^[1-9][0-9]{0,15}$/.test(v)))].slice(0,128) : []
      };
    }
    return localState;
  }
  function saveReads(state) {
    const raw = JSON.stringify(state);
    prefs.setItem(localKey,raw);
    if (prefs.getItem(localKey) !== raw) return false;
    localState = state;
    return true;
  }
  function readParams(data) {
    const state = reads();
    if (state.through) data.through = state.through;
    if (state.ids.length) data.opened = state.ids.join(",");
  }
  function updateBell(n) {
    $("caUnread").hidden = !n;
    put("caUnread",compact(n));
    $("caBell").setAttribute("aria-label",tr("notes")+" · "+n);
    if (!screen.hidden && lastUnread !== n) drawTabs(n);
    lastUnread = n;
    if (view === "notes") {
      const mark = $("caReadAll");
      if (mark) {
        mark.hidden = !!notesSnapshot && !notesSnapshot.cutoff;
        mark.disabled = reading || !n || !notesSnapshot;
      }
    }
  }
  async function markNotes(one = null) {
    if (reading || view !== "notes" || !notesSnapshot || (one && one.read)) return;
    const g = generation, before = notesSnapshot;
    const owner = playerData?.telegram_id, state = reads();
    reading = true;
    ++readVersion;
    try {
      if (!one) {
        const local = before.cutoff && saveReads({through:before.cutoff,ids:[]});
        if (!local || before.personalUnread > 0) {
          await api("read_all",{through:before.cutoff, scope:local ? "personal" : "all"});
        }
      } else {
        const lastCommon = before.unread - before.personalUnread === 1;
        const stored = one.kind === "broadcast" && before.cutoff &&
          (lastCommon ? saveReads({through:before.cutoff,ids:[]}) :
          state.ids.length < 128 && saveReads({...state,ids:[...new Set([...state.ids,String(one.id)])]}));
        if (!stored) await api("read",{id:one.id});
      }
      if (g !== generation || owner !== playerData?.telegram_id) return;
      const n = one ? Math.max(0,before.unread-1) : 0;
      const personalUnread = one ? Math.max(0,before.personalUnread - Number(one.kind !== "broadcast")) : 0;
      notesSnapshot = {...before,unread:n,personalUnread,rows:before.rows.map(row =>
        !one || row.id === one.id ? {...row,read:true} : row)};
      last = "";
      renderFeed(notesSnapshot);
      updateBell(n);
    } catch (e) {
      if (g === generation) {
        notify(message(e),true);
        failureFeedback(e);
        refresh(true);
      }
    } finally {
      reading = false;
      ++readVersion;
      if (g === generation) updateBell(lastUnread);
    }
  }
  function noteActions() {
    const mark = btn(t("Прочитать все","Mark all as read"), () => markNotes(), "caRead");
    mark.id = "caReadAll";
    mark.disabled = true;
    tools.append(mark);
  }
  function readBadge(x) {
    const status = el("span","caReadState", x.read ? t("Прочитано","Read") : t("Новое","Unread"));
    status.dataset.read = String(!!x.read);
    return status;
  }
  function updateHeader(r) {
    put("caCount", t("Лотов · ", "Live · ") + r.active);
    $("caNew").hidden = !r.fresh;
    updateBell(r.unread);
    if (!screen.hidden) {
      if (r.balance && !staff() && view !== "notes") {
        const w = r.balance;
        $("caWallet").replaceChildren(
          el(
            "strong",
            "",
            t("Доступно ", "Available ") + amountLabel(w.free) + "  ·  " +
              t("Резерв ", "Held ") + amountLabel(w.held),
          ),
          el(
            "span",
            "",
            t(
              "Резерв уже вычтен из баланса CROWNS. Если цену перебьют, сумма вернётся.",
              "Held CROWNS are already deducted. You get them back if outbid.",
            ),
          ),
        );
      }
    }
  }
  function drawTabs(n) {
    const keys = staff() ? adminViews : userTabs;
    // Keep focus and the selected tab when the unread count changes.
    const adminNews = view === "bulletins" || (view === "send" && context.back === "bulletins");
    screen.classList.toggle("caNews",adminNews);
    if (adminNews) { tabs.replaceChildren(); return; }
    if (tabs.firstElementChild?.dataset.view !== keys[0]) {
      tabs.classList.toggle("caUserTabs", !staff());
      tabs.replaceChildren(...keys.map((k) => {
        const b = btn("", () => {
          if (view === k && page === 0) return refresh(true);
          open(k);
        });
        b.dataset.view = k;
        return b;
      }));
    }
    for (const b of tabs.children) {
      const k = b.dataset.view;
      const label = tr(k) + (k === "notes" && n > 0 ? " · " + compact(n) : "");
      if (b.textContent !== label) b.textContent = label;
      const pressed = String(k === view);
      if (b.getAttribute("aria-pressed") !== pressed) b.setAttribute("aria-pressed", pressed);
    }
  }
  function revealPanel() {
    // Animate the first screenful only. A feed poll must never replay the entry.
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const item of [...list.children].slice(0, 3)) {
      item.classList.add("caEnter");
      item.addEventListener("animationend", (event) => {
        if (event.target === item) item.classList.remove("caEnter");
      }, { once: true });
    }
  }
  function open(k, arg = {}, origin) {
    if (!userTabs.includes(k) && !isAdmin) return;
    if (origin) source = origin;
    if (k === "history" && ["running", "archive"].includes(view)) {
      previous = view;
    }
    if (k === "send") {
      arg = {
        ...arg,
        back: view === "bulletins" ? "bulletins" : view === "history" && !screen.hidden ? "history" : "sent",
        lot: context.id,
      };
    }
    view = k;
    context = arg;
    page = 0;
    if (screen.hidden) showScreen("auction");
    else mount();
  }
  function leave() {
    if (selected) return leaveLot();
    if (view === "edit") return open("drafts");
    if (view === "send" && source !== "adminPlayers") {
      return open(context.back, { id: context.lot });
    }
    if (view === "history") return open(previous);
    showScreen(source.startsWith("admin") && !isAdmin ? "settings" : source);
  }
  function clear(keepWallet = false) {
    resetCatalog();
    imageObserver?.disconnect();
    ++generation;
    ++serialNo;
    fetching = false;
    last = "";
    next = 0;
    notesSnapshot = null;
    list.replaceChildren();
    pager.replaceChildren();
    tools.replaceChildren();
    if (!keepWallet) $("caWallet").replaceChildren();
    notify();
  }
  function mount() {
    clear(!staff() && view !== "notes");
    window.scrollTo(0, 0);
    if (staff() && !isAdmin) {
      showScreen("settings");
      return;
    }
    put(
      "caHeading",
      view === "send" && context.mode === "broadcast" ? tr("bulletins") :
      view === "notes" || ["edit", "history", "send", "bulletins"].includes(view)
        ? tr(view)
        : "CROWN AUCTION",
    );
    put(
      "caKicker",
      view === "bulletins" || (view === "send" && context.mode === "broadcast") ? "ADMIN  ·  SHLYAPACOIN" :
      staff() ? "ADMIN  ·  CROWN AUCTION" : "THE ROYAL AUCTION HOUSE",
    );
    drawTabs(lastUnread);
    if (view === "notes") noteActions();
    if (view === "bulletins") {
      tools.append(btn(t("+ Новое объявление","+ New announcement"), () => open("send",{mode:"broadcast"}),"caSolid"));
    } else if (staff() && !["edit", "send"].includes(view)) {
      tools.append(
        btn(t("+ Создать лот", "+ Create lot"), () => open("edit"), "caSolid"),
        btn(t("Написать", "Compose"), () => open("send")),
      );
    }
    $("caRefresh").hidden = ["edit", "send"].includes(view);
    if (view === "edit" || view === "send") {
      if (view === "edit") editor(context);
      else composer(context);
      revealPanel();
    } else {
      list.append(el("div", "caEmpty caPending", t("Загрузка…", "Loading…")));
    }
    refresh();
  }
  function screenChanged(name) {
    if (name === "auction") mount();
    else if (list.childNodes.length) {
      clear();
      context = {};
      view = "active";
      source = "home";
    }
  }
  function revoke() {
    if (staff()) {
      clear();
      photoCache.clear();
      context = {};
      view = "active";
      if (!screen.hidden) showScreen("settings");
    }
  }
  const api = (op, data = {}, rid) =>
    gameRequest("crown_auction_cw", { op, data, requestId: rid });
  async function refresh(force = false) {
    if (
      !ready || document.hidden ||
      (!force && (fetching || performance.now() < next))
    ) return;
    const run = ++serialNo, start = performance.now();
    const mode = screen.hidden || ["edit", "send"].includes(view)
      ? "summary"
      : view;
    fetching = true;
    try {
      const batch = mode === "active" ? pageInView() : page;
      const data = { view: mode, page:batch };
      if (mode === "history") data.id = context.id;
      const version = readVersion;
      readParams(data);
      const snapshot = playerData;
      const r = await api("feed", data);
      if (run !== serialNo) return;
      stamp = Date.parse(r.now) - (start + performance.now()) / 2;
      if (
        failures && !screen.hidden && $("caStatus").dataset.error === "true"
      ) notify();
      failures = 0;
      syncBalance(r, snapshot);
      if (reading || version !== readVersion) return;
      if (mode === "notes") notesSnapshot = r;
      updateHeader(r);
      if (mode !== "summary") {
        if (mode !== "active" && !r.rows.length && page > 0) {
          page--;
          last = "";
          setTimeout(() => refresh(true), 0);
          return;
        }
        const key = JSON.stringify([r.rows, r.head, r.more, batch]);
        if (last !== key) {
          const entering = list.firstElementChild?.classList.contains("caPending");
          if (mode === "active") renderCatalog(r, batch);
          else renderFeed(r);
          if (entering) revealPanel();
          last = key;
        }
        tick();
      }
    } catch (e) {
      if (run === serialNo) {
        failures++;
        if (!screen.hidden) notify(message(e), true);
      }
    } finally {
      if (run === serialNo) {
        fetching = false;
        const wait = failures
          ? Math.min(60000, 3000 * 2 ** failures)
          : mode === "summary"
          ? 20000
          : mode === "active" || mode === "running" || mode === "history"
          ? 4000
          : 7500;
        next = performance.now() + wait + Math.random() * 350;
      }
    }
  }
  // Keep the request ID across retries, including a lost response after a successful write.
  const pending = new Map();
  async function commit(op, d, done) {
    if (sendingNow) return;
    const key = JSON.stringify([storageKey, op, d]),
      rid = pending.get(key) || createTapRequestId(),
      g = generation;
    pending.set(key, rid);
    sendingNow = true;
    try {
      const perform = async () => {
        const snapshot = playerData;
        let result;
        try {
          result = await api(op, d, rid);
        } catch (e) {
          if (!canRetry(e)) throw e;
          result = await api(op, d, rid);
        }
        if (op === "bid" || op === "cancel") syncBalance(result, snapshot);
        return result;
      };
      if (op === "bid") {
        try {
          await waitForTaps();
        } catch {
          throw Object.assign(new Error(), { code: "CW_SYNC", status: 409 });
        }
        if (g !== generation || !ready || !storageKey) {
          pending.delete(key);
          return;
        }
      }
      const result = (op === "bid" || op === "cancel")
        ? await ordered(perform)
        : await perform();
      pending.delete(key);
      if (g === generation) {
        if (result?.success === true) haptic('success');
        done(result);
      }
    } catch (e) {
      if (!canRetry(e)) pending.delete(key);
      if (g === generation) {
        failureFeedback(e);
        notify(message(e), true);
      }
    } finally {
      sendingNow = false;
      // Opening the updated message list already starts its normal refresh.
      if (g === generation || !["send","revise","schedule"].includes(op)) refresh(true);
    }
  }
  function tick() {
    if (screen.hidden || !stamp) return;
    for (const timer of (selected ? detail : list).querySelectorAll("[data-until]")) {
      const s = Math.max(
        0,
        Math.ceil((Date.parse(timer.dataset.until) - now()) / 1000),
      );
      if (timer.dataset.seconds === String(s)) continue;
      timer.dataset.seconds = String(s);
      timer.textContent =
        (s >= 86400 ? Math.floor(s / 86400) + t(" д. ", " d ") : "") +
        [Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].map((x) =>
          String(x).padStart(2, "0")
        ).join(":");
      if (!s && !timer.dataset.expired) {
        timer.dataset.expired = "1";
        const tile = timer.closest(".caTile");
        if (tile) {
          tile.disabled = true;
          tile.querySelector(".caState").textContent = tr("settling");
        }
        next = 0;
        const b = timer.closest(".caCard")?.querySelector(".caBid button");
        if (b) b.disabled = true;
      }
    }
  }
  const photoCache = new Map();
  async function loadPhoto(img, x) {
    img.alt = x.title || t("Превью", "Preview");
    const key = String(x.id) + "/" + (img.dataset.version || "0");
    try {
      let cached = photoCache.get(key);
      if (!cached || performance.now() >= cached.until) {
        const r = await api("photo", { id: x.id });
        cached = { url: r.url, until: performance.now() + 510000 };
        if (photoCache.size >= 64) {
          photoCache.delete(photoCache.keys().next().value);
        }
        photoCache.set(key, cached);
      }
      if (img.isConnected) {
        img.onerror = () => {
          photoCache.delete(key);
          img.alt = t("Фото недоступно", "Photo unavailable");
        };
        img.src = cached.url;
      }
    } catch {
      img.alt = t("Фото недоступно", "Photo unavailable");
    }
  }
  const imageObserver = typeof IntersectionObserver === "function"
    ? new IntersectionObserver((es) => {
      for (const entry of es) {
        if (entry.isIntersecting) {
          const image = entry.target;
          imageObserver.unobserve(image);
          loadPhoto(image, {
            id: Number(image.dataset.item),
            title: image.alt,
          });
        }
      }
    }, { rootMargin: "320px" })
    : null;
  function figure(x) {
    const img = el("img");
    img.alt = x.title;
    img.dataset.item = x.id;
    img.dataset.version = x.rev || 0;
    if (imageObserver) imageObserver.observe(img);
    else loadPhoto(img, x);
    return img;
  }
  function fact(box, label, value) {
    const strong = el("b", "", value);
    box.append(add(el("span", "", label), strong));
    return strong;
  }
  const sendLabel = () => t("Отправить сообщение игроку", "Message player");
  // One visible feed page per existing poll. Previously loaded pages stay in the grid.
  // Detail borrows the same image and mounts the original lotCard once.
  const detail = $("caDetail") || screen.insertBefore(el("div"),list);
  detail.id = "caDetail";
  detail.hidden = true;
  const pages = new Map(), tiles = new Map();
  let selected = null, followPage = -1, lastBatch = 0;
  function resetCatalog() {
    lastBatch = 0;
    pages.clear();
    tiles.clear();
    selected = null;
    followPage = -1;
    detail.hidden = true;
    detail.replaceChildren();
    list.classList.remove("caGrid", "caReturn");
    screen.classList.remove("caViewing");
    put("caBack", t("← Назад","← Back"));
  }
  function pageInView() {
    if (selected) return selected.page;
    if (followPage >= 0) return followPage;
    if (!pages.size) return 0;
    if (pages.get(pages.size - 1)?.more &&
        pager.getBoundingClientRect().top < innerHeight + 260) return pages.size;
    const visible = new Set();
    for (const tile of list.children) {
      if (!tile.dataset.page) continue;
      const rect = tile.getBoundingClientRect();
      if (rect.top >= innerHeight) break;
      if (rect.bottom > 4) visible.add(Number(tile.dataset.page));
    }
    return [...visible].find(n => n !== lastBatch) ?? visible.values().next().value ?? 0;
  }
  function enterLot(tile) {
    if (selected || !tile.isConnected || view !== "active") return;
    const x = tile.rowData, image = tile.querySelector("img");
    selected = { id:x.id, tile, page:Number(tile.dataset.page), y:window.scrollY, image };
    const box = lotCard(x, image);
    detail.replaceChildren(box);
    detail.hidden = false;
    list.classList.remove("caReturn");
    screen.classList.add("caViewing");
    put("caBack",t("← К лотам","← All lots"));
    notify();
    tick();
    window.scrollTo(0,0);
    $("caBack").focus({preventScroll:true});
  }
  function leaveLot() {
    if (!selected) return;
    const {tile, image, y} = selected;
    selected = null;
    if (tile.isConnected) tile.querySelector(".caArt").append(image);
    else imageObserver?.unobserve(image);
    detail.hidden = true;
    detail.replaceChildren();
    screen.classList.remove("caViewing");
    put("caBack",t("← Назад","← Back"));
    list.classList.add("caReturn");
    notify();
    tick();
    window.scrollTo(0,y);
    if (tile.isConnected) tile.focus({preventScroll:true});
  }
  function compactLot(x, number) {
    let tile = tiles.get(x.id);
    if (!tile) {
      tile = btn("", () => enterLot(tile), "caTile");
      tile.dataset.lot = x.id;
      const timer = el("span","","…");
      timer.dataset.until = x.ends;
      add(tile, add(el("span","caArt"),figure(x)), add(el("span","caTime"),el("span","caState"),timer),
        el("span","caTitle",x.title), el("strong","caPrice"));
      tiles.set(x.id,tile);
    }
    tile.rowData = x;
    tile.dataset.page = number;
    tile.dataset.lead = String(!!x.leading);
    const status = x.leading ? t("Вы лидируете","You lead") : t("Идут торги","Live");
    const price = amountLabel(x.price ?? x.opening);
    tile.querySelector(".caState").textContent = status;
    const p = tile.querySelector(".caPrice");
    p.textContent = price;
    p.dataset.long = String(price.length > 13);
    tile.setAttribute("aria-label",t("Открыть лот ","Open lot ") + "#" + x.id + " · " + x.title + " · " + price + " · " + status);
    return tile;
  }
  function renderCatalog(r, number) {
    lastBatch = number;
    const incoming = new Set(r.rows.map(x => x.id));
    if (number && !r.rows.length) {
      pages.delete(number);
      const prev = pages.get(number-1);
      if (prev) prev.more = false;
    } else pages.set(number,{rows:r.rows,more:r.more});
    if (!r.more) for (const i of pages.keys()) if (i > number) pages.delete(i);
    for (const [i,group] of pages) if (i !== number)
      group.rows = group.rows.filter(x => !incoming.has(x.id));
    followPage = -1;
    const active = new Set(), cards = [];
    list.classList.add("caGrid");
    for (const [i,group] of [...pages].sort((a,b) => a[0]-b[0])) {
      for (const row of group.rows) {
        if (active.has(row.id)) continue;
        active.add(row.id);
        const tile = compactLot(row,i);
        cards.push(tile);
        if (selected?.id === row.id) {
          selected.page = i;
          selected.tile = tile;
          const box = detail.firstElementChild;
          if (box.dataset.offline) {
            delete box.dataset.offline;
            box.querySelector(".caBid button").disabled = !!box.querySelector("[data-expired]") || sendingNow;
          }
          updateOffer(box,row);
        }
      }
    }
    if (selected && !active.has(selected.id)) {
      const box = detail.firstElementChild;
      box.dataset.offline = "true";
      box.querySelector(".caBid button").disabled = true;
      box.querySelector("[data-hint]").textContent =
        t("Лот больше не виден в этой части каталога. Вернись к лотам.",
          "This lot left the current page. Return to the catalog.");
    }
    for (const [id,tile] of tiles) if (!active.has(id)) {
      const img = tile.querySelector("img");
      if (img) imageObserver?.unobserve(img);
      tiles.delete(id);
      tile.remove();
    }
    if (!cards.length) list.replaceChildren(el("div","caEmpty",t("Сейчас нет активных лотов","No active lots right now")));
    else {
      list.querySelector(".caEmpty")?.remove();
      for (let i=0; i<cards.length; i++) if (list.children[i] !== cards[i])
        list.insertBefore(cards[i],list.children[i] || null);
    }
    pager.replaceChildren();
    if (pages.get(pages.size-1)?.more) {
      const more = btn(t("Ещё лоты","More lots"), () => {
        followPage = pages.size;
        return refresh(true);
      });
      more.id = "caMoreRows";
      pager.append(more);
    }
  }
  function lotCard(x, image = null) {
    const box = el("article", "caCard"), pad = el("div", "caPad");
    box.dataset.lot = x.id;
    box.dataset.rev = x.rev || 0;
    add(box, image || figure(x), pad);
    const sub = x.status === "active"
      ? t("Идут торги", "Live")
      : x.status === "closed"
      ? t("Завершён", "Closed")
      : tr(x.status);
    add(
      pad,
      el(
        "div",
        "caMeta",
        "#" + x.id + "   ·   " + sub + "   /   " + tr(x.category) + "   ·   " +
          tr(x.rarity),
      ),
      el("h3", "", x.title),
      el("p", "", x.body),
    );
    const facts = el("div", "caFacts");
    fact(facts, t("Старт", "Opening"), amountLabel(x.opening));
    fact(
      facts,
      t("Текущее предложение", "Current offer"),
      x.price == null ? "—" : amountLabel(x.price),
    ).dataset.price = "1";
    fact(facts, t("Предложений", "Offers"), x.offers).dataset.offers = "1";
    if (["active", "scheduled"].includes(x.status)) {
      const until = x.status === "active" ? x.ends : x.starts;
      fact(
        facts,
        x.status === "active"
          ? t("До конца", "Remaining")
          : t("До начала", "Starts in"),
        "…",
      ).dataset.until = until;
    }
    if (x.finished) {
      fact(facts, t("Завершён", "Finished"), localDate(x.finished));
    }
    pad.append(facts);
    if (staff()) {
      pad.append(el("p", "", localDate(x.starts) + " — " + localDate(x.ends)));
    }
    if (view === "active") {
      const hint = el("div", "caMuted");
      hint.dataset.hint = "1";
      pad.append(hint);
      const f = el("form", "caBid"),
        input = el("input"),
        send = el("button", "caSolid", t("Предложить", "Submit offer"));
      moneyInput(input);
      input.required = true;
      input.name = "amount";
      input.addEventListener("input", () => {
        if ($("caStatus").dataset.error === "true" && !failures) notify();
      });
      add(
        f,
        add(el("label", "", t("Сумма в CROWNS", "Amount in CROWNS")), input),
        send,
      );
      f.onsubmit = async (ev) => {
        ev.preventDefault();
        if (sendingNow || send.disabled) return;
        const amount = decimalText(input.value);
        if (!amount) { haptic("warning"); return notify(tr("CW_INPUT"), true); }
        if (cents(amount) < cents(input.dataset.minimum)) {
          haptic("warning");
          notify(
            t("Минимум · ", "Minimum · ") + amountLabel(input.dataset.minimum),
            true,
          );
          return;
        }
        send.disabled = true;
        await commit("bid", { id: x.id, amount }, () => {
          input.value = "";
          notify(
            t("Предложение принято · ", "Offer accepted · ") +
              amountLabel(amount),
          );
        });
        send.disabled = !!box.dataset.offline || !!box.querySelector("[data-expired]");
      };
      pad.append(f);
      updateOffer(box, x);
    }
    if (x.mine) {
      pad.append(
        el(
          "div",
          "caWin",
          t("В вашей коллекции", "In your collection") + " · " +
            amountLabel(x.price),
        ),
      );
    }
    if (x.winner) {
      const w = x.winner;
      pad.append(
        el(
          "div",
          "caWin",
          t("Победитель · ", "Winner · ") + w.name +
            (w.username ? "  @" + w.username : "") +
            "\nTelegram ID  " + w.target + "\n" + t("Итог · ", "Final · ") +
            amountLabel(x.price) + "\n" +
            t("Предмет передан · ", "Delivered · ") +
            localDate(w.delivered),
        ),
      );
      pad.append(
        btn(sendLabel(), () => open("send", { target: w.target }), "caSolid"),
      );
    } else if (staff() && x.status === "closed") {
      pad.append(
        el(
          "p",
          "",
          t(
            "Без предложений. Предмет не выдавался.",
            "No offers. No item issued.",
          ),
        ),
      );
    }
    const actions = el("div", "caBtns");
    if (view === "drafts") {
      add(
        actions,
        btn(t("Изменить", "Edit"), () => open("edit", x)),
        btn(
          t("Опубликовать", "Publish"),
          () =>
            commit("publish", { id: x.id, rev: x.rev }, () => open("running")),
          "caSolid",
        ),
      );
    }
    if (["running", "archive"].includes(view)) {
      actions.append(btn(tr("history"), () => open("history", { id: x.id })));
    }
    if (staff() && ["active", "scheduled"].includes(x.status)) {
      actions.append(btn(t("Отменить лот", "Cancel lot"), () => {
        if (
          confirm(
            t("Отменить лот #", "Cancel lot #") + x.id +
              t(" и освободить резерв?", " and release held points?"),
          )
        ) {
          return commit("cancel", { id: x.id }, () => open("archive"));
        }
      }, "caCancel"));
    }
    if (actions.childNodes.length) pad.append(actions);
    return box;
  }
  function updateOffer(box, x) {
    box.querySelector("[data-price]").textContent = x.price == null
      ? "—"
      : amountLabel(x.price);
    box.querySelector("[data-offers]").textContent = x.offers;
    box.querySelector("[data-hint]").textContent =
      (x.leading ? t("Вы лидируете. ", "You lead. ") : "") +
      t("Минимум ", "Minimum ") + amountLabel(x.minimum);
    const input = box.querySelector("input");
    if (
      input.dataset.minimum && input.dataset.minimum !== x.minimum &&
      $("caStatus").textContent ===
        t("Минимум · ", "Minimum · ") + amountLabel(input.dataset.minimum)
    ) notify();
    input.dataset.minimum = x.minimum;
    input.placeholder = t(x.minimum.replace(".", ","), x.minimum);
  }
  function textCard(x) {
    const box = el("article", "caCard caPad");
    const sent = ["sent","bulletins"].includes(view), history = view === "history";
    box.dataset.unread = String(!history && !sent && !x.read);
    if (!history) box.classList.add("caMessage");
    if (!history && !sent) box.append(readBadge(x));
    box.append(
      el(
        "div",
        "caMeta",
        localDate(x.created) + " · " +
          (history
            ? "#" + x.id
            : tr(x.kind === "cancelled" ? "cancelNote" : x.kind)),
      ),
    );
    if (history) {
      add(
        box,
        el("h3", "", amountLabel(x.amount)),
        el(
          "p",
          "",
          x.name + (x.username ? "  @" + x.username : "") + " · Telegram ID " +
            x.target,
        ),
      );
      return box;
    }
    const auto = !!x.lot;
    if (sent && x.target) box.append(el("p", "", "Telegram ID " + x.target));
    add(box, el("h3", "", (auto ? "#" + x.lot + " · " : "") + x.title));
    let info = x.body;
    if (auto) {
      info = x.kind === "outbid"
        ? t("Возвращено ", "Released ") + amountLabel(x.body)
        : x.kind === "cancelled"
        ? t("Резерв лидера освобождён.", "Leader’s hold released.")
        : x.kind === "delivered"
        ? t("Открой «Мои приобретения».", "Open My items.")
        : t("Итоговая цена · ", "Final price · ") + amountLabel(x.body);
    }
    box.append(el("p", "", info));
    if (sent && x.kind === "broadcast" && x.version) broadcastTools(box,x);
    if (!sent && !x.read) {
      box.append(btn(t("Отметить прочитанным","Mark as read"), () => markNotes(x)));
    }
    return box;
  }
  function renderFeed(r) {
    const cards = [];
    if (view === "history") cards.push(lotCard(r.head));
    if (!r.rows.length) {
      cards.push(el(
        "div",
        "caEmpty",
        ({
          active: t("Сейчас нет активных лотов", "No active lots right now"),
          mine: t(
            "Здесь появятся выигранные предметы",
            "Your collectibles will appear here",
          ),
          notes: t("Уведомлений пока нет", "No notifications yet"),
          history: t("Предложений пока нет", "No offers yet"),
          drafts: t("Создай первый черновик", "Create a draft"),
          sent: t("Отправленных сообщений нет", "No sent messages"),
          bulletins: t("Здесь появятся запланированные и опубликованные объявления","Scheduled and published announcements appear here"),
        })[view] || t("Лотов пока нет", "No lots yet"),
      ));
    }
    for (const x of r.rows) {
      if (["notes", "sent", "history", "bulletins"].includes(view)) {
        cards.push(textCard(x));
        continue;
      }
      cards.push(lotCard(x));
    }
    for (const child of [...list.children]) {
      if (!cards.includes(child)) {
        for (const img of child.querySelectorAll("img")) {
          imageObserver?.unobserve(img);
        }
        child.remove();
      }
    }
    cards.forEach((card, i) => {
      if (list.children[i] !== card) {
        list.insertBefore(card, list.children[i] || null);
      }
    });
    pager.replaceChildren();
    function go(direction) {
      page += direction;
      last = "";
      window.scrollTo(0, 0);
      refresh(true);
    }
    if (page || r.more) {
      if (page) pager.append(btn("←", () => go(-1)));
      pager.append(el("span", "", String(page + 1)));
      if (r.more) pager.append(btn("→", () => go(1)));
    }
  }
  function field(f, key, label, value = "", type = "text", max = 90) {
    const input = el(
      type === "textarea"
        ? "textarea"
        : Array.isArray(type)
        ? "select"
        : "input",
    );
    if (Array.isArray(type)) {
      type.forEach((k) => input.append(new Option(tr(k), k)));
    } else if (type !== "textarea") input.type = type;
    input.name = key;
    input.required = true;
    if (type === "text" || type === "textarea") input.maxLength = max;
    if (value != null && value !== "") input.value = value;
    f.append(add(el("label", "", label), input));
    return input;
  }
  async function encodeFile(file) {
    if (!file?.size || file.size > 25 * 1024 * 1024 || /svg/i.test(file.type) ||
      (file.type && !/^image\//i.test(file.type))) {
      throw new Error();
    }
    const url = URL.createObjectURL(file), img = new Image();
    const cv = document.createElement("canvas");
    let timer;
    try {
      await new Promise((resolve, reject) => {
        timer = setTimeout(reject, 15000);
        img.onload = resolve;
        img.onerror = reject;
        img.src = url;
      });
      if (!img.naturalWidth || !img.naturalHeight) throw new Error("empty-image");
      const ratio = Math.min(
        1,
        1280 / Math.max(img.naturalWidth, img.naturalHeight),
      );
      cv.width = Math.max(1, Math.round(img.naturalWidth * ratio));
      cv.height = Math.max(1, Math.round(img.naturalHeight * ratio));
      const ctx = cv.getContext("2d");
      ctx.fillStyle = "#13110e";
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      for (const q of [.90, .80, .69, .55]) {
        const jpg = cv.toDataURL("image/jpeg", q);
        if (jpg.startsWith("data:image/jpeg;base64,") && jpg.length < 1398104) {
          return jpg;
        }
      }
    } finally {
      clearTimeout(timer);
      img.onload = img.onerror = null;
      img.removeAttribute("src");
      cv.width = cv.height = 1;
      URL.revokeObjectURL(url);
    }
    throw new Error();
  }
  async function upload(jpg) {
    const res = await fetch(GAME_API + "?auctionUpload=1", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY },
      body: JSON.stringify({
        action: "crown_auction_cw",
        op: "upload",
        initData: tg.initData,
        jpeg: jpg.split(",")[1],
      }),
      signal: AbortSignal.timeout(27000),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw Object.assign(new Error(), { code: data.code });
    }
    return data.photo;
  }
  function toInput(ms) {
    const dt = new Date(ms);
    return new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString()
      .slice(0, 16);
  }
  // Keep the draft independent of a native file dialog. The OS may close it
  // without dispatching change, or deliver an empty FileList on cancellation.
  function lotImage(f, x, save, g) {
    const area = el("div", "caPhotoArea");
    const choose = el("div", "caPhotoPick");
    const caption = el("span", "", t("Выбрать фото", "Choose photo"));
    caption.setAttribute("aria-hidden", "true");
    const paste = el("button", "", t("Вставить фото", "Paste photo"));
    paste.type = "button";
    const hint = el("div", "caPhotoHint", t(
      "Если галерея закрывается, скопируй снимок в «Фото» и нажми «Вставить фото».",
      "If the gallery closes, copy an image in Photos and tap Paste photo.",
    ));
    const state = el("div", "caPhotoState");
    state.setAttribute("role", "status");
    state.setAttribute("aria-live", "polite");
    const manual = el("div", "caPhotoPaste");
    manual.contentEditable = "true";
    manual.setAttribute("role", "textbox");
    manual.setAttribute("aria-label", t("Вставить изображение", "Paste an image"));
    manual.dataset.hint = t("Зажми здесь → Вставить", "Press and hold here → Paste");
    manual.spellcheck = false;
    manual.hidden = true;
    const preview = el("img", "caPhotoPreview");
    preview.alt = t("Фото лота", "Lot photo");
    preview.hidden = true;
    area.append(
      el("strong", "", t("Фото лота · до 25 МБ", "Lot photo · up to 25 MB")),
      add(el("div", "caPhotoActions"), choose, paste), hint, manual, state, preview,
    );
    f.append(area);

    let input, jpg = "", photo = x.photo || "", request = 0, saving = false;
    const current = () => g === generation && area.isConnected;
    const say = (text, problem = false) => {
      state.textContent = text;
      state.dataset.error = String(problem);
    };
    if (x.id) {
      api("photo", { id: x.id }).then((r) => {
        if (current() && !jpg && photo === x.photo) {
          preview.src = r.url;
          preview.hidden = false;
        }
      }).catch(() => {
        if (current() && !jpg) say(t("Не удалось открыть текущее фото.", "Could not load the current photo."), true);
      });
    }
    function resetPicker() {
      // A real, directly tapped input. No synthetic click or second label action.
      const picker = el("input");
      picker.type = "file";
      picker.name = "file";
      picker.accept = "image/*";
      picker.setAttribute("aria-label", caption.textContent);
      const picked = () => {
        if (!current() || saving || picker !== input) return;
        const image = picker.files?.[0];
        resetPicker();
        if (image) process(image);
        else if (!save.disabled) say(t("Выбор отменён. Можно повторить или вставить фото.", "Cancelled. Try again or paste a photo."));
      };
      picker.addEventListener("change", picked);
      picker.addEventListener("cancel", picked);
      input = picker;
      choose.replaceChildren(caption, input);
    }
    resetPicker();

    async function readPhoto() {
      // Only a deliberate tap can request an image. Never read clipboard text.
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((s) => /^image\/(png|jpeg|webp|heic|heif)$/i.test(s));
        if (type) return item.getType(type);
      }
      throw new Error("no-image");
    }
    async function process(image, fromClipboard = false) {
      if (!current() || saving) return;
      const ticket = ++request;
      let timer;
      const valid = () => current() && ticket === request;
      save.disabled = true;
      let message = tr("PHOTO");
      try {
        if (fromClipboard) {
          message = t("Вставь скопированное фото в поле выше.", "Paste the copied photo in the field above.");
          say(t("Жду вставку фото…", "Waiting for a photo…"));
          image = await Promise.race([
            readPhoto(),
            new Promise((_, reject) => { timer = setTimeout(reject, 12000); }),
          ]);
          if (!valid()) return;
        }
        message = t("Не удалось открыть снимок. Попробуй JPEG или PNG.", "Cannot open this image. Try JPEG or PNG.");
        if (image.size > 25 * 1024 * 1024) {
          message = t("Выбери фото размером до 25 МБ.", "Choose a photo up to 25 MB.");
          throw new Error("too-large");
        }
        say(t("Готовлю фото…", "Preparing image…"));
        const encoded = await encodeFile(image);
        if (!valid()) return;
        // Only replace the previous photo after a successful decode and conversion.
        jpg = encoded;
        preview.src = jpg;
        preview.hidden = false;
        manual.hidden = true;
        notify();
        say(t("Фото готово. Сохрани черновик.", "Photo ready. Save the draft."));
      } catch {
        if (valid()) {
          if (fromClipboard) manual.hidden = false;
          say(message + ((jpg || photo) ? t(" Прежнее фото осталось.", " Previous photo kept.") : ""), true);
        }
      } finally {
        clearTimeout(timer);
        if (ticket === request) save.disabled = false;
      }
    }
    paste.addEventListener("click", () => {
      if (saving || !current()) return;
      resetPicker();
      manual.hidden = false;
      process(null, true);
    });
    // The iOS Paste menu also works in web views without async clipboard access.
    manual.addEventListener("paste", (ev) => {
      ev.preventDefault();
      if (saving || !current()) return;
      const data = ev.clipboardData;
      const image = Array.from(data?.files || []).find((f) => f.type.startsWith("image/")) ||
        Array.from(data?.items || []).find((i) => i.kind === "file" && i.type.startsWith("image/"))?.getAsFile();
      if (image) process(image);
      else {
        ++request;
        save.disabled = false;
        say(t("Скопируй именно фото из галереи.", "Copy an image from Photos first."), true);
      }
    });
    manual.addEventListener("beforeinput", (ev) => ev.preventDefault());
    manual.addEventListener("drop", (ev) => ev.preventDefault());
    manual.addEventListener("input", () => manual.replaceChildren());
    return {
      ready() {
        if (jpg || photo) return true;
        say(t("Выбери или вставь фото лота.", "Choose or paste a photo."), true);
        area.scrollIntoView({ block: "center" });
        return false;
      },
      lock(value) {
        saving = value;
        save.disabled = paste.disabled = input.disabled = value;
      },
      async store() {
        if (jpg) {
          notify(t("Загрузка изображения…", "Uploading image…"));
          const name = await upload(jpg);
          if (!/^[a-f0-9]{64}\.jpg$/.test(name)) throw new Error("photo");
          photo = name;
          jpg = "";
        }
        return photo;
      },
    };
  }
  function editor(x) {
    const f = el("form", "caCard caPad"), g = generation;
    const save = el("button", "caSolid", t("Сохранить черновик", "Save draft"));
    f.append(
      el(
        "p",
        "",
        t(
          "Только внутриигровой предмет. Время указано на этом устройстве.",
          "In-game collectible only. Times are local to this device.",
        ),
      ),
    );
    const image = lotImage(f, x, save, g);
    const title = field(f, "title", t("Название", "Title"), x.title);
    const body = field(
      f,
      "body",
      t("Описание", "Description"),
      x.body,
      "textarea",
      1200,
    );
    const category = field(
      f,
      "category",
      t("Категория", "Category"),
      x.category,
      ["hat", "crown", "card", "badge", "other"],
    );
    const rarity = field(f, "rarity", t("Редкость", "Rarity"), x.rarity, [
      "common",
      "rare",
      "epic",
      "legendary",
      "unique",
    ]);
    const opening = field(
      f,
      "opening",
      t("Стартовая цена · CROWNS", "Opening price · CROWNS"),
      x.opening ? t(x.opening.replace(".", ","), x.opening) : "20",
      "text",
      19,
    );
    moneyInput(opening);
    f.append(
      el(
        "p",
        "",
        t(
          "Первое предложение может равняться стартовой цене. Дальше подойдёт любая сумма выше текущей.",
          "The first offer may equal the opening price. After that, any higher amount is valid.",
        ),
      ),
    );
    const base = stamp ? now() : Date.now();
    const starts = field(
      f,
      "starts",
      t("Начало", "Starts"),
      toInput(x.starts || base),
      "datetime-local",
    );
    const ends = field(
      f,
      "ends",
      t("Окончание", "Ends"),
      toInput(x.ends || base + 86400000),
      "datetime-local",
    );
    f.append(save);
    list.append(f);
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      if (save.disabled || sendingNow || !image.ready()) return;
      if (ends.value <= starts.value) return notify(tr("TIME"), true);
      const price = decimalText(opening.value);
      if (!price) return notify(tr("CW_INPUT"), true);
      image.lock(true);
      try {
        const d = {
          title: title.value.trim(),
          body: body.value.trim(),
          category: category.value,
          rarity: rarity.value,
          opening: price,
          starts: new Date(starts.value).toISOString(),
          ends: new Date(ends.value).toISOString(),
        };
        if (x.id) Object.assign(d, { id: x.id, rev: x.rev });
        const photo = await image.store();
        if (g === generation) {
          await commit("save", { ...d, photo }, () => open("drafts"));
        }
      } catch (e) {
        if (g === generation) notify(e.code ? message(e) : t(
          "Не удалось отправить фото. Проверь связь и сохрани черновик ещё раз.",
          "Could not upload the image. Check your connection and save again.",
        ), true);
      } finally {
        image.lock(false);
      }
    };
  }
  function publishLabel(row) {
    const badge = el("span","caPublished", row.planned
      ? t("Запланировано","Scheduled")
      : t("Опубликовано","Published"));
    badge.dataset.future = String(!!row.planned);
    return badge;
  }
  function broadcastTools(box,x) {
    box.prepend(publishLabel(x));
    const actions = el("div","caBtns");
    add(actions,
      btn(t("Изменить","Edit"), () => open("send",{edit:x,mode:"broadcast"})),
      btn(t("Удалить","Delete"), () => {
        if (!isAdmin || sendingNow || !confirm(t("Удалить объявление для всех игроков?","Delete this announcement for everyone?")+"\n"+x.title)) return;
        return commit("retract",{id:x.id,version:x.version}, () => notify(t("Объявление удалено","Announcement deleted")));
      },"caCancel"));
    box.append(actions);
  }
  function composer(x) {
    const edit = x.edit, news = x.mode === "broadcast" || !!edit;
    const f = el("form","caCard caPad");
    const mode = field(f,"mode",t("Кому","To"),news ? "broadcast" : "personal",["personal","broadcast"]);
    if (news) {
      mode.disabled = true;
      mode.parentElement.hidden = true;
      f.append(el("div","caMeta",t("Все игроки · В приложении","All players · In app")));
    }
    const target = field(f,"target",t("Telegram ID игрока","Player Telegram ID"),x.target || "","text",16);
    target.inputMode = "numeric";
    target.pattern = "[1-9][0-9]{0,15}";
    const title = field(f,"title",t("Заголовок","Title"),edit?.title || "","text",100);
    const body = field(f,"body",t("Текст","Message"),edit?.body || "","textarea",1800);
    const schedule = el("input");
    schedule.type = "checkbox";
    schedule.name = "schedule";
    schedule.checked = !!edit?.planned;
    const toggle = add(el("label","caSchedule"),schedule,el("span","",t("Отложить публикацию","Schedule publication")));
    f.append(toggle);
    const date = field(f,"at",t("Дата и время","Date and time"),
      toInput(edit?.created || (stamp ? now() : Date.now()) + 3600000),"datetime-local");
    const zone = el("p","caScheduleInfo", t("Время устройства · ","Device time · ") +
      (Intl.DateTimeFormat().resolvedOptions().timeZone || "local"));
    const preview = el("article","caPreview caPad");
    const meta = el("div","caMeta");
    const heading = el("h3"), copy = el("p");
    add(preview,meta,heading,copy);
    const send = el("button","caSolid");
    send.type = "submit";
    add(f,zone,preview,send);
    list.append(f);
    function show() {
      const common = mode.value === "broadcast";
      target.disabled = target.parentElement.hidden = common;
      toggle.hidden = !common || (!!edit && !edit.planned);
      const later = !toggle.hidden && schedule.checked;
      date.disabled = date.parentElement.hidden = zone.hidden = !later;
      const at = later && date.value ? new Date(date.value) : null;
      meta.textContent = t("Предпросмотр","Preview") + " · " +
        (!common ? tr("personal") : later ? (at ? localDate(at) : "—") :
        edit && !edit.planned ? localDate(edit.created) : t("Сейчас","Now"));
      heading.textContent = title.value.trim() || t("Заголовок","Title");
      copy.textContent = body.value.trim() || t("Текст объявления","Message text");
      send.textContent = !common ? t("Отправить","Send") : later ?
        t("Запланировать","Schedule") : edit && !edit.planned ?
        t("Сохранить изменения","Save changes") : t("Опубликовать","Publish");
      send.disabled = !title.value.trim() || !body.value.trim() || !isAdmin || sendingNow;
    }
    f.addEventListener("input",show);
    f.addEventListener("change",show);
    show();
    f.onsubmit = async ev => {
      ev.preventDefault();
      if (!isAdmin || sendingNow || send.disabled) return;
      const d = {mode:mode.value,title:title.value.trim(),body:body.value.trim()};
      if (mode.value === "personal") d.target = target.value.trim();
      else {
        if (edit) Object.assign(d,{id:edit.id,version:edit.version});
        if (!date.disabled) {
          const at = new Date(date.value);
          if (!Number.isFinite(+at) || +at <= (stamp ? now() : Date.now()) || toInput(at) !== date.value) {
            haptic("warning");
            notify(t("Выбери будущее время.","Choose a future time."),true);
            return;
          }
          d.at = at.toISOString();
        }
        const question = d.at ? t("Запланировать для всех на ","Schedule for everyone at ") + localDate(d.at) + "?" :
          edit && !edit.planned ? t("Сохранить правки для всех игроков?","Save changes for all players?") :
          t("Опубликовать сейчас для всех игроков?","Publish now for all players?");
        if (!confirm(question + "\n\n" + d.title)) return;
      }
      send.disabled = true;
      f.inert = true;
      try {
        await commit(edit ? "revise" : d.at ? "schedule" : "send",d,() => {
          open(x.back === "bulletins" ? "bulletins" : "sent",{},"adminPanel");
        });
      } finally {
        f.inert = false;
        show();
      }
    };
  }
  onBtn($("caLaunch"), () => open("active", {}, "home"));
  onBtn($("caAdmin"), () => open("running", {}, "adminPanel"));
  onBtn($("caBroadcast"), () => open("bulletins", {}, "adminPanel"));
  onBtn($("caBell"), () => open("notes", {}, "home"));
  onBtn($("caBack"), leave);
  onBtn($("caRefresh"), () => {
    last = "";
    photoCache.clear();
    for (const img of (selected ? detail : list).querySelectorAll("img[data-item]")) {
      if (!img.naturalWidth) {
        loadPhoto(img, { id: Number(img.dataset.item), title: img.alt });
      }
    }
    return refresh(true);
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refresh(true);
  });
  setInterval(() => {
    if (!document.hidden) {
      tick();
      refresh();
    }
  }, 500);
  return {
    translate,
    screenChanged,
    revoke,
    playerButton: (id) =>
      btn(
        sendLabel(),
        () => open("send", { target: String(id) }, "adminPlayers"),
        "caLink",
      ),
  };
})();

applyLanguage();
render();
renderHatSkins();
showScreen('home');
loadPlayer();

// RETURN TO SETTINGS FROM PRIVACY POLICY
const requestedScreen = new URLSearchParams(window.location.search).get('screen');

if (requestedScreen === 'settings') {
  showScreen('settings');
  window.history.replaceState({}, document.title, window.location.pathname);
}
