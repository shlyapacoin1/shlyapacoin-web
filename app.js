
const SUPABASE_URL = 'https://djhzcmaeygxbwkdyftxm.supabase.co';
const SUPABASE_KEY = 'sb_publishable_THliToLHdXT1jnRInfaong_FaEBt_N8';

const GAME_API = `${SUPABASE_URL}/functions/v1/game-api`;

const $ = id => document.getElementById(id);

const tg = window.Telegram?.WebApp;
tg?.ready();

let state = {
  balance: 0,
  energy: 100,
  reward: 1,
  maxEnergy: 100,
  updatedAt: Date.now()
};

let tapping = false;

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

function getEnergy() {
  const elapsed = Math.max(0, Date.now() - state.updatedAt);
  const regenerated = Math.floor(elapsed / 60000);

  return Math.min(state.maxEnergy, state.energy + regenerated);
}

function render() {
  $('balance').textContent = state.balance.toLocaleString('en-US');

  const energy = getEnergy();

  $('energy').textContent = `${energy} / ${state.maxEnergy}`;
  $('reward').textContent = state.reward;

  const bar = $('energybar');

  if (bar) {
    bar.style.width = `${state.maxEnergy > 0 ? energy / state.maxEnergy * 100 : 0}%`;
  }
}

function updatePlayer(player) {
  state.balance = Number(player.crowns);
  state.energy = Number(player.energy);
  state.maxEnergy = Number(player.max_energy);
  state.reward = Number(player.tap_power);
  state.updatedAt = new Date(player.updated_at).getTime();

  render();
}

function showTapEffect(event) {
  const hat = $('hat');
  const rect = hat.getBoundingClientRect();

  const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
  const y = Math.max(0, Math.min(rect.height, event.clientY - rect.top));

  hat.classList.remove('tap-success');
  void hat.offsetWidth;
  hat.classList.add('tap-success');

  const reward = document.createElement('span');

  reward.className = 'tap-reward';
  reward.textContent = `+${state.reward} CROWN`;
  reward.style.setProperty('--tap-x', `${x}px`);
  reward.style.setProperty('--tap-y', `${y}px`);

  hat.appendChild(reward);

  reward.addEventListener('animationend', () => reward.remove(), { once: true });

  for (let i = 0; i < 9; i++) {
    const particle = document.createElement('span');

    particle.className = 'tap-particle';
    particle.style.setProperty('--tap-x', `${x}px`);
    particle.style.setProperty('--tap-y', `${y}px`);

    const angle = Math.PI * 2 * i / 9;
    const distance = 35 + Math.random() * 35;

    particle.style.setProperty('--move-x', `${Math.cos(angle) * distance}px`);
    particle.style.setProperty('--move-y', `${Math.sin(angle) * distance}px`);

    hat.appendChild(particle);

    particle.addEventListener('animationend', () => particle.remove(), { once: true });
  }
}

async function gameRequest(action) {
  if (!tg?.initData) {
    throw new Error('Telegram initData отсутствует. Открой игру через Telegram.');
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
        action,
        initData: tg.initData
      })
    });
  } catch (error) {
    console.error('Ошибка соединения:', error);
    throw new Error('Не удалось подключиться к серверу. Проверь соединение.');
  }

  const raw = await response.text();

  let result;

  try {
    result = JSON.parse(raw);
  } catch {
    console.error('Некорректный ответ:', raw);
    throw new Error(`Сервер вернул некорректный ответ. HTTP ${response.status}`);
  }

  console.log('GAME API:', action, response.status, result);

  if (!response.ok) {
    if (result.player) updatePlayer(result.player);

    throw new Error(
      result.error || `Ошибка сервера HTTP ${response.status}`
    );
  }

  return result;
}

async function loadPlayer() {
  try {
    const result = await gameRequest('init');

    if (!result.player) {
      throw new Error('Сервер не вернул данные игрока.');
    }

    updatePlayer(result.player);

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
    const result = await gameRequest('tap');

    if (result.player) {
      updatePlayer(result.player);
    }

    showTapEffect(event);

  } catch (error) {
    console.error('Ошибка нажатия:', error);

    if (error.message !== 'Not enough energy') {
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

$('join').addEventListener('click', () => {
  alert('Ссылка на сообщество будет добавлена позже.');
});
const homeScreen = $('homeScreen');
const wheelScreen = $('wheelScreen');
const wheelBanner = $('wheelBanner');
const wheelBack = $('wheelBack');
const homeNav = $('homeNav');

wheelBanner?.addEventListener('click', () => {
  homeScreen.hidden = true;
  wheelScreen.hidden = false;
});

wheelBack?.addEventListener('click', () => {
  wheelScreen.hidden = true;
  homeScreen.hidden = false;
});

homeNav?.addEventListener('click', () => {
  wheelScreen.hidden = true;
  homeScreen.hidden = false;
});
setInterval(render, 1000);

loadPlayer();



