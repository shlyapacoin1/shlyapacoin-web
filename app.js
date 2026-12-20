
const SUPABASE_URL = 'https://djhzcmaeygxbwkdyftxm.supabase.co';
const SUPABASE_KEY = 'sb_publishable_THliToLHdXT1jnRInfaong_FaEBt_N8';

const GAME_API = `${SUPABASE_URL}/functions/v1/game-api`;

const $ = id => document.getElementById(id);

const tg = window.Telegram?.WebApp;
tg?.ready();
let currentLanguage = localStorage.getItem('shlyapa_language') || 'ru';

let state = {
  balance: 0,
  energy: 10000,
  reward: 0.20,
  maxEnergy: 10000,
  updatedAt: Date.now(),
  energyUpdatedAt: Date.now(),
  serverTimeOffset: 0
};


/* REFERRAL LINK */

const referralLinkInput = $('referralLink');
const referralCopyButton = $('referralCopyButton');

function updateReferralLink() {
  const user = tg?.initDataUnsafe?.user;

  if (!referralLinkInput || !user?.id) return;

  const referralCode = `ref_${user.id}`;

  referralLinkInput.value =
    `https://t.me/ShlyapaCoin_GameBot?start=${referralCode}`;
}

updateReferralLink();

referralCopyButton?.addEventListener('click', async () => {
  const link = referralLinkInput?.value;

  if (!link) {
    alert('Открой приложение через Telegram.');
    return;
  }

  try {
    await navigator.clipboard.writeText(link);

    referralCopyButton.textContent = 'LINK COPIED ✓';

    setTimeout(() => {
      referralCopyButton.textContent = 'COPY LINK';
    }, 2000);

  } catch (error) {
    alert('Не удалось скопировать ссылку. Попробуй ещё раз.');
  }
});

// =========================
// ADMIN ECONOMY SETTINGS
// =========================

const economyStorageKey = 'shlyapa_economy_settings';


const defaultEconomySettings = {
  tapReward: 0.20,
  dailyReward: 500,
  activeReward: 1000,
  memberPrice: 500000,
  elitePrice: 1000000
};


let economySettings;

try {
  economySettings = {
    ...defaultEconomySettings,
    ...JSON.parse(
      localStorage.getItem(economyStorageKey) || '{}'
    )
  };
} catch (error) {
  economySettings = { ...defaultEconomySettings };
}
function adminEconomyLoad() {
  $('adminTapReward').value = economySettings.tapReward;
  $('adminDailyReward').value = economySettings.dailyReward;
  $('adminActiveReward').value = economySettings.activeReward;
  $('adminMemberPrice').value = economySettings.memberPrice;
  $('adminElitePrice').value = economySettings.elitePrice;
}

function adminEconomySave() {
  const values = {
    tapReward: Number($('adminTapReward').value),
    dailyReward: Number($('adminDailyReward').value),
    activeReward: Number($('adminActiveReward').value),
    memberPrice: Number($('adminMemberPrice').value),
    elitePrice: Number($('adminElitePrice').value)
  };

  if (Object.values(values).some(value => !Number.isFinite(value) || value < 0)) {
    alert('Введите корректные значения!');
    return;
  }

  economySettings = values;

  localStorage.setItem(
    economyStorageKey,
    JSON.stringify(economySettings)
  );

  alert('ECONOMY SETTINGS SAVED!');
}

$('adminEconomySave')?.addEventListener('click', adminEconomySave);

adminEconomyLoad();

// CLUB CHALLENGES — MISSION HISTORY

const missionHistoryKey = 'shlyapa_mission_history';

function missionHistoryLoad() {
  try {
    const data = JSON.parse(
      localStorage.getItem(missionHistoryKey) || '[]'
    );

    return Array.isArray(data) ? data : [];
  } catch (error) {
    return [];
  }
}

function missionHistoryAdd(id, title, reward) {
  const history = missionHistoryLoad();

  if (history.some(item => item.id === id)) return;

  history.unshift({
    id,
    title,
    reward: Number(reward) || 0,
    date: Date.now()
  });

  localStorage.setItem(
    missionHistoryKey,
    JSON.stringify(history.slice(0, 100))
  );

  renderMissionHistory();
}

function renderMissionHistory() {
  const list = $('missionHistoryList');
  if (!list) return;

  list.replaceChildren();

  const history = missionHistoryLoad();

  if (!history.length) {
    const empty = document.createElement('p');
    empty.className = 'mission-history-empty';
    empty.textContent = 'Выполненные задания появятся здесь.';
    list.appendChild(empty);
    return;
  }

  history.forEach(item => {
    const card = document.createElement('div');
    card.className = 'settings-card mission-history-card';

    const title = document.createElement('h3');
    title.textContent = item.title;

    const reward = document.createElement('p');
    reward.textContent =
      '+' + Number(item.reward).toLocaleString('ru-RU') + ' CROWNS';

    const date = document.createElement('small');
    date.textContent = new Date(item.date).toLocaleDateString(
      currentLanguage === 'ru' ? 'ru-RU' : 'en-US'
    );

    card.append(title, reward, date);
    list.appendChild(card);
  });
}

// FIRST 10,000 CROWNS — DEMO

const firstGoal = 10000;
const firstReward = 5000;

let firstGoalClaimed =
  localStorage.getItem('first10000Claimed') === 'true';
  function renderFirst10000() {
  const button = $('first10000Claim');
  const fill = $('first10000ProgressFill');
  const text = $('first10000ProgressText');

  if (!button || !fill || !text) return;

  const progress = Math.min(state.balance, firstGoal);
  const percent = (progress / firstGoal) * 100;

  fill.style.width = percent + '%';
  text.textContent =
    `${progress.toLocaleString('ru-RU')} / 10 000 CROWNS`;

  if (firstGoalClaimed) {
    button.disabled = true;
    button.textContent = 'ПОЛУЧЕНО';
  } else if (progress >= firstGoal) {
    button.disabled = false;
    button.textContent = 'ПОЛУЧИТЬ +5 000';
  } else {
    button.disabled = true;
    button.textContent =
      `${progress.toLocaleString('ru-RU')} / 10 000`;
  }
}

$('first10000Claim')?.addEventListener('click', () => {
  if (firstGoalClaimed || state.balance < firstGoal) return;

  firstGoalClaimed = true;
  localStorage.setItem('first10000Claimed', 'true');
missionHistoryAdd('first10000', 'FIRST 10,000 CROWNS', firstReward);
  state.balance += firstReward;

  render();
  renderFirst10000();
});
// FIRST 100,000 CROWNS

const goal100000 = 100000;
const reward100000 = 10000;

let goal100000Claimed =
  localStorage.getItem('first100000Claimed') === 'true';

function renderFirst100000() {
  const button = $('first100000Claim');
  const fill = $('first100000ProgressFill');
  const text = $('first100000ProgressText');

  if (!button || !fill || !text) return;

  const progress = Math.min(state.balance, goal100000);

  fill.style.width = (progress / goal100000 * 100) + '%';
  text.textContent =
    `${progress.toLocaleString('ru-RU')} / 100 000 CROWNS`;

  if (goal100000Claimed) {
    button.disabled = true;
    button.textContent = 'ПОЛУЧЕНО';
  } else if (progress >= goal100000) {
    button.disabled = false;
    button.textContent = 'ПОЛУЧИТЬ +10 000';
  } else {
    button.disabled = true;
    button.textContent = `${progress.toLocaleString('ru-RU')} / 100 000`;
  }
}

$('first100000Claim')?.addEventListener('click', () => {
  if (goal100000Claimed || state.balance < goal100000) return;

  goal100000Claimed = true;
  localStorage.setItem('first100000Claimed', 'true');
missionHistoryAdd('first100000', 'FIRST 100,000 CROWNS', reward100000);
  state.balance += reward100000;

  render();
});


// FIRST 500,000 CROWNS

const goal500000 = 500000;
const reward500000 = 50000;

let goal500000Claimed =
  localStorage.getItem('first500000Claimed') === 'true';

function renderFirst500000() {
  const button = $('first500000Claim');
  const fill = $('first500000ProgressFill');
  const text = $('first500000ProgressText');

  if (!button || !fill || !text) return;

  const progress = Math.min(state.balance, goal500000);

  fill.style.width = (progress / goal500000 * 100) + '%';
  text.textContent =
    `${progress.toLocaleString('ru-RU')} / 500 000 CROWNS`;

  if (goal500000Claimed) {
    button.disabled = true;
    button.textContent = 'ПОЛУЧЕНО';
  } else if (progress >= goal500000) {
    button.disabled = false;
    button.textContent = 'ПОЛУЧИТЬ +50 000';
  } else {
    button.disabled = true;
    button.textContent = `${progress.toLocaleString('ru-RU')} / 500 000`;
  }
}

$('first500000Claim')?.addEventListener('click', () => {
  if (goal500000Claimed || state.balance < goal500000) return;

  goal500000Claimed = true;
  localStorage.setItem('first500000Claimed', 'true');
missionHistoryAdd('first500000', 'FIRST 500,000 CROWNS', reward500000);
  state.balance += reward500000;

  render();
});

// =========================
// CROWN VOUCHER — DEMO
// =========================

let voucherActive = false;
let voucherDays = 0;
let voucherNextClaimAt = 0;

function updateVoucherBalance() {
  const formatted = state.balance.toLocaleString('en-US');

  $('balance').textContent = formatted;
  $('exchangeBalance').textContent = formatted;
  $('profileBalance').textContent = formatted;
  $('giftsBalance').textContent = formatted + ' CROWNS';
  $('starsBalance').textContent = formatted + ' CROWNS';
  $('storeBalance').textContent = formatted + ' CROWNS';
  $('tasksBalance').textContent = formatted + ' CROWNS';
}
// =========================
// DAILY LOGIN — DEMO
// =========================

const dailyLoginButton = $('dailyLoginClaim');
const dailyLoginStorageKey = 'shlyapa_daily_login_next';
let dailyLoginNextClaimAt =
  Number(localStorage.getItem(dailyLoginStorageKey)) || 0;

function updateDailyLogin() {
  if (!dailyLoginButton) return;

  const remaining = dailyLoginNextClaimAt - Date.now();

  if (remaining <= 0) {
    dailyLoginButton.disabled = false;
    dailyLoginButton.classList.remove('claimed');
    dailyLoginButton.textContent = 'ПОЛУЧИТЬ';
    return;
  }

  dailyLoginButton.disabled = true;
  dailyLoginButton.classList.add('claimed');

  const totalSeconds = Math.ceil(remaining / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const format = n => String(n).padStart(2, '0');

  dailyLoginButton.textContent =
    format(hours) + ':' +
    format(minutes) + ':' +
    format(seconds);
}

dailyLoginButton?.addEventListener('click', () => {
  if (Date.now() < dailyLoginNextClaimAt) return;

  state.balance += 500;

  dailyLoginNextClaimAt = Date.now() + 24 * 60 * 60 * 1000;

  localStorage.setItem(
    dailyLoginStorageKey,
    String(dailyLoginNextClaimAt)
  );

  updateVoucherBalance();
  updateDailyLogin();

  alert('Начислено 500 CROWNS!');
});

updateDailyLogin();
setInterval(updateDailyLogin, 1000);
// =========================
// ACTIVE PLAYER — DEMO
// =========================

const activePlayerButton = $('activePlayerClaim');

let activePlayerCount =
  Number(localStorage.getItem('shlyapa_active_count')) || 0;

let activePlayerNextClaimAt =
  Number(localStorage.getItem('shlyapa_active_next')) || 0;

function updateActivePlayerDisplay() {
  if (!activePlayerButton) return;

  if (activePlayerNextClaimAt > 0 &&
      Date.now() >= activePlayerNextClaimAt) {
    activePlayerNextClaimAt = 0;
    activePlayerCount = 0;

    localStorage.setItem('shlyapa_active_count', '0');
    localStorage.removeItem('shlyapa_active_next');
  }

  if (activePlayerNextClaimAt > Date.now()) {
    const remaining = activePlayerNextClaimAt - Date.now();
    const totalSeconds = Math.ceil(remaining / 1000);

    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    const format = n => String(n).padStart(2, '0');

    activePlayerButton.textContent =
      format(hours) + ':' +
      format(minutes) + ':' +
      format(seconds);

    activePlayerButton.disabled = true;
    return;
  }

  if (activePlayerCount >= 100) {
    activePlayerButton.classList.add('claimed');
    activePlayerButton.textContent = 'ПОЛУЧИТЬ';
    activePlayerButton.disabled = false;
  } else {
    activePlayerButton.textContent =
      activePlayerCount + ' / 100';

    activePlayerButton.disabled = true;
    activePlayerButton.classList.add('claimed');
  }
}

activePlayerButton?.addEventListener('click', () => {
  if (activePlayerCount < 100) return;
  if (Date.now() < activePlayerNextClaimAt) return;

  state.balance += 1000;

  activePlayerNextClaimAt =
    Date.now() + 24 * 60 * 60 * 1000;

  localStorage.setItem(
    'shlyapa_active_next',
    String(activePlayerNextClaimAt)
  );

  updateVoucherBalance();
  updateActivePlayerDisplay();

  alert('Начислено 1 000 CROWNS!');
});

updateActivePlayerDisplay();
setInterval(updateActivePlayerDisplay, 1000);
function updateVoucherDisplay() {
  const progress = (voucherDays / 30) * 100;

  $('voucherProgressText').textContent =
    voucherDays + ' / 30 ДНЕЙ';

  $('voucherProgressFill').style.width = progress + '%';

  const button = $('voucherBuy');
  const timer = $('voucherTimer');

  if (!voucherActive) {
    button.textContent = 'КУПИТЬ ЗА 10 000 CROWNS';
    button.disabled = false;
    timer.innerHTML = 'СЛЕДУЮЩАЯ НАГРАДА:<strong>ПОСЛЕ ПОКУПКИ</strong>';
    $('voucherStatus').textContent = 'ВАУЧЕР НЕ АКТИВИРОВАН';
    return;
  }

  if (voucherDays >= 30) {
    button.textContent = 'ВАУЧЕР ЗАВЕРШЁН';
    button.disabled = true;
    timer.innerHTML = 'ВСЕ НАГРАДЫ ПОЛУЧЕНЫ<strong>30 / 30</strong>';
    $('voucherStatus').textContent = 'ВАУЧЕР ЗАВЕРШЁН';
    return;
  }

  const remaining = Math.max(0, voucherNextClaimAt - Date.now());

  if (remaining > 0) {
    button.textContent = 'НАГРАДА ОЖИДАЕТСЯ';
    button.disabled = true;

    const totalSeconds = Math.ceil(remaining / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    const format = n => String(n).padStart(2, '0');

    timer.innerHTML =
      'ДО СЛЕДУЮЩЕЙ НАГРАДЫ:<strong>' +
      format(hours) + ':' +
      format(minutes) + ':' +
      format(seconds) +
      '</strong>';

    $('voucherStatus').textContent =
      'ПОЛУЧЕНО: ' + voucherDays + ' ИЗ 30';
  } else {
    button.textContent = 'ПОЛУЧИТЬ 700 CROWNS';
    button.disabled = false;

    timer.innerHTML =
      'НАГРАДА ДОСТУПНА<strong>ГОТОВО К ПОЛУЧЕНИЮ</strong>';

    $('voucherStatus').textContent =
      'ДЕНЬ ' + (voucherDays + 1) + ' ИЗ 30';
  }
}

$('voucherBuy')?.addEventListener('click', () => {

  if (!voucherActive) {
    if (state.balance < 10000) {
      alert('Недостаточно CROWNS!');
      return;
    }

    state.balance -= 10000;
    voucherActive = true;
    voucherDays = 0;
    voucherNextClaimAt = 0;

    updateVoucherBalance();
    updateVoucherDisplay();

    alert('Ваучер куплен!');
    return;
  }

  if (voucherDays >= 30) {
    return;
  }

  if (Date.now() < voucherNextClaimAt) {
    return;
  }

  state.balance += 700;
  voucherDays++;

  if (voucherDays < 30) {
    voucherNextClaimAt = Date.now() + 24 * 60 * 60 * 1000;
  }

  updateVoucherBalance();
  updateVoucherDisplay();

  alert('Начислено 700 CROWNS!');
});

updateVoucherDisplay();

setInterval(updateVoucherDisplay, 1000);
const exchangeConfig = {
  crownsPerStar: 1000,
  minimumStars: 100,
  minimumCrowns: 100000,
  giftCost: 200000
};
let tapping = false;
let playerData = null;
const effectStyles = document.createElement('style');

effectStyles.textContent = `
  .hat {
    overflow: visible !important;
  }

  .hat.tap-success .hat-image {
    animation: hatImageTap 0.22s ease;
  }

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

  @keyframes hatImageTap {
    0% { transform: translateY(0) scale(1); }
    45% { transform: translateY(-2px) scale(0.975); }
    100% { transform: translateY(0) scale(1); }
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

// =========================
// CROWN STORE — NFT COLLECTION
// =========================

const nftProducts = [
  {
    id: 'nft-001',
    name: 'GOLDEN CROWN',
    rarity: 'LEGENDARY',
    price: 50000,
    image: 'assets/nft-crown.png.PNG',
    days: 110
  },
  {
    id: 'nft-002',
    name: 'ROYAL EMBLEM',
    rarity: 'EPIC',
    price: 100000,
    image: 'assets/nft-emblem.png.PNG',
    days: 110
  },
  {
    id: 'nft-003',
    name: 'BLACK DIAMOND',
    rarity: 'RARE',
    price: 200000,
    image: 'assets/nft-diamond.png.PNG',
    days: 110
  },
  {
    id: 'nft-004',
    name: 'GOLDEN TICKET',
    rarity: 'RARE',
    price: 300000,
    image: 'assets/nft-ticket.png.PNG',
    days: 110
  },
  {
    id: 'nft-005',
    name: 'ROYAL SEAL',
    rarity: 'COMMON',
    price: 500000,
    image: 'assets/nft-seal.png.PNG',
    days: 110
  }
];

const nftStorageKey = 'shlyapa_nft_endings_v2';

let nftEndings = JSON.parse(
  localStorage.getItem(nftStorageKey) || '{}'
);

nftProducts.forEach(product => {
  if (!nftEndings[product.id]) {
    nftEndings[product.id] =
      Date.now() + 60 * 24 * 60 * 60 * 1000;
  }
});

localStorage.setItem(
  nftStorageKey,
  JSON.stringify(nftEndings)
);
// NFT OWNERSHIP — FRONTEND DEMO

const nftOwnedStorageKey = 'shlyapa_nft_owned';

let nftOwned = JSON.parse(
  localStorage.getItem(nftOwnedStorageKey) || '[]'
);

localStorage.setItem(nftStorageKey, JSON.stringify(nftEndings));

function renderNftProducts() {
  const container = $('nftProducts');
  if (!container) return;

  container.innerHTML = '';

  nftProducts.forEach(product => {
    const owned = nftOwned.includes(product.id);

    const card = document.createElement('div');
    card.className = 'store-product-card';

    card.innerHTML = `
      <div class="store-product-image">
        <img src="${product.image}" alt="${product.name}">
      </div>

      <div class="store-product-info">
        <div class="store-product-badge">${product.rarity}</div>
        <h4>${product.name}</h4>
        <p>${product.price.toLocaleString('en-US')} CROWNS</p>

        <div class="store-product-timer"
          id="timer-${product.id}"></div>

        <button
          class="store-product-action"
          data-nft-id="${product.id}"
          ${owned ? 'disabled' : ''}>
          ${owned ? '✓ OWNED' : 'PURCHASE'}
        </button>
      </div>
    `;

    container.appendChild(card);
  });

  updateNftTimers();
}
// NFT PURCHASE — FRONTEND DEMO

$('nftProducts')?.addEventListener('click', event => {
  const button = event.target.closest('[data-nft-id]');
  if (!button) return;

  const productId = button.dataset.nftId;

  const product = nftProducts.find(
    item => item.id === productId
  );

  if (!product || nftOwned.includes(productId)) return;

  if (state.balance < product.price) {
    alert(
      currentLanguage === 'ru'
        ? 'Недостаточно CROWNS для покупки.'
        : 'Not enough CROWNS for this purchase.'
    );
    return;
  }

  const confirmed = confirm(
    currentLanguage === 'ru'
      ? `Купить ${product.name} за ${product.price.toLocaleString('ru-RU')} CROWNS?`
      : `Purchase ${product.name} for ${product.price.toLocaleString('en-US')} CROWNS?`
  );

  if (!confirmed) return;

  state.balance -= product.price;

  nftOwned.push(productId);

  localStorage.setItem(
    nftOwnedStorageKey,
    JSON.stringify(nftOwned)
  );

  render();
  renderProfile();
  renderNftProducts();

  alert(
    currentLanguage === 'ru'
      ? `${product.name} успешно приобретён!`
      : `${product.name} successfully purchased!`
  );
});

function updateNftTimers() {
  nftProducts.forEach(product => {
    const timer = $('timer-' + product.id);
    if (!timer) return;

    const remaining = Math.max(
      0,
      nftEndings[product.id] - Date.now()
    );

    if (remaining <= 0) {
      timer.textContent = 'DROP ENDED';
      return;
    }

    const days = Math.floor(remaining / 86400000);
    const hours = Math.floor((remaining % 86400000) / 3600000);
    const minutes = Math.floor((remaining % 3600000) / 60000);
    const seconds = Math.floor((remaining % 60000) / 1000);

    const format = n => String(n).padStart(2, '0');

    timer.textContent =
      'ENDS IN ' + days + 'D ' +
      format(hours) + ':' +
      format(minutes) + ':' +
      format(seconds);
  });
}

renderNftProducts();
setInterval(updateNftTimers, 1000);

 // =========================
 // CROWN STORE — HAT SKINS
 // =========================

const hatSkins = [
  {
    id: 'skin-001',
    name: 'GOLDEN CLASSIC',
    price: 100000,
    image: 'assets/skin-classic.png.PNG',
    days: 7
  },
  {
    id: 'skin-002',
    name: 'ROYAL BLACK',
    price: 200000,
    image: 'assets/skin-black.png.PNG',
    days: 7
  },
  {
    id: 'skin-003',
    name: 'DIAMOND HAT',
    price: 300000,
    image: 'assets/skin-diamond.png.PNG',
    days: 7
  },
  {
    id: 'skin-004',
    name: 'IMPERIAL GOLD',
    price: 500000,
    image: 'assets/skin-imperial.png.PNG',
    days: 7
  },
  {
    id: 'skin-005',
    name: 'THE CROWN LEGEND',
    price: 1000000,
    image: 'assets/skin-legend.png.PNG',
    days: 7
  }
];

const hatSkinStorageKey = 'shlyapa_owned_skins';

let ownedHatSkins = JSON.parse(
  localStorage.getItem(hatSkinStorageKey) || '[]'
);

let equippedHatSkin =
  localStorage.getItem('shlyapa_equipped_skin') || '';

const mainHatImage = document.querySelector('#hat .hat-image');
const defaultHatImage = mainHatImage?.getAttribute('src');

function applyEquippedHatSkin() {
  if (!mainHatImage) return;

  const skin = hatSkins.find(
    item => item.id === equippedHatSkin
  );

  if (!skin) {
    mainHatImage.src = defaultHatImage;
    return;
  }

  mainHatImage.onerror = () => {
    mainHatImage.onerror = null;
    mainHatImage.src = defaultHatImage;
  };

  mainHatImage.src = skin.image;
}

function renderHatSkins() {
  const container = $('hatSkinProducts');
  if (!container) return;

  container.innerHTML = '';
const defaultEquipped = equippedHatSkin === '';

const defaultCard = document.createElement('div');
defaultCard.className = 'store-product-card';

defaultCard.innerHTML = `
  <div class="store-product-image">
    <img src="assets/hat-3d.png" alt="CLASSIC BLACK">
  </div>
  <div class="store-product-info">
    <h4>CLASSIC BLACK</h4>
    <p>FREE · БАЗОВАЯ ШЛЯПА</p>
    <div class="store-product-badge">OWNED</div>
    <button class="store-product-action" data-skin-id="default" ${defaultEquipped ? 'disabled' : ''}>
      ${defaultEquipped ? 'EQUIPPED' : 'USE'}
    </button>
  </div>
`;

container.appendChild(defaultCard);
  hatSkins.forEach(skin => {
    const owned = ownedHatSkins.includes(skin.id);
    const equipped = equippedHatSkin === skin.id;

    const card = document.createElement('div');
    card.className = 'store-product-card';

    card.innerHTML = `
      <div class="store-product-image">
        <img src="${skin.image}" alt="${skin.name}">
      </div>

      <div class="store-product-info">
        <h4>${skin.name}</h4>
        <p>${skin.price.toLocaleString('en-US')} CROWNS</p>

        <button
          class="store-product-action"
          data-skin-id="${skin.id}"
          ${equipped ? 'disabled' : ''}
        >
          ${equipped ? 'EQUIPPED' : owned ? 'EQUIP' : 'BUY'}
        </button>
      </div>
    `;

    container.appendChild(card);
  });
}

$('hatSkinProducts')?.addEventListener('click', event => {
  const button = event.target.closest('[data-skin-id]');
  if (button.dataset.skinId === 'default') {
  equippedHatSkin = '';
  localStorage.removeItem('shlyapa_equipped_skin');
  applyEquippedHatSkin();
  renderHatSkins();
  return;
}

const skin = hatSkins.find(item => item.id === button.dataset.skinId);
if (!skin) return;


  const owned = ownedHatSkins.includes(skin.id);

  if (!owned) {
    if (state.balance < skin.price) {
      alert('NOT ENOUGH CROWNS');
      return;
    }

    state.balance -= skin.price;

    ownedHatSkins.push(skin.id);

    localStorage.setItem(
      hatSkinStorageKey,
      JSON.stringify(ownedHatSkins)
    );

    render();
  }

  equippedHatSkin = skin.id;

    localStorage.setItem(
    'shlyapa_equipped_skin',
    equippedHatSkin
  );

  applyEquippedHatSkin();
  renderHatSkins();
});

renderHatSkins();
applyEquippedHatSkin();

function getEnergy() {
  const maxEnergy = Number(state.maxEnergy) || 10000;
  const currentEnergy = Number(state.energy) || 0;

  const regenDuration = 240 * 60 * 1000;
  const serverNow = Date.now() + (state.serverTimeOffset || 0);

  const updatedAt =
    Number(state.energyUpdatedAt) ||
    Number(state.updatedAt) ||
    serverNow;

  const elapsed = Math.max(0, serverNow - updatedAt);

  const regenerated = Math.floor(
    elapsed * maxEnergy / regenDuration
  );

  return Math.min(maxEnergy, currentEnergy + regenerated);
}



function render() {
  $('storeBalance').textContent =
    state.balance.toLocaleString('en-US') + ' CROWNS';

  $('balance').textContent =
    state.balance.toLocaleString('en-US');

  $('exchangeBalance').textContent =
    state.balance.toLocaleString('en-US');

  $('exchangeRate').textContent =
    `${(exchangeConfig.crownsPerStar * exchangeConfig.minimumStars).toLocaleString('en-US')} CROWNS = ${exchangeConfig.minimumStars} Stars`;

  $('exchangeGiftRate').textContent =
    `${exchangeConfig.giftCost.toLocaleString('en-US')} CROWNS = 1 Gift`;

  $('exchangeMinimum').textContent =
    `${exchangeConfig.minimumStars} Stars`;

  const energy = getEnergy();

  $('energy').textContent =
    `${energy} / ${state.maxEnergy}`;

  $('reward').textContent = state.reward;

  const bar = $('energybar');

  if (bar) {
    bar.style.width =
      `${state.maxEnergy > 0 ? energy / state.maxEnergy * 100 : 0}%`;
  }

  renderFirst10000();
  renderFirst100000();
  renderFirst500000();

  renderMissionHistory();
}



function updatePlayer(player, serverTime = null) {
  if (!player || typeof player !== 'object') {
    throw new Error('Некорректные данные игрока.');
  }

  playerData = player;

  const user = tg?.initDataUnsafe?.user;
  const myName = $('myLeaderboardName');

  if (myName) {
    myName.textContent = user?.username
      ? '@' + user.username
      : user?.first_name || 'PLAYER';
  }

  state.balance = Number(player.crowns) || 0;
  state.energy = Number(player.energy) || 0;
  state.maxEnergy = Number(player.max_energy) || 10000;
  state.reward = Number(player.tap_power) || 0.20;

  state.updatedAt = player.updated_at
    ? new Date(player.updated_at).getTime()
    : Date.now();

  state.energyUpdatedAt = player.energy_updated_at
    ? new Date(player.energy_updated_at).getTime()
    : state.updatedAt;

  if (serverTime) {
    const parsedServerTime = new Date(serverTime).getTime();

    if (Number.isFinite(parsedServerTime)) {
      state.serverTimeOffset = parsedServerTime - Date.now();
    }
  }

  render();
  renderProfile();

  const myCrowns = $('myLeaderboardCrowns');

  if (myCrowns) {
    myCrowns.textContent =
      Number(state.balance).toLocaleString('ru-RU') + ' CW';
  }
}

function renderProfile() {
  const user = tg?.initDataUnsafe?.user;

  const name = user
    ? [user.first_name, user.last_name].filter(Boolean).join(' ')
    : 'PLAYER';

  $('profileName').textContent = name || 'PLAYER';
  $('profileUsername').textContent = user?.username
    ? '@' + user.username
    : 'Username не указан';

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

  $('profileBalance').textContent =
    state.balance.toLocaleString('en-US') + ' CW';

  $('profileEnergy').textContent =
    `${getEnergy()} / ${state.maxEnergy}`;

  $('profilePower').textContent = state.reward + ' CW';

  if (playerData?.created_at) {
    const date = new Date(playerData.created_at);

    $('profileDate').textContent = date.toLocaleDateString(
      currentLanguage === 'ru' ? 'ru-RU' : 'en-US'
    );
  } else {
    $('profileDate').textContent = '—';
  }
}

function showTapEffect(event) {
  const hat = $('hat');
  const rect = hat.getBoundingClientRect();

  const x = Math.max(
    0,
    Math.min(rect.width, event.clientX - rect.left)
  );

  const y = Math.max(
    0,
    Math.min(rect.height, event.clientY - rect.top)
  );

  hat.classList.remove('tap-success');
  void hat.offsetWidth;
  hat.classList.add('tap-success');

  const reward = document.createElement('span');

  reward.className = 'tap-reward';

  reward.textContent =
    `+${Number(state.reward).toFixed(2)} CROWNS`;

  reward.style.setProperty('--tap-x', `${x}px`);
  reward.style.setProperty('--tap-y', `${y}px`);

  hat.appendChild(reward);

  reward.addEventListener(
    'animationend',
    () => reward.remove(),
    { once: true }
  );

  for (let i = 0; i < 9; i++) {
    const particle = document.createElement('span');

    particle.className = 'tap-particle';

    particle.style.setProperty('--tap-x', `${x}px`);
    particle.style.setProperty('--tap-y', `${y}px`);

    const angle = Math.PI * 2 * i / 9;
    const distance = 35 + Math.random() * 35;

    particle.style.setProperty(
      '--move-x',
      `${Math.cos(angle) * distance}px`
    );

    particle.style.setProperty(
      '--move-y',
      `${Math.sin(angle) * distance}px`
    );

    hat.appendChild(particle);

    particle.addEventListener(
      'animationend',
      () => particle.remove(),
      { once: true }
    );
  }
}



async function gameRequest(action, params = {}) {
  if (!tg?.initData) {
    throw new Error(
      'Telegram initData отсутствует. Открой игру через Telegram.'
    );
  }

  if (!action || typeof action !== 'string') {
    throw new Error('Некорректное действие API.');
  }

  let response;

  try {
    response = await fetch(GAME_API, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_KEY
      },
      body: JSON.stringify({
        ...params,
        action,
        initData: tg.initData
      })
    });
  } catch (error) {
    console.error('Ошибка соединения:', error);

    throw new Error(
      'Не удалось подключиться к серверу. Проверь соединение.'
    );
  }

  let raw;

  try {
    raw = await response.text();
  } catch (error) {
    console.error('Ошибка чтения ответа:', error);

    throw new Error('Не удалось получить ответ сервера.');
  }

  let result;

  try {
    result = JSON.parse(raw);
  } catch (error) {
    console.error('Некорректный ответ сервера:', raw);

    throw new Error(
      `Сервер вернул некорректный ответ. HTTP ${response.status}`
    );
  }

  console.log('GAME API:', action, response.status, result);

  if (
    result &&
    result.player &&
    typeof result.player === 'object'
  ) {
    updatePlayer(result.player, result.server_time);
  }

  if (!response.ok || result?.success === false) {
    const errorMessage =
      typeof result?.error === 'string'
        ? result.error
        : typeof result?.error?.message === 'string'
          ? result.error.message
          : `Ошибка сервера HTTP ${response.status}`;

    const apiError = new Error(errorMessage);

    apiError.code =
      result?.code ||
      result?.error?.code ||
      'API_ERROR';

    throw apiError;
  }

  if (!result || typeof result !== 'object') {
    throw new Error('Сервер вернул пустой или некорректный ответ.');
  }

  return result;
}

function createTapRequestId() {
  if (typeof crypto?.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  if (typeof crypto?.getRandomValues === 'function') {
    const bytes = crypto.getRandomValues(new Uint8Array(16));

    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;

    const hex = Array.from(bytes, byte =>
      byte.toString(16).padStart(2, '0')
    ).join('');

    return [
      hex.slice(0, 8),
      hex.slice(8, 12),
      hex.slice(12, 16),
      hex.slice(16, 20),
      hex.slice(20)
    ].join('-');
  }

  throw new Error('UUID generation is unavailable.');
}


async function loadPlayer() {
  try {
    const result = await gameRequest('init');

    if (!result.player) {
      throw new Error('Сервер не вернул данные игрока.');
    }

    console.log('Игрок загружен:', result.player);

  } catch (error) {
    console.error('Ошибка загрузки игрока:', error);
    alert(error.message);
  }
}


async function tapHat(event) {
  if (tapping) return;

  tapping = true;

  try {
    const requestId = createTapRequestId();

    const result = await gameRequest('tap', {
      requestId
    });

    if (!result.player) {
      throw new Error('Сервер не вернул данные игрока.');
    }

    // gameRequest уже обновляет player и интерфейс.
    // Повторно обновлять баланс здесь не нужно.

    renderFirst10000();
    renderFirst100000();
    renderFirst500000();

    showTapEffect(event);

    if (activePlayerNextClaimAt <= Date.now()) {
      activePlayerCount = Math.min(
        100,
        activePlayerCount + 1
      );

      localStorage.setItem(
        'shlyapa_active_count',
        String(activePlayerCount)
      );

      updateActivePlayerDisplay();
    }

  } catch (error) {
    console.error('Ошибка нажатия:', error);

    if (
      error.code !== 'NOT_ENOUGH_ENERGY' &&
      error.message !== 'Not enough energy'
    ) {
      alert(error.message);
    }

  } finally {
    tapping = false;
  }
}


$('hat').addEventListener('click', tapHat);

$('upgrade').addEventListener('click', () => {
  alert('Система улучшений будет подключена позже.');
});

$('join')?.addEventListener('click', () => {
  alert('Ссылка на сообщество будет добавлена позже.');
});


const homeScreen = $('homeScreen');
const wheelScreen = $('wheelScreen');
const settingsScreen = $('settingsScreen');
const profileScreen = $('profileScreen');
const exchangeScreen = $('exchangeScreen');
const giftsScreen = $('giftsScreen');
const starsScreen = $('starsScreen');
const gamesRequestScreen = $('gamesRequestScreen');
const gamesScreen = $('gamesScreen');
const tasksScreen = $('tasksScreen');
const valorScreen = $('valorScreen');
const valorNav = $('valorNav');
const leaderboardScreen = $('leaderboardScreen');
const clubScreen = $('clubScreen');
const administrationScreen = $('administrationScreen');
// ADMIN ECONOMY NAVIGATION

const adminPanelScreen = $('adminPanelScreen');
const adminEconomyScreen = $('adminEconomyScreen');

$('adminEconomyOpen')?.addEventListener('click', () => {
  adminPanelScreen.hidden = true;
  adminEconomyScreen.hidden = false;
  adminEconomyLoad();
});

$('adminEconomyBack')?.addEventListener('click', () => {
  adminEconomyScreen.hidden = true;
  adminPanelScreen.hidden = false;
});
const supportOpen = $('supportOpen');
const administrationBack = $('administrationBack');
const memberCard = $('memberCard');
const aboutScreen = $('aboutScreen');
// MEMBER BENEFITS SCREENS
const exclusiveStatusScreen = $('exclusiveStatusScreen');
const privateAccessScreen = $('privateAccessScreen');
const secretRewardsScreen = $('secretRewardsScreen');

$('exclusiveStatusOpen')?.addEventListener('click', () => {
  clubScreen.hidden = true;
  exclusiveStatusScreen.hidden = false;
});

$('privateAccessOpen')?.addEventListener('click', () => {
  clubScreen.hidden = true;
  privateAccessScreen.hidden = false;
});

$('secretRewardsOpen')?.addEventListener('click', () => {
  clubScreen.hidden = true;
  secretRewardsScreen.hidden = false;
});

$('exclusiveStatusBack')?.addEventListener('click', () => {
  exclusiveStatusScreen.hidden = true;
  clubScreen.hidden = false;
});

$('privateAccessBack')?.addEventListener('click', () => {
  privateAccessScreen.hidden = true;
  clubScreen.hidden = false;
});

$('secretRewardsBack')?.addEventListener('click', () => {
  secretRewardsScreen.hidden = true;
  clubScreen.hidden = false;
});

$('aboutOpen')?.addEventListener('click', () => {
  settingsScreen.hidden = true;
  aboutScreen.hidden = false;
});

$('aboutBack')?.addEventListener('click', () => {
  aboutScreen.hidden = true;
  settingsScreen.hidden = false;
});
$('tasksClubLink')?.addEventListener('click', () => {
  showScreen('club');
});
memberCard?.addEventListener('click', (event) => {
  if (event.target.closest('#buyMemberCard')) return;

  memberCard.classList.toggle('flipped');
});
// =========================
// ELITE PLAYER — DEMO PURCHASE
// =========================

const eliteStatusPrice = 1000000;
const eliteStatusStorageKey = 'shlyapa_elite_player';

let eliteStatusActive =
  localStorage.getItem(eliteStatusStorageKey) === 'true';

function updateEliteStatus() {
  const badge = $('elitePlayerBadge');
  const button = $('buyEliteStatus');

  if (badge) {
    badge.hidden = !eliteStatusActive;
  }

  if (button) {
    if (eliteStatusActive) {
      button.textContent = '✓ ELITE STATUS ACTIVE';
      button.disabled = true;
    } else {
      button.textContent = 'PURCHASE ELITE STATUS';
      button.disabled = false;
    }
  }
}

$('buyEliteStatus')?.addEventListener('click', () => {
  if (eliteStatusActive) return;

  if (state.balance < eliteStatusPrice) {
    alert('Недостаточно CROWNS! Нужно 1 000 000.');
    return;
  }

  state.balance -= eliteStatusPrice;
  eliteStatusActive = true;

  localStorage.setItem(eliteStatusStorageKey, 'true');

  updateVoucherBalance();
  render();
  renderProfile();
  updateEliteStatus();

  alert('Поздравляем! Вы получили статус ELITE PLAYER!');
});

updateEliteStatus();
// =========================
// MEMBER CARD — DEMO PURCHASE
// =========================

const memberCardPrice = 500000;
const memberCardStorageKey = 'shlyapa_member_card_active';
const buyMemberCardButton = $('buyMemberCard');

let memberCardActive =
  localStorage.getItem(memberCardStorageKey) === 'true';

function updateMemberCardButton() {
  if (!buyMemberCardButton) return;

  if (memberCardActive) {
    buyMemberCardButton.textContent = '✓ MEMBERSHIP ACTIVE';
    buyMemberCardButton.disabled = true;
  } else {
    buyMemberCardButton.textContent = 'PURCHASE MEMBERSHIP';
    buyMemberCardButton.disabled = false;
  }
}

buyMemberCardButton?.addEventListener('click', () => {
  if (memberCardActive) return;

  if (state.balance < memberCardPrice) {
    alert('Недостаточно CROWNS! Нужно 500 000.');
    return;
  }

  state.balance -= memberCardPrice;
  memberCardActive = true;

  localStorage.setItem(memberCardStorageKey, 'true');

  updateVoucherBalance();
  render();
  updateMemberCardButton();

  alert('Поздравляем! MEMBER CARD активирована.');
});

updateMemberCardButton();
function requireMemberCard() {
  if (memberCardActive) return true;

  alert('Для обмена необходимо приобрести MEMBER CARD за 500 000 CROWNS.');
  showScreen('club');
  return false;
}
const storeScreen = $('storeScreen');
const privateEventsButton = $('privateEventsButton');
const storeBack = $('storeBack');
const clubNav = $('clubNav');
const wheelTimer = $('wheelTimer');
const wheelCountdown = $('wheelCountdown');
const wheelCircle = document.querySelector('.wheel-circle');
let wheelRotation = 0;
let wheelIsSpinning = false;
let wheelNextSpin = Number(localStorage.getItem('wheelNextSpin')) || 0;
let wheelTimerInterval = null;

function spinWheel() {
  if (wheelIsSpinning || wheelNextSpin > Date.now()) return;
  if (!wheelCircle) return;

  const prizes = [
    { index: 0, chance: 0.10, icon: '👑', name: '10 000 CROWNS' },
    { index: 1, chance: 10, icon: '👑', name: '100 CROWNS' },
    { index: 2, chance: 10, icon: '👑', name: '300 CROWNS' },
    { index: 3, chance: 30, icon: '👑', name: '10 CROWNS' },
    { index: 4, chance: 18.86, icon: '♛', name: '0 CROWNS' },
    { index: 5, chance: 0.01, icon: '⭐', name: '200 TELEGRAM STARS' },
    { index: 6, chance: 30, icon: '👑', name: '10 CROWNS' },
    { index: 7, chance: 0.01, icon: '⭐', name: '100 TELEGRAM STARS' },
    { index: 8, chance: 1, icon: '👑', name: '1 000 CROWNS' },
    { index: 9, chance: 0.02, icon: '🎁', name: 'ПОДАРОК' }
  ];

  const random = Math.random() * 100;
  let accumulated = 0;
  let selectedPrize = prizes[0];

  for (const prize of prizes) {
    accumulated += prize.chance;
    if (random < accumulated) {
      selectedPrize = prize;
      break;
    }
  }

  wheelIsSpinning = true;
  spinButton.disabled = true;

  const fullTurns = 6;
  const targetAngle = (360 - selectedPrize.index * 36) % 360;
  const currentAngle = ((wheelRotation % 360) + 360) % 360;
  const correction = (targetAngle - currentAngle + 360) % 360;

  wheelRotation += fullTurns * 360 + correction;

  const labels = document.querySelectorAll('.wheel-sectors span');

  labels.forEach(label => {
    label.style.setProperty(
      '--counter-rotation',
      `${-wheelRotation}deg`
    );
  });

  wheelCircle.style.transform = `rotate(${wheelRotation}deg)`;

  setTimeout(() => {
    wheelIsSpinning = false;
    spinButton.disabled = false;

    startWheelCooldown();

    const overlay = $('wheelWinOverlay');
    const prizeIcon = $('wheelWinPrizeIcon');
    const prizeName = $('wheelWinPrizeName');
    const claimButton = $('wheelWinClaim');

    if (overlay && prizeIcon && prizeName) {
      prizeIcon.textContent = selectedPrize.icon;
      prizeName.textContent = selectedPrize.name;
      overlay.hidden = false;
    }

    if (claimButton && overlay) {
      claimButton.onclick = () => {
        overlay.hidden = true;
      };
    }
  }, 5000);
}

function updateWheelTimer() {
  if (!wheelTimer || !wheelCountdown) return;

  const remaining = Math.max(0, wheelNextSpin - Date.now());

  if (remaining <= 0) {
    wheelTimer.hidden = true;
    if (wheelTimerInterval) {
      clearInterval(wheelTimerInterval);
      wheelTimerInterval = null;
    }
    return;
  }

  wheelTimer.hidden = false;

  const hours = Math.floor(remaining / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);

  wheelCountdown.textContent =
    String(hours).padStart(2, '0') + ':' +
    String(minutes).padStart(2, '0') + ':' +
    String(seconds).padStart(2, '0');
}

function startWheelCooldown() {
  wheelNextSpin = Date.now() + 24 * 60 * 60 * 1000;
  localStorage.setItem('wheelNextSpin', String(wheelNextSpin));

  updateWheelTimer();

  if (wheelTimerInterval) clearInterval(wheelTimerInterval);
  wheelTimerInterval = setInterval(updateWheelTimer, 1000);
}

updateWheelTimer();

if (wheelNextSpin > Date.now()) {
  wheelTimerInterval = setInterval(updateWheelTimer, 1000);
}
const leaderboardNav = $('leaderboardNav');
const leaderboardBack = $('leaderboardBack');
const profileOpen = $('profileOpen');
const profileBack = $('profileBack');
const wheelBanner = $('wheelBanner');
const wheelBack = $('wheelBack');
const spinButton = $('spinButton');
spinButton?.addEventListener('click', spinWheel);
const settingsBack = $('settingsBack');
const exchangeBack = $('exchangeBack');


let screenTransitionTimer = null;

function showScreen(screen) {
  const screens = document.querySelectorAll(
    '.app [id$="Screen"]'
  );

  const target = document.getElementById(screen + 'Screen');

  if (!target) return;

  clearTimeout(screenTransitionTimer);

  screens.forEach(item => {
    item.classList.remove('screen-exit');
  });

  const current = Array.from(screens).find(
    item => !item.hidden && item !== target
  );

  if (current) {
    current.classList.add('screen-exit');
  }

  screenTransitionTimer = setTimeout(() => {
    screens.forEach(item => {
      item.hidden = item !== target;
      item.classList.remove('screen-exit');
    });

    target.hidden = false;
  }, current ? 180 : 0);

  homeNav?.classList.toggle('active', screen === 'home');
  clubNav?.classList.toggle('active', screen === 'club');
  tasksNav?.classList.toggle('active', screen === 'tasks');
  valorNav?.classList.toggle('active', screen === 'valor');

  exchangeNav?.classList.toggle(
    'active',
    screen === 'exchange' ||
    screen === 'gifts' ||
    screen === 'stars'
  );

  settingsNav?.classList.toggle(
    'active',
    screen === 'settings' || screen === 'profile'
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
// ADMIN PANEL NAVIGATION

const adminPanelOpen = document.getElementById('adminPanelOpen');
const adminPanelBack = document.getElementById('adminPanelBack');

adminPanelOpen?.addEventListener('click', () => {
  showScreen('adminPanel');
});

adminPanelBack?.addEventListener('click', () => {
  showScreen('settings');
});
// ADMIN PANEL — SECTION NAVIGATION

const adminPlayersOpen = document.getElementById('adminPlayersOpen');
const adminRequestsOpen = document.getElementById('adminRequestsOpen');
const adminEconomyOpen = document.getElementById('adminEconomyOpen');
const adminTasksOpen = document.getElementById('adminTasksOpen');

const adminPlayersBack = document.getElementById('adminPlayersBack');
const adminRequestsBack = document.getElementById('adminRequestsBack');
const adminEconomyBack = document.getElementById('adminEconomyBack');
const adminTasksBack = document.getElementById('adminTasksBack');

adminPlayersOpen?.addEventListener('click', () => {
  showScreen('adminPlayers');
});

adminRequestsOpen?.addEventListener('click', () => {
  showScreen('adminRequests');
});

adminEconomyOpen?.addEventListener('click', () => {
  showScreen('adminEconomy');
});

adminTasksOpen?.addEventListener('click', () => {
  showScreen('adminTasks');
});
// ADMIN ADVERTISING NAVIGATION

const adminAdvertisingOpen =
  document.getElementById('adminAdvertisingOpen');

const adminAdvertisingBack =
  document.getElementById('adminAdvertisingBack');

adminAdvertisingOpen?.addEventListener('click', () => {
  showScreen('adminAdvertising');
});

adminAdvertisingBack?.addEventListener('click', () => {
  showScreen('adminPanel');
});

adminPlayersBack?.addEventListener('click', () => {
  showScreen('adminPanel');
});

adminRequestsBack?.addEventListener('click', () => {
  showScreen('adminPanel');
});

adminEconomyBack?.addEventListener('click', () => {
  showScreen('adminPanel');
});

adminTasksBack?.addEventListener('click', () => {
  showScreen('adminPanel');
});


// SCREEN NAVIGATION

wheelBanner?.addEventListener('click', () => showScreen('wheel'));
wheelBack?.addEventListener('click', () => showScreen('home'));

homeNav?.addEventListener('click', () => showScreen('home'));

tasksNav?.addEventListener('click', () => {
  $('tasksBalance').textContent =
    state.balance.toLocaleString('en-US') + ' CROWNS';

  showScreen('tasks');
});

valorNav?.addEventListener('click', () => {
  showScreen('valor');
});

exchangeNav?.addEventListener('click', () => {
  $('exchangeBalance').textContent =
    state.balance.toLocaleString('en-US');

  showScreen('exchange');
});


 // VALOR CHART — SMOOTH DYNAMIC INDEX

const valorData = {
  '1H': {
    points: [42, 48, 44, 55, 51, 62, 58, 70, 65, 78, 73, 85]
  },
  '24H': {
    points: [30, 38, 35, 48, 43, 55, 50, 64, 59, 72, 68, 85]
  },
  '7D': {
    points: [25, 32, 38, 35, 48, 55, 53, 64, 72, 68, 78, 85]
  },
  '30D': {
    points: [25, 35, 30, 45, 40, 55, 50, 65, 60, 75, 70, 85]
  }
};

let valorCurrent = 1.024;
const valorStart = 1.024;
let valorActivePeriod = '1H';

let valorDisplayPoints = [...valorData['1H'].points];
let valorAnimationFrame = null;

function valorEase(t) {
  return t * t * (3 - 2 * t);
}


function valorDraw(points, price) {
  const line = $('valorLine');
  const tip = $('valorTip');
  const area = $('valorArea');
  const priceElement = $('valorPrice');
  const changeElement = $('valorChange');

  if (!line || !tip || !area || !priceElement || !changeElement) return;

  const width = 320;
  const height = 140;
  const range = 100;

  const coordinates = points.map((value, index) => ({
    x: index * (width / (points.length - 1)),
    y: 128 - (value / range) * 116
  }));

  let path = `M ${coordinates[0].x} ${coordinates[0].y}`;

  for (let i = 1; i < coordinates.length; i++) {
    const current = coordinates[i];
    path += ` L ${current.x} ${current.y}`;
  }

let historyPath = `M ${coordinates[0].x} ${coordinates[0].y}`;

for (let i = 1; i < coordinates.length - 1; i++) {
  historyPath += ` L ${coordinates[i].x} ${coordinates[i].y}`;
}

line.setAttribute('d', historyPath);
const lastPoint = coordinates[coordinates.length - 1];
const previousPoint = coordinates[coordinates.length - 2];

tip.setAttribute(
  'd',
  `M ${previousPoint.x} ${previousPoint.y} L ${lastPoint.x} ${lastPoint.y}`
);
  area.setAttribute(
    'd',
    `${path} L ${width} ${height} L 0 ${height} Z`
  );

  priceElement.textContent = price.toFixed(3);

  const percent = ((price / valorStart) - 1) * 100;

  changeElement.textContent =
    `${percent >= 0 ? '+' : ''}${percent.toFixed(2)}%`;

  changeElement.style.color =
    percent < 0 ? '#e06b6b' : '#d9b45e';
}


function valorAnimate(targetPoints, targetPrice, duration = 1400) {
  if (valorAnimationFrame) {
    cancelAnimationFrame(valorAnimationFrame);
  }

  const startPoints = [...valorDisplayPoints];
  const startPrice = valorCurrent;
  const startTime = performance.now();

  function frame(now) {
    const progress = Math.min((now - startTime) / duration, 1);
    const eased = valorEase(progress);

    valorDisplayPoints = startPoints.map((value, index) =>
      value + (targetPoints[index] - value) * eased
    );

    const price =
      startPrice + (targetPrice - startPrice) * eased;

    valorDraw(valorDisplayPoints, price);

    if (progress < 1) {
      valorAnimationFrame = requestAnimationFrame(frame);
    } else {
      valorCurrent = targetPrice;
      valorDisplayPoints = [...targetPoints];
      valorAnimationFrame = null;
    }
  }

  valorAnimationFrame = requestAnimationFrame(frame);
}

function renderValor(period = valorActivePeriod) {
  const data = valorData[period];
  if (!data) return;

  valorActivePeriod = period;

  document.querySelectorAll('.valor-period').forEach(button => {
    button.classList.toggle(
      'active',
      button.dataset.period === period
    );
  });

  valorAnimate(data.points, valorCurrent, 900);
}

document.querySelectorAll('.valor-period').forEach(button => {
  button.addEventListener('click', () => {
    renderValor(button.dataset.period);
  });
});


// GENTLE TIP MOVEMENT

setInterval(() => {
  const data = valorData[valorActivePeriod];
  if (!data || valorAnimationFrame) return;

  const lastIndex = valorDisplayPoints.length - 1;
  const startTip = valorDisplayPoints[lastIndex];

  const movement = (Math.random() - 0.48) * 5;

  const targetTip = Math.max(
    15,
    Math.min(85, startTip + movement)
  );

  const startPrice = valorCurrent;

  const priceMovement = (Math.random() - 0.48) * 0.0008;

  const targetPrice = Math.max(
    0.950,
    Math.min(1.100, startPrice * (1 + priceMovement))
  );

  const startTime = performance.now();
  const duration = 9000;

  function animateTip(now) {
    const progress = Math.min(
      (now - startTime) / duration,
      1
    );

    const eased = valorEase(progress);

    // Меняем только последнюю точку
    valorDisplayPoints[lastIndex] =
      startTip + (targetTip - startTip) * eased;

    const currentPrice =
      startPrice + (targetPrice - startPrice) * eased;

    valorDraw(valorDisplayPoints, currentPrice);

    if (progress < 1) {
      valorAnimationFrame = requestAnimationFrame(animateTip);
    } else {
      valorDisplayPoints[lastIndex] = targetTip;
      data.points[lastIndex] = targetTip;

      valorCurrent = targetPrice;
      valorAnimationFrame = null;

      valorDraw(valorDisplayPoints, valorCurrent);
    }
  }

  valorAnimationFrame = requestAnimationFrame(animateTip);

}, 10000);


valorDraw(valorDisplayPoints, valorCurrent);

renderValor('1H');

const giftsBack = $('giftsBack');
const exchangeGifts = $('exchangeGifts');
const starsBack = $('starsBack');
const exchangeStars = $('exchangeStars');
const exchangeGames = $('exchangeGames');
const gamesBack = $('gamesBack');
exchangeStars?.addEventListener('click', () => {
  $('starsBalance').textContent =
    state.balance.toLocaleString('en-US') + ' CROWNS';

  showScreen('stars');
});
exchangeGames?.addEventListener('click', () => {
  $('gamesBalance').textContent =
    state.balance.toLocaleString('en-US') + ' CROWNS';

  showScreen('games');
});

gamesBack?.addEventListener('click', () => {
  showScreen('exchange');
});
const gamesRequestBack = $('gamesRequestBack');

gamesRequestBack?.addEventListener('click', () => {
  showScreen('games');
});
$('gameRequestSubmit')?.addEventListener('click', () => {
    if (!requireMemberCard()) return;
  const playerId = $('gamePlayerId').value.trim();

  if (!selectedGamePackage) {
    alert('Сначала выбери пакет!');
    return;
  }

  if (!playerId) {
    alert('Введи свой игровой ID!');
    return;
  }

  const config = gameConfigs[selectedGame];

  alert(
    'Заявка подготовлена!\n\n' +
    'Игра: ' + config.title + '\n' +
    'Количество: ' + selectedGamePackage.amount + ' ' + config.currency + '\n' +
    'Стоимость: ' + selectedGamePackage.price.toLocaleString('en-US') + ' CROWNS\n' +
    'Игровой ID: ' + playerId
  );
});
let selectedGame = '';
let selectedGamePackage = null;

const gameConfigs = {
  roblox: {
    title: 'ROBLOX',
    currency: 'ROBUX'
  },
  freefire: {
    title: 'FREE FIRE',
    currency: 'DIAMONDS'
  },
  standoff: {
    title: 'STANDOFF 2',
    currency: 'GOLD'
  }
};

document.querySelectorAll('.game-option').forEach(button => {
  button.addEventListener('click', () => {
    selectedGame = button.dataset.game;

    const config = gameConfigs[selectedGame];
    if (!config) return;

    selectedGamePackage = null;

    $('gamesRequestTitle').textContent = config.title;
    $('gamesRequestBalance').textContent =
      state.balance.toLocaleString('en-US') + ' CROWNS';

    $('gamePlayerId').value = '';
    $('gameOrderSummary').textContent = 'Выбери пакет';

    $('gamePackages').innerHTML = '';

    [100, 200, 500, 1000].forEach(amount => {
      const price = amount * 1000;

      const packageButton = document.createElement('button');
      packageButton.className = 'exchange-option';
      packageButton.textContent =
        `${amount} ${config.currency} — ${price.toLocaleString('en-US')} CROWNS`;

      packageButton.addEventListener('click', () => {
        selectedGamePackage = { amount, price };
  document.querySelectorAll('#gamePackages .exchange-option')
    .forEach(item => item.classList.remove('selected'));

  packageButton.classList.add('selected');
        $('gameOrderSummary').textContent =
          `${amount} ${config.currency} за ${price.toLocaleString('en-US')} CROWNS`;
      });

      $('gamePackages').appendChild(packageButton);
    });

    showScreen('gamesRequest');
  });
});
starsBack?.addEventListener('click', () => showScreen('exchange'));
const starsAmount = $('starsAmount');

starsAmount?.addEventListener('input', () => {
  const amount = Math.max(0, Math.floor(Number(starsAmount.value) || 0));
  const cost = amount * 1000;

  $('starsCost').textContent =
    cost.toLocaleString('en-US') + ' CROWNS';
});
$('starsRequest')?.addEventListener('click', () => {
    if (!requireMemberCard()) return;
  const amount = Math.floor(Number(starsAmount.value) || 0);
  const cost = amount * 1000;

  if (amount < 100) {
    alert('Минимальный обмен — 100 Stars');
    return;
  }

  if (state.balance < cost) {
    alert('Недостаточно CROWNS для этого обмена');
    return;
  }

  const history = $('starsHistoryList');
  const item = document.createElement('div');

  item.className = 'gift-history-item';

  const details = document.createElement('div');

  const stars = document.createElement('b');
  stars.textContent = `${amount} Telegram Stars`;

  const crowns = document.createElement('small');
  crowns.textContent = `${cost.toLocaleString('en-US')} CROWNS`;

  const date = document.createElement('small');
  date.textContent = new Date().toLocaleString('ru-RU');

  const status = document.createElement('span');
  status.className = 'gift-history-status';
  status.textContent = 'ПРЕДПРОСМОТР';

  details.append(stars, crowns, date);
  item.append(details, status);

  history.querySelector('.gift-history-empty')?.remove();
  history.prepend(item);

  alert('Предпросмотр заявки создан. Реальная отправка пока не подключена.');
});
exchangeGifts?.addEventListener('click', () => {
  $('giftsBalance').textContent =
    state.balance.toLocaleString('en-US') + ' CROWNS';

  $('giftAnimation').hidden = true;

  showScreen('gifts');
});

giftsBack?.addEventListener('click', () => showScreen('exchange'));


document.querySelectorAll('.gift-level').forEach(button => {
  button.addEventListener('click', () => {
    if (!requireMemberCard()) return;

    const cost = Number(button.dataset.cost);

    if (state.balance < cost) {
      alert('Недостаточно CROWNS для этого уровня');
      return;
    }

    const animation = $('giftAnimation');
    const icon = animation.querySelector('.gift-animation-icon');
    const title = animation.querySelector('h3');
    const description = animation.querySelector('p');
    const history = $('giftHistoryList');

    const level = button.querySelector('b').textContent;
    const date = new Date().toLocaleString('ru-RU');

    animation.hidden = false;

    icon.textContent = '🎁';
    title.textContent = 'ВАШ УРОВЕНЬ ВЫБРАН';

    description.textContent =
      `Уровень: ${level}. Стоимость: ${cost.toLocaleString('en-US')} CROWNS. ` +
      'Подарок выбирает администрация. Это предварительный просмотр, не отправленная заявка.';

    const item = document.createElement('div');
    item.className = 'gift-history-item';

    item.innerHTML = `
      <div>
        <b>${level}</b>
        <small>${cost.toLocaleString('en-US')} CROWNS</small>
        <small>${date}</small>
      </div>
      <span class="gift-history-status">ПРЕДПРОСМОТР</span>
    `;

    history.querySelector('.gift-history-empty')?.remove();
    history.prepend(item);

    animation.scrollIntoView({
      behavior: 'smooth',
      block: 'center'
    });
  });
});

exchangeBack?.addEventListener('click', () => showScreen('home'));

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

  return amount.toLocaleString('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function setLeaderboardPodiumPlace(selector, player, fallbackName) {
  const place = document.querySelector(selector);

  if (!place) return;

  const nameElement = place.querySelector('.podium-name');
  const crownsElement = place.querySelector('.podium-crowns');

  if (nameElement) {
    const username = player?.username
      ? String(player.username).replace(/^@/, '')
      : '';

    nameElement.textContent = username
      ? '@' + username
      : fallbackName;
  }

  if (crownsElement) {
    crownsElement.textContent = player
      ? formatLeaderboardCrowns(player.crowns) + ' CROWNS'
      : '0.00 CROWNS';
  }
}

function renderLeaderboardPodium() {
  setLeaderboardPodiumPlace(
    '.podium-place.second',
    leaderboardPlayers[1],
    'PLAYER 2'
  );

  setLeaderboardPodiumPlace(
    '.podium-place.first',
    leaderboardPlayers[0],
    'PLAYER 1'
  );

  setLeaderboardPodiumPlace(
    '.podium-place.third',
    leaderboardPlayers[2],
    'PLAYER 3'
  );
}

function renderLeaderboardMyPosition(me) {
  if (myLeaderboardName) {
    const username = me?.username
      ? String(me.username).replace(/^@/, '')
      : '';

    myLeaderboardName.textContent = username
      ? '@' + username
      : 'PLAYER';
  }

  if (myLeaderboardRank) {
    myLeaderboardRank.textContent =
      me?.rank === null || me?.rank === undefined
        ? '—'
        : String(me.rank);
  }

  if (myLeaderboardCrowns) {
    myLeaderboardCrowns.textContent =
      formatLeaderboardCrowns(me?.crowns) + ' CW';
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

  const username = player.username
    ? String(player.username).replace(/^@/, '')
    : '';

  name.textContent = username
    ? '@' + username
    : 'PLAYER';

  const member = document.createElement('small');
  member.textContent = 'MEMBER';

  identity.append(name, member);

  const crowns = document.createElement('strong');

  crowns.appendChild(
    document.createTextNode(
      formatLeaderboardCrowns(player.crowns) + ' '
    )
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

  leaderboardPlayers.slice(3).forEach(player => {
    leaderboardList.appendChild(
      createLeaderboardRow(player)
    );
  });

  if (leaderboardPlayers.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'leaderboard-empty';
    empty.textContent = 'Пока нет игроков в этом рейтинге.';
    leaderboardList.appendChild(empty);
  }

  if (leaderboardHasMore) {
    const loadMore = document.createElement('button');

    loadMore.type = 'button';
    loadMore.className = 'leaderboard-load-more';
    loadMore.textContent = leaderboardIsLoading
      ? 'LOADING...'
      : 'LOAD MORE';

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
  append = false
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
    showLeaderboardMessage('LOADING...');
  } else {
    renderLeaderboard();
  }

  const offset = append
    ? leaderboardPlayers.length
    : 0;

  try {
    const result = await gameRequest('get_leaderboard', {
      period,
      limit: leaderboardPageSize,
      offset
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
        'Сервер вернул ответ лидерборда неправильного формата.'
      );
    }

    const validPlayers = result.players.every(player =>
      player &&
      typeof player === 'object' &&
      Number.isFinite(Number(player.rank)) &&
      player.crowns !== undefined
    );

    if (!validPlayers) {
      throw new Error(
        'В списке лидерборда обнаружены некорректные данные.'
      );
    }

    const sortedPlayers = result.players
      .slice()
      .sort((a, b) => Number(a.rank) - Number(b.rank));

    leaderboardPlayers = append
      ? leaderboardPlayers.concat(sortedPlayers)
      : sortedPlayers;

    leaderboardHasMore =
      result.pagination.has_more === true &&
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
        'Не удалось загрузить рейтинг. Попробуй ещё раз.'
      );

      const retryButton = document.createElement('button');

      retryButton.type = 'button';
      retryButton.className = 'leaderboard-load-more';
      retryButton.textContent = 'RETRY';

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
  loadLeaderboard(leaderboardCurrentPeriod);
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
document.querySelectorAll('.leaderboard-period').forEach(button => {
  button.addEventListener('click', () => {
    const period = button.dataset.period;

    if (!['week', 'month', 'all'].includes(period)) {
      return;
    }

    document.querySelectorAll('.leaderboard-period').forEach(item => {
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
    join: 'ВСТУПИТЬ В СООБЩЕСТВО ↗',
    balance: 'ВАШ БАЛАНС',
    crowns: 'КОРОНЫ',
    energy: '⚡ ЭНЕРГИЯ',
    tap: 'НАЖМИ НА ШЛЯПУ',
    hint: 'НАЖИМАЙ И ПОЛУЧАЙ CROWNS',
    wheelSmall: 'КОЛЕСО УДАЧИ',
    wheelTitle: 'Колесо удачи',
    wheelText: 'Испытай удачу и забери награду',
    spinNow: 'КРУТИТЬ ↗',
    wheelHeading: 'ИСПЫТАЙ СВОЮ УДАЧУ',
    spin: 'КРУТИТЬ',
    wheelDescription: 'Крути колесо и выигрывай CROWNS',
    back: '← НАЗАД',
    home: 'ГЛАВНАЯ',
    tasks: 'ЗАДАНИЯ',
    exchange: 'ОБМЕН',
    exchangeTitle: 'ОБМЕН',
exchangeDescription: 'Обменивай CROWNS на награды',
availableExchange: 'ДОСТУПНЫЙ ОБМЕН',
starsDescription: 'Обмен CROWNS на Telegram Stars',
giftsDescription: 'Обмен CROWNS на подарки',
exchangeRateTitle: 'КУРС ОБМЕНА',
currentRate: 'Текущий курс',
minimumExchange: 'Минимальный обмен',
requestHistory: 'ИСТОРИЯ ЗАЯВОК',
emptyHistory: 'История обменов пока пуста',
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
    notifications: 'УВЕДОМЛЕНИЯ',
    notificationsDescription: 'Игровые уведомления',
    information: 'ИНФОРМАЦИЯ',
    support: 'ПОДДЕРЖКА',
    supportDescription: 'Связаться с поддержкой',
    about: 'О SHLYAPACOIN',
    aboutDescription: 'Информация о проекте',
    on: 'ВКЛ',
    off: 'ВЫКЛ'
  },

  en: {
    join: 'JOIN COMMUNITY ↗',
    balance: 'YOUR BALANCE',
    crowns: 'CROWNS',
    energy: '⚡ ENERGY',
    tap: 'TAP THE HAT',
    hint: 'TAP TO EARN CROWNS',
    wheelSmall: 'LUCKY WHEEL',
    wheelTitle: 'Lucky Wheel',
    wheelText: 'Try your luck and win a reward',
    spinNow: 'SPIN NOW ↗',
    wheelHeading: 'TRY YOUR LUCK',
    spin: 'SPIN',
    wheelDescription: 'Spin the wheel and win CROWNS',
    back: '← BACK',
    home: 'HOME',
    tasks: 'TASKS',
    exchange: 'EXCHANGE',
    exchangeTitle: 'EXCHANGE',
exchangeDescription: 'Exchange CROWNS for rewards',
availableExchange: 'AVAILABLE EXCHANGE',
starsDescription: 'Exchange CROWNS for Telegram Stars',
giftsDescription: 'Exchange CROWNS for gifts',
exchangeRateTitle: 'EXCHANGE RATE',
currentRate: 'Current rate',
minimumExchange: 'Minimum exchange',
requestHistory: 'REQUEST HISTORY',
emptyHistory: 'Exchange history is empty',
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
    notifications: 'NOTIFICATIONS',
    notificationsDescription: 'Game notifications',
    information: 'INFORMATION',
    support: 'SUPPORT',
    supportDescription: 'Contact support',
    about: 'ABOUT SHLYAPACOIN',
    aboutDescription: 'Project information',
    on: 'ON',
    off: 'OFF'
  }
};

function setText(selector, value) {
  const element = document.querySelector(selector);
  if (element) element.textContent = value;
}


function applyLanguage() {
  const t = translations[currentLanguage];

  document.documentElement.lang = currentLanguage;

  setText('.join', t.join);
  setText('.stats > div:first-child small', t.balance);
  setText('.stats > div:first-child span', t.crowns);
  setText('.energy small', t.energy);
  setText('.hint', t.hint);

  const tapnote = document.querySelector('.tapnote');
  if (tapnote) {
    const textNode = [...tapnote.childNodes].find(node => node.nodeType === 3);
    if (textNode) textNode.textContent = t.tap + ' ';
  }

  setText('.wheel-banner-text small', t.wheelSmall);
  setText('.wheel-banner-text b', t.wheelTitle);
  setText('.wheel-banner-text span', t.wheelText);
  setText('.wheel-banner-text strong', t.spinNow);

  setText('.wheel-heading small', 'THE CROWN CLUB');
  setText('.wheel-heading h2', 'LUCKY WHEEL');
  setText('.wheel-heading p', t.wheelHeading);
  setText('#spinButton', t.spin);
  setText('.wheel-description', t.wheelDescription);
  setText('#wheelBack', t.back);
  setText('#settingsBack', t.back);
  setText('#exchangeBack', t.back);

  setText('#exchangeScreen .settings-heading h2', t.exchangeTitle);
  setText('#exchangeScreen .settings-heading p', t.exchangeDescription);

  const exchangeCards = document.querySelectorAll('#exchangeScreen .settings-card');
  const exchangeTitles = [
    t.balance,
    t.availableExchange,
    t.exchangeRateTitle,
    t.requestHistory
  ];

  exchangeCards.forEach((card, index) => {
    const heading = card.querySelector(':scope > small');
    if (heading && exchangeTitles[index]) {
      heading.textContent = exchangeTitles[index];
    }
  });

  setText('#exchangeStars p', t.starsDescription);
  setText('#exchangeGifts p', t.giftsDescription);
  setText('#exchangeHistory p', t.emptyHistory);

  const exchangeRows = document.querySelectorAll('#exchangeScreen .settings-item');
  const exchangeRowTexts = [
    t.currentRate,
    t.minimumExchange
  ];

  exchangeRows.forEach((row, index) => {
    const title = row.querySelector('b');
    if (title && exchangeRowTexts[index]) {
      title.textContent = exchangeRowTexts[index];
    }
  });

  const navTexts = [
  t.home,
  t.tasks,
  t.exchange,
  'CLUB',
  'VALOR'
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
    [t.notifications, t.notificationsDescription],
    [t.support, t.supportDescription],
    [t.about, t.aboutDescription]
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
}


langRu?.addEventListener('click', () => {
  currentLanguage = 'ru';
  localStorage.setItem('shlyapa_language', 'ru');
  applyLanguage();
});

langEn?.addEventListener('click', () => {
  currentLanguage = 'en';
  localStorage.setItem('shlyapa_language', 'en');
  applyLanguage();
});

// SOUND AND NOTIFICATIONS

const soundToggle = $('soundToggle');
const notificationsToggle = $('notificationsToggle');

let soundEnabled = localStorage.getItem('shlyapa_sound') === 'true';
let notificationsEnabled = localStorage.getItem('shlyapa_notifications') === 'true';

function updateToggleLabels() {
  const t = translations[currentLanguage];

  if (soundToggle) {
    soundToggle.textContent = soundEnabled ? t.on : t.off;
    soundToggle.classList.toggle('enabled', soundEnabled);
  }

  if (notificationsToggle) {
    notificationsToggle.textContent = notificationsEnabled ? t.on : t.off;
    notificationsToggle.classList.toggle('enabled', notificationsEnabled);
  }
}

soundToggle?.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  localStorage.setItem('shlyapa_sound', String(soundEnabled));
  updateToggleLabels();
});

notificationsToggle?.addEventListener('click', () => {
  notificationsEnabled = !notificationsEnabled;
  localStorage.setItem('shlyapa_notifications', String(notificationsEnabled));
  updateToggleLabels();
});

applyLanguage();
showScreen('home');

setInterval(render, 1000);

// VALOR LISTING COUNTDOWN

(function () {
  const targetDate = new Date('2027-11-27T00:00:00+03:00').getTime();

  function updateListingCountdown() {
    const daysElement = document.getElementById('countDays');
    const hoursElement = document.getElementById('countHours');
    const minutesElement = document.getElementById('countMinutes');
    const secondsElement = document.getElementById('countSeconds');

    if (!daysElement || !hoursElement || !minutesElement || !secondsElement) {
      return;
    }

    let remaining = Math.max(0, targetDate - Date.now());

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
  setInterval(updateListingCountdown, 1000);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) updateListingCountdown();
  });
})();



// ADMIN ADVERTISING — CAMPAIGN MANAGER
// ADVERTISING FORM HELPERS

function adGetValue(id) {
  const element = document.getElementById(id);
  return element ? element.value.trim() : '';
}

function adSetValue(id, value) {
  const element = document.getElementById(id);
  if (!element) return;

  element.value = value ?? '';
}
function adSaveCampaigns() {
  localStorage.setItem(
    'shlyapa_ad_campaigns',
    JSON.stringify(adCampaigns)
  );
}
// ADVERTISING CAMPAIGNS — STATS

function adUpdateStats() {
  const total = adCampaigns.length;

  const active = adCampaigns.filter(
    item => item.status === 'active'
  ).length;

  const paused = adCampaigns.filter(
    item => item.status === 'paused'
  ).length;

  const impressions = adCampaigns.reduce(
    (sum, item) => sum + Number(item.impressions || 0),
    0
  );

  const clicks = adCampaigns.reduce(
    (sum, item) => sum + Number(item.clicks || 0),
    0
  );

  const totalElement = document.getElementById('adTotalCampaigns');
  const activeElement = document.getElementById('adActiveCampaigns');
  const pausedElement = document.getElementById('adPausedCampaigns');
  const impressionsElement = document.getElementById('adTotalImpressions');
  const clicksElement = document.getElementById('adTotalClicks');

  if (totalElement) totalElement.textContent = total;
  if (activeElement) activeElement.textContent = active;
  if (pausedElement) pausedElement.textContent = paused;
  if (impressionsElement) impressionsElement.textContent = impressions;
  if (clicksElement) clicksElement.textContent = clicks;
}
// ADVERTISING CAMPAIGNS STORAGE

let adCampaigns = [];

try {
  const savedCampaigns = JSON.parse(
    localStorage.getItem('shlyapa_ad_campaigns') || '[]'
  );

  adCampaigns = Array.isArray(savedCampaigns)
    ? savedCampaigns
    : [];

} catch (error) {
  adCampaigns = [];
}
// ADMIN ADVERTISING — RENDER CAMPAIGNS

function adRenderCampaigns() {
  const list = document.getElementById('adCampaignList');

  if (!list) return;

  list.replaceChildren();

  adCampaigns.forEach((campaign, index) => {
    const card = document.createElement('div');
    card.className = 'settings-card ad-campaign-card';

    const title = document.createElement('h3');
    title.textContent = campaign.name || 'UNTITLED CAMPAIGN';

    const description = document.createElement('p');
    description.textContent = campaign.description || '';

    const status = document.createElement('p');
    status.textContent = `STATUS: ${campaign.status || 'paused'}`;

    const type = document.createElement('p');
    type.textContent = `TYPE: ${(campaign.type || 'banner').toUpperCase()}`;

    const placement = document.createElement('p');
    placement.textContent = `PLACEMENT: ${(campaign.placement || 'home').toUpperCase()}`;

    const actions = document.createElement('div');
    actions.className = 'ad-campaign-actions';

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.dataset.action = 'toggle';
    toggle.dataset.index = index;
    toggle.textContent =
      campaign.status === 'active' ? 'PAUSE' : 'ACTIVATE';

    const edit = document.createElement('button');
    edit.type = 'button';
    edit.dataset.action = 'edit';
    edit.dataset.index = index;
    edit.textContent = 'EDIT';

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.dataset.action = 'delete';
    remove.dataset.index = index;
    remove.textContent = 'DELETE';

    actions.append(toggle, edit, remove);
    card.append(title, description, status, type, placement, actions);
    list.appendChild(card);
  });

  if (typeof adUpdateStats === 'function') {
    adUpdateStats();
  }

  if (typeof adRenderHome === 'function') {
    adRenderHome();
  }

  if (typeof adRenderPartnerMissions === 'function') {
    adRenderPartnerMissions();
  }
    if (typeof adRenderClub === 'function') {
    adRenderClub();
  }

  if (typeof adRenderStore === 'function') {
    adRenderStore();
  }
  if (typeof adRenderSpecialChallenges === 'function') {
  adRenderSpecialChallenges();
}
  if (typeof adSaveCampaigns === 'function') {
  adSaveCampaigns();
}

}
// UNIVERSAL ADVERTISING ENGINE

window.adImpressionsTracked =
  window.adImpressionsTracked || new WeakSet();

window.adVideoObserver =
  window.adVideoObserver || (
    'IntersectionObserver' in window
      ? new IntersectionObserver(entries => {

    entries.forEach(entry => {
      const element = entry.target;

      if (element.classList.contains('home-ad-card')) {
        const campaign = element._adCampaign;

        if (
          entry.isIntersecting &&
          entry.intersectionRatio >= 0.5 &&
          campaign &&
          !window.adImpressionsTracked.has(campaign)
        ) {
          window.adImpressionsTracked.add(campaign);

          campaign.impressions =
            Number(campaign.impressions || 0) + 1;

          adSaveCampaigns();
          adUpdateStats();
        }
      }

      if (element.tagName === 'VIDEO') {
        if (
          entry.isIntersecting &&
          entry.intersectionRatio >= 0.5 &&
          !document.hidden
        ) {
          element.play().catch(() => {});
        } else {
          element.pause();
        }
      }
    });

        }, {
          threshold: 0.5
        })
      : {
          observe: element => {
            if (element.tagName === 'VIDEO' && !document.hidden) {
              element.play().catch(() => {});
            }
          },
          unobserve: element => {
            if (element.tagName === 'VIDEO') {
              element.pause();
            }
          }
        }
  );


function adRenderPlacement(placement, wrapperId, contentId) {
  const wrapper = document.getElementById(wrapperId);
  const content = document.getElementById(contentId);

  if (!wrapper || !content) return;

  content.querySelectorAll('video').forEach(video => {
    video.pause();
    window.adVideoObserver.unobserve(video);
  });

  content.querySelectorAll('.home-ad-card').forEach(card => {
    window.adVideoObserver.unobserve(card);
  });

  content.replaceChildren();

  const now = Date.now();

  const campaigns = adCampaigns.filter(campaign => {
    if (campaign.status !== 'active') return false;

    if (
      String(campaign.placement || '').toLowerCase() !== placement
    ) return false;

    if (campaign.start && now < new Date(campaign.start).getTime()) {
      return false;
    }

    if (campaign.end && now > new Date(campaign.end).getTime()) {
      return false;
    }

    const limit = Number(campaign.limit) || 0;

    if (limit > 0 &&
        Number(campaign.impressions || 0) >= limit) {
      return false;
    }

    return true;
  });

  if (!campaigns.length) {
    wrapper.hidden = true;
    return;
  }

  campaigns.forEach(campaign => {
    const card = document.createElement('div');
    card.className = 'settings-card home-ad-card';
    card._adCampaign = campaign;

    const sponsor = document.createElement('small');
    sponsor.textContent =
      'SPONSORED · ' + (campaign.advertiser || 'PARTNER');

    const title = document.createElement('h3');
    title.textContent = campaign.name || 'PARTNER OFFER';

    const description = document.createElement('p');
    description.textContent = campaign.description || '';

    card.append(sponsor, title, description);

    if (campaign.media) {
      const isVideo =
        String(campaign.type || '').toLowerCase() === 'video';

      const media = document.createElement(
        isVideo ? 'video' : 'img'
      );

      media.className = 'home-ad-media';
      media.src = campaign.media;

      if (isVideo) {
        media.controls = false;
        media.autoplay = true;
        media.muted = true;
        media.defaultMuted = true;
        media.loop = true;
        media.playsInline = true;
        media.preload = 'auto';

        media.setAttribute('autoplay', '');
        media.setAttribute('muted', '');
        media.setAttribute('loop', '');
        media.setAttribute('playsinline', '');

        media.style.pointerEvents = 'none';

        media.addEventListener('contextmenu', event => {
          event.preventDefault();
        });

        window.adVideoObserver.observe(media);
      } else {
        media.alt = campaign.name || 'Advertisement';
      }

      card.append(media);
    }

    if (campaign.link) {
      const link = document.createElement('a');

      link.className = 'home-ad-link';
      link.href = campaign.link;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'LEARN MORE ↗';

      link.addEventListener('click', () => {
        campaign.clicks = Number(campaign.clicks || 0) + 1;
        adSaveCampaigns();
        adUpdateStats();
      });

      card.append(link);
    }

    content.append(card);
    window.adVideoObserver.observe(card);
  });

  wrapper.hidden = false;
}
// SPECIAL CHALLENGES ADVERTISING

function adRenderSpecialChallenges() {
  adRenderPlacement(
    'specialchallenges',
    'specialChallengesAdvertising',
    'specialChallengesAdContent'
  );
}

// UNIVERSAL VIDEO VISIBILITY CONTROL

if (!window.adVideoVisibilityHandler) {
  window.adVideoVisibilityHandler = () => {
    document.querySelectorAll(
      '#homeAdContent video, #clubAdContent video, #storeAdContent video, #partnerMissionsList video'
    ).forEach(video => {
      if (document.hidden) {
        video.pause();
      } else {
        window.adVideoObserver.unobserve(video);
        window.adVideoObserver.observe(video);
      }
    });
  };

  document.addEventListener(
    'visibilitychange',
    window.adVideoVisibilityHandler
  );
}
// HOME ADVERTISING RENDERER

function adRenderHome() {
  adRenderPlacement(
    'home',
    'homeAdvertising',
    'homeAdContent'
  );
}
function adRenderClub() {
  adRenderPlacement(
    'club',
    'clubAdvertising',
    'clubAdContent'
  );
}

function adRenderStore() {
  adRenderPlacement(
    'store',
    'storeAdvertising',
    'storeAdContent'
  );
}


function adRenderPartnerMissions() {
  const list = document.getElementById('partnerMissionsList');
  if (!list) return;

  list.replaceChildren();

  const now = Date.now();
  const goal = 10;

  const missions = adCampaigns.filter(campaign => {
    if (campaign.status !== 'active') return false;
    if (String(campaign.placement || '').toLowerCase() !== 'challenges') return false;
    if (campaign.start && now < new Date(campaign.start).getTime()) return false;
    if (campaign.end && now > new Date(campaign.end).getTime()) return false;

const limit = Number(campaign.limit) || 0;

if (
  limit > 0 &&
  Number(campaign.impressions || 0) >= limit
) return false;

return true;
  });

  if (!missions.length) {
    const empty = document.createElement('p');
    empty.textContent = 'Новых партнёрских заданий пока нет.';
    list.append(empty);
    return;
  }

  missions.forEach(campaign => {
    const card = document.createElement('div');
    card.className = 'settings-card partner-mission-card';

    const storageKey = 'shlyapa_mission_views_' + campaign.id;
    const claimedKey = 'shlyapa_mission_claimed_' + campaign.id;

    const views = Number(localStorage.getItem(storageKey)) || 0;
    const progress = Math.min(views, goal);
    const isVideo = String(campaign.type || '').toLowerCase() === 'video';
    const isClaimed = localStorage.getItem(claimedKey) === 'true';
    const isCompleted = progress >= goal;

    const sponsor = document.createElement('small');
    sponsor.textContent = 'PARTNER · ' + (campaign.advertiser || 'SHLYAPACOIN');

    const title = document.createElement('h3');
    title.textContent = campaign.name || 'PARTNER MISSION';

    const description = document.createElement('p');
    description.textContent = campaign.description || '';

    const requirements = document.createElement('p');
    requirements.textContent =
      campaign.missionDetails || 'Посмотри рекламное видео полностью 10 раз.';

    card.append(sponsor, title, description, requirements);

    if (campaign.media) {
      const media = document.createElement(isVideo ? 'video' : 'img');

      media.className = 'home-ad-media';
      media.src = campaign.media;

      if (isVideo) {
        media.controls = false;
        media.autoplay = true;
        media.muted = true;
        media.defaultMuted = true;
        media.loop = false;
        media.playsInline = true;
        media.preload = 'auto';

        media.setAttribute('autoplay', '');
        media.setAttribute('muted', '');
        media.setAttribute('playsinline', '');

        media.style.pointerEvents = 'none';

        media.addEventListener('contextmenu', event => {
          event.preventDefault();
        });

        media.addEventListener('ended', () => {
          const currentViews =
            Number(localStorage.getItem(storageKey)) || 0;

          if (currentViews >= goal) return;
          if (localStorage.getItem(claimedKey) === 'true') return;

          localStorage.setItem(storageKey, String(currentViews + 1));
          adRenderPartnerMissions();
        });

        window.adVideoObserver.observe(media);
      } else {
        media.alt = campaign.name || 'Advertisement';
      }

      card.append(media);
    }

    const reward = document.createElement('div');
    reward.className = 'home-ad-title';
    reward.textContent =
      '+' + (Number(campaign.reward) || 0).toLocaleString('ru-RU') +
      ' CROWNS';

    card.append(reward);

    if (isVideo) {
      const progressLabel = document.createElement('p');
      progressLabel.className = 'mission-progress-label';
      progressLabel.textContent = 'COMPLETED VIEWS: ' + progress + ' / ' + goal;
      card.append(progressLabel);

      const progressBar = document.createElement('div');
      progressBar.style.cssText =
        'height:8px;background:#29251d;border-radius:20px;overflow:hidden;margin:10px 0 16px;';

      const fill = document.createElement('div');
      fill.style.cssText =
        'height:100%;width:' + (progress / goal * 100) +
        '%;background:linear-gradient(90deg,#b68b3d,#f0d28b);transition:width .4s ease;';

      progressBar.append(fill);
      card.append(progressBar);

      const status = document.createElement('p');
      status.className = 'mission-status';

      if (isClaimed) {
        status.textContent = 'REWARD CLAIMED — DEMO ONLY';
      } else if (isCompleted) {
        status.textContent = 'MISSION COMPLETED — REWARD READY';
      } else {
        status.textContent =
          'Посмотри видео до конца, чтобы засчитать просмотр.';
      }

      card.append(status);

      const claimButton = document.createElement('button');
      claimButton.className = 'home-ad-link mission-claim-button';
      claimButton.type = 'button';

      if (isClaimed) {
        claimButton.textContent = 'REWARD CLAIMED';
        claimButton.disabled = true;
      } else if (isCompleted) {
        claimButton.textContent = 'CLAIM REWARD';
        claimButton.addEventListener('click', () => {
          localStorage.setItem(claimedKey, 'true');
          adRenderPartnerMissions();
        });
      } else {
        claimButton.textContent = 'WATCH VIDEO · ' + progress + '/' + goal;
        claimButton.disabled = true;
      }

      card.append(claimButton);

      const demoNote = document.createElement('small');
      demoNote.className = 'mission-demo-note';
      demoNote.textContent = 'DEMO MODE · CROWNS are not credited yet.';
      card.append(demoNote);

    } else {
      const notice = document.createElement('p');
      notice.textContent =
        'Для задания с подсчётом просмотров необходимо рекламное видео.';
      card.append(notice);
    }

    if (campaign.link) {
      const link = document.createElement('a');
      link.className = 'home-ad-link';
      link.href = campaign.link;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'OPEN PARTNER ↗';
      card.append(link);
    }

    list.append(card);
  });
}

// CREATE CAMPAIGN — EVENT DELEGATION

document.addEventListener('click', event => {
  const createButton = event.target.closest('#adCampaignCreate');

  if (!createButton) return;

  event.preventDefault();

  const name = adGetValue('adCampaignName');

  if (!name) {
    alert('Введите название рекламной кампании.');
    return;
  }

  const description = adGetValue('adCampaignDescription');
  const type = adGetValue('adCampaignType');
  const media = adGetValue('adCampaignMedia');
  const link = adGetValue('adCampaignLink');
  const placement = adGetValue('adCampaignPlacement');
  const start = adGetValue('adCampaignStart');
  const end = adGetValue('adCampaignEnd');
  const limit = adGetValue('adCampaignImpressionLimit');
  const advertiser = adGetValue('adCampaignAdvertiser');
const missionDetails =
  adGetValue('adCampaignMissionDetails');

const reward =
  Number(adGetValue('adCampaignReward')) || 0;
  if (start && end && new Date(end) <= new Date(start)) {
    alert('Дата окончания должна быть позже даты начала.');
    return;
  }

  if (limit && Number(limit) < 0) {
    alert('Лимит показов не может быть отрицательным.');
    return;
  }

  const editingId = createButton.dataset.editingId;
  const existing = editingId
    ? adCampaigns.find(item => item.id === editingId)
    : null;

  const campaign = {
  id: editingId || String(Date.now()),
  name,
  description,
  type,
  media,
  link,
  placement,
  start,
  end,
  limit,
  advertiser,
  missionDetails,
  reward,
  impressions: existing
    ? Number(existing.impressions || 0)
    : 0,
  clicks: existing
    ? Number(existing.clicks || 0)
    : 0,
  status: existing?.status || 'paused'
};

  if (existing) {
    Object.assign(existing, campaign);
  } else {
    adCampaigns.unshift(campaign);
  }

  delete createButton.dataset.editingId;
  createButton.textContent = 'CREATE CAMPAIGN';

  [
    'adCampaignName',
    'adCampaignDescription',
    'adCampaignMedia',
    'adCampaignLink',
    'adCampaignStart',
    'adCampaignEnd',
        'adCampaignImpressionLimit',
    'adCampaignAdvertiser',
    'adCampaignMissionDetails',
    'adCampaignReward'
  ].forEach(id => adSetValue(id, ''));

  adRenderCampaigns();

  document.getElementById('adCreateCard')
    ?.classList.remove('ad-form-open');

  const toggle = document.getElementById('adCreateToggle');
  if (toggle) {
    toggle.innerHTML = '<span>＋</span> CREATE NEW CAMPAIGN';
  }

  alert(existing
    ? 'Кампания обновлена.'
    : 'Кампания добавлена в черновики.');
});

// CAMPAIGN ACTIONS — FIXED

document.addEventListener('click', event => {
  const button = event.target.closest(
    '#adCampaignList button[data-action]'
  );

  if (!button) return;

  const index = Number(button.dataset.index);

  if (!Number.isInteger(index) || !adCampaigns[index]) return;

  const campaign = adCampaigns[index];

  if (button.dataset.action === 'toggle') {
    campaign.status =
      campaign.status === 'active' ? 'paused' : 'active';

    adRenderCampaigns();
  }

  if (button.dataset.action === 'delete') {
    if (!confirm('Удалить эту рекламную кампанию?')) return;

    adCampaigns.splice(index, 1);
    adRenderCampaigns();
  }

  if (button.dataset.action === 'edit') {
    [
      ['adCampaignName', campaign.name],
      ['adCampaignDescription', campaign.description],
      ['adCampaignType', campaign.type],
      ['adCampaignMedia', campaign.media],
      ['adCampaignLink', campaign.link],
      ['adCampaignPlacement', campaign.placement],
      ['adCampaignStart', campaign.start],
      ['adCampaignEnd', campaign.end],
      ['adCampaignImpressionLimit', campaign.limit],
      ['adCampaignAdvertiser', campaign.advertiser],
      ['adCampaignMissionDetails', campaign.missionDetails],
      ['adCampaignReward', campaign.reward]
    ].forEach(([id, value]) => adSetValue(id, value));

    const createButton =
      document.getElementById('adCampaignCreate');

    if (createButton) {
      createButton.dataset.editingId = campaign.id;
      createButton.textContent = 'SAVE CHANGES';
    }

    document.getElementById('adCreateCard')
      ?.classList.add('ad-form-open');

    document.getElementById('adCreateToggle')
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
});

adRenderCampaigns();
// ADVERTISING FORM TOGGLE — FINAL

document.addEventListener('click', function(event) {
  const toggle = event.target.closest('#adCreateToggle');

  if (!toggle) return;

  event.preventDefault();

  const form = document.getElementById('adCreateCard');

  if (!form) {
    alert('CAMPAIGN FORM NOT FOUND');
    return;
  }

  const isOpen = !form.classList.contains('ad-form-open');

  form.classList.toggle('ad-form-open', isOpen);

  toggle.innerHTML = isOpen
    ? '<span>−</span> CLOSE CAMPAIGN FORM'
    : '<span>＋</span> CREATE NEW CAMPAIGN';

  console.log('FORM OPEN:', isOpen);
});

// ADMIN PLAYERS — SEARCH VALIDATION

const adminPlayerSearchInput = document.getElementById('adminPlayerSearch');
const adminPlayerSearchButton = document.getElementById('adminPlayerSearchButton');
const adminPlayerResult = document.getElementById('adminPlayerResult');

adminPlayerSearchButton?.addEventListener('click', () => {
  const telegramId = adminPlayerSearchInput?.value.trim();

  if (!telegramId) {
    alert('Введи Telegram ID игрока.');
    return;
  }

  if (!/^\d+$/.test(telegramId)) {
    alert('Telegram ID должен содержать только цифры.');
    return;
  }

  if (adminPlayerResult) {
    adminPlayerResult.innerHTML = `
      <small>PLAYER PROFILE</small>

      <div class="admin-player-empty">
        <div class="admin-player-avatar">♛</div>

        <h3>SERVER CONNECTION REQUIRED</h3>

        <p>
          Telegram ID: ${telegramId}
        </p>

        <p>
          Поиск игроков станет доступен
          после подключения серверной функции.
        </p>
      </div>
    `;
  }
});


loadPlayer();


// COMMUNITY TASK — OPEN TELEGRAM CHANNEL

const communityJoinButton = $('communityJoinButton');

if (communityJoinButton) {
  communityJoinButton.addEventListener('click', () => {
    const channelLink = 'https://t.me/shlyapacoin_channel';

    if (tg?.openTelegramLink) {
      tg.openTelegramLink(channelLink);
    } else {
      window.open(channelLink, '_blank');
    }
  });
}

// COMMUNITY TASK — CLAIM BUTTON

(() => {
  const claimButton = document.getElementById('communityClaimButton');

  if (!claimButton) return;

  const storageKey = 'shlyapa_community_reward_claimed';

  function updateButton() {
    const claimed = localStorage.getItem(storageKey) === 'true';

    claimButton.textContent = claimed
      ? 'ПОЛУЧЕНО ✓'
      : 'ПОЛУЧИТЬ';

    claimButton.disabled = claimed;
    claimButton.classList.toggle('claimed', claimed);
  }

  updateButton();

  claimButton.addEventListener('click', () => {
    if (localStorage.getItem(storageKey) === 'true') return;

    localStorage.setItem(storageKey, 'true');

    updateButton();
  });
})();
// RETURN TO SETTINGS FROM PRIVACY POLICY
const requestedScreen = new URLSearchParams(window.location.search).get('screen');

if (requestedScreen === 'settings') {
  showScreen('settings');
  window.history.replaceState({}, document.title, window.location.pathname);
}









