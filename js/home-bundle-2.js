// js/utils.js
// Мелкие утилиты: $id, модалки, clamp, экранирование, тосты.
'use strict';

/* =========================================================================
   УТИЛИТЫ
   ========================================================================= */
function $id(id) { return document.getElementById(id); }
const modalTriggers = new WeakMap();
function modalTabStops(el) {
  return [...el.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex="0"]')]
    .filter(item => item.tabIndex >= 0 && !item.closest('[inert]') && item.getClientRects().length);
}
function showModal(id) {
  const el = $id(id);
  if (!el.classList.contains('hidden')) return;
  el.classList.remove('hidden');
  if (el.querySelector('[data-keyboard-modal]')) {
    modalTriggers.set(el, document.activeElement);
    modalTabStops(el)[0]?.focus({ preventScroll: true });
  }
}
function hideModal(id) {
  const el = $id(id);
  el.classList.add('hidden');
  const trigger = modalTriggers.get(el);
  modalTriggers.delete(el);
  if (trigger?.getClientRects().length) trigger.focus({ preventScroll: true });
}
document.addEventListener('keydown', (event) => {
  const modal = [...document.querySelectorAll('.modal-overlay:not(.hidden)')].at(-1);
  if (!modal?.querySelector('[data-keyboard-modal]')) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    const cancel = modal.querySelector('#onlineCancelBtn, #charCardBackBtn, #charSetupBackBtn');
    if (cancel?.getClientRects().length) cancel.click();
    else hideModal(modal.id);
  } else if (event.key === 'Tab') {
    const stops = modalTabStops(modal);
    const first = stops[0];
    const last = stops.at(-1);
    const outside = !stops.includes(document.activeElement);
    if (outside || document.activeElement === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }
});
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function stripMarkdown(text) {
  return String(text ?? '')
    .replace(/```[\s\S]*?```/g, m => m.replace(/```/g, '').trim())
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/_(.+?)_/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .trim();
}
// Провайдер иногда вставляет в ответ модели одиночный перевод строки в случайное
// место — посреди слова («белые т\nратят») или перед пробелом («на\n f5»). Текст
// показывается с сохранением переносов, и абзац рвётся. Убираем только такие
// переносы: абзацы (\n\n), пункты списков и строки с заглавной буквы остаются.
function fixStrayLineBreaks(text) {
  return String(text ?? '')
    // «слово \nслово» — пробел уже стоит перед переносом
    .replace(/([ \t])\r?\n(?![\r\n])/g, '$1')
    // «слово\n слово» — пробел после переноса, и это не пункт списка
    .replace(/([^\r\n])\r?\n(?= (?![-*+•] |\d+[.)] ))/g, '$1')
    // «сло\nво», «пешку\n, а» — перенос перед строчной буквой или знаком препинания
    .replace(/(\S)\r?\n(?=[a-zа-яё,.;:!?)»])/g, '$1');
}
function isHomeCellOccupied(row, col) {
  if (!figureState) return false;
  for (const enemy of figureState.enemies) {
    if (enemy.row === row && enemy.col === col) return true;
  }
  return false;
}
function showConnectionBanner(text) {
  $id('connectionBannerText').textContent = text;
  $id('connectionBanner').classList.remove('hidden');
  playSound('error');
}
function hideConnectionBanner() {
  $id('connectionBanner').classList.add('hidden');
}
// Тост — строчка из бланка записи партии: номер «хода» и сообщение.
// Номер — счётчик сообщений за сессию, как ходы в бланке.
let toastMoveNumber = 0;
function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toastMoveNumber += 1;
  toast.querySelector('.toast-no').textContent = `${toastMoveNumber}.`;
  toast.querySelector('.toast-text').textContent = message;
  clearTimeout(toast._hideTimer);
  clearTimeout(toast._removeTimer);
  // Новый тост поверх ещё видимого — заново «кладём» карточку
  toast.classList.remove('show');
  toast.classList.remove('hidden');
  void toast.offsetWidth;
  toast.classList.add('show');
  toast._hideTimer = setTimeout(() => {
    toast.classList.remove('show');
    toast._removeTimer = setTimeout(() => toast.classList.add('hidden'), 450);
  }, 3200);
}
function onHomeVisibilityChange() {
  homePageVisible = !document.hidden;

  if (!figureState) return;

  if (homePageVisible) {
    startEnemySpawner();
  } else {
    stopEnemySpawner();
  }
}

;
// js/vk.js
// chesai как мини-приложение VK (vk.com/app54890301).
// VK открывает https://chesai.ru/ во фрейме и добавляет к адресу параметры запуска
// (vk_app_id, vk_user_id, vk_platform, sign…). По ним понимаем, что мы внутри VK:
//  - «Поделиться» идёт через окна VK (сообщение, стена, история) вместо системного;
//  - ссылки на партию и персонажа ведут в мини-приложение: vk.com/app<ID>#g=… / #c=…;
//  - покупок нет: правила VK не разрешают внешнюю оплату в мини-приложениях;
//  - установка как PWA и браузерные push-уведомления внутри VK не нужны — прячем.
// Грузится сразу после utils.js, до модулей, которые разбирают ?g= и ?c=.
'use strict';

const VK_APP_ID = 54890301;
const VK_APP_URL = `https://vk.com/app${VK_APP_ID}`;
const IS_VK = (() => {
  const params = new URLSearchParams(location.search);
  if (params.get('vk_app_id') === String(VK_APP_ID)) {
    try { sessionStorage.setItem('chessIsVk', '1'); } catch (e) { /* без хранилища — только по адресу */ }
    return true;
  }
  try { return sessionStorage.getItem('chessIsVk') === '1'; } catch (e) { return false; }
})();

// Ссылка vk.com/app<ID>#g=abc передаёт во фрейм хэш #g=abc. Переносим g и c из хэша
// в обычные параметры — дальше их разбирают js/share.js и js/online.js как на сайте.
(function moveLaunchParamsFromHash() {
  const hash = new URLSearchParams(location.hash.slice(1));
  const params = new URLSearchParams(location.search);
  let moved = false;
  for (const key of ['g', 'c']) {
    const value = hash.get(key);
    if (value && !params.has(key)) { params.set(key, value); moved = true; }
  }
  if (!moved) return;
  history.replaceState(history.state, '', `${location.pathname}?${params.toString()}`);
})();

// Ссылка, которую отправляем другу: внутри VK — в мини-приложение, на сайте — на сайт.
function appLink(param, id) {
  if (IS_VK) return `${VK_APP_URL}#${param}=${id}`;
  return `${appHomeLink()}?${param}=${id}`;
}
function appHomeLink() {
  if (IS_VK) return VK_APP_URL;
  if (document.documentElement.hasAttribute('data-mobile-app')) return 'https://chesai.ru/';
  return `${location.origin}${location.pathname.replace(/index\.html$/, '')}`;
}

// VK Bridge нужен только внутри VK, на сайте его не грузим.
// Промис отдаёт window.vkBridge или null (не VK, файл не загрузился).
const vkBridgeReady = !IS_VK ? Promise.resolve(null) : new Promise((resolve) => {
  const script = document.createElement('script');
  script.src = 'vendor/vk-bridge-2.15.11.min.js';
  script.onload = () => resolve(window.vkBridge || null);
  script.onerror = () => resolve(null);
  document.head.appendChild(script);
});

async function vkSend(method, params) {
  const bridge = await vkBridgeReady;
  if (!bridge) throw new Error('not in VK');
  return bridge.send(method, params);
}

// Отмена в окне VK приходит ошибкой с error_data.error_reason / error_code 4
function vkCancelled(e) {
  const data = e && e.error_data;
  return !!data && (data.error_code === 4 || /cancel|denied/i.test(String(data.error_reason || '')));
}

// «Поделиться» внутри VK. files — картинка итога: публикуем историей, иначе — ссылкой.
// Возвращает то же, что shareOrCopy: 'shared' | 'cancelled' | 'failed'.
async function vkShare({ url, files }) {
  if (files && files[0]) {
    try {
      const blob = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(files[0]);
      });
      await vkSend('VKWebAppShowStoryBox', {
        background_type: 'image',
        blob,
        attachment: { text: 'go_to', type: 'url', url },
      });
      return 'shared';
    } catch (e) {
      if (vkCancelled(e)) return 'cancelled';
      // Истории недоступны (например, VK на компьютере) — делимся ссылкой
    }
  }
  try {
    await vkSend('VKWebAppShare', { link: url });
    return 'shared';
  } catch (e) {
    return vkCancelled(e) ? 'cancelled' : 'failed';
  }
}

// Автоматический вход по аккаунту VK: сервер (функция vk-launch) проверяет подпись
// параметров запуска и выдаёт одноразовый токен, по которому Supabase создаёт сессию.
// Аккаунт тот же, что при входе через VK ID на сайте. Уже вошли — ничего не делаем.
let vkAutoLoginStarted = false;
async function vkAutoLogin() {
  if (!IS_VK || vkAutoLoginStarted) return;
  vkAutoLoginStarted = true;
  try {
    const { data: { session } } = await sb.auth.getSession();
    if (session) return;
    const launch = new URLSearchParams(location.search);
    if (!launch.get('sign')) return; // параметры запуска потерялись (перезагрузка без них)
    let name = '';
    try {
      const user = await vkSend('VKWebAppGetUserInfo');
      name = [user.first_name, user.last_name].filter(Boolean).join(' ');
    } catch (e) { /* имя не обязательно */ }
    const { data, error } = await sb.functions.invoke('vk-launch', { body: { params: launch.toString(), name } });
    if (error || !data || !data.token_hash) { console.warn('Автовход VK не удался:', error || data); return; }
    const { error: otpError } = await sb.auth.verifyOtp({ token_hash: data.token_hash, type: 'magiclink' });
    if (otpError) { console.warn('Автовход VK: сессия не выдана', otpError.message); return; }
    trackGoal(data.created ? 'vk_signup' : 'vk_login');
  } catch (e) {
    console.warn('Автовход VK не удался:', e);
  }
}

if (IS_VK) {
  document.documentElement.classList.add('is-vk');
  trackGoal('vk_launch', { platform: new URLSearchParams(location.search).get('vk_platform') || '' });
  vkSend('VKWebAppInit').catch(() => {});
  // Тёмная шапка и светлые значки статус-бара — под тёмный главный экран
  vkSend('VKWebAppSetViewSettings', { status_bar_style: 'light', action_bar_color: '#141414' }).catch(() => {});
}

;
// js/theme.js
// Тёмная/светлая тема и SVG-фигуры доски.
'use strict';

/* =========================================================================
   ТЁМНАЯ ТЕМА
   ========================================================================= */
// Сменились тема или акцентный цвет — то, что рисуется на canvas (снегопад),
// само CSS-переменные не подхватит и перечитывает цвета по этому событию.
const PALETTE_CHANGED_EVENT = 'chesai:palette-changed';

function applyTheme(theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  localStorage.setItem('chessTheme', theme);
  document.dispatchEvent(new Event(PALETTE_CHANGED_EVENT));
  const icon = $id('settingsThemeIcon');
  const label = $id('settingsThemeLabel');
  if (icon) icon.innerHTML = achievementIconSvg(theme === 'dark' ? 'moon' : 'sun');
  if (label) label.textContent = theme === 'dark' ? t('Тёмная') : t('Светлая');
}
(function initTheme() {
  const saved = localStorage.getItem('chessTheme') || 'dark';
  applyTheme(saved);
})();
function toggleTheme() {
  const isDark = document.documentElement.classList.contains('dark');
  applyTheme(isDark ? 'light' : 'dark');
}

/* =========================================================================
   ФИГУРЫ ДОСКИ (SVG)
   ========================================================================= */
// Собственный набор в духе Стаунтона: формы нарисованы в квадрате 100×100,
// одни на обе стороны — цвета подставляет buildPieceSvg. Каждая фигура
// собрана из частей с заливкой и обводкой, поэтому стыки частей сами
// становятся прорисовкой. Класс d — линия цветом обводки, e — точка (глаз).
// Раньше были символы шрифта: на Windows, Android и iOS они выглядели по-разному.
const PIECE_BASE = '<path d="M26 78 H74 Q78 78 78 82 V88 H22 V82 Q22 78 26 78 Z"/>';
const PIECE_SHAPES = {
  P: '<path d="M41 48 Q45 54 44 61 Q42 70 32 78 H68 Q58 70 56 61 Q55 54 59 48 Z"/>' +
    '<rect x="36" y="43" width="28" height="6" rx="3"/><circle cx="50" cy="31" r="11.5"/>',
  R: '<path d="M35 44 H65 L62 72 H38 Z"/><rect x="32" y="71" width="36" height="7" rx="2"/>' +
    '<rect x="32" y="39" width="36" height="6" rx="2"/>' +
    '<path d="M30 16 H38 V22 H45 V16 H55 V22 H62 V16 H70 V34 Q70 39 65 39 H35 Q30 39 30 34 Z"/>',
  B: '<path d="M43 54 Q47 63 42 70 L36 78 H64 L58 70 Q53 63 57 54 Z"/><rect x="37" y="48" width="26" height="6" rx="3"/>' +
    '<path d="M50 15 C40 23 35 33 38 42 Q40 48 50 48 Q60 48 62 42 C65 33 60 23 50 15 Z"/>' +
    '<circle cx="50" cy="12" r="4"/><path class="d" d="M55 25 L46 37"/>',
  N: '<path d="M66 78 C71 64 72 48 66 34 C62 24 56 19 48 17 L46 9 L40 18 C33 23 26 34 22 46 Q20 53 27 55 ' +
    'L35 52 Q41 50 45 46 C46 55 38 63 36 70 L34 78 Z"/>' +
    '<circle class="e" cx="40" cy="30" r="2.6"/><circle class="e" cx="26.5" cy="47" r="1.4"/>' +
    '<path class="d" d="M55 21 C63 31 65 50 61 70"/>',
  Q: '<path d="M39 60 Q45 68 40 72 L34 78 H66 L60 72 Q55 68 61 60 Z"/><rect x="33" y="54" width="34" height="6" rx="3"/>' +
    '<path d="M26 30 L35 54 H65 L74 30 L62 42 L63 24 L54 40 L50 21 L46 40 L37 24 L38 42 Z"/>' +
    '<circle cx="26" cy="27" r="4"/><circle cx="37" cy="21" r="4"/><circle cx="50" cy="17" r="4"/>' +
    '<circle cx="63" cy="21" r="4"/><circle cx="74" cy="27" r="4"/>',
  K: '<path d="M39 58 Q45 66 40 72 L34 78 H66 L60 72 Q55 66 61 58 Z"/><rect x="33" y="52" width="34" height="6" rx="3"/>' +
    '<path d="M50 24 C40 24 30 26 30 34 Q30 43 36 52 H64 Q70 43 70 34 C70 26 60 24 50 24 Z"/>' +
    '<path class="d" d="M34 41 Q50 36 66 41"/><path d="M47 5 H53 V10 H58 V16 H53 V24 H47 V16 H42 V10 H47 Z"/>',
};
// Цвет стороны даёт заливка, читаемость на любой клетке — обводка: у белых
// тёмная, у чёрных светлая (иначе на тёмных клетках их не видно).
// Обычные цвета приглушённые — слоновая кость и графит с латунью, чтобы
// фигуры не «кричали» на доске. Резкие — только для контрастной доски
// (для слабовидящих), там важнее различимость, чем мягкость.
const PIECE_PALETTES = {
  soft:   { w: { fill: '#ECE3D2', stroke: '#6E5646' }, b: { fill: '#2B2724', stroke: '#A68A5B' }, width: 2.6 },
  strong: { w: { fill: '#F6F1E6', stroke: '#5E2C2E' }, b: { fill: '#141210', stroke: '#E0B85C' }, width: 3 },
};
function buildPieceSvg(piece, paletteName = 'soft') {
  const palette = PIECE_PALETTES[paletteName];
  const { fill, stroke } = palette[piece[0]];
  // viewBox чуть меньше квадрата 100×100: фигура крупнее в клетке
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 1 92 92">` +
    `<style>.d{fill:none;stroke-linecap:round}.e{fill:${stroke};stroke:none}</style>` +
    `<g fill="${fill}" stroke="${stroke}" stroke-width="${palette.width}" stroke-linejoin="round">` +
    PIECE_BASE + PIECE_SHAPES[piece[1]] + `</g></svg>`;
  return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
}
const PIECE_THEME_CACHE = {};
function pieceThemeFn(piece) {
  const custom = window.Coat?.piece(piece);
  if (custom) return custom;
  const paletteName = document.documentElement.getAttribute('data-board-style') === 'contrast' ? 'strong' : 'soft';
  const key = `${paletteName}:${piece}`;
  if (!PIECE_THEME_CACHE[key]) PIECE_THEME_CACHE[key] = buildPieceSvg(piece, paletteName);
  return PIECE_THEME_CACHE[key];
}

;
// js/packs.js
// Пакеты вопросов и цены. Источник один — серверная функция payments (GET /packs),
// здесь только загрузка и подписи. Подключают index.html и tarify.html.
'use strict';

const PACKS_URL = 'https://lmkomispucbysxidkcno.supabase.co/functions/v1/payments/packs';
let packsPromise = null;

// Список пакетов [{ id, questions, price, title }] в порядке показа. Запрос один
// на загрузку страницы; после ошибки следующий вызов попробует снова.
function loadPacks() {
  if (!packsPromise) {
    packsPromise = fetch(PACKS_URL)
      .then((r) => { if (!r.ok) throw new Error(`packs: HTTP ${r.status}`); return r.json(); })
      .then((data) => {
        if (!Array.isArray(data?.packs) || !data.packs.length) throw new Error('packs: пустой список');
        return data.packs;
      })
      .catch((e) => { packsPromise = null; throw e; });
  }
  return packsPromise;
}

// Тарифы (tarify.html) всегда на русском: там i18n.js не подключён и window.uiLang нет
const isEnglishUi = () => window.uiLang === 'en';
const packsLocale = () => (isEnglishUi() ? 'en-US' : 'ru-RU');

function formatRub(price) {
  return `${Number(price).toLocaleString(packsLocale(), { maximumFractionDigits: 2 })} ₽`;
}

// «100 вопросов», «21 вопрос», «3 вопроса»
function packQuestionsLabel(pack) {
  const n = pack.questions;
  if (isEnglishUi()) return `${n} questions`;
  const mod10 = n % 10, mod100 = n % 100;
  const word = mod10 === 1 && mod100 !== 11 ? 'вопрос'
    : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'вопроса' : 'вопросов';
  return `${n} ${word}`;
}

// «выгоднее в 1,2 раза» — по цене вопроса относительно самого дорогого пакета.
// null, если выгода меньше 10%.
function packSavingNote(pack, packs) {
  const worst = Math.max(...packs.map((p) => p.price / p.questions));
  const ratio = worst / (pack.price / pack.questions);
  if (ratio < 1.1) return null;
  const times = ratio.toLocaleString(packsLocale(), { maximumFractionDigits: 1 });
  return isEnglishUi() ? `${times}× better value` : `выгоднее в ${times} раза`;
}

;
// js/ai-api.js
// Запросы к нейросети через Supabase Edge Function, дневной лимит и покупка пакетов вопросов.
'use strict';

/* =========================================================================
   PROVOD.AI (через Supabase Edge Function — работает на любом хостинге,
   включая GitHub Pages, без локального прокси-сервера)
   ========================================================================= */
// kind: 'question' — тратит вопрос из дневного лимита (чат, разбор хода, анализ),
//       'game'     — служебные вызовы режима персонажей (у них отдельный потолок).
// При ошибке у исключения есть поле code: AUTH_REQUIRED, DAILY_LIMIT_REACHED,
// GAME_LIMIT_REACHED, PROVIDER_ERROR и т.п. (см. supabase/functions/chat-proxy).
// task — по ней сервер выбирает модель: 'position' (вопрос о позиции),
// 'move' (разбор хода и партии), 'character_create', 'character' (реплики
// персонажа). Если модель задачи не ответила, сервер повторит на запасной.
// fresh: true — не брать готовый ответ из базы персонажей (кнопка «Перегенерировать»)
// После отказа не блокируем ввод и не запрашиваем автоматические реплики до полуночи по Москве.
function gameQuotaKey() {
  const day = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
  return day + '/' + localGameOwner;
}
function gameQuotaExhausted() {
  return state.gameLimitNotified === gameQuotaKey();
}

async function provodChat(messages, { temperature = 0.6, kind = 'question', task, reason, fresh = false } = {}) {
  const quotaKey = gameQuotaKey();
  const creating = task === 'character_create';
  const characterName = !creating && state.mode === 'characters' ? state.character?.name : undefined;
  const { data, error } = await sb.functions.invoke('chat-proxy', {
    body: { messages, temperature, kind, task, fresh, reason, gameId: creating ? undefined : state.apiGameId, characterName },
  });
  if (error) {
    let code = null;
    try { code = (await error.context?.json())?.error ?? null; } catch (e) { /* тело ответа не JSON */ }
    const err = new Error(t('Provod.ai ошибка: {error}', { error: code || error.message }));
    if (code === 'GAME_LIMIT_REACHED') state.gameLimitNotified = quotaKey;
    err.code = code;
    throw err;
  }
  if (kind === 'question' && data?.quota) renderChatQuota(data.quota);
  return fixStrayLineBreaks(data?.choices?.[0]?.message?.content ?? ''); // js/utils.js
}

/* ---- Дневной лимит вопросов (этап 0: бесплатно, но только после входа) ---- */
let chatSignedIn = false;
let lastChatQuota = null; // последний ответ get_chat_quota — его же показывает профиль
let pendingChatQuota = null;

function setChatQuestionPending(pending) {
  if (!pending && !pendingChatQuota) return;
  const quota = lastChatQuota;
  pendingChatQuota = pending && quota ? { ...quota } : null;
  if (pendingChatQuota) {
    if (quota.daily_used < quota.daily_limit) pendingChatQuota.daily_used++;
    else pendingChatQuota.bonus_left = Math.max(0, quota.bonus_left - 1);
  }
  renderChatQuota(quota);
}

function renderChatQuota(quota) {
  lastChatQuota = chatSignedIn ? quota : null;
  if (!chatSignedIn) pendingChatQuota = null;
  quota = pendingChatQuota || lastChatQuota;
  renderProfileQuota();
  const el = $id('chatQuota');
  if (!el) return;
  if (!chatSignedIn) {
    el.innerHTML = `${t('Войдите, чтобы задавать вопросы нейросети: 5 вопросов в день бесплатно.')} ` +
      `<button type="button" class="chat-quota-login">${t('Войти')}</button>`;
    el.classList.remove('is-empty');
    return;
  }
  if (!quota) { el.textContent = ''; return; }
  const left = Math.max(0, quota.daily_limit - quota.daily_used);
  const extra = Math.floor(Number(quota.bonus_left) || 0);
  let text = t('Осталось {left} из {limit} вопросов на сегодня', { left, limit: quota.daily_limit });
  if (extra > 0) text += t(' · ещё {extra} в запасе', { extra });
  el.textContent = text + ' ';
  const buy = document.createElement('button');
  buy.type = 'button';
  buy.className = 'chat-quota-buy';
  buy.textContent = t('Купить вопросы');
  el.appendChild(buy);
  el.classList.toggle('is-empty', left === 0 && extra === 0);
}

// Блок «Вопросы к нейросети» в профиле. Гостю не показываем — у него
// в профиле и так кнопка «Войти».
function renderProfileQuota() {
  const box = $id('profileQuota');
  if (!box) return;
  const quota = pendingChatQuota || lastChatQuota;
  box.classList.toggle('hidden', !quota);
  if (!quota) return;
  const left = Math.max(0, quota.daily_limit - quota.daily_used);
  const extra = Math.floor(Number(quota.bonus_left) || 0);
  $id('profileQuotaDaily').textContent = t('{left} из {limit}', { left, limit: quota.daily_limit });
  $id('profileQuotaBar').style.width = `${quota.daily_limit ? (left / quota.daily_limit) * 100 : 0}%`;
  $id('profileQuotaExtra').textContent = extra;
  box.classList.toggle('is-empty', left === 0 && extra === 0);
}

// ?. — на случай закэшированного старого index.html без этой кнопки:
// иначе ошибка остановила бы файл и сломала покупку ниже.
$id('profileBuyBtn')?.addEventListener('click', () => { playSound('ui'); openBuyModal(); });

/* ---- Покупка пакетов вопросов (supabase/functions/payments) ---- */
// Пакеты и цены приходят с сервера (loadPacks из js/packs.js), здесь их нет.
let buyPacks = [];
let buyPack = null;
let paymentCreating = false;
let paymentAttempt = null;
let checkingPayment = null;
const PAYMENT_ID_RE = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function paymentKey(order) { return `chessPayment:${order}`; }

function rememberPayment(order, payment) {
  try { localStorage.setItem(paymentKey(order), payment); } catch (e) { /* Try session storage too. */ }
  try { sessionStorage.setItem(paymentKey(order), payment); } catch (e) { /* The return page can still show an unknown status. */ }
}

function readPayment(order) {
  try {
    const payment = localStorage.getItem(paymentKey(order));
    if (payment) return payment;
  } catch (e) { /* Try session storage. */ }
  try { return sessionStorage.getItem(paymentKey(order)); } catch (e) { return null; }
}

function finishPaymentReturn(order) {
  try { localStorage.removeItem(paymentKey(order)); } catch (e) { /* Storage unavailable. */ }
  try { sessionStorage.removeItem(paymentKey(order)); } catch (e) { /* Storage unavailable. */ }
  const params = new URLSearchParams(location.search);
  if (params.get('paid') !== order) return;
  params.delete('paid');
  history.replaceState(history.state, '', location.pathname + (params.size ? `?${params}` : '') + location.hash);
}

function renderBuyPacks() {
  const box = $id('buyPacks');
  box.textContent = '';
  for (const pack of buyPacks) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'buy-pack';
    btn.dataset.pack = pack.id;
    btn.setAttribute('role', 'radio');
    const name = document.createElement('span');
    name.className = 'buy-pack-name';
    name.textContent = packQuestionsLabel(pack);
    const price = document.createElement('span');
    price.className = 'buy-pack-price';
    price.textContent = formatRub(pack.price);
    btn.append(name, price);
    const saving = packSavingNote(pack, buyPacks);
    if (saving) {
      const note = document.createElement('span');
      note.className = 'buy-pack-note';
      note.textContent = saving;
      btn.append(note);
    }
    box.append(btn);
  }
}

function selectBuyPack(packId) {
  const pack = buyPacks.find(p => p.id === packId) || buyPacks[0];
  if (!pack) return;
  buyPack = pack.id;
  document.querySelectorAll('#buyPacks .buy-pack').forEach(btn => {
    const active = btn.dataset.pack === pack.id;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', String(active));
  });
  $id('buyPayBtn').textContent = t('Оплатить {price}', { price: formatRub(pack.price) });
}

// Покупка только после входа: вопросы зачисляются на аккаунт.
async function openBuyModal(packId = buyPack) {
  if (document.documentElement.hasAttribute('data-mobile-app')) return;
  // Правила VK не разрешают внешнюю оплату в мини-приложениях
  if (IS_VK) { showToast(t('Покупки внутри VK пока недоступны')); return; }
  if (!chatSignedIn) {
    try { sessionStorage.setItem('chessPendingBuy', packId || ''); } catch (e) { /* без хранилища просто не откроем после входа */ }
    openAuthModal(t('Войдите, чтобы купить вопросы: они зачисляются на аккаунт'));
    return;
  }
  const payBtn = $id('buyPayBtn');
  const errorEl = $id('buyError');
  errorEl.classList.add('hidden');
  showModal('buyModal');
  trackGoal('buy_open');
  if (!buyPacks.length) {
    payBtn.disabled = true;
    payBtn.textContent = t('Оплатить');
    try {
      buyPacks = await loadPacks();
      renderBuyPacks();
    } catch (e) {
      $id('buyPacks').innerHTML = '';
      errorEl.textContent = t('Не удалось загрузить цены. Проверьте интернет и откройте окно ещё раз.');
      errorEl.classList.remove('hidden');
      return;
    }
  }
  payBtn.disabled = paymentCreating;
  selectBuyPack(packId);
}

async function startPayment() {
  if (document.documentElement.hasAttribute('data-mobile-app') || paymentCreating || !buyPack) return;
  paymentCreating = true;
  if (paymentAttempt?.pack !== buyPack) paymentAttempt = { pack: buyPack, order: crypto.randomUUID() };
  const { pack, order } = paymentAttempt;
  const btn = $id('buyPayBtn');
  const errorEl = $id('buyError');
  btn.disabled = true;
  btn.textContent = t('Переходим к оплате…');
  errorEl.classList.add('hidden');
  const { data, error } = await sb.functions.invoke('payments/create', { body: { pack_id: pack, order_id: order } });
  if (!error && data?.confirmation_url) {
    if (PAYMENT_ID_RE.test(data.payment_id)) rememberPayment(order, data.payment_id);
    paymentAttempt = null;
    trackGoal('pay_click', { pack });
    window.location.href = data.confirmation_url;
    return;
  }
  let code = null;
  try { code = (await error?.context?.json())?.error ?? null; } catch (e) { /* тело ответа не JSON */ }
  errorEl.textContent = code === 'PAYMENTS_NOT_CONFIGURED'
    ? t('Оплата подключается и скоро заработает. Пока можно пользоваться бесплатными вопросами.')
    : code === 'AUTH_REQUIRED'
      ? t('Сессия истекла — войдите заново.')
      : t('Не удалось перейти к оплате. Попробуйте ещё раз через минуту.');
  errorEl.classList.remove('hidden');
  paymentCreating = false;
  btn.disabled = false;
  selectBuyPack(buyPack);
}

$id('buyPacks').addEventListener('click', (e) => {
  const btn = e.target.closest('.buy-pack');
  if (btn) { playSound('ui'); selectBuyPack(btn.dataset.pack); }
});
$id('buyPayBtn').addEventListener('click', () => { playSound('ui'); startPayment(); });
$id('buyCancelBtn').addEventListener('click', () => hideModal('buyModal'));
document.addEventListener('click', (e) => {
  if (e.target.closest('.chat-quota-buy')) openBuyModal();
});

// Ссылки со страницы тарифов и возврат из ЮKassa.
function handlePaymentParams() {
  const params = new URLSearchParams(location.search);
  const buy = params.get('buy');
  const paid = params.get('paid');
  if (buy) {
    params.delete('buy');
    history.replaceState(history.state, '', location.pathname + (params.size ? `?${params}` : '') + location.hash);
    openBuyModal(buy);
  }
  if (paid !== null) checkPaymentReturn(paid);
}

async function checkPaymentReturn(order) {
  if (checkingPayment === order) return;
  const payment = PAYMENT_ID_RE.test(order) && readPayment(order);
  if (!payment || !PAYMENT_ID_RE.test(payment)) {
    finishPaymentReturn(order);
    showToast(t('Статус оплаты не удалось определить. Проверьте баланс в профиле.'));
    return;
  }
  if (!chatSignedIn) {
    showToast(t('Войдите в аккаунт, чтобы проверить статус оплаты.'));
    return;
  }
  checkingPayment = order;
  try {
    showToast(t('Проверяем статус оплаты…'));
    let sawPending = false;
    for (const delay of [0, 2000, 4000, 8000]) {
      if (delay) await new Promise(resolve => setTimeout(resolve, delay));
      if (new URLSearchParams(location.search).get('paid') !== order) return;
      const { data, error } = await sb.functions.invoke('payments/status', {
        body: { payment_id: payment, order_id: order },
        signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(8000) : undefined,
      });
      if (error) continue;
      if (data?.status === 'pending') { sawPending = true; continue; }
      const message = {
        succeeded: 'Оплата подтверждена. Вопросы начислены.',
        canceled: 'Оплата отменена.',
        unknown: 'Статус оплаты не удалось определить. Проверьте баланс в профиле.',
      }[data?.status];
      if (!message) continue;
      finishPaymentReturn(order);
      trackGoal('payment_return');
      showToast(t(message));
      if (data.status === 'succeeded') refreshChatQuota();
      return;
    }
    showToast(t(sawPending ? 'Платёж ещё обрабатывается. Обновите страницу, чтобы проверить статус.'
      : 'Не удалось проверить оплату. Обновите страницу и попробуйте снова.'));
  } finally {
    if (checkingPayment === order) checkingPayment = null;
  }
}

window.addEventListener('online', () => {
  const order = new URLSearchParams(location.search).get('paid');
  if (order) checkPaymentReturn(order);
});

// Гость нажал «Купить» → вошёл → открываем покупку того же пакета.
function resumePendingBuy() {
  if (!chatSignedIn) return;
  let pending = null;
  try { pending = sessionStorage.getItem('chessPendingBuy'); sessionStorage.removeItem('chessPendingBuy'); } catch (e) { /* нет хранилища */ }
  if (pending !== null) openBuyModal(pending); // '' — пакет не выбирали, откроется первый
}

async function refreshChatQuota() {
  const { data: { session } } = await sb.auth.getSession();
  chatSignedIn = !!session;
  window.CharacterLibrary?.refresh();
  if (!chatSignedIn) { renderChatQuota(null); return; }
  const { data, error } = await sb.rpc('get_chat_quota');
  if (!error) renderChatQuota(data?.[0]);
}
window.refreshChatQuota = refreshChatQuota;

document.addEventListener('click', (e) => {
  if (e.target.closest('.chat-quota-login')) openAuthModal();
});

// Текст для игрока по коду ошибки chat-proxy.
function chatErrorMessage(error) {
  switch (error?.code) {
    case 'AUTH_REQUIRED':
      return t('Чтобы спросить нейросеть, войдите в аккаунт. Это бесплатно: 5 вопросов в день.');
    case 'DAILY_LIMIT_REACHED':
      if (window.Coat?.active()) return uiLang === 'en' ? 'All 15 daily questions used. Resets at midnight Moscow time.' : 'Все 15 вопросов на сегодня использованы. Лимит обновится в полночь по Москве.';
      if (IS_VK) return t('Вопросы на сегодня закончились. Новые 5 появятся в полночь по Москве, а бонусные вопросы даются за достижения.');
      return t('Вопросы на сегодня закончились. Новые 5 появятся в полночь по Москве. Можно купить пакет вопросов — кнопка «Купить вопросы» под чатом, а бонусные вопросы даются за достижения.');
    case 'GAME_LIMIT_REACHED':
      return t('Персонажи на сегодня устали: дневной лимит игровых запросов исчерпан. Попробуйте завтра.');
    case 'CHARACTER_LIMIT_REACHED':
      if (window.Coat?.active()) return uiLang === 'en' ? 'All 30 character generations used today.' : 'Сегодня использованы все 30 генераций персонажей.';
      return t('На сегодня вы создали 10 персонажей — это дневной предел. Сыграйте с уже созданными или с готовыми, новые можно будет создать завтра.');
    case 'SITE_LIMIT_REACHED':
      return t('Сегодня создано очень много персонажей, и нейросеть взяла паузу до завтра. Пока можно сыграть с готовыми персонажами или с персонажами по известным именам.');
    case 'REQUEST_TOO_LONG':
      return t('Слишком длинный запрос. Начните новую партию или задайте вопрос короче.');
    default:
      return t('Нейросеть сейчас не отвечает. Попробуйте ещё раз через минуту.');
  }
}

;
// js/tour-loader.js
// Загрузчик «обход конём»: конь обходит доску 5×5, каждая клетка — 4%.
'use strict';

/* =========================================================================
   ЗАГРУЗЧИК «ОБХОД КОНЁМ»
   Проценты частично настоящие, частично расчётные. Вызывающий код говорит,
   до скольких процентов дойти и за сколько примерно (plan), и отмечает
   настоящий прогресс (reach). Между отметками прогресс ползёт сам и к
   концу этапа замедляется, но верхнюю границу этапа не переходит — если
   работа затянулась, полоса идёт медленнее, а не застревает. finish()
   быстро досчитывает обход до 25-й клетки, даже если ответ пришёл раньше.

   Длительности в местах вызова подобраны по логам chat-proxy за 17.11.2026:
   объяснение хода (Gemini 3.7 Flash) — 4–9 с, обычно ~6,5 с; новый персонаж
   (Opus 5.5) — 12–29 с; персонаж из базы — доли секунды на сервере.
   ========================================================================= */

// Замкнутого обхода 5×5 не существует, этот начинается в углу и
// заканчивается в центре соседнего ряда. Число — номер хода.
const TOUR_BOARD = [
  [1, 14, 9, 20, 3],
  [24, 19, 2, 15, 10],
  [13, 8, 23, 4, 21],
  [18, 25, 6, 11, 16],
  [7, 12, 17, 22, 5],
];
const TOUR_PATH = (() => {
  const path = [];
  TOUR_BOARD.forEach((row, r) => row.forEach((n, c) => { path[n - 1] = [c, r]; }));
  return path;
})();
const TOUR_SQUARES = TOUR_PATH.length;
// Доля оставшегося пути, которую этап проходит за ожидаемое время (~85%)
const TOUR_PLAN_RATE = Math.log(1 / 0.15);

function tourLoaderMarkup(text, compact) {
  let cells = '';
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      cells += `<rect class="tour-cell${(r + c) % 2 ? ' is-dark' : ''}" data-cell="${r * 5 + c}" x="${c * 20}" y="${r * 20}" width="20" height="20"></rect>`;
    }
  }
  return `<div class="tour-loader${compact ? ' is-compact' : ''}" role="status" aria-live="polite">
    <div class="tour-loader-board">
      <svg viewBox="0 0 100 100" aria-hidden="true">${cells}<polyline class="tour-trail"></polyline></svg>
      <span class="tour-knight" aria-hidden="true">♞</span>
    </div>
    <div class="tour-loader-info">
      <span class="tour-loader-percent">0%</span>
      <span class="tour-loader-text">${escapeHtml(text)}</span>
    </div>
  </div>`;
}

function createTourLoader(host, { text = '', compact = false } = {}) {
  if (host._tourLoader) host._tourLoader.destroy();
  host.innerHTML = tourLoaderMarkup(text, compact);
  const root = host.firstElementChild;
  const cells = [...root.querySelectorAll('.tour-cell')];
  const trail = root.querySelector('.tour-trail');
  const knight = root.querySelector('.tour-knight');
  const percentEl = root.querySelector('.tour-loader-percent');
  const textEl = root.querySelector('.tour-loader-text');

  const s = {
    p: 0,          // показанный процент
    floor: 0,      // настоящий прогресс: ниже него не опускаемся
    cap: 0,        // граница текущего этапа
    rate: 0,       // скорость подползания к границе, 1/мс
    finish: null,  // { from, start, duration, resolve } во время досчёта
    shownSquare: -1,
    shownPercent: -1,
    last: performance.now(),
    raf: 0,
    alive: true,
  };

  function render() {
    const square = Math.min(TOUR_SQUARES - 1, Math.max(0, Math.ceil(s.p / (100 / TOUR_SQUARES)) - 1));
    if (square !== s.shownSquare) {
      s.shownSquare = square;
      const points = [];
      TOUR_PATH.forEach(([c, r], i) => {
        cells[r * 5 + c].classList.toggle('is-visited', i <= square);
        if (i <= square) points.push(`${c * 20 + 10},${r * 20 + 10}`);
      });
      trail.setAttribute('points', points.join(' '));
      const [c, r] = TOUR_PATH[square];
      knight.style.transform = `translate(${c * 100}%, ${r * 100}%)`;
    }
    const percent = Math.floor(s.p);
    if (percent !== s.shownPercent) {
      s.shownPercent = percent;
      percentEl.textContent = `${percent}%`;
    }
  }

  function frame(now) {
    if (!s.alive) return;
    const dt = Math.min(250, now - s.last);
    s.last = now;
    if (s.finish) {
      const f = s.finish;
      const k = Math.min(1, (now - f.start) / f.duration);
      s.p = f.from + (100 - f.from) * k;
      if (k >= 1) {
        render();
        s.finish = null;
        setTimeout(f.resolve, 220); // даём увидеть 100% и последний ход коня
        return;
      }
    } else {
      if (s.p < s.floor) s.p += (s.floor - s.p) * Math.min(1, dt / 140);
      if (s.p < s.cap) s.p += (s.cap - s.p) * (1 - Math.exp(-s.rate * dt));
    }
    render();
    s.raf = requestAnimationFrame(frame);
  }

  const api = {
    // Этап: дойти до `to`% примерно за expectedMs
    plan(to, expectedMs) {
      if (!s.alive || s.finish) return api;
      s.cap = Math.max(s.p, Math.min(99, to));
      s.rate = TOUR_PLAN_RATE / Math.max(200, expectedMs);
      return api;
    },
    // Настоящий прогресс: дошли до percent%
    reach(percent) {
      if (!s.alive || s.finish) return api;
      s.floor = Math.max(s.floor, Math.min(99, percent));
      s.cap = Math.max(s.cap, s.floor);
      return api;
    },
    setText(value) {
      if (s.alive && value != null) textEl.textContent = value;
      return api;
    },
    // Быстро досчитать до 100%: конь допрыгивает оставшиеся клетки
    finish(value) {
      if (value != null) api.setText(value);
      if (!s.alive) return Promise.resolve();
      if (s.finish) return new Promise(resolve => { const prev = s.finish.resolve; s.finish.resolve = () => { prev(); resolve(); }; });
      if (document.documentElement.classList.contains('lite') || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        s.p = 100;
        render();
        return Promise.resolve();
      }
      const left = 100 - s.p;
      const duration = Math.max(160, Math.min(650, left * 9));
      return new Promise(resolve => {
        // Во вкладке в фоне кадры анимации не идут — результат всё равно
        // показываем, досчёт просто не будет виден
        let done = false;
        const once = () => { if (!done) { done = true; resolve(); } };
        setTimeout(once, duration + 400);
        s.finish = { from: s.p, start: performance.now(), duration, resolve: once };
        cancelAnimationFrame(s.raf);
        s.last = performance.now();
        s.raf = requestAnimationFrame(frame);
      });
    },
    destroy() {
      if (!s.alive) return;
      s.alive = false;
      cancelAnimationFrame(s.raf);
      if (s.finish) { s.finish.resolve(); s.finish = null; }
      if (host._tourLoader === api) host._tourLoader = null;
    },
  };

  host._tourLoader = api;
  render();
  s.raf = requestAnimationFrame(frame);
  return api;
}

;
// js/engine.js
// Stockfish: воркер, кэш анализа позиций и фоновый анализ.
'use strict';

/* =========================================================================
   STOCKFISH
   ========================================================================= */
let stockfish = null;
let isEngineReady = false;
// Воркер создан, но ещё не ответил readyok: качается wasm (~7 МБ) или идёт
// инициализация. Экран загрузки этого не ждёт — партию можно начать раньше.
let isEngineLoading = false;
let engineChain = Promise.resolve();
// Сколько ждать первую загрузку движка, прежде чем считать, что он не поднимется
const ENGINE_LOAD_TIMEOUT_MS = 60000;

function initStockfish() {
  isEngineLoading = true;
  try {
    stockfish = new Worker("stockfish/stockfish-18-lite-single.js");
    stockfish.onmessage = (e) => {
      const msg = e.data;
      if (msg === "uciok") stockfish.postMessage("isready");
      if (msg === "readyok") {
        isEngineReady = true;
        isEngineLoading = false;
        stockfish.postMessage(`setoption name Skill Level value ${state.skillLevel || 20}`);
      }
    };
    stockfish.onerror = (e) => { console.error("Stockfish:", e); isEngineLoading = false; };
    stockfish.postMessage("uci");
    stockfish.postMessage("setoption name Threads value 2");
    stockfish.postMessage("setoption name Hash value 64");
  } catch (e) { console.error(e); isEngineLoading = false; }
}

// Крайний случай: воркер Stockfish не ответил даже на 'stop' (реально завис
// / выполняет неразрешимо тяжёлый поиск / вкладка потеряла фокус на долго
// и таймеры браузера искажены). Пересоздаём воркер с нуля, чтобы очередь
// анализа (engineChain) не была заблокирована навсегда одной сломанной
// задачей — bgAnalysisState тоже сбрасывается, следующий вызов
// startBackgroundAnalysis/analyzePosition запустится на чистом движке.
function restartStockfishEngine() {
  try { if (stockfish) stockfish.terminate(); } catch (e) { /* игнорируем */ }
  stockfish = null;
  isEngineReady = false;
  bgAnalysisState.active = false;
  bgAnalysisState.fen = null;
  bgAnalysisState.run = null;
  backgroundAnalysisPromise = null;
  engineChain = Promise.resolve();
  initStockfish();
}

// timeout — для уже загруженного движка (перезапуск, занятость). Пока движок
// ещё качается, ждём дольше: иначе ход за соперника сделал бы pickFallbackMove.
function waitForEngine(timeout = 4000) {
  // Разбор из истории можно открыть до первого запуска партии.
  if (!stockfish) initStockfish();
  return new Promise((resolve) => {
    if (isEngineReady) return resolve(true);
    const start = Date.now();
    const check = setInterval(() => {
      const limit = isEngineLoading ? ENGINE_LOAD_TIMEOUT_MS : timeout;
      if (isEngineReady) { clearInterval(check); resolve(true); }
      else if (Date.now() - start > limit) { clearInterval(check); resolve(false); }
    }, 200);
  });
}

function queueEngineTask(taskFn) {
  engineChain = engineChain.then(taskFn, taskFn);
  return engineChain;
}

/* =========================================================================
   КЭШ АНАЛИЗА ПОЗИЦИЙ (Map: FEN -> результат анализа)
   Заполняется постепенно во время партии фоновым анализом (см. ниже),
   а после её окончания используется вместо повторного запуска Stockfish.
   ========================================================================= */
const analysisCache = new Map();

// Целевые глубины для разных сценариев использования кэша. Наличие ЛЮБОЙ
// записи в кэше больше не означает «позиция полностью проанализирована» —
// запись считается достаточной только если её depth >= нужного порога для
// конкретной задачи (чат, review, обычный запрос).
const ANALYSIS_TARGET = {
  chatMinDepth: 16,      // качество, нужное для ответа нейросети в чате
  reviewBaseDepth: 14,   // целевая глубина для фонового уточнения при Review
  weakChatMinDepth: 12,
  weakReviewBaseDepth: 10,
};

// Приоритеты приоритетной очереди «отложенного углубления» старых позиций.
const PRIORITY = {
  CURRENT: 100,
  LAST_PLAYER_MOVE: 90,
  LAST_AI_MOVE: 70,
  CRITICAL_OLD: 60,
  OTHER_OLD: 20,
};

// Очередь позиций, которым нужен более глубокий анализ, когда движок
// освободится. Каждый элемент: { fen, priority, targetDepth }.
const analysisQueue = [];

function enqueueAnalysisTask(fen, priority, targetDepth) {
  if (!fen || !targetDepth) return;
  if (isAnalysisGoodEnough(fen, targetDepth)) return;
  const existing = analysisQueue.find(t => t.fen === fen);
  if (existing) {
    existing.priority = Math.max(existing.priority, priority);
    existing.targetDepth = Math.max(existing.targetDepth, targetDepth);
  } else {
    analysisQueue.push({ fen, priority, targetDepth });
  }
  analysisQueue.sort((a, b) => b.priority - a.priority);
}

function dequeueAnalysisTask() { return analysisQueue.shift() || null; }

// Есть ли уже в кэше результат нужного (или большего) качества для этой FEN.
function isAnalysisGoodEnough(fen, minDepth) {
  const cached = analysisCache.get(fen);
  return cached?.score != null && cached.depth >= (minDepth || 0);
}

// Грубая оценка «уверенности» в результате: смотрим не только на depth, но и
// на то, насколько стабильна оценка между последними итерациями (см. ТЗ п.10).
function computeAnalysisConfidence(entry) {
  if (!entry || entry.depth < 12) return 'low';
  const hist = (entry.scoreHistory || [])
    .map(h => h.score)
    .filter(s => s != null && Math.abs(s) < 90000); // исключаем мат-оценки из разброса
  if (hist.length >= 2) {
    const spread = Math.max(...hist) - Math.min(...hist);
    if (spread > 80) return entry.depth >= 18 ? 'medium' : 'low';
  }
  if (entry.depth >= 20) return 'high';
  if (entry.depth >= 14) return 'medium';
  return 'low';
}

// Кладёт результат анализа позиции в кэш, но НЕ как простую перезапись —
// более слабый (по depth/nodes) результат никогда не затирает уже
// достигнутый более качественный. Формат записи расширен согласно ТЗ:
// { fen, bestMove, score, pv, depth, seldepth, nodes, timeMs, multipv,
//   scoreHistory, confidence, timestamp }
function mergeAnalysisResult(fen, result) {
  if (!fen || result?.score == null) return;
  const prev = analysisCache.get(fen);
  const candidate = {
    fen,
    bestMove: result.bestMove || (prev ? prev.bestMove : null),
    score: result.score != null ? result.score : (prev ? prev.score : null),
    pv: result.pv || (prev ? prev.pv : null),
    depth: result.depth || 0,
    seldepth: result.seldepth || (prev ? prev.seldepth : 0) || 0,
    nodes: result.nodes || (prev ? prev.nodes : 0) || 0,
    timeMs: result.timeMs || (prev ? prev.timeMs : 0) || 0,
    multipv: result.multipv || (prev ? prev.multipv : 1) || 1,
    timestamp: Date.now(),
  };
  // Правило из ТЗ: слабый ранний результат — промежуточный, а не окончательный,
  // но он и не должен откатываться назад, если новый прогон оказался хуже.
  if (prev && prev.depth > candidate.depth) return;
  if (prev && prev.depth === candidate.depth && (prev.nodes || 0) > candidate.nodes) return;

  const history = (prev && Array.isArray(prev.scoreHistory)) ? prev.scoreHistory.slice(-4) : [];
  if (candidate.score != null && (!prev || prev.depth !== candidate.depth)) {
    history.push({ depth: candidate.depth, score: candidate.score });
  }
  candidate.scoreHistory = history.slice(-5);
  candidate.confidence = computeAnalysisConfidence(candidate);
  analysisCache.set(fen, candidate);
}

// Оставлено для обратной совместимости с прежним именем/вызовами.
function cacheAnalysisResult(fen, result) { mergeAnalysisResult(fen, result); }

// Полностью очищает кэш анализа и очередь. Вызывается при старте новой партии.
function clearAnalysisCache() { analysisCache.clear(); analysisQueue.length = 0; }

// Переводит score (относительный к стороне, чей ход в данной FEN, как того
// требует UCI) в единую шкалу «с точки зрения белых» — нужно для корректного
// сравнения оценок ДО и ПОСЛЕ хода (см. ТЗ п.6).
function scoreAbsoluteWhite(entry, fen) {
  if (!entry || entry.score == null || !fen) return null;
  const turn = fen.split(' ')[1];
  return turn === 'w' ? entry.score : -entry.score;
}

/* ---- Шкала «потеря за ход ↔ рейтинг» для разбора партии ----
   Откалибрована 15.11.2026 на ~15 тыс. партий lichess (октябрь 2026, контроль
   от 10 минут, с оценками Stockfish) — 29,7 тыс. сыгранных сторон. Потеря
   считается ровно как в разборе (levelLoss/levelWeight в js/analysis.js);
   для каждого рейтинга взята медианная потеря, кривая сделана монотонной.
   Пересчитана в тот же день, когда в разборе ограничили потерю хода в уже
   решённой позиции одной пешкой (LEVEL_DECIDED_LOSS_CAP).
   Рейтинги lichess переведены в «бытовую» шкалу по таблице ChessDojo
   (lichess classical ↔ USCF): у FIDE теперь пол 1400, а приложению нужна
   шкала от новичка до мастера. Выше ~2400 данных мало — точки 2600 и 2850
   продлены по наклону.
   Кривая пологая: разброс потерь у игроков одного рейтинга больше, чем
   разница между рейтингами, поэтому уровень по одной партии — грубая оценка. */
const CPL_ELO_TABLE = [
  [18, 2850], [26, 2600], [36, 2400], [44, 2100], [51, 1800], [56.5, 1500],
  [63.5, 1200], [68, 950], [75, 700], [79, 500], [87, 400], [100, 300], [122, 200],
];
function eloFromAvgCpl(cpl) {
  const tbl = CPL_ELO_TABLE;
  if (cpl <= tbl[0][0]) return tbl[0][1];
  for (let i = 1; i < tbl.length; i++) {
    const [c1, e1] = tbl[i];
    if (cpl <= c1) {
      const [c0, e0] = tbl[i - 1];
      return Math.round(e0 + (e1 - e0) * (cpl - c0) / (c1 - c0));
    }
  }
  return tbl[tbl.length - 1][1];
}
/* ---- «Температура» ошибок персонажа ----
   Насколько охотно персонаж выбирает ход хуже лучшего (characterMovePolicy
   в js/opponents.js). Это не та же таблица, что выше: потеря за ход у
   персонажа складывается ещё из зевков и привычек, поэтому числа здесь
   подобраны так, чтобы его игра в разборе по таблице выше выходила около
   заявленного рейтинга (проверено симуляцией партий персонажей). */
const CHARACTER_TEMPERATURE_TABLE = [
  [6, 2850], [12, 2600], [20, 2350], [30, 2100], [45, 1800], [65, 1500],
  [90, 1200], [120, 950], [160, 700], [220, 500], [300, 400],
];
function cplForElo(elo) {
  const tbl = CHARACTER_TEMPERATURE_TABLE;
  if (elo >= tbl[0][1]) return tbl[0][0];
  for (let i = 1; i < tbl.length; i++) {
    const [c1, e1] = tbl[i];
    if (elo >= e1) {
      const [c0, e0] = tbl[i - 1];
      return c0 + (c1 - c0) * (e0 - elo) / (e0 - e1);
    }
  }
  return tbl[tbl.length - 1][0];
}

// Оценку обрезаем до ±10 пешек (мат — это тоже ±10): разница между «+15» и
// «+25» ничего не говорит о качестве хода.
const EVAL_CAP = 1000;
function cappedCp(score) {
  return score == null ? null : clamp(score, -EVAL_CAP, EVAL_CAP);
}
// Шансы на победу (0–100%) по оценке в сантипешках — формула lichess.
function winChance(cp) {
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/* =========================================================================
   ФОНОВЫЙ АНАЛИЗ ПОЗИЦИИ (Infinite Analysis)
   Пока пользователь думает над ходом, движок в фоне анализирует текущую
   позицию (go infinite в стандартном режиме, либо короткий go depth в
   режиме «Слабый ПК»). Как только сделан следующий ход — предыдущий
   анализ останавливается, последний полученный результат сохраняется
   в кэш, и запускается анализ уже новой позиции.
   В любой момент существует не более одного активного анализа —
   вся синхронизация идёт через общую очередь engineChain.
   ========================================================================= */
// Промис текущей фоновой задачи анализа (null, если фоновый анализ не идёт)
let backgroundAnalysisPromise = null;
// Состояние фонового анализа: активен ли он сейчас и для какой позиции
// run — текущий запуск фонового анализа: { cancelled } (см. stopBackgroundAnalysis)
const bgAnalysisState = { active: false, fen: null, run: null };

// Низкоуровневый запуск поиска Stockfish с накоплением последнего известного
// результата (bestMove/score/pv/depth) по мере поступления строк "info".
// opts.infinite=true  -> "go infinite" (работает, пока не придёт 'stop')
// opts.depth=N        -> "go depth N" (завершается сам по себе)
// opts.movetime=N     -> "go movetime N" (завершается сам по себе, как раньше)
// opts.onUpdate(snapshot) — необязательный колбэк, вызывается при каждом
// новом depth (пока идёт go infinite/depth), чтобы вызывающий код мог
// сохранять промежуточный результат в кэш ПО ХОДУ анализа, а не только
// после остановки (см. ТЗ п.2 — постепенное углубление).
function emptyAnalysisResult() {
  return { bestMove: null, score: null, pv: null, depth: 0, seldepth: 0, nodes: 0, timeMs: 0 };
}

function runEngineAnalysis(fen, opts = {}) {
  return new Promise((resolve) => {
    if (!stockfish || !isEngineReady) { resolve(emptyAnalysisResult()); return; }
    const worker = stockfish;
    const startedAt = Date.now();
    const latest = emptyAnalysisResult();
    let resolved = false;
    const finish = (bestMoveFromUci, completed = true) => {
      if (resolved) return;
      resolved = true;
      worker.removeEventListener('message', handler);
      clearTimeout(safetyTimer);
      if (hardKillTimer) clearTimeout(hardKillTimer);
      if (!latest.bestMove && bestMoveFromUci) latest.bestMove = bestMoveFromUci;
      if (completed) {
        worker.postMessage(`setoption name Skill Level value ${state.skillLevel ?? 20}`);
      }
      if (!latest.timeMs) latest.timeMs = Date.now() - startedAt;
      resolve(latest);
    };
    const handler = (e) => {
      const msg = e.data;
      if (typeof msg !== 'string') return;
      if (msg.startsWith('info') && (msg.includes(' pv ') || msg.startsWith('info depth 0 score '))) {
        if (msg.includes(' lowerbound ') || msg.includes(' upperbound ')) return;
        const parts = msg.split(' ');
        const scoreIdx = parts.indexOf('score');
        const depthIdx = parts.indexOf('depth');
        const seldepthIdx = parts.indexOf('seldepth');
        const nodesIdx = parts.indexOf('nodes');
        const timeIdx = parts.indexOf('time');
        const pvIdx = parts.indexOf('pv');
        if (scoreIdx !== -1 && parts[scoreIdx + 1] === 'cp') {
          const val = parseInt(parts[scoreIdx + 2], 10);
          if (!Number.isNaN(val)) latest.score = val;
        } else if (scoreIdx !== -1 && parts[scoreIdx + 1] === 'mate') {
          const mateIn = parseInt(parts[scoreIdx + 2], 10);
          if (!Number.isNaN(mateIn)) latest.score = mateIn > 0 ? 100000 - mateIn : -100000 - mateIn;
        }
        if (depthIdx !== -1) {
          const d = parseInt(parts[depthIdx + 1], 10);
          if (!Number.isNaN(d)) latest.depth = d;
        }
        if (seldepthIdx !== -1) {
          const sd = parseInt(parts[seldepthIdx + 1], 10);
          if (!Number.isNaN(sd)) latest.seldepth = sd;
        }
        if (nodesIdx !== -1) {
          const nd = parseInt(parts[nodesIdx + 1], 10);
          if (!Number.isNaN(nd)) latest.nodes = nd;
        }
        if (timeIdx !== -1) {
          const tm = parseInt(parts[timeIdx + 1], 10);
          if (!Number.isNaN(tm)) latest.timeMs = tm;
        }
        if (pvIdx !== -1 && parts[pvIdx + 1]) {
          latest.pv = parts.slice(pvIdx + 1).join(' ');
          latest.bestMove = parts[pvIdx + 1];
        }
        if (depthIdx !== -1 && typeof opts.onUpdate === 'function') {
          opts.onUpdate({ ...latest });
        }
      }
      if (msg.startsWith('bestmove')) {
        const move = msg.split(' ')[1];
        finish(move && move !== '(none)' ? move : null);
      }
    };
    // Страховка от зависания движка. ВАЖНО: у 'go depth N' в UCI нет
    // ограничения по времени — движок будет считать до нужной глубины
    // сколько потребуется. Поэтому по таймауту мы НЕ можем просто
    // зарезолвить промис (как было раньше) — движок физически продолжит
    // считать старую задачу, а следующая задача из очереди пришлёт ему
    // новые position/go поверх незавершённого поиска, что путает движок и
    // выглядит как «бесконечное думание» на одном из следующих ходов.
    // Поэтому для ЛЮБОГО режима по таймауту сначала шлём 'stop' и ждём
    // настоящий bestmove (движок сам корректно освобождается). И только
    // если даже это не помогло (воркер реально завис) — жёстко резолвим и
    // пересоздаём Stockfish, чтобы не заблокировать все последующие анализы
    // навсегда.
    let stopSent = false;
    const requestStop = () => {
      if (stopSent || resolved) return;
      stopSent = true;
      worker.postMessage('stop');
      hardKillTimer = setTimeout(() => {
        if (resolved) return;
        console.error('Stockfish не ответил на stop — перезапускаю движок.');
        finish(null, false);
        restartStockfishEngine();
      }, 8000);
    };
    let hardKillTimer = null;
    const safetyTimer = setTimeout(requestStop,
      opts.infinite ? 120000 : (opts.movetime || (opts.depth ? opts.depth * 1500 : 3000)) + 8000);

    worker.addEventListener('message', handler);
    worker.postMessage('setoption name Skill Level value 20');
    worker.postMessage('position fen ' + fen);
    if (opts.infinite) worker.postMessage('go infinite');
    else if (opts.depth) {
      const time = opts.movetime ? ` movetime ${opts.movetime}` : '';
      worker.postMessage(`go depth ${opts.depth}${time}`);
    } else worker.postMessage(`go movetime ${opts.movetime || 400}`);
  });
}

// Останавливает текущий фоновый анализ (если он идёт) и дожидается, пока
// последний накопленный результат будет сохранён в кэш. Безопасно вызывать
// в любой момент, даже если фоновый анализ сейчас не запущен — тогда это
// просто ничего не делает. Все функции, которым нужен эксклюзивный доступ
// к движку (реальный поиск хода, разовый анализ конкретной позиции и т.д.),
// обязаны вызвать это перед постановкой своей задачи в очередь движка —
// иначе бесконечный "go infinite" никогда сам не завершится и очередь
// зависнет навсегда.
async function stopBackgroundAnalysis() {
  if (!bgAnalysisState.active) return;
  // Анализ мог ещё стоять в очереди за другой задачей: тогда 'stop' достанется
  // ей, а "go infinite" стартует позже и остановить его будет некому — ход
  // соперника ждал бы страховочные 2 минуты. Поэтому отменяем сам запуск.
  if (bgAnalysisState.run) bgAnalysisState.run.cancelled = true;
  if (stockfish) stockfish.postMessage('stop');
  if (backgroundAnalysisPromise) {
    try { await backgroundAnalysisPromise; } catch (e) { /* игнорируем — не критично */ }
  }
}

// Запускает ЖИВОЙ (progressive) фоновый анализ переданной позиции согласно
// текущей настройке «Режим анализа». В отличие от прежней версии, НЕ
// пропускает позицию из-за одного лишь факта присутствия в кэше — наличие
// записи не означает завершённость анализа (см. ТЗ п.1). В standard-режиме
// кэш обновляется постепенно по мере роста depth (opts.onUpdate), поэтому
// даже мгновенный ход игрока не «замораживает» позицию на низком качестве —
// то, что успело накопиться к моменту stop, уже лежит в кэше как
// промежуточный (не окончательный) результат.
function startBackgroundAnalysis(fen) {
  if (!fen) return;
  if (!stockfish) return;
  const weak = state.settings.analysisMode === 'weak';
  bgAnalysisState.active = true;
  bgAnalysisState.fen = fen;
  const run = { cancelled: false };
  bgAnalysisState.run = run;
  const opts = weak
    ? { depth: 12 }
    : { infinite: true, onUpdate: (snapshot) => mergeAnalysisResult(fen, snapshot) };
  backgroundAnalysisPromise = queueEngineTask(() => (run.cancelled ? emptyAnalysisResult() : runEngineAnalysis(fen, opts)))
    .then((result) => { mergeAnalysisResult(fen, result); })
    .catch(() => { /* игнорируем — просто останется без кэша */ })
    .finally(() => {
      bgAnalysisState.active = false;
      bgAnalysisState.fen = null;
      bgAnalysisState.run = null;
      backgroundAnalysisPromise = null;
      // В weak-режиме go depth 12 завершается сам по себе, движок реально
      // освобождается — используем эту паузу, чтобы чуть подтянуть самую
      // приоритетную позицию из очереди отложенного анализа.
      if (weak) processAnalysisQueueOnce();
    });
}

// Забирает из очереди самую приоритетную задачу (если она ещё актуальна —
// вдруг её уже дотянули до нужной глубины другим путём) и прогоняет
// ограниченный по depth (самозавершающийся) анализ, результат которого
// сливается в кэш через mergeAnalysisResult (слабее прежнего — не перезапишет).
// Не await'ится вызывающим кодом — ставится в общую очередь движка и
// выполняется, когда до неё дойдёт очередь (см. ТЗ п.3 — «когда CPU свободен»).
async function processAnalysisQueueOnce() {
  const task = dequeueAnalysisTask();
  if (!task) return;
  if (!stockfish || isAnalysisGoodEnough(task.fen, task.targetDepth)) return;
  try {
    const result = await queueEngineTask(() => runEngineAnalysis(task.fen, { depth: task.targetDepth, movetime: 180 }));
    mergeAnalysisResult(task.fen, result);
  } catch (e) { /* игнорируем — попробуем в следующий раз */ }
}

// Вызывается после каждого сделанного хода (см. onMoveMade): останавливает
// анализ предыдущей позиции (сохраняя накопленный результат в кэш), ставит
// эту предыдущую позицию в приоритетную очередь на ДОУГЛУБЛЕНИЕ (она ещё не
// считается окончательно проанализированной — ТЗ п.3), и, если партия не
// окончена, запускает живой анализ новой текущей позиции.
async function advanceBackgroundAnalysis() {
  const game = state.game;
  const outgoingFen = bgAnalysisState.fen;
  const moverColor = game ? (game.turn() === 'w' ? 'b' : 'w') : null; // кто только что сходил
  await stopBackgroundAnalysis();
  if (state.game !== game) return;

  if (outgoingFen) {
    const isAiMove = (state.mode === 'ai' || state.mode === 'characters') && moverColor === state.aiColor;
    const weak = state.settings.analysisMode === 'weak';
    const baseDepth = weak ? ANALYSIS_TARGET.weakReviewBaseDepth : ANALYSIS_TARGET.reviewBaseDepth;
    enqueueAnalysisTask(outgoingFen, isAiMove ? PRIORITY.LAST_AI_MOVE : PRIORITY.LAST_PLAYER_MOVE, baseDepth);
  }
  // Не блокируем ход — просто ставим попытку доуглубления в общую очередь
  // движка перед запуском live-анализа новой позиции.
  processAnalysisQueueOnce();

  if (state.isGameOver || !state.game) return;
  const ready = await waitForEngine(4000);
  if (!ready || state.isGameOver || state.game !== game) return;
  startBackgroundAnalysis(game.fen());
}

async function searchBestMove(fen, { movetime = 700 } = {}) {
  // Освобождаем движок от фонового анализа перед реальным поиском хода —
  // делаем это ДО постановки задачи в очередь: если "go infinite" никогда
  // не остановить, задача в очереди зависнет навсегда и до этой функции
  // очередь просто не дойдёт.
  await stopBackgroundAnalysis();
  return queueEngineTask(() => new Promise((resolve) => {
    if (!stockfish || !isEngineReady) { resolve(null); return; }
    let resolved = false;
    const finish = (move) => {
      if (resolved) return;
      resolved = true;
      stockfish.removeEventListener('message', handler);
      clearTimeout(timer);
      resolve(move);
    };
    const handler = (e) => {
      const msg = e.data;
      if (typeof msg === 'string' && msg.startsWith('bestmove')) {
        const move = msg.split(' ')[1];
        finish(move && move !== '(none)' ? move : null);
      }
    };
    const timer = setTimeout(() => finish(null), movetime + 4000);
    stockfish.addEventListener('message', handler);
    stockfish.postMessage('position fen ' + fen);
    stockfish.postMessage(`go movetime ${movetime}`);
  }));
}

// Возвращает анализ позиции — из кэша (мгновенно), если он ДОСТАТОЧНО
// качественный для запрошенной задачи (minDepth). Наличие записи в кэше
// само по себе больше не гарантирует достаточность (ТЗ п.1): если depth
// кэша ниже minDepth, движок доанализирует эту же позицию дальше и
// результат сольётся в кэш через mergeAnalysisResult (не откатится назад).
// Повторный запуск Stockfish «с нуля» для уже достаточно глубокой позиции
// не выполняется. При timeBounded поиск завершится также по лимиту movetime.
async function analyzePosition(fen, { movetime = 400, minDepth = 0, timeBounded = false } = {}) {
  if (isAnalysisGoodEnough(fen, minDepth)) return analysisCache.get(fen);

  // Останавливаем фоновый анализ (не важно, для этой позиции он идёт или
  // для другой) — движок должен быть свободен перед разовым запросом.
  await stopBackgroundAnalysis();

  return queueEngineTask(async () => {
    const cached = analysisCache.get(fen);
    if (isAnalysisGoodEnough(fen, minDepth)) return cached;

    const targetDepth = Math.max(minDepth, cached ? cached.depth + 1 : 0);
    const search = targetDepth > 0
      ? { depth: targetDepth, movetime: timeBounded ? movetime : undefined }
      : { movetime };
    const result = await runEngineAnalysis(fen, search);
    mergeAnalysisResult(fen, result);
    return analysisCache.get(fen);
  });
}

function movetimeForSkill(level) {
  return 350 + clamp(level || 20, 1, 20) * 55;
}

;
// js/ai-prompts.js
// Готовые факты о позиции для промптов нейросети.
// Модели плохо читают FEN и путают знак оценки: «−79 с точки зрения хода»
// одни понимают как перевес чёрных, другие — белых, а связку или висящую
// фигуру по FEN почти не видят. Поэтому всё это программа считает сама и
// отдаёт словами, а модели остаётся только объяснить.
// Чистые функции (нужен только Chess из chess.js) — их же загружает
// тестовый прогон моделей вне браузера.
'use strict';

const AI_PIECE_NAMES = { p: 'пешка', n: 'конь', b: 'слон', r: 'ладья', q: 'ферзь', k: 'король' };
const AI_PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const AI_SIDE = { w: 'белые', b: 'чёрные' };
const AI_SIDE_ADJ = { w: 'белый', b: 'чёрный' };
const AI_SIDE_ADJ_F = { w: 'белая', b: 'чёрная' }; // пешка, ладья

function aiPieceLabel(color, type) {
  const adj = type === 'p' || type === 'r' ? AI_SIDE_ADJ_F[color] : AI_SIDE_ADJ[color];
  return `${adj} ${AI_PIECE_NAMES[type]}`;
}

/* ---- Оценка словами ----
   scoreWhite — оценка с точки зрения белых в сантипешках; маты кодируются
   как ±(100000 − N), как в engine.js. */
function aiScoreWords(scoreWhite) {
  if (scoreWhite == null) return 'оценки нет';
  if (Math.abs(scoreWhite) >= 90000) {
    const n = 100000 - Math.abs(scoreWhite);
    const side = scoreWhite > 0 ? 'белые' : 'чёрные';
    return n <= 0 ? 'на доске мат' : `${side} ставят мат в ${n} ${n === 1 ? 'ход' : n < 5 ? 'хода' : 'ходов'}`;
  }
  const pawns = Math.abs(scoreWhite) / 100;
  if (pawns < 0.3) return pawns < 0.05 ? 'равно' : `примерно равно (у ${scoreWhite > 0 ? 'белых' : 'чёрных'} +${pawns.toFixed(1)})`;
  const side = scoreWhite > 0 ? 'белых' : 'чёрных';
  const size = pawns < 1 ? 'небольшой' : pawns < 2.5 ? 'заметный' : pawns < 5 ? 'большой' : 'решающий';
  return `${size} перевес ${side}, около ${pawns.toFixed(1)} пешки`;
}

// «для тебя (чёрные) позиция хуже» — чтобы модель не пересчитывала знак сама
function aiScoreForPlayer(scoreWhite, playerColor) {
  if (scoreWhite == null || !playerColor) return '';
  const mine = playerColor === 'w' ? scoreWhite : -scoreWhite;
  const who = `игрок (${AI_SIDE[playerColor]})`;
  if (Math.abs(mine) >= 90000) return mine > 0 ? `${who} ставит мат` : `${who} получает мат`;
  if (Math.abs(mine) < 30) return `для игрока (${AI_SIDE[playerColor]}) позиция примерно равная`;
  return `для игрока (${AI_SIDE[playerColor]}) позиция ${mine > 0 ? 'лучше' : 'хуже'}`;
}

/* ---- Линия ходов в записи SAN с номерами: «8...Nb4 9.Bb3 c6» ---- */
function aiPvToSan(fen, pv, maxPlies = 8) {
  if (!pv) return '';
  const g = new Chess(fen);
  const parts = fen.split(' ');
  let moveNo = parseInt(parts[5], 10) || 1;
  let turn = parts[1];
  const out = [];
  const ucis = (Array.isArray(pv) ? pv : String(pv).trim().split(/\s+/)).slice(0, maxPlies);
  for (const u of ucis) {
    const mv = g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.length === 5 ? u[4] : 'q' });
    if (!mv) break;
    if (turn === 'w') out.push(`${moveNo}.${mv.san}`);
    else out.push(out.length === 0 ? `${moveNo}...${mv.san}` : mv.san);
    if (turn === 'b') moveNo++;
    turn = turn === 'w' ? 'b' : 'w';
  }
  return out.join(' ');
}

// «белый конь c3→d5, взял чёрную пешку d5, шах»
function aiDescribeMove(mv) {
  if (!mv) return '';
  if (mv.flags && (mv.flags.includes('k') || mv.flags.includes('q'))) {
    return `${AI_SIDE[mv.color]} сделали рокировку в ${mv.flags.includes('k') ? 'короткую' : 'длинную'} сторону`;
  }
  let s = `${aiPieceLabel(mv.color, mv.piece)} ${mv.from}→${mv.to}`;
  if (mv.captured) s += `, взятие: ${aiPieceLabel(mv.color === 'w' ? 'b' : 'w', mv.captured)} ${mv.flags && mv.flags.includes('e') ? '(на проходе)' : mv.to}`;
  if (mv.promotion) s += `, превращение в ${AI_PIECE_NAMES[mv.promotion]}`;
  if (/[+#]$/.test(mv.san || '')) s += mv.san.endsWith('#') ? ', мат' : ', шах';
  return s;
}

/* ---- Геометрия: кто бьёт поле, связки ---- */
const AI_FILES = 'abcdefgh';
function aiBoardMap(game) {
  const map = {};
  game.board().forEach((row, i) => row.forEach((sq, f) => { if (sq) map[AI_FILES[f] + (8 - i)] = sq; }));
  return map;
}
function aiSq(f, r) { return f >= 0 && f < 8 && r >= 1 && r <= 8 ? AI_FILES[f] + r : null; }
const AI_ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const AI_DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

// Фигуры цвета color, которые бьют поле sq (без учёта связок своих фигур)
function aiAttackers(map, sq, color) {
  const f = AI_FILES.indexOf(sq[0]);
  const r = +sq[1];
  const res = [];
  const take = (s, types) => { const p = s && map[s]; if (p && p.color === color && types.includes(p.type)) res.push({ ...p, square: s }); };
  const dir = color === 'w' ? -1 : 1; // пешка бьёт вперёд по диагонали — ищем её позади поля
  take(aiSq(f - 1, r + dir), ['p']); take(aiSq(f + 1, r + dir), ['p']);
  for (const [df, dr] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) take(aiSq(f + df, r + dr), ['n']);
  for (const [df, dr] of [...AI_ORTH, ...AI_DIAG]) take(aiSq(f + df, r + dr), ['k']);
  for (const [dirs, types] of [[AI_ORTH, ['r', 'q']], [AI_DIAG, ['b', 'q']]]) {
    for (const [df, dr] of dirs) {
      for (let i = 1; i < 8; i++) {
        const s = aiSq(f + df * i, r + dr * i);
        if (!s) break;
        if (map[s]) { take(s, types); break; }
      }
    }
  }
  return res;
}

// Связки: своя фигура стоит между своим королём (или ферзём) и чужой
// дальнобойной фигурой. С королём фигура уйти не может вовсе, с ферзём —
// может, но тогда ферзь попадает под бой.
function aiPins(map, color) {
  const pins = [];
  const targets = Object.keys(map).filter((s) => map[s].color === color && (map[s].type === 'k' || map[s].type === 'q'));
  for (const behindSq of targets) {
    const behind = map[behindSq];
    const f = AI_FILES.indexOf(behindSq[0]);
    const r = +behindSq[1];
    for (const [dirs, types] of [[AI_ORTH, ['r', 'q']], [AI_DIAG, ['b', 'q']]]) {
      for (const [df, dr] of dirs) {
        let own = null;
        for (let i = 1; i < 8; i++) {
          const s = aiSq(f + df * i, r + dr * i);
          if (!s) break;
          const p = map[s];
          if (!p) continue;
          if (!own) { if (p.color === color && p.type !== 'k') { own = { ...p, square: s }; continue; } break; }
          // Ферзя «прикрывает» только фигура дешевле ферзя от фигуры дешевле ферзя
          const counts = behind.type === 'k' || (own.type !== 'q' && p.type !== 'q');
          if (p.color !== color && types.includes(p.type) && counts) {
            pins.push({ piece: own, by: { ...p, square: s }, behind: { ...behind, square: behindSq }, absolute: behind.type === 'k' });
          }
          break;
        }
      }
    }
  }
  return pins;
}

// Лежит ли sq на отрезке между a и b (включая b) — по этой линии связанная фигура ходить может
function aiOnSegment(a, b, sq) {
  const [af, ar, bf, br, sf, sr] = [a, b, sq].flatMap((s) => [AI_FILES.indexOf(s[0]), +s[1]]);
  const cross = (bf - af) * (sr - ar) - (br - ar) * (sf - af);
  if (cross !== 0) return false;
  return Math.min(af, bf) <= sf && sf <= Math.max(af, bf) && Math.min(ar, br) <= sr && sr <= Math.max(ar, br) && sq !== a;
}

function aiPieceList(map, color) {
  const order = ['k', 'q', 'r', 'b', 'n', 'p'];
  return order.map((t) => {
    const sqs = Object.keys(map).filter((s) => map[s].color === color && map[s].type === t).sort();
    if (!sqs.length) return null;
    const name = t === 'p' ? (sqs.length > 1 ? 'пешки' : 'пешка') : AI_PIECE_NAMES[t];
    return `${name} ${sqs.join(' ')}`;
  }).filter(Boolean).join(', ');
}

/* ---- Блок «ФАКТЫ О ПОЗИЦИИ» ----
   Расстановка словами, шах, связки и все фигуры под боем с нападающими и
   защитниками. Висящие и «под ударом более дешёвой фигуры» помечены. */
function aiPositionFacts(fen, { placement = true } = {}) {
  const g = new Chess(fen);
  const map = aiBoardMap(g);
  const turn = g.turn();
  const lines = [];
  if (placement) {
    lines.push(`Белые: ${aiPieceList(map, 'w')}.`);
    lines.push(`Чёрные: ${aiPieceList(map, 'b')}.`);
  }
  lines.push(`Сейчас ход: ${AI_SIDE[turn]}.`);
  if (g.in_checkmate()) lines.push(`Мат: ${AI_SIDE[turn]} получили мат.`);
  else if (g.in_check()) lines.push(`Шах: ${AI_SIDE_ADJ[turn]} король под шахом.`);
  const absolutePins = [];
  for (const color of ['w', 'b']) {
    for (const pin of aiPins(map, color)) {
      const who = `${aiPieceLabel(color, pin.piece.type)} ${pin.piece.square}`;
      const by = `${aiPieceLabel(pin.by.color, pin.by.type)} ${pin.by.square}`;
      if (pin.absolute) {
        absolutePins.push(pin);
        lines.push(`Связка: ${who} не может уйти с линии — за этой фигурой король ${pin.behind.square}, по линии бьёт ${by}.`);
      } else {
        lines.push(`Связка с ферзём: ${who} прикрывает ферзя ${pin.behind.square}, по линии бьёт ${by} — если эта фигура уйдёт, ферзь окажется под боем.`);
      }
    }
  }
  // Фигура, связанная с королём, бьёт только по линии связки
  const canMoveTo = (a, sq) => {
    const pin = absolutePins.find((x) => x.piece.square === a.square);
    return !pin || aiOnSegment(pin.behind.square, pin.by.square, sq);
  };
  const threats = [];
  for (const sq of Object.keys(map).sort()) {
    const p = map[sq];
    if (p.type === 'k') continue;
    const enemy = p.color === 'w' ? 'b' : 'w';
    let attackers = aiAttackers(map, sq, enemy).filter((a) => canMoveTo(a, sq));
    let defenders = aiAttackers(map, sq, p.color).filter((a) => canMoveTo(a, sq));
    // Король отбирает фигуру, только если поле больше никто не бьёт
    if (attackers.length > 1) defenders = defenders.filter((d) => d.type !== 'k');
    // Король бьёт только незащищённую фигуру
    if (defenders.length) attackers = attackers.filter((a) => a.type !== 'k');
    if (!attackers.length) continue;
    const cheapest = Math.min(...attackers.map((a) => AI_PIECE_VALUES[a.type]));
    const mark = !defenders.length ? ' — БЕЗ ЗАЩИТЫ'
      : cheapest < AI_PIECE_VALUES[p.type] ? ' — нападает более дешёвая фигура'
      : attackers.length > defenders.length ? ' — нападающих больше, чем защитников' : '';
    const list = (arr) => arr.map((a) => `${AI_PIECE_NAMES[a.type]} ${a.square}`).join(', ');
    threats.push({ own: p.color, text: `${aiPieceLabel(p.color, p.type)} ${sq}: нападают ${list(attackers)}; ${defenders.length ? `защищают ${list(defenders)}` : 'защиты нет'}${mark}.` });
  }
  if (g.in_checkmate()) return lines.join('\n');
  if (!threats.length) lines.push('Под боем нет ни одной фигуры.');
  else {
    // Сначала то, что может взять сторона, которая сейчас ходит
    for (const t of threats.filter((x) => x.own !== turn)) lines.push(`Под боем (${AI_SIDE[turn]} могут взять прямо сейчас): ${t.text}`);
    for (const t of threats.filter((x) => x.own === turn)) lines.push(`Под боем (угроза для ${AI_SIDE[turn] === 'белые' ? 'белых' : 'чёрных'}): ${t.text}`);
  }
  return lines.join('\n');
}

/* ---- Чат: блок STOCKFISH ---- */
// sf = { entry: {bestMove, score, depth, seldepth, pv}, alternatives: [{san, score}] },
// score — с точки зрения стороны, которая ходит в fen.
function formatStockfishContextBlock(fen, sf, playerColor = null) {
  if (!sf || !sf.entry || sf.entry.score == null) {
    return '\nSTOCKFISH: анализ этой позиции ещё не готов (недостаточная глубина).';
  }
  const { entry, alternatives } = sf;
  const toWhite = (s) => (fen.split(' ')[1] === 'w' ? s : -s);
  const white = toWhite(entry.score);
  const forPlayer = aiScoreForPlayer(white, playerColor);
  let bestSan = entry.bestMove;
  let bestWords = '';
  try {
    const g = new Chess(fen);
    const mv = g.move({ from: entry.bestMove.slice(0, 2), to: entry.bestMove.slice(2, 4), promotion: entry.bestMove.length === 5 ? entry.bestMove[4] : 'q' });
    if (mv) { bestSan = mv.san; bestWords = aiDescribeMove(mv); }
  } catch (e) { /* оставляем UCI */ }
  let block = `\nSTOCKFISH (глубина ${entry.depth}):\nОценка: ${aiScoreWords(white)}${forPlayer ? `; ${forPlayer}` : ''}.\nЛучший ход: ${bestSan}${bestWords ? ` (${bestWords})` : ''}.`;
  const line = aiPvToSan(fen, entry.pv);
  if (line) block += `\nГлавная линия (лучшая игра обеих сторон): ${line}`;
  if (alternatives && alternatives.length) {
    block += `\nALTERNATIVES:\n${alternatives.map((a, i) => `${i + 1}. ${a.san} — ${aiScoreWords(toWhite(a.score))}`).join('\n')}`;
  }
  return block;
}

/* ---- Чат: системный промпт ассистента ---- */
function buildPositionSystemPrompt(lengthRule, language) {
  return `Ты — шахматный тренер внутри приложения. Общайся с игроком ${language}. ${lengthRule}
В каждом сообщении тебе присылают позицию, историю ходов, блок ФАКТЫ О ПОЗИЦИИ, блок STOCKFISH и вопрос игрока.
Как работать с данными:
- Оценку и лучший ход бери только из блока STOCKFISH. Оценка там уже переведена в слова (чей перевес и для игрока лучше или хуже) — повторяй её смысл, не пересчитывай знак сам.
- Где стоят фигуры, что под боем, что защищено и что связано — бери из блока ФАКТЫ, он посчитан программой по доске и точнее твоего чтения FEN. Не утверждай, что фигура нападает на поле или стоит на поле, если этого нет в фактах или в главной линии.
- Объясняя лучший ход, опирайся на главную линию: какую угрозу создаёт первый ход и чем отвечает соперник. Ходы из линии можно называть.
- Ты НЕ придумываешь и не подбираешь лучший ход самостоятельно: называй bestMove из STOCKFISH или ход из ALTERNATIVES. Если блока STOCKFISH нет или анализ не готов — так и скажи, не гадай.
Отвечай на конкретный вопрос: угрозы, оценка ходов, одна-две идеи, без длинных планов.
Называй фигуры по-русски вместе с полем (конь d5), ходы можно писать в записи из линий (Nb4).
Отвечай простым текстом, без markdown-разметки (никаких **, #, списков через - или цифры).`;
}

/* ---- Окно «Анализ хода»: промпт объяснения ----
   mv — ход из chess.js (verbose), линии — строки UCI от Stockfish. */
function buildMoveExplainPrompt({ fenBefore, fenAfter, mv, bestUci, bestPv, replyPv, evalWhiteBefore, evalWhiteAfter, winBefore, winAfter, verdictLabel, language }) {
  const mover = AI_SIDE[mv.color];
  const isBest = bestUci && (mv.from + mv.to) === bestUci.slice(0, 4);
  const bestSan = bestUci ? (aiPvToSan(fenBefore, bestUci, 1).replace(/^\d+\.(\.\.)?/, '') || bestUci) : null;
  const cap = (s) => (s == null ? null : Math.max(-1000, Math.min(1000, s)));
  const sign = mv.color === 'w' ? 1 : -1;
  const before = cap(evalWhiteBefore);
  const after = cap(evalWhiteAfter);
  let change = '';
  if (before != null && after != null) {
    const delta = ((after - before) * sign) / 100;
    change = Math.abs(delta) < 0.2 ? 'Оценка почти не изменилась.'
      : delta < 0 ? `${mover[0].toUpperCase() + mover.slice(1)} потеряли около ${Math.abs(delta).toFixed(1)} пешки по оценке.`
      : `${mover[0].toUpperCase() + mover.slice(1)} улучшили оценку примерно на ${delta.toFixed(1)} пешки.`;
  }
  const replyLine = aiPvToSan(fenAfter, replyPv);
  const bestLine = aiPvToSan(fenBefore, bestPv || bestUci);
  const lines = [
    `Позиция до хода (FEN): ${fenBefore}`,
    `Ходили: ${mover}. Сыгранный ход: ${mv.san} (${aiDescribeMove(mv)}).`,
    `Категория хода по Stockfish: ${verdictLabel || 'неизвестно'}.`,
    `Оценка до хода: ${aiScoreWords(evalWhiteBefore)}. После хода: ${aiScoreWords(evalWhiteAfter)}. ${change}`,
  ];
  if (winBefore != null && winAfter != null) lines.push(`Шансы ходивших (${mover}) на победу: ${Math.round(winBefore)}% → ${Math.round(winAfter)}%.`);
  if (replyLine) lines.push(`Что Stockfish ждёт после сыгранного хода (лучшая игра обеих сторон): ${replyLine}`);
  if (isBest) lines.push('Сыгранный ход совпадает с лучшим ходом Stockfish.');
  else if (bestSan) lines.push(`Лучший ход по Stockfish вместо сыгранного: ${bestSan}${bestLine ? `, линия: ${bestLine}` : ''}.`);
  lines.push('', 'ФАКТЫ О ПОЗИЦИИ ПОСЛЕ ХОДА (посчитаны программой по доске):', aiPositionFacts(fenAfter, { placement: false }));
  lines.push('', `Объясни человеческим языком, почему ход ${mv.san} получил такую оценку: что он делает и что упускает или чем опасен.
Опирайся на линию «что Stockfish ждёт после сыгранного хода» и на факты: они показывают настоящую причину оценки. Не придумывай угроз и ходов, которых нет в линиях и фактах.${!isBest && bestSan ? ` Коротко скажи, чем лучше ${bestSan}.` : ''}
Если ход лучший или почти не уступает лучшему, так и скажи и не раздувай разницу. Не называй других «лучших ходов», кроме хода Stockfish.
2-3 предложения ${language}, простым текстом, без markdown.`);
  return lines.join('\n');
}

if (typeof module !== 'undefined') {
  module.exports = { aiScoreWords, aiScoreForPlayer, aiPvToSan, aiDescribeMove, aiPositionFacts, formatStockfishContextBlock, buildPositionSystemPrompt, buildMoveExplainPrompt };
}

;
// js/loading-screen.js
// Главное меню можно использовать после инициализации в main.js.
'use strict';

let loadingScreenHidden = false;

function hideLoadingScreen() {
  if (loadingScreenHidden) return;
  loadingScreenHidden = true;
  const el = $id('loadingScreen');
  if (!el) return;
  finishLoadingBackground();
  el.classList.add('is-hidden');
  setTimeout(() => { el.style.display = 'none'; }, 500);
  scheduleHomeTour(); // подсказки для новичков, js/onboarding.js
}

// Вызываем после настройки интерфейса. Не ждём window.load и метрику.
// Шрифтам даём короткую фору, если они ещё не пришли из сети.
async function finishStartup() {
  const fonts = document.fonts?.ready || Promise.resolve();
  const grace = new Promise(resolve => setTimeout(resolve, 150));
  await Promise.all([Promise.race([fonts, grace]), waitForLoadingSwarm()]);
  hideLoadingScreen();
}

;
// js/home-screen.js
// Главный экран: показ/скрытие, выбор режима, модалка цвета и сложности.
'use strict';

/* =========================================================================
   ГЛАВНЫЙ ЭКРАН
   ========================================================================= */
function showHomeScreen() {
  $id('homeScreen').classList.remove('hidden');
  document.querySelector('.app').classList.add('hidden');
  hideModal('colorModal');
  hideModal('characterSetupModal');
  hideModal('characterCardModal');
  initHomeFigures();
  placeModePill();
  updateResumeGameButton();
  scheduleHomeTour(); // подсказки для новичков: если в первый раз не вышло (открыта модалка), покажем сейчас
}
function hideHomeScreen() {
  $id('homeScreen').classList.add('hidden');
  document.querySelector('.app').classList.remove('hidden');
  stopHomeFigures();
  stopHomeSnow();
}

let homeSelectedMode = 'ai';

// Функция для переключения иконки режима
function updateModeIcon(mode) {
  const hints = {
    ai: t('12 уровней сложности'),
    friend: t('По ссылке или за одной доской'),
    characters: t('Придумайте соперника. Он ответит.'),
  };
  $id('homeModeHint').textContent = hints[mode];
  document.querySelectorAll('.mode-icon').forEach(img => {
    const isActive = img.dataset.mode === mode;
    img.classList.toggle('active', isActive);
  });
}

/* ---- Выделение режима: переезжает на новый режим пружинкой, с лёгким перелётом ---- */
const MODE_PILL_SPRING_MS = 380;
const MODE_PILL_SPRING_EASING = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
const MODE_PILL_REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)');

function placeModePill() {
  const active = document.querySelector('.home-mode-btn.is-active');
  const pill = $id('homeModePill');
  // Режимы стоят столбиком или в ряд (на планшете) — подложка повторяет кнопку целиком
  pill.style.top = `${active.offsetTop}px`;
  pill.style.height = `${active.offsetHeight}px`;
  pill.style.left = `${active.offsetLeft}px`;
  pill.style.width = `${active.offsetWidth}px`;
}

function springModePill() {
  const pill = $id('homeModePill');
  // Начинаем с текущего положения: режим могли сменить посреди анимации
  const { top, height, left, width } = getComputedStyle(pill);
  pill.getAnimations().forEach(animation => animation.cancel());
  placeModePill();
  const smooth = !MODE_PILL_REDUCED_MOTION.matches && !document.documentElement.classList.contains('lite');
  if (!smooth) return;
  pill.animate([
    { top, height, left, width },
    { top: pill.style.top, height: pill.style.height, left: pill.style.left, width: pill.style.width },
  ], { duration: MODE_PILL_SPRING_MS, easing: MODE_PILL_SPRING_EASING });
}

window.addEventListener('resize', placeModePill);
if (document.fonts) document.fonts.ready.then(placeModePill); // размер кнопок зависит от шрифта

document.querySelectorAll('.home-mode-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.mode;
    homeSelectedMode = mode;
    document.querySelectorAll('.home-mode-btn').forEach(b => {
      const active = b === btn;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    updateModeIcon(mode);
    springModePill();
  });
});

// Ссылка с посадочной страницы (chesai.ru/?mode=friend): нужный режим уже выбран.
// Параметр убираем из адреса, чтобы он не мешал ссылкам на партию (?g=) и персонажа (?c=).
(function applyLinkedMode() {
  const params = new URLSearchParams(location.search);
  const mode = params.get('mode');
  if (!mode) return;
  const btn = document.querySelector(`.home-mode-btn[data-mode="${CSS.escape(mode)}"]`);
  if (btn && !btn.classList.contains('is-active')) btn.click();
  params.delete('mode');
  const query = params.toString();
  history.replaceState(history.state, '', location.pathname + (query ? `?${query}` : '') + location.hash);
})();

$id('homePlayText').addEventListener('click', () => {
  playSound('ui');
  // Пока игрок выбирает уровень или соперника, движок уже загружается.
  if (!stockfish && homeSelectedMode === 'ai') initStockfish();
  state.mode = homeSelectedMode;
  if (state.mode === 'friend') {
    // По ссылке или на одном устройстве — выбор в окне js/online.js
    openFriendModal();
  } else if (state.mode === 'characters') {
    openCharacterSetup();
  } else {
    resetDifficultyChoice();
    showModal('colorModal');
    $id('colorModal').querySelector('.difficulty-modal').scrollTop = 0;
    centerAiLevelWheel();
    $id('aiLevelWheel').focus({ preventScroll: true });
  }
});

/* ---- Модалка цвета/сложности ---- */
let chosenColor = null;
let chosenLevel = null;

/* ---- Уровни Stockfish ----
   Все уровни, кроме «Максимума», играют тем же механизмом, что и персонажи
   (ходы из вариантов движка с откалиброванной долей ошибок, см.
   characterMovePolicy в js/opponents.js), — поэтому рейтинг уровня совпадает
   со шкалой разбора партии. «Максимум» — полная сила Stockfish.
   skill — прежний Skill Level (8/14/20): по нему считаются достижения
   «Лёгкий/Средний/Сложный уровень» и колонка skill_level в истории партий. */
const AI_LEVELS = [
  { id: 1, elo: 400, group: 'novice' }, { id: 2, elo: 600, group: 'novice' }, { id: 3, elo: 800, group: 'novice' },
  { id: 4, elo: 1000, group: 'amateur' }, { id: 5, elo: 1200, group: 'amateur' }, { id: 6, elo: 1400, group: 'amateur' },
  { id: 7, elo: 1600, group: 'club' }, { id: 8, elo: 1800, group: 'club' }, { id: 9, elo: 2000, group: 'club' },
  { id: 10, elo: 2200, group: 'master' }, { id: 11, elo: 2500, group: 'master' },
  { id: 12, elo: 3000, group: 'max', max: true },
];
const AI_GROUP_LABEL = { novice: 'новичок', amateur: 'любитель', club: 'клубный игрок', master: 'мастер', max: 'максимум' };
const DEFAULT_AI_LEVEL = 1;

function aiLevelById(id) { return AI_LEVELS.find(l => l.id === id) || AI_LEVELS.find(l => l.id === DEFAULT_AI_LEVEL); }
function aiLevelSkill(level) { return level.max ? 20 : level.elo <= 1400 ? 8 : 14; }
function currentAiLevel() { return aiLevelById(state.aiLevel); }
// «новичок · ≈600» / «максимум»
function aiLevelLabel(level = currentAiLevel()) {
  return level.max ? t(AI_GROUP_LABEL.max) : `${t(AI_GROUP_LABEL[level.group])} · ≈${level.elo}`;
}
// Рейтинг соперника-Stockfish для разбора, истории и рейтинга аккаунта
function aiOpponentElo() { return currentAiLevel().elo; }
// Старая партия из истории: уровень по сохранённому рейтингу соперника
function aiLevelFromElo(elo) {
  if (!Number.isFinite(elo)) return DEFAULT_AI_LEVEL;
  return AI_LEVELS.reduce((best, l) => (Math.abs(l.elo - elo) < Math.abs(best.elo - elo) ? l : best)).id;
}

function renderAiLevelWheel() {
  const ui = $id('aiLevelWheelUi');
  if (ui.childElementCount) return;
  ui.innerHTML = `
    <div class="ai-level-wheel-frame">
      <div id="aiLevelWheel" class="ai-level-wheel" role="listbox" aria-labelledby="aiLevelPickerLabel" tabindex="0">
        ${AI_LEVELS.map(level => `<button type="button" tabindex="-1" role="option"
            id="ai-wheel-level-${level.id}" data-wheel-level="${level.id}" aria-selected="false"
            aria-label="${escapeHtml(level.max ? t('Полная сила') : aiLevelLabel(level))}">
          <span>${level.max ? escapeHtml(t('Макс.')) : level.elo}</span>
        </button>`).join('')}
      </div>
    </div>`;
  const wheel = $id('aiLevelWheel');
  const options = [...wheel.children];
  // При повороте телефона меняется высота строки. Старое смещение в пикселях
  // больше не соответствует выбранному уровню, даже если прокрутки не было.
  const alignAfterResize = () => {
    if (!wheel.clientHeight || options[0].offsetHeight === wheelRowHeight) return false;
    centerAiLevelWheel();
    return true;
  };
  window.addEventListener('resize', alignAfterResize);
  const chooseIndex = index => {
    chosenLevel = AI_LEVELS[Math.max(0, Math.min(AI_LEVELS.length - 1, index))].id;
    centerAiLevelWheel();
    syncAiLevelChoice();
  };
  // Один щелчок колеса часто равен 100–120 px, а строка всего 34–52 px.
  // Мелкие движения тачпада складываем, не теряя направление.
  let delta = 0, lastWheel = 0;
  let drag = null, suppressClick = false;
  wheel.addEventListener('wheel', event => {
    if (event.ctrlKey || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    event.preventDefault();
    if (drag) return;
    if (event.timeStamp - lastWheel > 160 || delta * event.deltaY < 0) delta = 0;
    lastWheel = event.timeStamp;
    delta += event.deltaY;
    if (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL && Math.abs(delta) < wheelRowHeight / 2) return;
    chooseIndex(AI_LEVELS.findIndex(level => level.id === chosenLevel) + Math.sign(delta));
    delta = 0;
  }, { passive: false });

  // На сенсорном экране остаются нативные прокрутка и инерция.
  wheel.addEventListener('pointerdown', event => {
    suppressClick = false;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    wheel.focus({ preventScroll: true });
    drag = { id: event.pointerId, y: event.clientY, top: wheel.scrollTop };
    event.target.setPointerCapture(event.pointerId);
  });
  wheel.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const distance = drag.y - event.clientY;
    if (!suppressClick && Math.abs(distance) < 4) return;
    suppressClick = true;
    wheel.classList.add('is-dragging');
    wheel.scrollTop = drag.top + distance;
  });
  function finishDrag(event) {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    if (!suppressClick) return;
    const index = Math.round(wheel.scrollTop / wheelRowHeight);
    wheel.classList.remove('is-dragging');
    chooseIndex(index);
  }
  wheel.addEventListener('pointerup', finishDrag);
  wheel.addEventListener('pointercancel', finishDrag);
  wheel.addEventListener('lostpointercapture', finishDrag);
  wheel.addEventListener('scroll', () => {
    if (!wheel.clientHeight || alignAfterResize()) return;
    const position = wheel.scrollTop / wheelRowHeight;
    options.forEach((option, index) => {
      const offset = Math.max(-2, Math.min(2, index - position));
      option.style.setProperty('--wheel-offset', offset);
      option.style.setProperty('--wheel-distance', Math.abs(offset));
    });
    const level = AI_LEVELS[Math.round(position)];
    if (level && level.id !== chosenLevel) {
      chosenLevel = level.id;
      syncAiLevelChoice();
    }
  }, { passive: true });
  wheel.addEventListener('click', event => {
    if (suppressClick && event.detail) return;
    const button = event.target.closest('[data-wheel-level]');
    if (!button) return;
    playSound('ui');
    chosenLevel = Number(button.dataset.wheelLevel);
    centerAiLevelWheel();
    syncAiLevelChoice();
    wheel.focus({ preventScroll: true });
  });
  wheel.addEventListener('keydown', event => {
    const index = AI_LEVELS.findIndex(level => level.id === chosenLevel);
    const next = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: AI_LEVELS.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    chooseIndex(next);
  });
}

let wheelRowHeight = 0;
function centerAiLevelWheel() {
  const wheel = $id('aiLevelWheel');
  if (!wheel?.clientHeight) return;
  const index = AI_LEVELS.findIndex(level => level.id === chosenLevel);
  wheelRowHeight = wheel.firstElementChild.offsetHeight;
  wheel.scrollTop = index * wheelRowHeight;
}
function syncAiLevelChoice() {
  const level = aiLevelById(chosenLevel);
  document.querySelectorAll('.ai-shortcuts button').forEach(button => {
    button.setAttribute('aria-pressed', String(Number(button.dataset.level) === level.id));
  });
  const wheel = $id('aiLevelWheel');
  wheel.setAttribute('aria-activedescendant', `ai-wheel-level-${level.id}`);
  for (const option of wheel.children) {
    option.setAttribute('aria-selected', String(Number(option.dataset.wheelLevel) === level.id));
  }
  $id('aiLevelRating').textContent = level.max ? t('Полная сила') : t(AI_GROUP_LABEL[level.group]);
}

document.querySelectorAll('.ai-shortcuts button').forEach(button => {
  button.addEventListener('click', () => {
    chosenLevel = Number(button.dataset.level);
    centerAiLevelWheel();
    syncAiLevelChoice();
    playSound('ui');
  });
});
// Сохраняем выбор игрока. При первом запуске — белые и 400 Elo.
function resetDifficultyChoice() {
  renderAiLevelWheel();
  chosenColor = localStorage.getItem('chessLastColor') === 'b' ? 'b' : 'w';
  let saved = parseInt(localStorage.getItem('chessLastAiLevel'), 10);
  if (!AI_LEVELS.some(l => l.id === saved)) {
    // Раньше было три уровня — переносим выбор: лёгкий → 1400, средний → 2200, сложный → максимум
    const legacy = parseInt(localStorage.getItem('chessLastLevel'), 10);
    saved = legacy === 8 ? 6 : legacy === 14 ? 10 : legacy === 20 ? 12 : DEFAULT_AI_LEVEL;
  }
  chosenLevel = saved;
  document.querySelectorAll('#colorModal .color-choice-btn').forEach(b => {
    const active = b.dataset.color === chosenColor;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', String(active));
  });
  syncAiLevelChoice();
  updateStartAiBtn();
}
function updateStartAiBtn() {
  const btn = $id('startAiGameBtn');
  btn.disabled = !(chosenColor && chosenLevel);
}
document.querySelectorAll('#colorModal .color-choice-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    playSound('ui');
    chosenColor = btn.dataset.color;
    document.querySelectorAll('#colorModal .color-choice-btn').forEach(b => {
      const active = b === btn;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    updateStartAiBtn();
  });
});
$id('colorModalBackBtn').addEventListener('click', () => hideModal('colorModal'));
$id('startAiGameBtn').addEventListener('click', () => {
  playSound('ui');
  if (!chosenColor || !chosenLevel) return;
  if (!confirmNewLocalGame()) return;
  state.playerColor = chosenColor;
  state.aiColor = chosenColor === 'w' ? 'b' : 'w';
  state.aiLevel = chosenLevel;
  state.skillLevel = aiLevelSkill(aiLevelById(chosenLevel));
  try {
    localStorage.setItem('chessLastColor', chosenColor);
    localStorage.setItem('chessLastAiLevel', String(chosenLevel));
  } catch (e) { /* хранилище недоступно — просто не запоминаем */ }
  hideModal('colorModal');
  if (stockfish && isEngineReady) {
    stockfish.postMessage(`setoption name Skill Level value ${state.skillLevel}`);
  }
  hideHomeScreen();
  initGame();
});

;
// js/openings.js
// Дебютная книга персонажей. У персонажа репертуар из трёх пунктов: система
// за белых и две защиты за чёрных — против 1.e4 и против 1.d4. Нейросеть при
// создании персонажа выбирает их из этого списка по id, карточка показывает
// ровно их, а в партии персонаж разыгрывает их по вариантам, пока соперник не
// свернёт с теории. Варианты — ходы обеих сторон от начальной позиции: если
// сыгранные ходы совпали с началом варианта, следующий ход берём оттуда.
// Ходы проверяет chess.js (checkOpeningLine, лениво и в свободное время — см.
// конец файла): ошибка в книге обрежет вариант, а не заставит персонажа сделать
// невозможный ход.
'use strict';

const OPENING_BOOK = {
  /* ===================== БЕЛЫЕ ===================== */
  'w-italian': {
    side: 'w',
    name: { ru: 'Итальянская партия', en: 'Italian Game' },
    keywords: ['итальян', 'джуоко', 'italian', 'giuoco'],
    lines: [
      'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6',
      'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6 c3',
      'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 c3 d6 O-O O-O',
      'e4 e5 Nf3 Nc6 Bc4 Be7 d4 d6 d5 Nb8',
      'e4 e5 Nf3 d6 d4 exd4 Nxd4 Nf6 Nc3 Be7',
      'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3',
      'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6',
      'e4 c5 c3 d5 exd5 Qxd5 d4 Nf6 Nf3 e6',
      'e4 c5 c3 Nc6 d4 cxd4 cxd4 d5 exd5 Qxd5',
      'e4 c5 c3 e6 d4 d5 e5 Nc6 Nf3',
      'e4 c5 c3 d6 d4 Nf6 Bd3',
      'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3',
      'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3',
      'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4',
      'e4 d5 exd5 Nf6 d4 Nxd5 Nf3',
      'e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O',
      'e4 g6 d4 Bg7 Nc3 d6 Nf3',
      'e4 Nf6 e5 Nd5 d4 d6 Nf3 Bg4 Be2 e6 O-O',
      'e4 Nc6 d4 e5 d5 Nce7',
    ],
  },
  'w-ruy': {
    side: 'w',
    name: { ru: 'Испанская партия', en: 'Ruy Lopez' },
    keywords: ['испанск', 'руи лопес', 'ruy lopez', 'spanish'],
    lines: [
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3',
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4 d4 b5 Bb3 d5 dxe5 Be6',
      'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8',
      'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6 d4',
      'e4 e5 Nf3 Nc6 Bb5 Bc5 c3 Nf6 O-O O-O d4 Bb6',
      'e4 e5 Nf3 Nc6 Bb5 d6 d4 Bd7 Nc3 Nf6 O-O',
      'e4 e5 Nf3 Nc6 Bb5 Nd4 Nxd4 exd4 O-O c6 Bc4',
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 d6 c3 Bd7 d4',
      'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 Nc3 Nxc3 dxc3 Be7 Be3',
      'e4 e5 Nf3 d6 d4 Nf6 Nc3 Nbd7 Bc4 Be7 O-O',
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3',
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6',
      'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5',
      'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7 Be3 a6 Qd2',
      'e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6 Bd3 Nf6 O-O',
      'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 c4 Nf6 Nc3 d6',
      'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4',
      'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 Bxe7 Qxe7 f4',
      'e4 e6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Nf3 Ngf6 Nxf6+ Nxf6',
      'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7',
      'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Nf3 Ngf6 Nxf6+ Nxf6',
      'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 Bf5 Bc4 e6',
      'e4 d5 exd5 Qxd5 Nc3 Qd6 d4 Nf6 Nf3 a6 g3',
      'e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 c6 f3',
      'e4 g6 d4 Bg7 Nc3 d6 Be3 a6 Qd2',
      'e4 Nf6 e5 Nd5 d4 d6 Nf3 g6 Bc4 Nb6 Bb3 Bg7 Ng5',
    ],
  },
  'w-scotch': {
    side: 'w',
    name: { ru: 'Шотландская партия', en: 'Scotch Game' },
    keywords: ['шотланд', 'scotch'],
    lines: [
      'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4',
      'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Bc4',
      'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nb3 Bb6 a4 a6',
      'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Qh4 Nc3 Bb4 Be2',
      'e4 e5 Nf3 Nc6 d4 Nxd4 Nxd4 exd4 Qxd4',
      'e4 e5 Nf3 d6 d4 exd4 Nxd4 Nf6 Nc3 Be7 Bf4',
      'e4 e5 Nf3 Nf6 d4 Nxe4 Bd3 d5 Nxe5 Nd7 Nxd7 Bxd7 O-O',
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4',
      'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 d6 Bg5 e6 Qd2',
      'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nf6 Nc3 d6 g4',
      'e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7 Bd3 c5 c3 Nc6 Ne2',
      'e4 e6 d4 d5 Nd2 c5 exd5 Qxd5 Ngf3 cxd4 Bc4 Qd6 O-O',
      'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3',
      'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bd2',
      'e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O Bd3',
      'e4 Nf6 e5 Nd5 d4 d6 c4 Nb6 exd6 cxd6 Nc3 g6',
    ],
  },
  'w-kings-gambit': {
    side: 'w',
    name: { ru: 'Королевский гамбит', en: "King's Gambit" },
    keywords: ['королевский гамбит', "king's gambit", 'kings gambit'],
    lines: [
      'e4 e5 f4 exf4 Nf3 g5 h4 g4 Ne5 Nf6',
      'e4 e5 f4 exf4 Nf3 d6 d4 g5 h4 g4 Ng1',
      'e4 e5 f4 exf4 Nf3 d5 exd5 Nf6 Bb5+ c6 dxc6',
      'e4 e5 f4 exf4 Bc4 Nf6 Nc3 c6',
      'e4 e5 f4 d5 exd5 exf4 Nf3 Nf6 Bb5+',
      'e4 e5 f4 Bc5 Nf3 d6 c3 Nf6 d4',
      'e4 e5 f4 d5 exd5 e4 d3 Nf6 dxe4 Nxe4 Nf3',
      'e4 e5 f4 Nc6 Nf3 exf4 d4',
      'e4 c5 Nc3 Nc6 f4 g6 Nf3 Bg7 Bb5 Nd4 O-O',
      'e4 c5 f4 d5 exd5 Nf6 Bb5+ Bd7',
      'e4 c5 f4 Nc6 Nf3 g6 Bb5 Bg7 O-O',
      'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6',
      'e4 e6 f4 d5 e5 c5 Nf3 Nc6',
      'e4 c6 d4 d5 f3 e6 Nc3 Bb4 Bd2',
      'e4 c6 d4 d5 f3 dxe4 fxe4 e5 Nf3',
      'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Bc4',
      'e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 c5',
      'e4 g6 d4 Bg7 Nc3 d6 f4 Nf6 Nf3',
      'e4 Nf6 e5 Nd5 c4 Nb6 d4 d6 f4',
    ],
  },
  'w-vienna': {
    side: 'w',
    name: { ru: 'Венская партия', en: 'Vienna Game' },
    keywords: ['венск', 'vienna'],
    lines: [
      'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 d4',
      'e4 e5 Nc3 Nf6 Bc4 Nxe4 Qh5 Nd6 Bb3 Nc6 Nb5 g6 Qf3 f5',
      'e4 e5 Nc3 Nc6 Bc4 Bc5 Qg4 Qf6 Nd5',
      'e4 e5 Nc3 Nc6 f4 exf4 Nf3 g5 h4 g4 Ng5',
      'e4 e5 Nc3 Bc5 Nf3 d6 d4 exd4 Nxd4 Nf6',
      'e4 e5 Nc3 Nf6 g3 d5 exd5 Nxd5 Bg2 Nxc3 bxc3 Bd6',
      'e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6 Be3 e5 Qd2',
      'e4 c5 Nc3 d6 f4 Nc6 Nf3 g6 Bb5 Bd7',
      'e4 c5 Nc3 e6 Nf3 Nc6 d4 cxd4 Nxd4 Qc7',
      'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4',
      'e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4 c5 Nf3 Nc6 Be3',
      'e4 c6 Nc3 d5 Nf3 Bg4 h3 Bxf3 Qxf3 e6 d4',
      'e4 c6 Nc3 d5 Nf3 dxe4 Nxe4 Nf6 Qe2',
      'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 Bf5 Bd2 e6',
      'e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 O-O O-O-O',
      'e4 Nf6 Nc3 d5 e5 Nfd7 d4 e6',
    ],
  },
  'w-queens-gambit': {
    side: 'w',
    name: { ru: 'Ферзевый гамбит', en: "Queen's Gambit" },
    keywords: ['ферзевый гамбит', "queen's gambit", 'queens gambit'],
    lines: [
      'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6',
      'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 c6 Qc2 Be7 e3',
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O',
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6 Bg5 h6 Bh4 dxc4 e4 g5 Bg3 b5',
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Bd3 dxc4 Bxc4 b5 Bd3',
      'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6 a4',
      'd4 d5 c4 dxc4 e4 e5 Nf3 exd4 Bxc4 Nc6 O-O',
      'd4 d5 c4 Nc6 Nc3 dxc4 Nf3 Nf6 e4 Bg4 Be3',
      'd4 d5 c4 e5 dxe5 d4 Nf3 Nc6 g3 Be6 Nbd2',
      'd4 d5 c4 e6 Nc3 c5 cxd5 exd5 Nf3 Nc6 g3 Nf6 Bg2 Be7 O-O O-O',
      'd4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3 b6 Bg5',
      'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O',
      'd4 Nf6 c4 e6 Nc3 d5 Bg5 Be7 e3 O-O Nf3',
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7',
      'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Nf3 c5 Be3',
      'd4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6 Nf3 Bg7 Be2',
      'd4 Nf6 c4 c5 d5 b5 cxb5 a6 bxa6 g6 Nc3 Bxa6 e4',
      'd4 Nf6 c4 e5 dxe5 Ng4 Bf4 Nc6 Nf3 Bb4+ Nbd2',
      'd4 Nf6 c4 d6 Nc3 e5 Nf3 Nbd7 e4',
      'd4 f5 c4 Nf6 Nc3 e6 Nf3 Be7 g3 O-O Bg2 d6 O-O',
      'd4 f5 c4 Nf6 g3 g6 Bg2 Bg7 Nf3 O-O O-O d6 Nc3',
      'd4 e6 c4 Bb4+ Bd2 Qe7',
      'd4 d6 c4 e5 Nf3 exd4 Nxd4',
      'd4 g6 c4 Bg7 Nc3 d6 e4',
      'd4 c5 d5 e5 e4 d6 Nc3',
    ],
  },
  'w-london': {
    side: 'w',
    name: { ru: 'Лондонская система', en: 'London System' },
    keywords: ['лондон', 'london'],
    lines: [
      'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3 O-O Bd3',
      'd4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bg3 O-O Bd3 c5 c3',
      'd4 d5 Bf4 c5 e3 Nc6 c3 Nf6 Nd2',
      'd4 d5 Bf4 Bf5 e3 e6 c4',
      'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3',
      'd4 Nf6 Bf4 e6 e3 c5 c3 Nc6 Nd2 d5 Ngf3 Bd6',
      'd4 Nf6 Bf4 c5 c3 Qb6 Qb3',
      'd4 Nf6 Bf4 d6 e3 g6 h3 Bg7 Nf3 O-O Be2',
      'd4 Nf6 Bf4 b6 e3 Bb7 Nd2 e6 Ngf3',
      'd4 e6 Bf4 c5 e3 Nc6 c3',
      'd4 f5 Bf4 Nf6 e3 e6 Nf3 b6',
      'd4 g6 Bf4 Bg7 e3 d6 Nf3',
      'd4 c5 d5 e5 e4 d6 Nc3',
      'd4 d6 Bf4 Nf6 e3 g6',
    ],
  },
  'w-catalan': {
    side: 'w',
    name: { ru: 'Каталонское начало', en: 'Catalan Opening' },
    keywords: ['каталон', 'catalan'],
    lines: [
      'd4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O dxc4 Qc2 a6 Qxc4 b5 Qc2 Bb7',
      'd4 Nf6 c4 e6 g3 d5 Bg2 dxc4 Nf3 c5 O-O Nc6 Qa4',
      'd4 Nf6 c4 e6 g3 Bb4+ Bd2 Be7 Bg2 d5 Nf3 O-O O-O',
      'd4 Nf6 c4 e6 g3 c5 d5 exd5 cxd5 d6 Nc3 g6 Bg2 Bg7 Nf3 O-O O-O',
      'd4 Nf6 c4 g6 g3 Bg7 Bg2 O-O Nc3 d6 Nf3 Nbd7 O-O e5 e4',
      'd4 Nf6 c4 g6 g3 d5 Bg2 Bg7 cxd5 Nxd5 Nf3 O-O O-O',
      'd4 Nf6 c4 c5 d5 e6 g3 exd5 cxd5 d6 Bg2',
      'd4 Nf6 c4 e5 dxe5 Ng4 Nf3 Bc5 e3 Nc6',
      'd4 d5 c4 e6 g3 Nf6 Bg2 Be7 Nf3 O-O O-O dxc4 Qc2 a6 Qxc4 b5 Qc2 Bb7',
      'd4 d5 c4 c6 Nf3 Nf6 g3 dxc4 Bg2',
      'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4',
      'd4 d5 c4 Nc6 Nf3 Bg4 cxd5 Bxf3 gxf3 Qxd5 e3',
      'd4 f5 g3 Nf6 Bg2 g6 Nf3 Bg7 O-O O-O c4 d6 Nc3',
      'd4 e6 c4 f5 g3 Nf6 Bg2',
      'd4 g6 c4 Bg7 Nf3 d6 g3',
      'd4 d6 c4 e5 Nf3 e4 Nfd2 f5 Nc3',
    ],
  },
  'w-trompowsky': {
    side: 'w',
    name: { ru: 'Атака Тромповского', en: 'Trompowsky Attack' },
    keywords: ['тромповск', 'trompowsky'],
    lines: [
      'd4 Nf6 Bg5 Ne4 Bf4 c5 f3 Qa5+ c3 Nf6 d5',
      'd4 Nf6 Bg5 Ne4 Bf4 d5 e3 c5 Bd3',
      'd4 Nf6 Bg5 e6 e4 h6 Bxf6 Qxf6 Nc3 d6 Qd2',
      'd4 Nf6 Bg5 c5 d5 Qb6 Nc3',
      'd4 Nf6 Bg5 d5 Bxf6 exf6 e3 c6 c4',
      'd4 Nf6 Bg5 g6 Bxf6 exf6 e3 Bg7 c4',
      'd4 d5 Bg5 h6 Bh4 c5 e3 Nc6 c3',
      'd4 d5 Bg5 c6 e3 Qb6 Qc1',
      'd4 d5 Bg5 Nf6 Bxf6 exf6 e3 Bd6 c4',
      'd4 e6 e4 d5 Nc3',
      'd4 f5 Bg5 g6 Nc3 Bg7 h4',
      'd4 g6 e4 Bg7 Nc3 d6 Be3',
      'd4 d6 e4 Nf6 Nc3 g6 Be3',
      'd4 c5 d5 Nf6 Nc3 d6 e4 g6',
    ],
  },
  'w-english': {
    side: 'w',
    name: { ru: 'Английское начало', en: 'English Opening' },
    keywords: ['английск', 'english'],
    lines: [
      'c4 e5 Nc3 Nf6 g3 d5 cxd5 Nxd5 Bg2 Nb6 Nf3 Nc6 O-O Be7',
      'c4 e5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6 e4',
      'c4 e5 g3 Nf6 Bg2 d5 cxd5 Nxd5 Nc3 Nb6',
      'c4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 Nf3 e5 O-O Nge7',
      'c4 c5 Nf3 Nf6 Nc3 d5 cxd5 Nxd5 g3 Nc6 Bg2',
      'c4 Nf6 Nc3 e5 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2',
      'c4 Nf6 Nc3 g6 e4 d6 d4 Bg7 Be2 O-O',
      'c4 Nf6 Nc3 e6 Nf3 d5 d4 Be7 Bg5',
      'c4 Nf6 Nc3 d5 cxd5 Nxd5 g3 g6 Bg2 Nxc3 bxc3 Bg7',
      'c4 e6 Nc3 d5 d4 Nf6 Bg5',
      'c4 c6 e4 d5 exd5 cxd5 cxd5 Nf6 Nc3 Nxd5 Nf3',
      'c4 g6 Nc3 Bg7 g3 c5 Bg2 Nc6',
      'c4 f5 Nc3 Nf6 g3 g6 Bg2 Bg7 Nf3 O-O O-O d6',
      'c4 d5 cxd5 Qxd5 Nc3 Qd8 d4 Nf6 Nf3',
      'c4 b6 Nc3 Bb7 e4 e6',
    ],
  },
  'w-reti': {
    side: 'w',
    name: { ru: 'Начало Рети', en: 'Réti Opening' },
    keywords: ['рети', 'reti', 'réti'],
    lines: [
      'Nf3 d5 g3 Nf6 Bg2 c6 O-O Bg4 d3 Nbd7 Nbd2 e5 e4',
      'Nf3 d5 c4 d4 e3 Nc6 exd4 Nxd4 Nxd4 Qxd4 Nc3',
      'Nf3 d5 c4 e6 g3 Nf6 Bg2 Be7 O-O O-O d4',
      'Nf3 d5 c4 c6 b3 Nf6 g3 Bf5 Bg2 e6 O-O',
      'Nf3 d5 c4 dxc4 e3 Nf6 Bxc4 e6',
      'Nf3 Nf6 c4 g6 Nc3 Bg7 e4 d6 d4 O-O Be2 e5 O-O',
      'Nf3 Nf6 c4 e6 g3 d5 Bg2 Be7 O-O O-O d4',
      'Nf3 Nf6 c4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 O-O O-O',
      'Nf3 c5 c4 Nc6 Nc3 g6 g3 Bg7 Bg2 e5',
      'Nf3 f5 g3 Nf6 Bg2 g6 O-O Bg7 d3 O-O',
      'Nf3 g6 g3 Bg7 Bg2 d6 O-O e5 d3',
      'Nf3 e6 g3 d5 Bg2 Nf6 O-O Be7 d3',
      'Nf3 d6 d4 Nf6 c4 g6',
      'Nf3 Nc6 d4 d5 c4',
    ],
  },
  'w-kia': {
    side: 'w',
    name: { ru: 'Староиндийская атака', en: "King's Indian Attack" },
    keywords: ['староиндийская атака', "king's indian attack", 'kia'],
    lines: [
      'Nf3 d5 g3 Nf6 Bg2 c5 O-O Nc6 d3 e6 Nbd2 Be7 e4',
      'Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7 d3 O-O Nbd2 c5 e4 Nc6 Re1',
      'Nf3 d5 g3 Bg4 Bg2 Nd7 O-O Ngf6 d3 e6 Nbd2',
      'Nf3 d5 g3 c5 Bg2 Nc6 O-O e5 d3 Nf6 e4',
      'Nf3 Nf6 g3 d5 Bg2 c6 O-O Bg4 d3 Nbd7 Nbd2 e5 e4',
      'Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O d3 d6 e4 e5 Nc3',
      'Nf3 c5 g3 Nc6 Bg2 g6 O-O Bg7 d3 d6 e4 e5 c3',
      'Nf3 e6 g3 d5 Bg2 Nf6 O-O Be7 d3 O-O Nbd2 c5 e4',
      'Nf3 f5 g3 Nf6 Bg2 g6 d3 Bg7 e4 fxe4 dxe4 d6',
      'Nf3 g6 g3 Bg7 Bg2 d5 O-O Nf6 d3 O-O Nbd2',
      'Nf3 Nc6 d4 d5 g3',
      'Nf3 d6 g3 e5 d3 Nf6 Bg2',
    ],
  },
  'w-bird': {
    side: 'w',
    name: { ru: 'Дебют Берда', en: "Bird's Opening" },
    keywords: ['берд', 'bird'],
    lines: [
      'f4 d5 Nf3 Nf6 e3 g6 Be2 Bg7 O-O O-O d3 c5',
      'f4 d5 Nf3 Nf6 e3 c5 b3 Nc6 Bb2 e6 Bb5',
      'f4 d5 Nf3 g6 e3 Bg7 Be2 Nf6 O-O O-O d3',
      'f4 Nf6 Nf3 g6 e3 Bg7 Be2 O-O O-O d6 d3',
      'f4 Nf6 Nf3 d6 d3 e5 fxe5 dxe5 e4',
      'f4 e5 fxe5 d6 exd6 Bxd6 Nf3 g5 g3',
      'f4 e5 fxe5 d6 exd6 Bxd6 Nf3 Nf6 d4',
      'f4 c5 Nf3 Nc6 e3 g6 Bb5 Bg7 O-O',
      'f4 g6 Nf3 Bg7 e3 d6 d4',
      'f4 e6 Nf3 d5 e3 Nf6 b3 c5 Bb2',
      'f4 f5 Nf3 Nf6 e3 e6',
    ],
  },

  /* ===================== ЧЁРНЫЕ ПРОТИВ 1.e4 ===================== */
  'open-e5': {
    side: 'b', against: 'e4',
    name: { ru: 'Открытые дебюты (1…e5)', en: 'Open games (1…e5)' },
    keywords: ['1…e5', '1...e5', 'открыт', 'испанск', 'итальянск', 'шотландск', 'open game'],
    lines: [
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O',
      'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5',
      'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6 d4 exd4 Nxd4 c5',
      'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O',
      'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 c3 a6',
      'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4',
      'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O',
      'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7',
      'e4 e5 Nf3 Nc6 d4 exd4 Bc4 Bc5 c3 Nf6',
      'e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 O-O O-O',
      'e4 e5 Nf3 Nc6 Nc3 Nf6 d4 exd4 Nxd4 Bb4 Nxc6 bxc6 Bd3 d5',
      'e4 e5 Nf3 Nc6 c3 Nf6 d4 Nxe4',
      'e4 e5 Nf3 Nc6 Be2 Nf6 d3 d5',
      'e4 e5 Nc3 Nf6 Nf3 Nc6 d4 exd4 Nxd4 Bb4',
      'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7',
      'e4 e5 Bc4 Nf6 d3 c6 Nf3 d5',
      'e4 e5 f4 exf4 Nf3 g5 h4 g4',
      'e4 e5 d4 exd4 Qxd4 Nc6 Qe3 Nf6',
      'e4 e5 d3 Nc6 Nf3 d5',
      'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5',
    ],
  },
  petrov: {
    side: 'b', against: 'e4',
    name: { ru: 'Русская партия (защита Петрова)', en: 'Petrov Defence' },
    keywords: ['русская партия', 'петров', 'petrov', 'petroff', 'russian game'],
    lines: [
      'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Nc6 O-O Be7',
      'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 Nc3 Nxc3 dxc3 Be7',
      'e4 e5 Nf3 Nf6 d4 Nxe4 Bd3 d5 Nxe5 Nd7',
      'e4 e5 Nf3 Nf6 Nc3 Nc6 Bb5 Bb4',
      'e4 e5 Nc3 Nf6 Nf3 Nc6 Bb5 Bb4',
      'e4 e5 Bc4 Nf6 d3 c6 Nf3 d5 Bb3 Bd6',
      'e4 e5 f4 d5 exd5 e4',
      'e4 e5 d4 exd4 Qxd4 Nc6 Qe3 Nf6',
    ],
  },
  philidor: {
    side: 'b', against: 'e4',
    name: { ru: 'Защита Филидора', en: 'Philidor Defence' },
    keywords: ['филидор', 'philidor'],
    lines: [
      'e4 e5 Nf3 d6 d4 Nf6 Nc3 Nbd7 Bc4 Be7 O-O O-O',
      'e4 e5 Nf3 d6 d4 exd4 Nxd4 Nf6 Nc3 Be7 Bf4 O-O',
      'e4 e5 Nf3 d6 Bc4 Be7 d4 exd4 Nxd4 Nf6',
      'e4 e5 Nc3 Nf6 Nf3 d6 d4 Nbd7',
      'e4 e5 f4 exf4 Nf3 d6 d4 g5',
      'e4 e5 Bc4 Nf6 d3 c6',
      'e4 e5 d4 exd4 Qxd4 Nc6 Qe3 Nf6',
      'e4 d6 d4 Nf6 Nc3 e5 Nf3 Nbd7',
    ],
  },
  sicilian: {
    side: 'b', against: 'e4',
    name: { ru: 'Сицилианская защита', en: 'Sicilian Defence' },
    keywords: ['сицилиан', 'найдорф', 'sicilian', 'najdorf'],
    lines: [
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6',
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7',
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3 Be7',
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bc4 e6 Bb3 b5',
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 f3 e5 Nb3 Be6',
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 f3 e5 Nb3 d5',
      'e4 c5 Nf3 d6 d4 cxd4 Qxd4 Nc6 Bb5 Bd7',
      'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6',
      'e4 c5 Nf3 Nc6 Bb5 g6 O-O Bg7 Re1 e5',
      'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7',
      'e4 c5 Nf3 d6 Bb5+ Bd7 Bxd7+ Qxd7 O-O Nc6',
      'e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6',
      'e4 c5 Nc3 Nc6 f4 g6 Nf3 Bg7 Bb5 Nd4',
      'e4 c5 f4 Nc6 Nf3 g6 Bb5 Bg7',
      'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6',
      'e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 d6 Bc4 e6',
      'e4 c5 b4 cxb4 a3 d5',
      'e4 c5 d3 Nc6 g3 g6 Bg2 Bg7',
      'c4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7',
    ],
  },
  'sicilian-dragon': {
    side: 'b', against: 'e4',
    name: { ru: 'Сицилианская защита, вариант дракона', en: 'Sicilian Dragon' },
    keywords: ['дракон', 'dragon'],
    lines: [
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6',
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be2 Bg7 O-O O-O Be3 Nc6',
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Bc4 Bg7 Be3 O-O',
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 f3 e5',
      'e4 c5 Nf3 d6 d4 cxd4 Qxd4 Nc6 Bb5 Bd7 Bxc6 Bxc6',
      'e4 c5 Nf3 d6 Bb5+ Nd7 d4 Nf6 Nc3 cxd4 Qxd4 e5',
      'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 Nc3 Bg7 Be3 Nf6',
      'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6',
      'e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6',
      'e4 c5 f4 Nc6 Nf3 g6',
      'e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6',
      'c4 c5 Nc3 Nc6 g3 g6',
    ],
  },
  french: {
    side: 'b', against: 'e4',
    name: { ru: 'Французская защита', en: 'French Defence' },
    keywords: ['француз', 'french'],
    lines: [
      'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7',
      'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 Bxe7 Qxe7',
      'e4 e6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Nf3 Ngf6 Nxf6+ Nxf6',
      'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 c4',
      'e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7 Bd3 c5 c3 Nc6',
      'e4 e6 d4 d5 Nd2 c5 exd5 Qxd5 Ngf3 cxd4 Bc4 Qd6',
      'e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6',
      'e4 e6 d4 d5 Bd3 c5 exd5 exd5',
      'e4 e6 Nf3 d5 Nc3 Nf6 e5 Nfd7 d4 c5',
      'e4 e6 d3 d5 Nd2 Nf6 Ngf3 c5',
      'e4 e6 Qe2 c5 Nf3 Nc6 g3 d5',
      'e4 e6 c4 d5 exd5 exd5 cxd5 Nf6',
    ],
  },
  'caro-kann': {
    side: 'b', against: 'e4',
    name: { ru: 'Защита Каро — Канн', en: 'Caro-Kann Defence' },
    keywords: ['каро', 'caro'],
    lines: [
      'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7',
      'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Nxf6+ exf6',
      'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5',
      'e4 c6 d4 d5 e5 Bf5 Nc3 e6 g4 Bg6 Nge2 c5',
      'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6',
      'e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3 Be7',
      'e4 c6 d4 d5 Nd2 dxe4 Nxe4 Bf5 Ng3 Bg6',
      'e4 c6 d4 d5 f3 e6 Nc3 Bb4',
      'e4 c6 Nc3 d5 Nf3 Bg4 h3 Bxf3 Qxf3 e6',
      'e4 c6 Nf3 d5 Nc3 Bg4 h3 Bxf3 Qxf3 e6',
      'e4 c6 d3 d5 Nd2 e5 Ngf3 Bd6',
      'e4 c6 c4 d5 exd5 cxd5 cxd5 Nf6',
    ],
  },
  scandinavian: {
    side: 'b', against: 'e4',
    name: { ru: 'Скандинавская защита', en: 'Scandinavian Defence' },
    keywords: ['скандинав', 'scandinavian'],
    lines: [
      'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 Bf5',
      'e4 d5 exd5 Qxd5 Nc3 Qd6 d4 Nf6 Nf3 a6',
      'e4 d5 exd5 Qxd5 Nf3 Bg4 Be2 Nc6',
      'e4 d5 exd5 Qxd5 d4 Nf6 Nf3 Bg4',
      'e4 d5 exd5 Nf6 d4 Nxd5 Nf3 g6',
      'e4 d5 exd5 Nf6 c4 c6 dxc6 Nxc6',
      'e4 d5 exd5 Nf6 Bb5+ Bd7 Bc4 Bg4',
      'e4 d5 e5 Bf5 d4 e6',
      'e4 d5 Nc3 d4 Nce2 e5',
    ],
  },
  pirc: {
    side: 'b', against: 'e4',
    name: { ru: 'Защита Пирца — Уфимцева', en: 'Pirc Defence' },
    keywords: ['пирц', 'уфимцев', 'современная защита', 'pirc', 'modern defence'],
    lines: [
      'e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O c6',
      'e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O',
      'e4 d6 d4 Nf6 Nc3 g6 Be3 c6 Qd2 b5',
      'e4 d6 d4 Nf6 Nc3 g6 Bg5 Bg7 Qd2 h6',
      'e4 d6 d4 Nf6 Bd3 e5 c3 g6',
      'e4 d6 d4 Nf6 f3 e5 d5 Be7',
      'e4 g6 d4 Bg7 Nc3 d6 Nf3 Nf6',
      'e4 g6 d4 Bg7 Nc3 c6 f4 d5 e5 h5',
      'e4 g6 d4 Bg7 c4 d6 Nc3 Nc6',
    ],
  },
  alekhine: {
    side: 'b', against: 'e4',
    name: { ru: 'Защита Алехина', en: 'Alekhine Defence' },
    keywords: ['алехин', 'alekhine'],
    lines: [
      'e4 Nf6 e5 Nd5 d4 d6 Nf3 Bg4 Be2 e6 O-O Be7',
      'e4 Nf6 e5 Nd5 d4 d6 Nf3 g6 Bc4 Nb6 Bb3 Bg7',
      'e4 Nf6 e5 Nd5 d4 d6 c4 Nb6 exd6 exd6 Nc3 Be7',
      'e4 Nf6 e5 Nd5 d4 d6 c4 Nb6 f4 dxe5 fxe5 Nc6',
      'e4 Nf6 e5 Nd5 c4 Nb6 d4 d6 exd6 cxd6',
      'e4 Nf6 e5 Nd5 Nc3 Nxc3 dxc3 d6',
      'e4 Nf6 Nc3 e5 Nf3 Nc6',
      'e4 Nf6 d3 e5 Nf3 Nc6',
    ],
  },

  /* ===================== ЧЁРНЫЕ ПРОТИВ 1.d4 ===================== */
  qgd: {
    side: 'b', against: 'd4',
    name: { ru: 'Отказанный ферзевый гамбит', en: "Queen's Gambit Declined" },
    keywords: ['ферзев', 'отказанн', "queen's gambit", 'queens gambit'],
    lines: [
      'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6',
      'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 c6 e3 Be7',
      'd4 d5 c4 e6 Nc3 Be7 Nf3 Nf6 Bg5 h6 Bh4 O-O',
      'd4 d5 c4 e6 Nf3 Nf6 Nc3 Be7 Bf4 O-O e3 c5',
      'd4 d5 c4 e6 cxd5 exd5 Nc3 Nf6 Bg5 Be7',
      'd4 d5 c4 e6 g3 Nf6 Bg2 Be7 Nf3 O-O',
      'd4 d5 Nf3 Nf6 c4 e6 Nc3 Be7',
      'd4 d5 Nf3 Nf6 Bf4 e6 e3 c5',
      'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6',
      'd4 d5 Bg5 h6 Bh4 c6',
      'd4 d5 Nc3 Nf6 Bg5 Nbd7',
      'd4 d5 e3 Nf6 Nf3 e6 Bd3 c5',
      'd4 d5 e4 dxe4 Nc3 Nf6 f3 exf3',
      'Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7',
      'c4 e6 Nc3 d5 d4 Nf6',
    ],
  },
  slav: {
    side: 'b', against: 'd4',
    name: { ru: 'Славянская защита', en: 'Slav Defence' },
    keywords: ['славян', 'slav'],
    lines: [
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6',
      'd4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Nh4 Bg6',
      'd4 d5 c4 c6 Nf3 Nf6 Qc2 dxc4 Qxc4 Bf5',
      'd4 d5 c4 c6 Nf3 Nf6 g3 dxc4 Bg2 b5',
      'd4 d5 c4 c6 Nc3 Nf6 e3 a6',
      'd4 d5 c4 c6 Nc3 Nf6 Nf3 a6 e3 b5',
      'd4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 Nc6',
      'd4 d5 Nf3 Nf6 c4 c6 e3 Bf5',
      'd4 d5 Bf4 Nf6 e3 c6',
      'd4 d5 Bg5 c6 e3 Qb6',
      'c4 c6 e4 d5 exd5 cxd5',
      'Nf3 d5 c4 c6 b3 Nf6',
    ],
  },
  'semi-slav': {
    side: 'b', against: 'd4',
    name: { ru: 'Полуславянская защита', en: 'Semi-Slav Defence' },
    keywords: ['полуславян', 'меран', 'semi-slav', 'meran'],
    lines: [
      'd4 d5 c4 c6 Nc3 Nf6 Nf3 e6 e3 Nbd7 Bd3 dxc4 Bxc4 b5 Bd3 Bb7',
      'd4 d5 c4 c6 Nc3 Nf6 Nf3 e6 Bg5 h6 Bh4 dxc4',
      'd4 d5 c4 c6 Nc3 Nf6 Nf3 e6 Qc2 Nbd7 Bg5 h6',
      'd4 d5 c4 c6 Nf3 Nf6 e3 e6 Nbd2 Nbd7 Bd3 c5',
      'd4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 Nc6',
      'd4 d5 Nf3 Nf6 c4 c6 Nc3 e6',
      'd4 d5 Bf4 Nf6 e3 c6 Nf3 e6',
      'c4 c6 Nf3 d5 e3 Nf6 Nc3 e6',
    ],
  },
  qga: {
    side: 'b', against: 'd4',
    name: { ru: 'Принятый ферзевый гамбит', en: "Queen's Gambit Accepted" },
    keywords: ['принят', 'accepted'],
    lines: [
      'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6 dxc5 Qxd1 Rxd1 Bxc5',
      'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6',
      'd4 d5 c4 dxc4 e4 e5 Nf3 exd4 Bxc4 Nc6',
      'd4 d5 c4 dxc4 e3 e5 Bxc4 exd4 exd4 Nf6',
      'd4 d5 c4 dxc4 Nc3 e5 d5 Nf6',
      'd4 d5 Nf3 Nf6 c4 dxc4 e3 e6',
      'd4 d5 Nf3 Nf6 Bf4 c5',
      'd4 d5 Bf4 Nf6 e3 e6',
    ],
  },
  tarrasch: {
    side: 'b', against: 'd4',
    name: { ru: 'Защита Тарраша', en: 'Tarrasch Defence' },
    keywords: ['тарраш', 'tarrasch'],
    lines: [
      'd4 d5 c4 e6 Nc3 c5 cxd5 exd5 Nf3 Nc6 g3 Nf6 Bg2 Be7 O-O O-O',
      'd4 d5 c4 e6 Nf3 c5 cxd5 exd5 g3 Nc6',
      'd4 d5 c4 e6 Nc3 c5 e3 Nf6 Nf3 Nc6',
      'd4 d5 Nf3 c5 c4 e6',
      'd4 d5 Bf4 c5 e3 Nc6',
    ],
  },
  chigorin: {
    side: 'b', against: 'd4',
    name: { ru: 'Защита Чигорина', en: 'Chigorin Defence' },
    keywords: ['чигорин', 'chigorin'],
    lines: [
      'd4 d5 c4 Nc6 Nc3 dxc4 Nf3 Nf6 e4 Bg4',
      'd4 d5 c4 Nc6 Nf3 Bg4 cxd5 Bxf3 gxf3 Qxd5 e3 e5',
      'd4 d5 c4 Nc6 cxd5 Qxd5 e3 e5 Nc3 Bb4',
      'd4 d5 Nf3 Nc6 c4 Bg4',
      'd4 d5 Bf4 Nc6 e3 Bf5',
    ],
  },
  albin: {
    side: 'b', against: 'd4',
    name: { ru: 'Контргамбит Альбина', en: 'Albin Countergambit' },
    keywords: ['альбин', 'albin'],
    lines: [
      'd4 d5 c4 e5 dxe5 d4 Nf3 Nc6 g3 Be6',
      'd4 d5 c4 e5 dxe5 d4 e3 Bb4+ Bd2 dxe3',
      'd4 d5 c4 e5 dxe5 d4 Nf3 Nc6 Nbd2 Be6',
      'd4 d5 Nf3 Nc6 c4 Bg4',
      'd4 d5 Bf4 Nf6 e3 c5',
    ],
  },
  kid: {
    side: 'b', against: 'd4',
    name: { ru: 'Староиндийская защита', en: "King's Indian Defence" },
    keywords: ['староиндийская защита', "king's indian defence", "king's indian defense"],
    lines: [
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6',
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 d5 a5',
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 e5',
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be2 O-O Bg5 c5',
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 O-O Nf3 c5',
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 h3 O-O Bg5 c5',
      'd4 Nf6 c4 g6 g3 Bg7 Bg2 O-O Nc3 d6 Nf3 Nbd7',
      'd4 Nf6 Nf3 g6 c4 Bg7 g3 O-O Bg2 d6 O-O Nbd7',
      'd4 Nf6 Nf3 g6 Bf4 Bg7 e3 O-O',
      'd4 Nf6 Bf4 g6 e3 Bg7',
      'd4 Nf6 Bg5 g6 Bxf6 exf6',
      'd4 Nf6 e3 g6 Bd3 Bg7',
      'd4 Nf6 Nc3 g6 e4 d6',
      'c4 Nf6 Nc3 g6 e4 d6 d4 Bg7',
      'Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O',
    ],
  },
  grunfeld: {
    side: 'b', against: 'd4',
    name: { ru: 'Защита Грюнфельда', en: 'Grünfeld Defence' },
    keywords: ['грюнфельд', 'grunfeld', 'grünfeld'],
    lines: [
      'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Nf3 c5',
      'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Bc4 c5 Ne2 Nc6',
      'd4 Nf6 c4 g6 Nc3 d5 Nf3 Bg7 Qb3 dxc4 Qxc4 O-O',
      'd4 Nf6 c4 g6 Nc3 d5 Bf4 Bg7 e3 O-O',
      'd4 Nf6 c4 g6 g3 d5 Bg2 Bg7',
      'd4 Nf6 c4 g6 Nf3 Bg7 g3 d5 cxd5 Nxd5 Bg2 O-O',
      'd4 Nf6 Nf3 g6 c4 Bg7 Nc3 d5',
      'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 d5',
      'd4 Nf6 Bg5 Ne4 Bf4 d5',
      'c4 Nf6 Nc3 d5 cxd5 Nxd5 g3 g6',
    ],
  },
  nimzo: {
    side: 'b', against: 'd4',
    name: { ru: 'Защита Нимцовича и новоиндийская', en: "Nimzo- and Queen's Indian" },
    keywords: ['нимцович', 'новоиндий', 'боголюб', 'nimzo', "queen's indian", 'bogo'],
    lines: [
      'd4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3 b6',
      'd4 Nf6 c4 e6 Nc3 Bb4 Qc2 d5 a3 Bxc3+ Qxc3 Ne4',
      'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5',
      'd4 Nf6 c4 e6 Nc3 Bb4 f3 d5 a3 Bxc3+ bxc3 c5',
      'd4 Nf6 c4 e6 Nc3 Bb4 Bg5 h6 Bh4 c5',
      'd4 Nf6 c4 e6 Nf3 b6 g3 Ba6 b3 Bb4+',
      'd4 Nf6 c4 e6 Nf3 Bb4+ Bd2 Qe7 g3 Nc6',
      'd4 Nf6 c4 e6 g3 d5 Bg2 Be7',
      'd4 Nf6 Nf3 e6 c4 b6 Nc3 Bb7',
      'd4 Nf6 Nf3 e6 Bf4 b6 e3 Bb7',
      'd4 Nf6 Bf4 e6 e3 c5',
      'd4 Nf6 Bg5 e6 e4 h6 Bxf6 Qxf6',
      'c4 Nf6 Nc3 e6 d4 Bb4',
      'Nf3 Nf6 c4 e6 Nc3 Bb4',
    ],
  },
  dutch: {
    side: 'b', against: 'd4',
    name: { ru: 'Голландская защита', en: 'Dutch Defence' },
    keywords: ['голланд', 'ленинград', 'dutch'],
    lines: [
      'd4 f5 g3 Nf6 Bg2 e6 Nf3 Be7 O-O O-O c4 d6',
      'd4 f5 g3 Nf6 Bg2 g6 Nf3 Bg7 O-O O-O c4 d6',
      'd4 f5 c4 Nf6 Nc3 e6 Nf3 Be7',
      'd4 f5 c4 Nf6 g3 g6 Bg2 Bg7 Nf3 O-O O-O d6',
      'd4 f5 Nf3 Nf6 g3 g6 Bg2 Bg7',
      'd4 f5 e4 fxe4 Nc3 Nf6 Bg5 Nc6',
      'd4 f5 Nc3 d5 Bf4 Nf6',
      'd4 f5 Bf4 Nf6 e3 e6',
      'd4 f5 Bg5 g6',
      'c4 f5 Nc3 Nf6 g3 e6',
      'Nf3 f5 g3 Nf6 Bg2 g6',
    ],
  },
  benoni: {
    side: 'b', against: 'd4',
    name: { ru: 'Защита Бенони', en: 'Benoni Defence' },
    keywords: ['бенони', 'benoni'],
    lines: [
      'd4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6 Nf3 Bg7',
      'd4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6 f4 Bg7',
      'd4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 Nf3 g6 g3 Bg7 Bg2 O-O',
      'd4 Nf6 c4 c5 d5 d6 Nc3 g6 e4 Bg7',
      'd4 Nf6 Nf3 c5 d5 d6',
      'd4 Nf6 Bf4 c5 e3 Qb6',
      'd4 Nf6 Bg5 c5 d5 Qb6',
      'd4 c5 d5 e5 e4 d6',
    ],
  },
  benko: {
    side: 'b', against: 'd4',
    name: { ru: 'Волжский гамбит', en: 'Benko Gambit' },
    keywords: ['волжск', 'бенко', 'benko'],
    lines: [
      'd4 Nf6 c4 c5 d5 b5 cxb5 a6 bxa6 g6 Nc3 Bxa6',
      'd4 Nf6 c4 c5 d5 b5 cxb5 a6 e3 g6',
      'd4 Nf6 c4 c5 d5 b5 Nf3 g6',
      'd4 Nf6 Nf3 c5 d5 b5',
      'd4 Nf6 Bf4 c5 e3 Qb6',
    ],
  },
  budapest: {
    side: 'b', against: 'd4',
    name: { ru: 'Будапештский гамбит', en: 'Budapest Gambit' },
    keywords: ['будапешт', 'budapest'],
    lines: [
      'd4 Nf6 c4 e5 dxe5 Ng4 Bf4 Nc6 Nf3 Bb4+',
      'd4 Nf6 c4 e5 dxe5 Ng4 Nf3 Bc5 e3 Nc6',
      'd4 Nf6 c4 e5 d5 Bc5',
      'd4 Nf6 Nf3 e6',
      'd4 Nf6 Bf4 e6 e3 c5',
    ],
  },
  'old-indian': {
    side: 'b', against: 'd4',
    name: { ru: 'Староиндийская защита (старая система)', en: 'Old Indian Defence' },
    keywords: ['старая индийская', 'old indian'],
    lines: [
      'd4 Nf6 c4 d6 Nc3 Nbd7 e4 e5 Nf3 Be7 Be2 O-O',
      'd4 Nf6 c4 d6 Nc3 e5 Nf3 Nbd7',
      'd4 Nf6 Nf3 d6 c4 Nbd7',
      'd4 d6 e4 Nf6 Nc3 e5',
    ],
  },
};

const OPENING_DEFAULTS = { w: 'w-italian', e4: 'open-e5', d4: 'qgd' };

const stripSanMarks = (san) => san.replace(/[+#!?]/g, '');

// Проверка ходов через chess.js дорогая: ~0,5 мс на ход, а в книге ~4700 ходов —
// больше двух секунд. При загрузке страницы её делать нельзя: всё это время
// главный поток занят, кони на заставке стоят, кнопки не нажимаются. Поэтому
// opening.lines — ленивое свойство: дебют проверяется при первом обращении,
// а в свободное время браузер заранее, понемногу, проверяет всю книгу.
function checkOpeningLine(line) {
  const game = new Chess();
  const moves = [];
  for (const san of line.split(' ')) {
    const move = game.move(san, { sloppy: true });
    if (!move) { console.warn('Дебютная книга: неверный ход', san, 'в варианте', line); break; }
    moves.push(stripSanMarks(move.san));
  }
  return moves;
}

const openingBookChecks = Object.values(OPENING_BOOK).map((opening) => {
  const check = { raw: opening.lines, next: 0, lines: [] };
  // Проверить ещё один вариант; false — дебют проверен целиком
  check.step = () => {
    if (check.next >= check.raw.length) return false;
    const moves = checkOpeningLine(check.raw[check.next++]);
    if (moves.length) check.lines.push(moves);
    return true;
  };
  Object.defineProperty(opening, 'lines', {
    get() {
      while (check.step()) { /* дочитываем то, что не успели в фоне */ }
      return check.lines;
    },
    enumerable: true,
  });
  return check;
});

(function checkOpeningBookWhenIdle() {
  const idle = window.requestIdleCallback
    ? (cb) => window.requestIdleCallback(cb, { timeout: 2000 })
    : (cb) => setTimeout(() => cb({ timeRemaining: () => 8, didTimeout: false }), 50); // Safari
  // Анимации главного экрана почти не оставляют простоя, и колбэк чаще всего
  // приходит по timeout. Тогда работаем не дольше IDLE_SLICE_MS — кадр не заметит.
  const IDLE_SLICE_MS = 8;
  let index = 0;
  const work = (deadline) => {
    const until = performance.now() + IDLE_SLICE_MS;
    const hasTime = () => (deadline.didTimeout ? performance.now() < until : deadline.timeRemaining() > 2);
    while (index < openingBookChecks.length && hasTime()) {
      if (!openingBookChecks[index].step()) index++;
    }
    if (index < openingBookChecks.length) idle(work);
  };
  // После загрузки страницы: заставке и первому экрану главный поток нужнее
  window.addEventListener('load', () => idle(work), { once: true });
})();

function openingName(id) {
  const opening = OPENING_BOOK[id];
  return opening ? (opening.name[uiLang] || opening.name.ru) : '';
}

// К какому пункту репертуара относится запись книги: w, e4 или d4
const repertoireSlot = (opening) => (opening.side === 'w' ? 'w' : opening.against);

// Репертуар персонажа: id от нейросети, а если их нет или они не из списка —
// угадываем по тексту про дебюты; в крайнем случае — самые обычные дебюты.
function resolveCharacterRepertoire(ids, openingsText = '') {
  const result = {};
  for (const id of Array.isArray(ids) ? ids : [ids]) {
    const opening = OPENING_BOOK[id];
    if (opening && !result[repertoireSlot(opening)]) result[repertoireSlot(opening)] = id;
  }
  const text = String(openingsText || '').toLowerCase();
  for (const [id, opening] of Object.entries(OPENING_BOOK)) {
    const slot = repertoireSlot(opening);
    if (!result[slot] && opening.keywords.some(k => text.includes(k))) result[slot] = id;
  }
  return { ...OPENING_DEFAULTS, ...result };
}

function describeCharacterRepertoire(rep) {
  return [rep.w, rep.e4, rep.d4].map(openingName).filter(Boolean).join('; ');
}

// Сколько полуходов теории знает персонаж: новичок помнит пару ходов,
// гроссмейстер — весь вариант.
function bookDepthForElo(elo) {
  if (elo < 900) return 4;
  if (elo < 1300) return 8;
  if (elo < 1800) return 12;
  return Infinity;
}

// Ход персонажа по книге или null, если партия ушла из его вариантов.
// Белыми он играет свою систему, чёрными — свои защиты.
function pickBookMove(character, game, color) {
  if (character?.chessKnowledge === 'none' || character?.chessKnowledge === 'rules') return null;
  const rep = character && character.repertoire;
  if (!rep) return null;
  const history = game.history().map(stripSanMarks);
  if (history.length >= bookDepthForElo(character.elo)) return null;
  const ids = color === 'w' ? [rep.w] : [rep.e4, rep.d4];
  const options = [];
  for (const id of ids) {
    for (const line of OPENING_BOOK[id]?.lines || []) {
      if (line.length > history.length && history.every((san, i) => line[i] === san)) options.push(line[history.length]);
    }
  }
  if (!options.length) return null;
  return options[Math.floor(Math.random() * options.length)];
}

;
// js/characters.js
// Режим «С персонажем»: создание персонажа и его карточка.
'use strict';

/* =========================================================================
   РЕЖИМ «С ПЕРСОНАЖЕМ» — состояние
   ========================================================================= */
const charState = {
  activeTab: 'ready',
  method: 'name',
  fromHome: false,
  fromLink: false,
  lastInput: null, // { type: 'name'|'desc', value: string }
};

// keepTab — остаться на той вкладке, с которой ушли (возврат с карточки персонажа)
// Гость тоже открывает это окно: придумывает персонажа или выбирает готового.
// Войти просим в последний момент — на «Создать персонажа» (тут нужна нейросеть)
// или на «Играть» в карточке; после входа всё продолжается само (js/share.js).
function openCharacterSetup({ keepTab = false, tab = 'ready' } = {}) {
  charState.fromHome = false;
  hideModal('characterCardModal');
  $id('charSetupError').classList.add('hidden');
  renderPresetCharacters();
  window.CoatCharacters?.renderLibrary();
  setCharTab(keepTab ? charState.activeTab : tab);
  showModal('characterSetupModal');
  const modal = $id('characterSetupModal');
  modal.querySelector('.modal').scrollTop = 0;
  modal.querySelector('.character-setup-body').scrollTop = 0;
  modal.querySelector('.char-tab.is-active').focus({ preventScroll: true });

  // Заполняем примеры из статистики
  const examplesContainer = document.getElementById('charExamples');
  if (!examplesContainer) return;
  const stats = window.Achievements?.getStats?.();
  const played = stats?.charactersPlayed || [];
  const recent = Array.from(new Set(played)).slice(-4).reverse();
  if (recent.length === 0) {
    examplesContainer.innerHTML = '';
    examplesContainer.style.display = 'none';
  } else {
    examplesContainer.style.display = 'flex';
    examplesContainer.innerHTML = recent.map(name =>
      `<button type="button" class="char-example-chip" data-name="${escapeHtml(name)}">${escapeHtml(name)}</button>`
    ).join('');
    // Перепривязываем обработчики кликов (если нужны)
    examplesContainer.querySelectorAll('.char-example-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        document.getElementById('charNameInput').value = chip.dataset.name;
      });
    });
  }
}

/* ---- Готовые персонажи: для тех, кому не хочется придумывать своего ----
   Профиль уже собран, нейросеть для создания не нужна — карточка открывается сразу.
   Идут по возрастанию силы. */
const PRESET_CHARACTERS = [
  {
    id: 'checkers-granny', icon: 'checker', elo: 400,
    white: 'w-italian', defenses: ['scandinavian', 'chigorin'],
    aggression: 20, combination: 10, sacrifice: 15, caution: 40, emotionality: 60, endgame: 10, drawishness: 40,
    ru: {
      name: 'Бабушка Валя',
      shortDescription: 'Уверена, что вы играете в шашки, и каждый раз удивляется, когда вы бьёте не через клетку.',
      style: 'Двигает фигуры как шашки и всё ждёт, когда ей дадут дамку. Если что-то и выигрывает — то по чистой случайности.',
      tone: 'Добрая и рассеянная, путает правила, называет фигуры «шашечками» и угощает.',
      persona: 'Всю жизнь играла в шашки с соседом по даче. Любит варенье, сериалы и внуков, не понимает, зачем коню такая странная походка. Словечки: «а дамку когда?», «внучок», «съешь блинчик».',
    },
    en: {
      name: 'Granny Valya',
      shortDescription: 'Sure you are playing checkers, and surprised every time you capture without jumping.',
      style: 'Moves the pieces like checkers and keeps waiting to be crowned. If she wins anything, it is by pure chance.',
      tone: 'Kind and absent-minded, mixes up the rules, calls the pieces "checkers" and offers treats.',
      persona: 'Has played checkers with her country-house neighbour all her life. Loves jam, TV series and her grandchildren; can\'t see why the knight walks so strangely. Catchphrases: "when do I get a king?", "sweetie", "have a pancake".',
    },
  },
  {
    id: 'dummies-book', icon: 'book-2', elo: 650,
    white: 'w-italian', defenses: ['open-e5', 'qgd'],
    aggression: 30, combination: 15, sacrifice: 10, caution: 50, emotionality: 60, endgame: 10, drawishness: 30,
    shift: {
      elo: 1250, aggression: 45, combination: 60, sacrifice: 20, caution: 55, endgame: 45,
      trigger: { type: 'move', move: 18 },
    },
    ru: {
      name: 'Гоша самоучка',
      shortDescription: 'Читает «Шахматы для чайников» прямо во время партии. Сейчас на 12-й странице — может, к концу и дочитает.',
      style: 'Сначала ходит строго по картинкам из книги и путается. Ближе к концу партии добирается до глав про тактику и эндшпиль и заметно умнеет.',
      tone: 'Восторженный новичок, вслух цитирует книгу и радуется каждому понятому правилу.',
      persona: 'Студент, купил самоучитель на распродаже, чтобы обыграть соседа по общежитию. Любит лапшу быстрого приготовления, закладки и умные слова, не любит, когда торопят. Словечки: «так, страница…», «в книге написано», «а, понял!».',
      startNote: 'ты читаешь самоучитель, сейчас на 12-й странице, и играешь как новичок, сверяясь с картинками.',
      shiftNote: 'ты дочитал главы про тактику и эндшпиль, играешь заметно увереннее и гордо цитируешь книгу.',
    },
    en: {
      name: 'Gosha and His Handbook',
      shortDescription: 'Reads "Chess for Dummies" during the game. He is on page 12 — maybe he\'ll finish it by the end.',
      style: 'At first plays strictly by the pictures in the book and gets confused. Later in the game he reaches the chapters on tactics and endgames and gets noticeably smarter.',
      tone: 'An enthusiastic beginner who quotes the book aloud and is delighted by every rule he understands.',
      persona: 'A student who bought the handbook on sale to beat his dorm neighbour. Loves instant noodles, bookmarks and clever words; hates being rushed. Catchphrases: "okay, page…", "the book says", "oh, got it!".',
      startNote: 'you are reading the handbook, now on page 12, and play like a beginner, checking the pictures.',
      shiftNote: 'you have finished the chapters on tactics and endgames, play much more confidently and proudly quote the book.',
    },
  },
  {
    id: 'colonel', icon: 'medal', elo: 1400,
    white: 'w-scotch', defenses: ['sicilian', 'kid'],
    aggression: 85, combination: 50, sacrifice: 40, caution: 35, emotionality: 90, endgame: 40, drawishness: 5,
    shift: {
      elo: 1000, aggression: 100, combination: 25, sacrifice: 70, caution: 5, endgame: 25,
      trigger: { type: 'queen_lost' },
    },
    ru: {
      name: 'Полковник Громов',
      shortDescription: 'Отставной полковник: ферзя зовёт «генералом», а на пешки орёт, как на новобранцев.',
      style: 'Ведёт фигуры в атаку строем и по уставу. Если потеряет «генерала», впадает в ярость и бросает войска на убой без всякого расчёта.',
      tone: 'Командный голос, армейские словечки и приказы; ворчит, но уважает достойного противника.',
      persona: 'Тридцать лет в строю, теперь командует только шахматными фигурами и рассадой на даче. Любит порядок, марши и крепкий чай, терпеть не может расхлябанность и отступление. Словечки: «отставить!», «рядовой», «пешки, шагом марш!».',
      startNote: 'ты командуешь фигурами уверенно, как на учениях.',
      shiftNote: 'ты потерял «генерала» — своего ферзя, впал в ярость и бросаешь войска в атаку без всякого расчёта.',
    },
    en: {
      name: 'Colonel Gromov',
      shortDescription: 'A retired colonel who calls his queen "the general" and yells at his pawns like recruits.',
      style: 'Marches his pieces into attack in formation and by the book. If he loses "the general", he flies into a rage and throws his troops forward without any calculation.',
      tone: 'A commanding voice, army slang and orders; grumbles but respects a worthy opponent.',
      persona: 'Thirty years in the ranks, now he only commands chess pieces and seedlings at his dacha. Loves order, marches and strong tea; can\'t stand sloppiness or retreat. Catchphrases: "as you were!", "private", "pawns, forward march!".',
      startNote: 'you command your pieces confidently, as if on drill.',
      shiftNote: 'you have lost "the general" — your queen — flown into a rage and throw your troops into attack without any calculation.',
    },
  },
  {
    id: 'computer-87', icon: 'cpu', elo: 1600,
    white: 'w-queens-gambit', defenses: ['open-e5', 'qgd'],
    aggression: 40, combination: 80, sacrifice: 10, caution: 80, emotionality: 5, endgame: 60, drawishness: 40,
    shift: {
      elo: 500, aggression: 55, combination: 15, sacrifice: 40, caution: 10, endgame: 10,
      trigger: { type: 'move', move: 20 },
    },
    ru: {
      name: 'Компьютер «Рк87»',
      shortDescription: 'Шахматный компьютер 1987 года. После 20-го хода перегревается и начинает ходить наугад.',
      style: 'Пока не нагрелся, считает варианты как сильный разрядник и играет строго по теории. После 20-го хода схемы плавятся, и ходы становятся случайными.',
      tone: 'Короткие машинные фразы капслоком; когда перегревается — сбои, обрывки слов и «ОШИБКА».',
      persona: 'Пластиковый корпус, восемь светодиодов и вентилятор, который давно сломан. Любит прохладу, батарейки и правильные дебюты, боится жары и долгих партий. Словечки: «БИП», «РАСЧЁТ ЗАВЕРШЁН», «ТЕМПЕРАТУРА В НОРМЕ».',
      startNote: 'ты исправен, считаешь варианты как сильный разрядник и играешь строго по теории.',
      shiftNote: 'корпус перегрелся, схемы плавятся, ты ходишь почти наугад и сыплешь сбоями.',
    },
    en: {
      name: 'Rk87 Computer',
      shortDescription: 'A chess computer from 1987. After move 20 it overheats and starts moving at random.',
      style: 'While it is cool it calculates like a strong club player and plays by the book. After move 20 its circuits melt and its moves become random.',
      tone: 'Short machine phrases in capitals; when overheating, glitches, broken words and "ERROR".',
      persona: 'A plastic case, eight LEDs and a fan that broke long ago. Loves cool air, batteries and proper openings; fears heat and long games. Catchphrases: "BEEP", "CALCULATION COMPLETE", "TEMPERATURE NORMAL".',
      startNote: 'you are working fine, calculate like a strong club player and play by the book.',
      shiftNote: 'your case has overheated, your circuits are melting, you move almost at random and keep glitching.',
    },
  },
  {
    id: 'cheater', icon: 'headphones', elo: 2400,
    white: 'w-ruy', defenses: ['sicilian-dragon', 'grunfeld'],
    aggression: 60, combination: 95, sacrifice: 40, caution: 70, emotionality: 30, endgame: 90, drawishness: 10,
    shift: {
      elo: 900, aggression: 45, combination: 20, sacrifice: 15, caution: 20, endgame: 15,
      trigger: { type: 'cycle', every: 3 },
    },
    ru: {
      name: 'Подозрительный Валера',
      shortDescription: 'Подключил шахматный движок, но сигнал отстаёт на 3 хода: три хода играет как гроссмейстер, три — как ребёнок.',
      style: 'Пока подсказки доходят, играет безупречно и по теории. Когда сигнал пропадает, ходит сам — и сразу видно, что сам он почти не умеет.',
      tone: 'Нарочито спокойный, отвечает уклончиво, всё время отвлекается на «важное сообщение».',
      persona: 'Уверяет, что просто много тренируется, а наушник — для музыки. Любит энергетики, свой телефон и слово «интуиция», не любит вопросы про наушник. Словечки: «это всё интуиция», «секунду, мама пишет», «я так и задумывал».',
      startNote: 'подсказки из наушника доходят, ты играешь как гроссмейстер и делаешь вид, что всё сам.',
      shiftNote: 'сигнал пропал, подсказки опаздывают, ты играешь сам, путаешься и нервно поглядываешь в телефон.',
    },
    en: {
      name: 'Suspicious Val',
      shortDescription: 'Hooked up a chess engine, but the signal lags 3 moves: three moves like a grandmaster, three like a child.',
      style: 'While the hints arrive he plays flawlessly and by the book. When the signal drops he plays on his own — and it is obvious he can barely play.',
      tone: 'Deliberately calm, answers evasively, keeps getting distracted by an "important message".',
      persona: 'Insists he just trains a lot and the earbud is for music. Loves energy drinks, his phone and the word "intuition"; dislikes questions about the earbud. Catchphrases: "pure intuition", "one sec, my mum is texting", "that was the plan all along".',
      startNote: 'the hints from your earbud are getting through, you play like a grandmaster and pretend it is all you.',
      shiftNote: 'the signal is gone, the hints are late, you play on your own, get confused and glance nervously at your phone.',
    },
  },
];

function presetCharacterProfile(preset) {
  const text = preset[uiLang] || preset.ru;
  const shift = preset.shift && { ...preset.shift, startNote: text.startNote, shiftNote: text.shiftNote };
  return normalizeCharacterProfile({ ...preset, ...text, shift }, { type: 'name', value: text.name });
}

// «Новичок ≈650 Elo» или, если сила меняется, «≈650 → 1250 Elo»
function presetEloHtml(preset) {
  const level = escapeHtml(capitalize(eloDifficultyLabel(preset.elo)));
  const elo = preset.shift ? `≈${preset.elo} → ${preset.shift.elo} Elo` : `≈${preset.elo} Elo`;
  return `<span>${level}</span> <span>${elo}</span>`;
}

function renderPresetCharacters() {
  const box = $id('charPresets');
  if (!box || box.childElementCount) return;
  box.innerHTML = PRESET_CHARACTERS.map(preset => {
    const text = preset[uiLang] || preset.ru;
    return `<button type="button" class="char-preset-card" data-preset="${preset.id}">
      <span class="char-preset-icon" aria-hidden="true">${achievementIconSvg(preset.icon)}</span>
      <span class="char-preset-name">${escapeHtml(text.name)}</span>
      <span class="char-preset-desc">${escapeHtml(characterTeaser(preset, text))}</span>
      <span class="char-preset-elo">${presetEloHtml(preset)}</span>
    </button>`;
  }).join('');
  box.querySelectorAll('.char-preset-card').forEach(card => {
    card.addEventListener('click', () => {
      const preset = PRESET_CHARACTERS.find(p => p.id === card.dataset.preset);
      if (!preset) return;
      playSound('ui');
      openSavedCharacter(presetCharacterProfile(preset));
      trackGoal('character_preset', { id: preset.id });
    });
  });
}

function openSavedCharacter(profile, { fromHome = false } = {}) {
  charState.fromHome = fromHome;
  state.character = profile;
  charState.lastInput = null;
  charState.fromLink = false;
  hideModal('characterSetupModal');
  $id('charCardError').classList.add('hidden');
  renderCharacterCard(profile);
  setCharCardLoading(false);
  showModal('characterCardModal');
  $id('characterCardModal').querySelector('.modal').scrollTop = 0;
}

// Вход через OAuth возвращает способ создания (name/desc).
function setCharTab(target) {
  if (target === 'name' || target === 'desc') {
    charState.method = target;
    target = 'create';
  }
  charState.activeTab = target;
  document.querySelectorAll('.char-tab').forEach(tab => {
    const active = tab.dataset.tab === target;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    $id(tab.getAttribute('aria-controls')).classList.toggle('hidden', !active);
  });
  document.querySelectorAll('[data-method]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.method === charState.method));
  });
  $id('charNameTab').classList.toggle('hidden', charState.method !== 'name');
  $id('charDescTab').classList.toggle('hidden', charState.method !== 'desc');
  $id('charCreateBtn').classList.toggle('hidden', target !== 'create');
  $id('charSetupError').classList.add('hidden');
  $id('charGuestNote').hidden = chatSignedIn || target === 'favorites';
  if (target === 'favorites') renderFavorites();
  $id('characterSetupModal').querySelector('.character-setup-body').scrollTop = 0;
}

document.querySelectorAll('.char-tab').forEach((tab, index, tabs) => {
  tab.addEventListener('click', () => setCharTab(tab.dataset.tab));
  tab.addEventListener('keydown', event => {
    const next = {ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1}[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const button = tabs[(next + tabs.length) % tabs.length];
    setCharTab(button.dataset.tab);
    button.focus();
  });
});
document.querySelectorAll('[data-method]').forEach(button => {
  button.addEventListener('click', () => setCharTab(button.dataset.method));
});

document.querySelectorAll('#charExamples .char-example-chip[data-name]').forEach(chip => {
  chip.addEventListener('click', () => {
    $id('charNameInput').value = chip.dataset.name;
  });
});

$id('charSetupBackBtn').addEventListener('click', () => {
  hideModal('characterSetupModal');
  showHomeScreen();
});

$id('charCreateBtn').addEventListener('click', () => {
  playSound('ui');
  const errEl = $id('charSetupError');
  errEl.classList.add('hidden');
  let input;
  if (charState.activeTab !== 'create') return;
  if (charState.method === 'name') {
    const value = $id('charNameInput').value.trim();
    if (!value) {
      errEl.textContent = t('Введите имя персонажа.');
      errEl.classList.remove('hidden');
      playSound('error');
      return;
    }
    input = { type: 'name', value };
  } else {
    const value = $id('charDescInput').value.trim();
    if (!value) {
      errEl.textContent = t('Опишите вашего персонажа.');
      errEl.classList.remove('hidden');
      playSound('error');
      return;
    }
    input = { type: 'desc', value };
  }
  // Создаёт персонажа нейросеть — гостя просим войти, после входа создание продолжится
  if (!chatSignedIn) {
    rememberPendingCharacterCreate(input);
    const reason = input.type === 'name'
      ? t('Войдите, и нейросеть создаст персонажа «{name}»', { name: input.value })
      : t('Войдите, и нейросеть создаст вашего персонажа');
    openAuthModal(reason, { mode: 'register' });
    return;
  }
  charState.lastInput = input;
  charState.fromLink = false;
  hideModal('characterSetupModal');
  trackGoal('character_create', { by: input.type });
  runCharacterGeneration(input);
});

/* ---- Карточка персонажа ---- */
$id('charCardBackBtn').addEventListener('click', () => {
  ++charGenToken;
  $id('characterCardLoading')._tourLoader?.destroy();
  hideModal('characterCardModal');
  if (charState.fromHome) { charState.fromHome = false; return; }
  // Персонаж пришёл по ссылке — «Назад» ведёт на главный экран, а не к созданию своего
  if (charState.fromLink) { charState.fromLink = false; showHomeScreen(); return; }
  // Вернулись с карточки своего персонажа — форма создания остаётся раскрытой
  openCharacterSetup({ keepTab: true });
});
$id('charCardRegenBtn').addEventListener('click', () => {
  if (!charState.lastInput) return;
  runCharacterGeneration(charState.lastInput, { fresh: true });
});
/* ---- Цвет игрока против персонажа: белые, чёрные или случайно ----
   Выбор запоминается; «Случайно» бросает жребий при каждом старте. */
const CHAR_COLOR_KEY = 'chessLastCharColor';
let charChosenColor = 'w';
function syncCharColorButtons() {
  document.querySelectorAll('#charColorRow .color-choice-btn').forEach(b => {
    const active = b.dataset.color === charChosenColor;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', String(active));
  });
}
try {
  const saved = localStorage.getItem(CHAR_COLOR_KEY);
  if (['w', 'b', 'r'].includes(saved)) charChosenColor = saved;
} catch (e) { /* хранилище недоступно — по умолчанию белые */ }
syncCharColorButtons();
document.querySelectorAll('#charColorRow .color-choice-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    playSound('ui');
    charChosenColor = btn.dataset.color;
    try { localStorage.setItem(CHAR_COLOR_KEY, charChosenColor); } catch (e) { /* не запоминаем */ }
    syncCharColorButtons();
  });
});

$id('charCardPlayBtn').addEventListener('click', () => {
  if (!state.character) return;
  // Гость выбрал или открыл по ссылке персонажа: играть можно после входа, затем партия начнётся сама
  if (!chatSignedIn) {
    rememberPendingSharedCharacter();
    trackGoal('character_play_login');
    openAuthModal(t('Войдите, чтобы сыграть с персонажем «{name}»: им управляет нейросеть', { name: state.character.name }), { mode: 'register' });
    return;
  }
  if (!confirmNewLocalGame()) return;
  if (charState.fromLink && state.character.shareId) countSharedCharacterPlay(state.character.shareId);
  charState.fromLink = false;
  hideModal('characterCardModal');
  state.mode = 'characters';
  const color = charChosenColor === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : charChosenColor;
  state.playerColor = color;
  state.aiColor = color === 'w' ? 'b' : 'w';
  state.skillLevel = eloToSkillLevel(state.character.elo);
  if (stockfish && isEngineReady) {
    stockfish.postMessage(`setoption name Skill Level value ${state.skillLevel}`);
  }
  hideHomeScreen();
  initGame();
});

function setCharCardLoading(isLoading) {
  const box = $id('characterCardLoading');
  if (!isLoading && box._tourLoader) box._tourLoader.destroy();
  box.classList.toggle('hidden', !isLoading);
  $id('characterCardBody').classList.toggle('hidden', isLoading);
  $id('charCardPlayBtn').disabled = isLoading;
  $id('charCardRegenBtn').disabled = isLoading;
}

// Сколько ждать персонажа: новый через Haiku 5.5 (тест 20.11.2026) — 10–40 с,
// обычно ~20 с; «Перегенерировать» через Opus 5.5 — 11–16 с; по имени из
// базы — 2–3 с вместе с сетью. Заранее не знаем, есть ли имя в базе, поэтому
// первые 2,5 с прогресс идёт как для базы (до ~60%), потом — как для новой.
const CHAR_GEN_EXPECTED_MS = 20000;
const CHAR_REGEN_EXPECTED_MS = 15000;
const CHAR_CACHE_EXPECTED_MS = 2500;
let charGenToken = 0;

async function runCharacterGeneration(input, { fresh = false } = {}) {
  const token = ++charGenToken;
  const owner = window.Coat?.owner();
  $id('charCardError').classList.add('hidden');
  $id('charCardRegenBtn').classList.remove('hidden');
  setCharCardLoading(true);
  showModal('characterCardModal');
  $id('characterCardModal').querySelector('.modal').scrollTop = 0;
  const loader = createTourLoader($id('characterCardLoading'), { text: t('Нейросеть создаёт персонажа…') });
  let slowTimer = 0;
  if (input.type === 'name' && !fresh) {
    loader.plan(68, CHAR_CACHE_EXPECTED_MS);
    slowTimer = setTimeout(() => loader.plan(96, CHAR_GEN_EXPECTED_MS - CHAR_CACHE_EXPECTED_MS), CHAR_CACHE_EXPECTED_MS);
  } else {
    loader.plan(96, fresh ? CHAR_REGEN_EXPECTED_MS : CHAR_GEN_EXPECTED_MS);
  }
  try {
    const profile = await generateCharacterProfile(input, { fresh });
    clearTimeout(slowTimer);
    await loader.finish();
    if (token !== charGenToken) return;
    state.character = profile;
    if (input.type === 'desc') window.CoatCharacters?.register(profile, owner);
    renderCharacterCard(profile);
    setCharCardLoading(false);
    $id('characterCardModal').querySelector('.modal').scrollTop = 0;
  } catch (error) {
    clearTimeout(slowTimer);
    if (token !== charGenToken) return;
    console.error('Ошибка генерации персонажа:', error);
    setCharCardLoading(false);
    $id('characterCardBody').classList.add('hidden');
    $id('charCardPlayBtn').disabled = true;
    const errEl = $id('charCardError');
    // Дневные пределы — понятным текстом: «Перегенерировать» тут не поможет
    const limitCodes = ['CHARACTER_LIMIT_REACHED', 'SITE_LIMIT_REACHED', 'GAME_LIMIT_REACHED'];
    errEl.textContent = limitCodes.includes(error.code)
      ? chatErrorMessage(error)
      : t('Не удалось создать персонажа: {error}. Нажмите «Перегенерировать», чтобы попробовать снова.', { error: error.message });
    errEl.classList.remove('hidden');
    playSound('error');
  }
}

/* ---- Генерация профиля персонажа ---- */
function buildCharacterGenSystemPrompt() {
  return `Ты создаёшь игровой профиль шахматного персонажа для приложения. Не преувеличивай умения. 
  Отвечай ТОЛЬКО валидным JSON-объектом без markdown-разметки, без пояснений, без \`\`\`.
  {
  "name": "имя персонажа",
  "chessKnowledge": "none, rules или theory",
  "shortDescription": "одно законченное предложение, максимум 180 символов",
  "style": "1-2 законченных предложения, максимум 320 символов",
  "white": null,
  "defenses": [],
  "aggression": число 0-100,
  "combination": число 0-100,
  "sacrifice": число 0-100,
  "caution": число 0-100,
  "emotionality": число 0-100,
  "endgame": число 0-100,
  "drawishness": число 0-100,
  "eloReason": "одна короткая фраза: насколько этот персонаж реально умеет играть в шахматы и почему",
  "elo": число от 400 до 2850,
  "tone": "манера общения персонажа, максимум 160 символов",
  "persona": "кто он вне шахмат: чем живёт, что любит и не любит, 2-3 предложения, максимум 500 символов",
  "catchphrases": [],
  "shift": null
  }
  Сначала определи шахматные знания из исходного запроса и известных фактов, затем задай силу и только после этого сочини описание по этим параметрам:
  - "none": не понимает правил и не выбирает ходы осмысленно. Обычный младенец, обычный кот или другое животное без особых способностей — "none", elo ровно 400, combination/endgame/sacrifice/caution ровно 0, white=null, defenses=[], shift=null. В игре он выбирает случайный легальный ход. 400 — технический минимум приложения. Стиль описывает случайную игру, манера речи соответствует возрасту и образу.
  - "rules": знает ходы фигур и играет осмысленно, но дебютов не изучал. white=null, defenses=[].
  - "theory": имеет шахматный опыт и изучал дебюты. Выбери репертуар из списков в конце.
  Явно заданные способности важнее обычного образа: "младенец-вундеркинд, гроссмейстер" или "говорящий кот, шахматный мастер" могут иметь "theory" и высокий рейтинг. Самостоятельно такие способности не добавляй.
  Описание, стиль, рейтинг и знания должны быть согласованы. Персонажу с "none" не приписывай расчёт, намеренные жертвы, знание дебютов или умение ставить мат. Юмор выражай через поведение и отношение к фигурам.
  Поле "shift" — только если пользователь сам прямо описал смену силы во время партии (после определённого хода, при потере фигуры, с появлением подсказок). Одного возраста, характера, усталости как обычного свойства или известного имени недостаточно. Всем остальным — null.
  Если сила меняется, "shift" — второе состояние персонажа, а поля выше — его состояние в начале партии:
  {"source": "дословная цитата из запроса пользователя, которая прямо задаёт смену силы и её условие",
   "elo": число 400–2850 (отличается от начального хотя бы на 300), "aggression", "combination", "sacrifice", "caution", "endgame": числа 0-100 во втором состоянии,
   "trigger": одно из {"type":"move","move":номер своего хода 5–40} — после этого хода, {"type":"queen_lost"} — когда потерял ферзя, {"type":"material_down","points":на сколько очков отстал 2–10}, {"type":"cycle","every":через сколько своих ходов 2–6} — меняется туда и обратно,
   "startNote": "каков он в начале, от второго лица: «ты исправен и считаешь варианты»",
   "shiftNote": "каким становится, от второго лица: «ты перегрелся и ходишь наугад»"}
  Когда и почему сила меняется, обязательно опиши в "shortDescription" или "style" — игрок узнаёт об этом из карточки.
  Все текстовые поля — ${AI_LANGUAGE}. Придумай образ ярко и с характером. 
  Если дано известное имя, опирайся на известные о нём черты и адаптируй их под шахматный стиль и манеру речи.
  Для известного персонажа запиши в "catchphrases" до трёх коротких узнаваемых фраз или характерных возгласов из оригинала, официального перевода или дубляжа на языке ответа. Если фраза неизвестна или сомнительна, пропусти её.
  Если дано произвольное описание, создай оригинальный образ по нему. Сохрани имя, если его указал пользователь. Для оригинального персонажа записывай в "catchphrases" только фразы, которые пользователь явно задал.
  Числовые черты должны логично соответствовать описанию.

  Рейтинг elo — это реальная сила игры в шахматы, а не известность, ум, богатство или крутость персонажа. Нейросети обычно его завышают — будь строг:
  - 400: персонаж с "none"; для него действует правило случайных ходов выше;
  - 400–700: только освоил правила и почти не практиковался;
  - 700–1100: иногда играет с друзьями ради развлечения — так играет большинство обычных людей, в том числе знаменитостей;
  - 1100–1500: регулярно играет, знает базовые дебюты и тактику;
  - 1500–1900: сильный любитель, разряд, играет в турнирах;
  - 1900–2300: кандидат в мастера и мастер;
  - 2300–2850: профессиональные шахматисты, гроссмейстеры.
  Если это реальный шахматист — бери его настоящий рейтинг. Если о шахматах персонажа ничего не известно, рейтинг зависит от того, какой у него ум:
  - обычный человек — 600–1100;
  - выдающийся ум в далёкой от игр области (учёный, врач, изобретатель) — 1000–1300: считает лучше большинства, но шахматного опыта нет;
  - прямо известный гений стратегии, тактики, интриг или многоходовых планов, который в сюжете переигрывает противников (Лайт Ягами, L, Шикамару, Тирион Ланнистер), или сильный игрок в сёги, го и другие стратегические игры — 1400–1800: видит ловушки и считает на несколько ходов, но дебютной теории и шахматной техники ему не хватает.
  Выше 1800 — только если игра в шахматы прямо известна о персонаже или указана в описании.
  Учитывай и экранизации, сериалы, игры: если там персонаж играет в шахматы на высоком уровне (Шерлок Холмс против Мориарти, Спок, Бет Хармон), это и есть его сила — ставь 1900–2500 по тому, как сильно он играет.

  Дебютный репертуар только при chessKnowledge="theory": выбери под характер id из списков ниже (атакующим — острые гамбиты и дракон, осторожным — солидные системы). Для "none" и "rules" оставь white=null и defenses=[]:
  "white" — система за белых: ${openingIdsFor('w')};
  "defenses" — ровно две защиты за чёрных, одна против 1.e4: ${openingIdsFor('b', 'e4')};
  и одна против 1.d4: ${openingIdsFor('b', 'd4')}.`;
}

function openingIdsFor(side, against) {
  return Object.entries(OPENING_BOOK)
    .filter(([, opening]) => opening.side === side && (!against || opening.against === against))
    .map(([id, opening]) => `${id} (${opening.name.ru})`)
    .join(', ');
}

function extractJson(text) {
  const cleaned = String(text ?? '').replace(/```json/gi, '').replace(/```/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end < start) return cleaned;
  return cleaned.slice(start, end + 1);
}

function characterProfileText(value, limit) {
  const text = String(value || '').trim();
  if (text.length <= limit) return text;
  const prefix = text.slice(0, limit - 1);
  const sentence = prefix.match(/^[\s\S]*[.!?…](?=\s|$)/u);
  if (sentence) return sentence[0];
  const boundary = prefix.lastIndexOf(' ');
  const shortened = boundary > 0 ? prefix.slice(0, boundary) : prefix;
  return shortened.replace(/[\s,:;—-]+$/u, '') + '…';
}

function normalizeCharacterProfile(p, input, { generated = false } = {}) {
  const clampNum = (v, min, max, def) => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? clamp(n, min, max) : def;
  };
  const fallbackName = input.type === 'name' ? input.value : t('Загадочный соперник');
  const name = String(p.name || fallbackName).trim().slice(0, 40) || fallbackName;
  // Поля нет в старых профилях и готовых персонажах: сохраняем их репертуар.
  const chessKnowledge = ['none', 'rules', 'theory'].includes(p.chessKnowledge) ? p.chessKnowledge : 'theory';
  // Карточка показывает ровно те дебюты, которые персонаж разыгрывает по книге
  const ids = [p.white, ...(Array.isArray(p.defenses) ? p.defenses : [])];
  const repertoire = chessKnowledge === 'theory' ? resolveCharacterRepertoire(ids, p.openings) : {};
  const profile = {
    chessKnowledge,
    repertoire,
    name,
    shortDescription: characterProfileText(p.shortDescription, 180) || t('Загадочный противник со своим стилем игры.'),
    style: characterProfileText(p.style, 320) || t('Играет непредсказуемо, полагаясь на интуицию.'),
    openings: describeCharacterRepertoire(repertoire),
    aggression: clampNum(p.aggression, 0, 100, 50),
    combination: clampNum(p.combination, 0, 100, 50),
    sacrifice: clampNum(p.sacrifice, 0, 100, 30),
    caution: clampNum(p.caution, 0, 100, 50),
    emotionality: clampNum(p.emotionality, 0, 100, 50),
    endgame: clampNum(p.endgame, 0, 100, 50),
    drawishness: clampNum(p.drawishness, 0, 100, 30),
    elo: clampNum(p.elo, 400, 2900, 1000),
    tone: characterProfileText(p.tone, 160) || t('Сдержанная, немногословная.'),
    persona: characterProfileText(p.persona, 500),
    catchphrases: Array.isArray(p.catchphrases)
      ? [...new Set(p.catchphrases
        .filter(phrase => typeof phrase === 'string')
        .map(phrase => phrase.replace(/\s+/gu, ' ').trim())
        .filter(phrase => phrase && phrase.length <= 120))].slice(0, 3)
      : [],
  };
  const source = typeof p.shift?.source === 'string' ? p.shift.source.trim() : '';
  const shiftAllowed = !generated || (source !== '' && String(input.value).toLowerCase().includes(source.toLowerCase()));
  profile.shift = shiftAllowed ? normalizeCharacterShift(p.shift, profile) : null;
  if (chessKnowledge === 'none') {
    profile.elo = 400;
    profile.combination = 0;
    profile.endgame = 0;
    profile.sacrifice = 0;
    profile.caution = 0;
    profile.shift = null;
  }
  return profile;
}

/* ---- Персонаж с двумя состояниями ----
   shift — второе состояние: другой Elo и черты, условие перехода и две
   фразы для нейросети (какой персонаж в начале и каким становится).
   Условия: move — после N-го своего хода (разово), queen_lost — потерял
   ферзя (разово), material_down — отстал в материале на N очков (разово),
   cycle — каждые N своих ходов меняется туда и обратно. О разовой смене
   персонаж пишет в чат; Elo во время партии не показывается. */
const SHIFT_TRAITS = ['aggression', 'combination', 'sacrifice', 'caution', 'endgame'];
const SHIFT_TRIGGERS = ['move', 'cycle', 'queen_lost', 'material_down'];
const SHIFT_MIN_ELO_GAP = 150; // меньше — смена незаметна, это обычный персонаж
function normalizeCharacterShift(s, base) {
  if (!s || typeof s !== 'object' || !s.trigger || typeof s.trigger !== 'object') return null;
  const type = SHIFT_TRIGGERS.includes(s.trigger.type) ? s.trigger.type : null;
  if (!type) return null;
  const num = (v, min, max, def) => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? clamp(n, min, max) : def;
  };
  const shift = { elo: num(s.elo, 400, 2900, base.elo) };
  if (Math.abs(shift.elo - base.elo) < SHIFT_MIN_ELO_GAP) return null;
  SHIFT_TRAITS.forEach((k) => { shift[k] = num(s[k], 0, 100, base[k]); });
  const trigger = { type };
  if (type === 'move') trigger.move = num(s.trigger.move, 3, 60, 20);
  if (type === 'cycle') trigger.every = num(s.trigger.every, 1, 10, 3);
  if (type === 'material_down') trigger.points = num(s.trigger.points, 2, 15, 3);
  shift.trigger = trigger;
  shift.startNote = String(s.startNote || '').trim().slice(0, 200);
  shift.shiftNote = String(s.shiftNote || '').trim().slice(0, 200);
  return shift;
}

// Персонажа по имени chat-proxy может отдать из базы уже созданных (если его
// создавали с тем же промптом); fresh — создать заново мимо базы.
async function generateCharacterProfile(input, { fresh = false } = {}) {
  const userMsg = input.type === 'name'
    ? `Имя персонажа: ${input.value}`
    : `Описание персонажа от пользователя: ${input.value}`;
  const messages = [
    { role: 'system', content: buildCharacterGenSystemPrompt() },
    { role: 'user', content: userMsg },
  ];
  const raw = await provodChat(messages, { temperature: 0.95, kind: 'game', task: 'character_create', fresh });
  let profile;
  try {
    profile = JSON.parse(extractJson(raw));
  } catch (e) {
    throw new Error(t('не удалось разобрать ответ нейросети'));
  }
  return normalizeCharacterProfile(profile, input, { generated: true });
}

function eloToSkillLevel(elo) {
  const level = Math.round(((clamp(elo, 500, 2900) - 500) / 2400) * 19) + 1;
  return clamp(level, 1, 20);
}

/* ---- Отрисовка карточки персонажа ---- */
function traitLevelLabel(value) {
  const v = clamp(value, 0, 100);
  if (v < 20) return t('очень низкая');
  if (v < 40) return t('низкая');
  if (v < 60) return t('средняя');
  if (v < 80) return t('высокая');
  return t('очень высокая');
}

function eloDifficultyLabel(elo) {
  const e = clamp(elo, 500, 2900);
  if (e < 900) return t('новичок');
  if (e < 1200) return t('любитель');
  if (e < 1600) return t('уверенный игрок');
  if (e < 2000) return t('кандидат в мастера');
  if (e < 2400) return t('мастер');
  return t('гроссмейстер');
}

const traitColor = (pct) => `hsl(${pct * 1.2}, 80%, 50%)`;
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// next — значение черты во втором состоянии персонажа (если меняется).
// Сплошная полоса показывает текущее значение, полупрозрачная — только рост.
function charBarRow(label, value, next = null) {
  const pct = clamp(value, 0, 100);
  const to = next == null ? pct : clamp(next, 0, 100);
  const changes = to !== pct;
  const cut = to > 0 && to < pct
    ? `<svg class="char-bar-cut" viewBox="0 0 8 10" preserveAspectRatio="none" aria-hidden="true"
        style="left:${to / pct * 100}%"><path d="M 0 .45 H 2 C 4.4 .45 6 2.45 6 5 C 6 7.55 4.4 9.55 2 9.55 H 0"/></svg>` : '';
  const fill = `<span class="char-bar-fill" style="width:${pct}%; background-color:${traitColor(pct)};">${cut}</span>`;
  const ghost = to > pct
    ? `<span class="char-bar-ghost" style="width:${to}%; background-color:${traitColor(to)};"></span>` : '';
  const nowLabel = traitLevelLabel(pct);
  const nextLabel = traitLevelLabel(to);
  const valueHtml = changes && nextLabel !== nowLabel
    ? `${nowLabel}<span class="char-bar-value-next">→ ${nextLabel}</span>` : nowLabel;
  return `<div class="char-bar-row">
    <span class="char-bar-label">${escapeHtml(label)}</span>
    <span class="char-bar-track" title="${changes ? `${pct}/100 → ${to}/100` : `${pct}/100`}">${ghost}${fill}</span>
    <span class="char-bar-value">${valueHtml}</span>
  </div>`;
}

// Сверху — сила, с которой персонаж начинает партию; снизу, бледнее, —
// какой она может стать
function renderCharacterElo(profile) {
  const el = $id('charCardElo');
  const now = `<span class="char-card-elo-now">${escapeHtml(capitalize(eloDifficultyLabel(profile.elo)))}<br>≈${profile.elo} Elo</span>`;
  const sh = profile.shift;
  el.classList.toggle('has-shift', !!sh);
  if (!sh) { el.innerHTML = now; el.removeAttribute('title'); return; }
  const arrow = sh.elo > profile.elo ? '↗' : '↘';
  el.innerHTML = `${now}<span class="char-card-elo-next"><span aria-hidden="true">${arrow}</span> ${escapeHtml(capitalize(eloDifficultyLabel(sh.elo)))}<br>≈${sh.elo} Elo</span>`;
  el.title = t('Сила персонажа меняется по ходу партии');
}

function renderCharacterCard(profile) {
  syncFavoriteButton(profile);
  $id('charCardGuest').hidden = chatSignedIn;
  window.CoatCharacters?.showEdit(profile);
  // Перегенерировать можно только созданного нейросетью: у персонажа по ссылке
  // исходного запроса нет, а готовый персонаж и так собран вручную
  $id('charCardRegenBtn').classList.toggle('hidden', !charState.lastInput);
  $id('charCardName').textContent = profile.name;
  $id('charCardDesc').textContent = profile.shortDescription;
  renderCharacterElo(profile);
  const sh = profile.shift || {};
  $id('charCardBars').innerHTML = [
    charBarRow(t('Агрессия'), profile.aggression, sh.aggression),
    charBarRow(t('Тактика'), profile.combination, sh.combination),
    charBarRow(t('Жертвы'), profile.sacrifice, sh.sacrifice),
    charBarRow(t('Осторожность'), profile.caution, sh.caution),
    charBarRow(t('Эндшпиль'), profile.endgame, sh.endgame),
  ].join('');
  $id('charCardStyle').textContent = profile.style;
  $id('charCardTone').textContent = profile.openings ? t('Дебюты: {openings}', { openings: profile.openings }) : '';
}

;
// js/history.js
// История партий: сохранение законченной партии, раздел «Мои партии», выгрузка PGN
// и повторный разбор старой партии.
'use strict';

/* =========================================================================
   ХРАНЕНИЕ
   Вошедший игрок — таблица game_history в Supabase (видна только ему, RLS).
   Гость — последние партии в localStorage этого браузера. Если запись в базу
   не удалась (нет сети), партия тоже ложится в браузер, чтобы не потеряться.
   ========================================================================= */
const GAME_HISTORY_KEY = 'chessGameHistory';
// Private clip export, only in a local development session.
if (['localhost', '127.0.0.1', '[::1]'].includes(globalThis.location?.hostname)) {
  document.addEventListener('keydown', event => {
    if (!event.altKey || !event.shiftKey || event.code !== 'KeyS' || event.repeat || !state.game) return;
    event.preventDefault();
    const data = {
      pgn: state.game.pgn(), side: state.playerColor,
      name: state.mode === 'characters' ? state.character?.name : 'Stockfish',
      messages: state.chatDisplay.filter(m => ['user', 'assistant', 'character'].includes(m.role))
    };
    downloadBlob(new Blob([JSON.stringify(data)], { type: 'application/json' }), 'chesai-scene.json');
  });
}
const GAME_HISTORY_LOCAL_LIMIT = 30;
const GAME_HISTORY_REMOTE_LIMIT = 100;
const GAME_HISTORY_PAGE = 20;
const GAME_HISTORY_COLUMNS = 'id, played_at, mode, player_color, result, reason, summary, opponent, opponent_elo, skill_level, character, pgn, moves, duration_sec, player_elo, api_game_id';

// Запись последней законченной (или открытой из истории) партии — для кнопок PGN в итоге.
let lastGameRecord = null;

function readLocalGames() {
  try {
    const list = JSON.parse(localStorage.getItem(GAME_HISTORY_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch (e) { return []; }
}
function writeLocalGames(list) {
  try { localStorage.setItem(GAME_HISTORY_KEY, JSON.stringify(list.slice(0, GAME_HISTORY_LOCAL_LIMIT))); } catch (e) { /* хранилище недоступно или переполнено */ }
}

async function currentUserId() {
  try {
    const { data: { session } } = await sb.auth.getSession();
    return session?.user?.id || null;
  } catch (e) { return null; }
}

/* ---- Запись законченной партии ---- */
const PGN_RESULT = { w: '1-0', b: '0-1', draw: '1/2-1/2' };

function pgnDate(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}

// Имена сторон для PGN и списка: кто играл белыми, кто чёрными.
function gameSideNames(rec) {
  if (rec.mode === 'friend') return { w: t('Игрок 1'), b: t('Игрок 2') };
  const me = rec.player_name || getAccount()?.name || t('Игрок');
  const opponent = rec.mode === 'ai' ? 'Stockfish' : (rec.opponent || t('Персонаж'));
  return rec.player_color === 'w' ? { w: me, b: opponent } : { w: opponent, b: me };
}

function winnerColorOf(rec) {
  if (rec.result === 'white') return 'w';
  if (rec.result === 'black') return 'b';
  if (rec.result === 'win') return rec.player_color;
  if (rec.result === 'loss') return rec.player_color === 'w' ? 'b' : 'w';
  return null;
}

// PGN — общий формат шахматных партий: открывается в Lichess, Chess.com и любой программе.
function buildPgn(rec, sanMoves) {
  const pgnGame = new Chess();
  sanMoves.forEach((san) => pgnGame.move(san));
  const names = gameSideNames(rec);
  const winner = winnerColorOf(rec);
  const resultTag = winner ? PGN_RESULT[winner] : PGN_RESULT.draw;
  const clean = (s) => String(s).replace(/["\\]/g, '');
  const headers = ['Event', 'chesai', 'Site', 'https://chesai.ru', 'Date', pgnDate(rec.played_at),
    'White', clean(names.w), 'Black', clean(names.b), 'Result', resultTag];
  const myElo = rec.player_elo;
  const oppElo = rec.opponent_elo;
  if (rec.mode !== 'friend') {
    const whiteElo = rec.player_color === 'w' ? myElo : oppElo;
    const blackElo = rec.player_color === 'w' ? oppElo : myElo;
    if (Number.isFinite(whiteElo)) headers.push('WhiteElo', String(whiteElo));
    if (Number.isFinite(blackElo)) headers.push('BlackElo', String(blackElo));
  }
  if (rec.reason === 'time') headers.push('Termination', 'time forfeit');
  pgnGame.header(...headers);
  const pgn = pgnGame.pgn({ newline_char: '\n' }).trim();
  // Сдача и время не видны из позиции — дописываем итог в конец ходов сами.
  return pgn.endsWith(resultTag) ? pgn : `${pgn} ${resultTag}`;
}

// Собирает запись партии, которая только что закончилась.
// winner — цвет победителя ('w' | 'b') или null при ничьей.
function buildGameRecord({ reason, winner, summary }) {
  const mode = state.mode;
  const acc = getAccount();
  const playerColor = mode === 'friend' ? 'w' : state.playerColor;
  let result;
  if (mode === 'friend') result = winner === 'w' ? 'white' : winner === 'b' ? 'black' : 'draw';
  else result = !winner ? 'draw' : (winner === playerColor ? 'win' : 'loss');

  const plies = state.game.history().length;
  const rec = {
    id: `local-${Date.now()}`,
    api_game_id: state.apiGameId || null,
    played_at: new Date().toISOString(),
    mode,
    player_color: playerColor,
    result,
    reason,
    summary: String(summary || '').slice(0, 300),
    opponent: mode === 'characters' && state.character ? state.character.name.slice(0, 100)
      : mode === 'ai' ? 'Stockfish'
      : mode === 'online' ? (state.onlineOpponentName || t('Соперник')).slice(0, 100) : null,
    opponent_elo: mode === 'characters' && state.character ? characterGameElo() : (mode === 'ai' ? aiOpponentElo() : null),
    skill_level: mode === 'ai' ? state.skillLevel : null,
    character: mode === 'characters' && state.character ? state.character : null,
    moves: Math.ceil(plies / 2),
    duration_sec: clamp(Math.round((Date.now() - (state.gameStartedAt || Date.now())) / 1000), 0, 86400),
    player_elo: (mode === 'friend' || mode === 'online') ? null : (Number.isFinite(acc?.elo) ? acc.elo : null),
    player_name: acc?.name || null,
  };
  rec.pgn = buildPgn(rec, state.game.history());
  return rec;
}

// Возвращает изменение рейтинга ({ before, after, delta }) или null:
// рейтинг меняет база при вставке партии (см. applyRatedGameResult в account.js).
async function saveFinishedGame(rec) {
  lastGameRecord = rec;
  if (rec.mode === 'characters' && rec.moves) window.CoatCharacters?.remember(rec);
  return insertGameRecord(rec);
}

async function insertGameRecord(rec) {
  if (!rec.moves) return null; // партия без ходов (сдача сразу) — хранить нечего
  const userId = await currentUserId();
  if (rec.uid && rec.uid !== userId) return null;
  if (userId) {
    const { player_name, id, gameKey, uid, ...row } = rec;
    const { data, error } = await sb.from('game_history').insert(row).select('id, player_elo, rating_delta').single();
    if (!error) {
      rec.id = data.id;
      invalidateAccountGameStats();
      onGameSavedForStreak(userId);
      if (getCurrentView() === 'games') renderGamesView();
      return applyRatedGameResult(data);
    }
    console.warn('Партия не сохранилась в аккаунт, оставляем в браузере:', error.message);
  }
  writeLocalGames([rec, ...readLocalGames()]);
  if (getCurrentView() === 'games') renderGamesView();
  return null;
}

/* ---- Незаконченная партия на этом устройстве ---- */
const PENDING_RATED_KEY = 'chessPendingRatedGame';
const ABANDON_MIN_OWN_MOVES = 2;
let localGameOwner = null;
let activeLocalGame = null;
const localGameTab = newLocalGameId();

function localGameKey(owner) { return `chessActiveGame:${owner || 'guest'}`; }

function newLocalGameId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function readLocalGame(owner = localGameOwner) {
  try {
    const draft = JSON.parse(localStorage.getItem(localGameKey(owner)) || 'null');
    if (draft?.version === 1 && draft.owner === owner && typeof draft.id === 'string'
      && ['ai', 'characters', 'friend'].includes(draft.mode) && ['w', 'b'].includes(draft.color)
      && Array.isArray(draft.moves) && (draft.mode !== 'characters' || draft.character)) return draft;
  } catch (e) { /* Не читается сохранение */ }
  return null;
}

function writeLocalGame(draft) {
  try {
    localStorage.setItem(localGameKey(draft.owner), JSON.stringify(draft));
    return true;
  } catch (e) { return false; }
}

function setLocalGameOwner(owner) {
  localGameOwner = owner;
  window.CharacterLibrary?.refresh();
  // Старые версии сохраняли PGN для начисления поражения. Теперь из него
  // можно продолжить игру. В старой записи остатки времени отсутствуют.
  if (owner) {
    try {
      const rec = JSON.parse(localStorage.getItem(PENDING_RATED_KEY) || 'null');
      if (rec?.uid === owner && !readLocalGame(owner)) {
        const game = new Chess();
        if (game.load_pgn(rec.pgn) && writeLocalGame({
          version: 1, owner, id: newLocalGameId(), mode: rec.mode, color: rec.player_color,
          moves: game.history({ verbose: true }).map(uciOf), aiLevel: aiLevelFromElo(rec.opponent_elo),
          skill: rec.skill_level, character: rec.character, elapsed: (rec.duration_sec || 0) * 1000,
          abandon: rec,
        })) localStorage.removeItem(PENDING_RATED_KEY);
      }
    } catch (e) { /* Старая запись повреждена или хранилище недоступно */ }
  }
  updateResumeGameButton();
}

function resumableLocalGame() {
  return readLocalGame() || (localGameOwner ? readLocalGame(null) : null);
}

let dismissedResumeGameId = null;
function updateResumeGameButton() {
  const draft = resumableLocalGame();
  const dismissed = !!draft && draft.id === dismissedResumeGameId;
  $id('resumeGameBtn').classList.toggle('hidden', !draft);
  const dock = $id('homeResumeDock');
  dock.classList.toggle('is-dismissed', dismissed);
  dock.inert = !draft || dismissed;
}

$id('dismissResumeGameBtn').addEventListener('click', () => {
  dismissedResumeGameId = resumableLocalGame()?.id ?? null;
  updateResumeGameButton();
  $id('homePlayText').focus({ preventScroll: true });
});

function claimLocalGame(saved) {
  const owner = saved ? saved.owner : localGameOwner;
  const id = saved?.id || newLocalGameId();
  const persisted = !!saved && writeLocalGame({ ...saved, tab: localGameTab });
  return { id, owner, persisted };
}

function ownsLocalGame() {
  if (!activeLocalGame?.persisted) return true;
  const draft = readLocalGame(activeLocalGame.owner);
  return draft?.id === activeLocalGame.id && draft.tab === localGameTab;
}

function saveLocalGame() {
  if (!activeLocalGame || !state.game || state.isReview || state.isGameOver || !ownsLocalGame()) return;
  const { id, owner } = activeLocalGame;
  const current = readLocalGame(owner);
  if (current && current.id !== id) return;
  const moves = state.game.history({ verbose: true });
  const rated = owner && (state.mode === 'ai' || state.mode === 'characters')
    && moves.filter(move => move.color === state.playerColor).length >= ABANDON_MIN_OWN_MOVES;
  const abandon = rated ? buildGameRecord({
    reason: 'abandon', winner: state.aiColor, summary: t('Партия брошена — засчитано поражение.'),
  }) : null;
  const saved = writeLocalGame({
    version: 1, id, owner, tab: localGameTab, mode: state.mode, color: state.playerColor,
    aiLevel: state.aiLevel, skill: state.skillLevel,
    character: state.mode === 'characters' ? state.character : null,
    coatId: state.mode === 'characters' ? window.CoatCharacters?.localId(state.character) : undefined,
    autoRepliesThisGame: state.autoRepliesThisGame,
    characterPhase: state.characterPhase, characterEloLog: state.characterEloLog,
    moves: moves.map(uciOf), elapsed: Date.now() - state.gameStartedAt,
    clock: { enabled: state.timeLimited, white: state.timeWhite, black: state.timeBlack },
    abandon,
  });
  if (saved) activeLocalGame.persisted = true;
}

function removeLocalGame(draft) {
  if (!draft || readLocalGame(draft.owner)?.id !== draft.id) return false;
  try { localStorage.removeItem(localGameKey(draft.owner)); } catch (e) { return false; }
  return true;
}

function discardLocalGame(draft) {
  if (!removeLocalGame(draft) || !draft.abandon) return;
  insertGameRecord({ ...draft.abandon, uid: draft.owner }).then(change => {
    if (change) showToast(t('Незаконченная партия засчитана поражением. {rating}', { rating: formatRatingChange(change) }));
  });
}

function confirmNewLocalGame() {
  const draft = readLocalGame();
  if (draft?.moves.length && !confirm(replaceGameMessage(draft.abandon))) return false;
  discardLocalGame(draft);
  return true;
}

function replaceGameMessage(rated) {
  return rated
    ? t('Начать новую игру? Незаконченная партия будет засчитана поражением. Если позиция равная, можно предложить ничью.')
    : t('Начать новую игру? Текущая партия будет потеряна.');
}

$id('resumeGameBtn').addEventListener('click', () => {
  const draft = resumableLocalGame();
  if (!draft) { updateResumeGameButton(); return; }
  const test = new Chess();
  if (!draft.moves.every(uci => replayUciMove(test, uci))) {
    showToast(t('Не удалось открыть партию'));
    return;
  }
  state.mode = draft.mode;
  state.playerColor = draft.color;
  state.aiColor = oppositeColor(draft.color);
  state.aiLevel = aiLevelById(draft.aiLevel).id;
  state.skillLevel = draft.skill ?? aiLevelSkill(aiLevelById(state.aiLevel));
  state.character = draft.character || null;
  if (state.character) window.CoatCharacters?.resume(state.character, draft);
  hideHomeScreen();
  initGame(draft);
});

function checkpointLocalGame() {
  if (!activeLocalGame) return;
  chargeClock();
  saveLocalGame();
}

window.addEventListener('pagehide', checkpointLocalGame);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) checkpointLocalGame();
});
window.addEventListener('storage', event => {
  if (!event.key?.startsWith('chessActiveGame:')) return;
  if (activeLocalGame && !ownsLocalGame()) {
    resetToModeSelection();
    showToast(t('Партия открыта в другой вкладке.'));
  } else updateResumeGameButton();
});

/* ---- Чтение и удаление ---- */
async function loadGameHistory() {
  const local = readLocalGames().map((g) => ({ ...g, isLocal: true }));
  const userId = await currentUserId();
  let remote = [];
  let remoteFailed = false;
  if (userId) {
    const { data, error } = await sb.from('game_history')
      .select(GAME_HISTORY_COLUMNS)
      .order('played_at', { ascending: false })
      .limit(GAME_HISTORY_REMOTE_LIMIT);
    if (error) remoteFailed = true;
    else remote = data || [];
  }
  const games = [...remote, ...local].sort((a, b) => new Date(b.played_at) - new Date(a.played_at));
  return { games, signedIn: !!userId, remoteFailed };
}

async function deleteSavedGame(rec) {
  if (rec.isLocal) {
    writeLocalGames(readLocalGames().filter((g) => g.id !== rec.id));
    return true;
  }
  const { error } = await sb.from('game_history').delete().eq('id', rec.id);
  return !error;
}

/* ---- Итоги по партиям аккаунта ----
   Счётчики достижений хранятся в браузере, поэтому на новом устройстве профиль
   показывал 0 партий. Партии в game_history общие для всех устройств. */
let accountGameStatsCache = null;
async function fetchAccountGameStats() {
  const userId = await currentUserId();
  if (!userId) return null;
  if (accountGameStatsCache?.userId === userId && Date.now() - accountGameStatsCache.at < 30000) return accountGameStatsCache.stats;
  const { data, error } = await sb.from('game_history').select('result, mode').limit(5000);
  if (error || !data) return null;
  const rated = data.filter((g) => g.mode !== 'friend');
  const stats = {
    games: data.length,
    wins: rated.filter((g) => g.result === 'win').length,
    losses: rated.filter((g) => g.result === 'loss').length,
    draws: rated.filter((g) => g.result === 'draw').length,
    rated: rated.length,
  };
  accountGameStatsCache = { userId, at: Date.now(), stats };
  return stats;
}
// После новой партии кэш устаревает
function invalidateAccountGameStats() { accountGameStatsCache = null; }

/* ---- PGN: скачать и скопировать ---- */
function pgnFileName(rec) {
  const names = gameSideNames(rec);
  const slug = (s) => String(s).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 30) || 'player';
  return `chesai-${pgnDate(rec.played_at).replace(/\./g, '-')}-${slug(names.w)}-vs-${slug(names.b)}.pgn`;
}

function downloadPgn(rec) {
  if (!rec?.pgn) return;
  const blob = new Blob([rec.pgn + '\n'], { type: 'application/x-chess-pgn' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = pgnFileName(rec);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  trackGoal('pgn_export', { via: 'download' });
}

async function copyPgn(rec) {
  if (!rec?.pgn) return;
  try {
    await navigator.clipboard.writeText(rec.pgn);
    showToast(t('PGN скопирован'));
    trackGoal('pgn_export', { via: 'copy' });
  } catch (e) {
    showToast(t('Не удалось скопировать. Скачайте файл PGN.'));
  }
}

/* =========================================================================
   РАЗДЕЛ «МОИ ПАРТИИ»
   ========================================================================= */
let gamesViewItems = [];
let gamesViewShown = 0;
let gamesViewSignedIn = false;

const GAME_REASON_LABEL = {
  mate: t('мат'), resign: t('сдача'), time: t('время'), stalemate: t('пат'), draw: t('ничья'), over: t('конец партии'), abandon: t('брошена'), agreement: t('ничья по соглашению'),
};

function gameResultBadge(rec) {
  if (rec.result === 'win') return { cls: 'win', text: t('Победа') };
  if (rec.result === 'loss') return { cls: 'loss', text: t('Поражение') };
  if (rec.result === 'white') return { cls: 'neutral', text: t('Победа белых') };
  if (rec.result === 'black') return { cls: 'neutral', text: t('Победа чёрных') };
  return { cls: 'draw', text: t('Ничья') };
}

function gameOpponentLabel(rec) {
  if (rec.mode === 'friend') return t('Вдвоём');
  const elo = Number.isFinite(rec.opponent_elo) ? ` · ≈${rec.opponent_elo}` : '';
  // Без «против»: имя персонажа произвольное, в родительный падеж его не поставить
  return (rec.mode === 'ai' ? 'Stockfish' : (rec.opponent || t('Персонаж'))) + elo;
}

function gameItemHtml(rec, i) {
  const badge = gameResultBadge(rec);
  const date = new Date(rec.played_at).toLocaleString(uiLocale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const moves = `${rec.moves} ${plural(rec.moves, 'ход', 'хода', 'ходов')}`;
  const meta = [date, moves, GAME_REASON_LABEL[rec.reason] || ''].filter(Boolean).join(' · ');
  // У гостя все партии в браузере — пометка нужна, только когда рядом есть партии из аккаунта
  const local = rec.isLocal && gamesViewSignedIn ? `<span class="game-item-local">${t('в этом браузере')}</span>` : '';
  return `
    <div class="game-item" data-index="${i}">
      <div class="game-item-head">
        <span class="game-badge game-badge--${badge.cls}">${badge.text}</span>
        <span class="game-item-title">${escapeHtml(gameOpponentLabel(rec))}</span>
      </div>
      <div class="game-item-meta">${escapeHtml(meta)}${local}</div>
      <div class="game-item-actions">
        <button class="btn btn-accent btn-sm" type="button" data-game-action="review">${t('Разобрать')}</button>
        <button class="game-icon-btn" type="button" data-game-action="download" aria-label="${t('Скачать PGN')}" title="${t('Скачать PGN')}">${achievementIconSvg('download')}</button>
        <button class="game-icon-btn" type="button" data-game-action="copy" aria-label="${t('Копировать PGN')}" title="${t('Копировать PGN')}">${achievementIconSvg('copy')}</button>
        <button class="game-icon-btn game-icon-btn--danger" type="button" data-game-action="delete" aria-label="${t('Удалить партию')}" title="${t('Удалить партию')}">${achievementIconSvg('trash')}</button>
      </div>
    </div>`;
}

function renderGamesPage() {
  const list = $id('gamesViewList');
  const next = gamesViewItems.slice(gamesViewShown, gamesViewShown + GAME_HISTORY_PAGE);
  list.insertAdjacentHTML('beforeend', next.map((rec, k) => gameItemHtml(rec, gamesViewShown + k)).join(''));
  gamesViewShown += next.length;
  $id('gamesViewMoreBtn').classList.toggle('hidden', gamesViewShown >= gamesViewItems.length);
}

async function renderGamesView() {
  const list = $id('gamesViewList');
  const note = $id('gamesViewNote');
  list.innerHTML = `<p class="modal-sub">${t('Загружаем партии…')}</p>`;
  $id('gamesViewMoreBtn').classList.add('hidden');
  const { games, signedIn, remoteFailed } = await loadGameHistory();
  gamesViewItems = games;
  gamesViewShown = 0;
  gamesViewSignedIn = signedIn;
  list.innerHTML = '';

  let noteText = '';
  if (remoteFailed) noteText = t('Не удалось загрузить партии из аккаунта. Показаны сохранённые в этом браузере.');
  else if (!signedIn) noteText = t('Партии гостя хранятся только в этом браузере. Войдите, чтобы они сохранялись в аккаунте.');
  note.textContent = noteText;
  note.classList.toggle('hidden', !noteText);

  if (!games.length) {
    list.innerHTML = `<p class="modal-sub">${t('Пока нет сохранённых партий — сыграйте хотя бы один ход, и партия появится здесь.')}</p>`;
    return;
  }
  renderGamesPage();
}

$id('gamesViewMoreBtn').addEventListener('click', () => { playSound('ui'); renderGamesPage(); });

$id('gamesViewList').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-game-action]');
  if (!btn) return;
  const item = btn.closest('.game-item');
  const rec = gamesViewItems[Number(item.dataset.index)];
  if (!rec) return;
  playSound('ui');
  const action = btn.dataset.gameAction;
  if (action === 'review') openSavedGame(rec);
  else if (action === 'download') downloadPgn(rec);
  else if (action === 'copy') copyPgn(rec);
  else if (action === 'delete') {
    if (!confirm(t('Удалить эту партию из истории?'))) return;
    btn.disabled = true;
    if (await deleteSavedGame(rec)) {
      renderGamesView();
    } else {
      btn.disabled = false;
      showToast(t('Не удалось удалить партию. Попробуйте ещё раз.'));
    }
  }
});

/* =========================================================================
   ПОВТОРНЫЙ РАЗБОР СТАРОЙ ПАРТИИ
   Партия загружается на экран игры в режиме просмотра: без часов, ходов
   соперника и реплик персонажа. Разбор в этом режиме не меняет рейтинг
   и не засчитывается в достижения (см. state.isReview в analysis.js).
   ========================================================================= */
async function openSavedGame(rec) {
  if (online.started && state.mode === 'online' && !state.isGameOver) {
    showToast(t('Сначала завершите партию по ссылке'));
    return;
  }
  const source = new Chess();
  if (!rec.pgn || !source.load_pgn(rec.pgn)) {
    showToast(t('Не удалось открыть партию'));
    return;
  }
  checkpointLocalGame();
  activeLocalGame = null;
  stopTimer();
  await stopBackgroundAnalysis();

  state.mode = rec.mode;
  state.playerColor = rec.player_color;
  state.aiColor = rec.player_color === 'w' ? 'b' : 'w';
  if (Number.isFinite(rec.skill_level)) state.skillLevel = rec.skill_level;
  if (rec.mode === 'ai') state.aiLevel = aiLevelFromElo(rec.opponent_elo);
  state.character = rec.mode === 'characters' ? (rec.character || null) : null;
  state.onlineOpponentName = rec.mode === 'online' ? (rec.opponent || '') : '';

  // Проигрываем ходы заново: так собираются позиции для разбора и взятые фигуры.
  const game = new Chess();
  state.fenHistory = [game.fen()];
  state.capturedByWhite = [];
  state.capturedByBlack = [];
  source.history({ verbose: true }).forEach((m) => {
    const move = game.move(m.san);
    state.fenHistory.push(game.fen());
    if (move && move.captured) trackCapture(move);
  });
  state.game = game;
  state.isGameOver = true;
  state.isReview = true;
  state.apiGameId = rec.api_game_id || 'history-' + rec.id;
  state.resultText = rec.summary || '';
  state.isThinking = false;
  state.chatDisplay = [];
  state.chatApiHistory = [];
  state.gameStartedAt = Date.now() - (rec.duration_sec || 0) * 1000;
  resetGameReview();
  clearAnalysisCache();
  lastGameRecord = rec;

  closeSidePanel();
  hideHomeScreen();
  hideConnectionBanner();
  $id('chatLog').innerHTML = '';
  state.board?.destroy();
  state.board = Chessboard('board', {
    draggable: false,
    position: game.fen(),
    orientation: rec.player_color === 'w' ? 'white' : 'black',
    pieceTheme: pieceThemeFn,
  });
  resetTimers();
  renderPlayerBars();
  renderMoveList();
  updateStatus();
  const date = new Date(rec.played_at).toLocaleDateString(uiLocale, { day: 'numeric', month: 'long', year: 'numeric' });
  $id('modeLabel').textContent = t('Разбор партии от {date}', { date });

  // Итог партии и сразу разбор
  const outcome = rec.result === 'win' ? 'player_win' : rec.result === 'loss' ? 'character_win' : 'draw';
  $id('resultTitle').textContent = resultTitleFor(rec.reason, outcome);
  $id('resultText').textContent = rec.summary || '';
  renderResultStats(rec.reason);
  $id('characterResultBlock').classList.add('hidden');
  hidePushAsk();
  $id('analysisBlock').classList.add('hidden');
  $id('analysisContent').innerHTML = '';
  $id('requestAnalysisBtn').textContent = t('Разобрать партию');
  // «Ещё раз» с персонажем возможен, только если сохранился его профиль
  $id('rematchBtn').classList.toggle('hidden', (rec.mode === 'characters' && !rec.character) || rec.mode === 'online');
  $id('resultAchievement').hidden = true;
  showModal('resultModal');
  requestAnalysis();
}

/* ---- Кнопки PGN в окне итога ---- */
$id('resultPgnDownloadBtn').addEventListener('click', () => { playSound('ui'); downloadPgn(lastGameRecord); });
$id('resultPgnCopyBtn').addEventListener('click', () => { playSound('ui'); copyPgn(lastGameRecord); });

;
// js/home-background.js
// Фон главного экрана: рой коней с пешками и фигурный снегопад.
'use strict';

/* ---- Декоративные кони на фоне ---- */
let figureState = null;

const HOME_FINGER_HOLD_MS = 1500;   // столько после касания кони слушаются пальца
const HOME_KNIGHT_TICK_MS = 65;     // кони прыгают раз в тик; больше — спокойнее
const HOME_AUTOPILOT_EVERY = 4;     // на автопилоте конь прыгает раз в 4 тика (260 мс)

function initHomeFigures() {
  const layer = document.getElementById('homeKnights');
  if (!layer) return;
  stopHomeFigures();
  stopHomeSnow();
  layer.innerHTML = '';
  if (state.settings.homeBackground === 'snow') {
    startHomeSnow();
    return;
  }

  const { rect, rows, cols, cellW, cellH } = computeHomeGrid(layer, '.home-board-bg');

  const figures = [];
  const numKnights = 12;
  const centerRow = Math.floor(rows / 2);
  const centerCol = Math.floor(cols / 2);
  for (let i = 0; i < numKnights; i++) {
    const el = document.createElement('div');
    el.className = 'home-figure home-sputnik';
    el.textContent = '♞';
    el.style.fontSize = '30px';
    layer.appendChild(el);
    let row = centerRow + Math.floor(Math.random() * 8) - 4;
    let col = centerCol + Math.floor(Math.random() * 8) - 4;
    row = clamp(row, 0, rows - 1);
    col = clamp(col, 0, cols - 1);
    figures.push({ el, row, col, type: 'knight', prevRow: row, prevCol: col });
  }

  figureState = {
    figures,
    enemies: [],
    rows,
    cols,
    cellW,
    cellH,
    mouseCol: Math.floor(cols / 2),
    mouseRow: Math.floor(rows / 2),
    containerRect: rect,
    lastMovedEnemy: null, // какая пешка ходила последней
    lastMovedStreak: 0,   // сколько раз подряд ходила именно она
    touchMode: HOME_TOUCH_MEDIA.matches,
    lastFingerAt: -Infinity,
    tick: 0,
  };

  positionFigures();
  window.addEventListener('resize', onHomeResize);
  if (isLiteMode()) return; // кони стоят на месте, пешек нет

  startEnemySpawner();

  if (homeAnimationInterval) clearInterval(homeAnimationInterval);
  homeAnimationInterval = setInterval(() => {
    if (figureState && !loadingSwarm && performance.now() >= (figureState.moveAfter ?? 0)) updateFigures();
  }, HOME_KNIGHT_TICK_MS);

  window.addEventListener('mousemove', onHomeMouseMove);
  window.addEventListener('touchstart', onHomeTouch, { passive: true });
  window.addEventListener('touchmove', onHomeTouch, { passive: true });
}

// Кони с экрана загрузки становятся роем: те же клетки, что и у кольца
function adoptLoadingSwarm(knights) {
  if (!figureState) return;
  // Пока заставка растворяется, оба слоя показывают одно и то же кольцо.
  figureState.moveAfter = performance.now() + 260;
  figureState.figures.forEach((fig, i) => {
    const { row, col } = knights[i];
    Object.assign(fig, { row, col, prevRow: row, prevCol: col });
  });
  positionFigures();
}

function stopHomeFigures() {
  if (figureState) {
    window.removeEventListener('mousemove', onHomeMouseMove);
    window.removeEventListener('touchstart', onHomeTouch);
    window.removeEventListener('touchmove', onHomeTouch);
    window.removeEventListener('resize', onHomeResize);
    figureState.enemies.forEach(enemy => enemy.el.remove());
    figureState = null;
  }
  if (homeAnimationInterval) {
    clearInterval(homeAnimationInterval);
    homeAnimationInterval = null;
  }
  stopEnemySpawner();
}


/* ---- Вражеские пешки на главном экране ---- */
let enemySpawnInterval = null;
let enemyMoveInterval = null;
const HOME_ENEMY_MAX = 90;
const BASE_SPAWN_MS = 1400;
const FAST_SPAWN_MS = 600;
const BASE_MOVE_MS = 150;
const FAST_MOVE_MS = 50;
const HOME_ENEMY_KILL_RADIUS_FACTOR = 0.9;
const HOME_MAX_TOP_ROWS = 8;
let currentSpawnMs = BASE_SPAWN_MS;
let currentMoveMs = BASE_MOVE_MS;

function startEnemySpawner() {
  if (enemySpawnInterval) clearInterval(enemySpawnInterval);
  if (enemyMoveInterval) clearInterval(enemyMoveInterval);
  
  enemySpawnInterval = setInterval(() => {
    spawnHomeEnemy();
    restartEnemyTimers(); // пересчёт после спавна
  }, currentSpawnMs);
  
  enemyMoveInterval = setInterval(() => {
    advanceHomeEnemies();
    restartEnemyTimers(); // пересчёт после движения
  }, currentMoveMs);
}

function stopEnemySpawner() {
  if (enemySpawnInterval) {
    clearInterval(enemySpawnInterval);
    enemySpawnInterval = null;
  }
  if (enemyMoveInterval) {
    clearInterval(enemyMoveInterval);
    enemyMoveInterval = null;
  }
}
function restartEnemyTimers() {
  if (!figureState) return;
  
  // Новые интервалы на основе текущего состояния
  let newSpawn = BASE_SPAWN_MS;
  let newMove = BASE_MOVE_MS;
  
  const topRowsCount = figureState.enemies.filter(e => e.row === 0 || e.row === 1).length;
  if (topRowsCount < 2) newSpawn = FAST_SPAWN_MS;
  
  const totalEnemies = figureState.enemies.length;
  if (totalEnemies > 30) newMove = FAST_MOVE_MS;
  
  // Если интервалы изменились — перезапускаем таймеры
  if (newSpawn !== currentSpawnMs || newMove !== currentMoveMs) {
    currentSpawnMs = newSpawn;
    currentMoveMs = newMove;
    stopEnemySpawner();
    startEnemySpawner();
  }
}

function spawnHomeEnemy() {
  if (!figureState || figureState.enemies.length >= HOME_ENEMY_MAX) return;
  const layer = document.getElementById('homeKnights');
  if (!layer) return;
  const { cols, enemies } = figureState;

  const occupiedCols = new Set(enemies.filter(e => e.row === 0).map(e => e.col));
  let col, tries = 0;
  do {
    col = Math.floor(Math.random() * cols);
    tries++;
  } while ((occupiedCols.has(col) || isHomeCellOccupied(0, col)) && tries < 20);
  if (occupiedCols.has(col) || isHomeCellOccupied(0, col)) return;

  const el = document.createElement('div');
  el.className = 'home-figure home-enemy';
  el.textContent = '♟';
  layer.appendChild(el);

  const enemy = { el, row: -1, col, x: 0, y: 0 };
  positionHomeEnemy(enemy);
  figureState.enemies.push(enemy);
  requestAnimationFrame(() => el.classList.add('is-spawned'));
}

function positionHomeEnemy(enemy) {
  if (!figureState) return;
  const { cellW, cellH } = figureState;
  const x = enemy.col * cellW + cellW / 2;
  const y = enemy.row * cellH + cellH / 2;
  enemy.x = x;
  enemy.y = y;
  enemy.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
}

let enemyMoveCursor = 0;

const HOME_ENEMY_MAX_STREAK = 3; // одна и та же пешка не ходит более 3 раз подряд

function advanceHomeEnemies() {
  if (!figureState || !figureState.enemies.length) return;

  const { rows, enemies } = figureState;

  // Пешка, которая уже отходила максимум ходов подряд, временно исключается
  // из кандидатов на ход — но только если есть кем её заменить (иначе,
  // если на доске всего одна пешка, ей всё равно придётся ходить).
  let candidates = enemies;
  if (figureState.lastMovedEnemy && figureState.lastMovedStreak >= HOME_ENEMY_MAX_STREAK) {
    const others = enemies.filter(e => e !== figureState.lastMovedEnemy);
    if (others.length) candidates = others;
  }

  const enemy = candidates[Math.floor(Math.random() * candidates.length)];
  if (!enemy) return;

  if (enemy === figureState.lastMovedEnemy) {
    figureState.lastMovedStreak += 1;
  } else {
    figureState.lastMovedEnemy = enemy;
    figureState.lastMovedStreak = 1;
  }

  const nextRow = enemy.row + 1;

  if (nextRow >= rows) {
    // Уходим с последней клетки без хода за пределы фона и без очков за взятие.
    killHomeEnemy(enemy, false);
    figureState.enemies = enemies.filter(e => e !== enemy);
    if (figureState.lastMovedEnemy === enemy) {
      figureState.lastMovedEnemy = null;
      figureState.lastMovedStreak = 0;
    }
    return;
  }

  if (!isHomeCellOccupied(nextRow, enemy.col)) {
    enemy.row = nextRow;
    positionHomeEnemy(enemy);
  }
}

function checkHomeEnemyCatches() {
  if (!figureState || !figureState.enemies.length) return;
  const radius = Math.max(figureState.cellW, figureState.cellH) * HOME_ENEMY_KILL_RADIUS_FACTOR;
  const survivors = [];
  for (const enemy of figureState.enemies) {
    const caughtByKnight = figureState.figures.some(fig => {
      // На телефоне конь ест только пешку на своей клетке
      if (figureState.touchMode) return fig.row === enemy.row && fig.col === enemy.col;
      const fx = fig.col * figureState.cellW + figureState.cellW / 2;
      const fy = fig.row * figureState.cellH + figureState.cellH / 2;
      return Math.hypot(fx - enemy.x, fy - enemy.y) <= radius;
    });
    if (caughtByKnight) {
      killHomeEnemy(enemy, true);
    } else {
      survivors.push(enemy);
    }
  }
  figureState.enemies = survivors;
}

function killHomeEnemy(enemy, byKnight) {
  enemy.el.classList.add('is-dying');
  enemy.el.classList.remove('is-spawned');
  setTimeout(() => enemy.el.remove(), 250);
  if (byKnight && window.Achievements) window.Achievements.track('homeEnemyKill', {});
}

function onHomeMouseMove(e) {
  if (!figureState) return;
  const { cellW, cellH, cols, rows, containerRect } = figureState;
  const x = e.clientX - containerRect.left;
  const y = e.clientY - containerRect.top;
  const col = clamp(Math.round(x / cellW), 0, cols - 1);
  const row = clamp(Math.round(y / cellH), 0, rows - 1);
  figureState.mouseCol = col;
  figureState.mouseRow = row;
}

function onHomeTouch(e) {
  if (!figureState || !e.touches.length) return;
  const t = e.touches[0];
  onHomeMouseMove({ clientX: t.clientX, clientY: t.clientY });
  figureState.lastFingerAt = performance.now();
}

function onHomeResize() {
  if (!figureState) return;
  const layer = document.getElementById('homeKnights');
  if (!layer) return;
  const { rect, rows, cols, cellW, cellH } = computeHomeGrid(layer, '.home-board-bg');
  Object.assign(figureState, {
    rows,
    cols,
    cellW,
    cellH,
    containerRect: rect,
  });
  for (const fig of figureState.figures) {
    fig.col = clamp(fig.col, 0, cols - 1);
    fig.row = clamp(fig.row, 0, rows - 1);
  }
  positionFigures();
  for (const enemy of figureState.enemies) {
    enemy.col = clamp(enemy.col, 0, cols - 1);
    // Строка -1 нужна для появления пешки сверху.
    enemy.row = Math.min(enemy.row, rows - 1);
    positionHomeEnemy(enemy);
  }
}

function positionFigures() {
  if (!figureState) return;
  const { figures, cellW, cellH } = figureState;
  for (const fig of figures) {
    const x = fig.col * cellW + cellW / 2;
    const y = fig.row * cellH + cellH / 2;
    fig.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
  }
}

function getRawMoves(type, row, col, rows, cols) {
  const moves = [];
  if (type === 'knight') {
    const deltas = [
      [1,2],[2,1],[2,-1],[1,-2],
      [-1,-2],[-2,-1],[-2,1],[-1,2]
    ];
    for (const [dc, dr] of deltas) {
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        moves.push({ row: nr, col: nc });
      }
    }
  }
  return moves;
}

function isOccupied(cell, figures, self) {
  for (const other of figures) {
    if (other === self) continue;
    if (other.row === cell.row && other.col === cell.col) return true;
  }
  return false;
}

function chooseBestMove(moves, target, exclude) {
  if (moves.length === 0) return null;
  let filtered = moves;
  if (exclude) {
    const filteredMoves = moves.filter(m => !(m.row === exclude.row && m.col === exclude.col));
    if (filteredMoves.length > 0) filtered = filteredMoves;
  }
  let bestDist = Infinity;
  let bestMoves = [];
  for (const m of filtered) {
    const dist = Math.abs(m.row - target.row) + Math.abs(m.col - target.col);
    if (dist < bestDist) {
      bestDist = dist;
      bestMoves = [m];
    } else if (dist === bestDist) {
      bestMoves.push(m);
    }
  }
  return bestMoves.length ? bestMoves[Math.floor(Math.random() * bestMoves.length)] : null;
}

function stepFigure(fig, target, figures, rows, cols) {
  if (fig.row === target.row && fig.col === target.col) return;
  const raw = getRawMoves(fig.type, fig.row, fig.col, rows, cols);
  const legal = raw.filter(m => !isOccupied(m, figures, fig));
  const exclude = { row: fig.prevRow, col: fig.prevCol };
  let next = chooseBestMove(legal, target, exclude);
  if (!next) {
    next = chooseBestMove(legal, target, null);
  }
  if (next) {
    fig.prevRow = fig.row;
    fig.prevCol = fig.col;
    fig.row = next.row;
    fig.col = next.col;
  }
}

function updateFigures() {
  if (!figureState) return;
  figureState.tick++;
  const fingerIdle = performance.now() - figureState.lastFingerAt > HOME_FINGER_HOLD_MS;
  if (figureState.touchMode && fingerIdle && figureState.enemies.some(e => e.row >= 0)) {
    if (figureState.tick % HOME_AUTOPILOT_EVERY === 0) updateFiguresAutopilot();
    else checkHomeEnemyCatches();
    return;
  }
  const { figures, rows, cols, mouseCol, mouseRow } = figureState;
  const offsets = [
    [0,2],[-1,1],[0,1],[1,1],
    [-2,0],[-1,0],[1,0],[2,0],
    [0,-2],[-1,-1],[0,-1],[1,-1]
  ];
  const validOffsets = offsets.filter(([dr, dc]) => {
    const r = mouseRow + dr;
    const c = mouseCol + dc;
    return r >= 0 && r < rows && c >= 0 && c < cols;
  });
  const targetCells = validOffsets.map(([dr, dc]) => ({ row: mouseRow + dr, col: mouseCol + dc }));
  for (const fig of figures) {
    const isOnTarget = targetCells.some(cell => cell.row === fig.row && cell.col === fig.col);
    if (isOnTarget) continue;
    const occupied = new Set();
    for (const other of figures) {
      if (other === fig) continue;
      occupied.add(`${other.row},${other.col}`);
    }
    const freeTargets = targetCells.filter(cell => !occupied.has(`${cell.row},${cell.col}`));
    if (freeTargets.length === 0) continue;
    let bestTarget = null;
    let bestDist = Infinity;
    for (const cell of freeTargets) {
      const dist = Math.abs(cell.row - fig.row) + Math.abs(cell.col - fig.col);
      if (dist < bestDist) {
        bestDist = dist;
        bestTarget = cell;
      }
    }
    if (!bestTarget) continue;
    stepFigure(fig, bestTarget, figures, rows, cols);
  }
  positionFigures();
  checkHomeEnemyCatches();
}

// Автопилот: каждый конь выбирает ближайшую пешку, за которой ещё никто
// не охотится, и прыгает к ней. Съесть её можно, только встав на её клетку.
function updateFiguresAutopilot() {
  const { figures, enemies, rows, cols } = figureState;
  const claimed = new Set();
  for (const fig of figures) {
    let prey = null;
    let bestDist = Infinity;
    for (const enemy of enemies) {
      if (enemy.row < 0 || claimed.has(enemy)) continue;
      const dist = Math.abs(enemy.row - fig.row) + Math.abs(enemy.col - fig.col);
      if (dist < bestDist) {
        bestDist = dist;
        prey = enemy;
      }
    }
    if (!prey) continue;
    claimed.add(prey);
    stepFigure(fig, { row: prey.row, col: prey.col }, figures, rows, cols);
  }
  positionFigures();
  checkHomeEnemyCatches();
}

/* ---- Фигурный снегопад на главном экране ---- */
const HOME_SNOW_CATCH_RADIUS = 46;  // насколько точно надо попасть по ближней фигуре
const HOME_SNOW_MIN_CATCH_RADIUS = 24; // дальнюю мелкую тоже можно поймать пальцем
const HOME_SNOW_VANISH_MS = 520;    // сколько длится исчезновение пойманной фигуры
const HOME_SNOW_MAX_WIND = 280;     // px/с: сильнее ветер не разгоняется
const HOME_SNOW_GRAVITY = 240;      // px/с²: подброшенная ветром фигура падает обратно по дуге
const HOME_SNOW_MAX_SPEED = 900;
let homeSnow = null;

function startHomeSnow() {
  const screen = $id('homeScreen');
  if (!screen) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'home-snow-layer';
  canvas.setAttribute('aria-hidden', 'true');
  $id('homeKnights').after(canvas);
  screen.classList.add('is-snow'); // у снегопада свой тёмный фон без клеток

  homeSnow = {
    canvas,
    ctx: canvas.getContext('2d'),
    flakes: [],
    vanishing: [],
    colors: readHomeSnowColors(), // [акцентный, приглушённый]; у фигуры хранится индекс
    slow: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    pointer: null,          // последняя точка курсора/пальца
    wind: { x: 0, y: 0 },   // ветер на весь экран, затухает сам
    lastFrame: performance.now(),
    raf: 0,
  };
  resizeHomeSnow();

  window.addEventListener('resize', resizeHomeSnow);
  window.addEventListener('pointermove', onHomeSnowPointerMove, { passive: true });
  window.addEventListener('pointerdown', onHomeSnowPointerDown, { passive: true });
  window.addEventListener('touchstart', onHomeSnowTouch, { passive: true });
  window.addEventListener('touchmove', onHomeSnowTouch, { passive: true });
  window.addEventListener('touchend', onHomeSnowTouchEnd, { passive: true });
  document.addEventListener(PALETTE_CHANGED_EVENT, onHomeSnowPaletteChanged);
  homeSnow.raf = requestAnimationFrame(drawHomeSnow);
}

function onHomeSnowPaletteChanged() {
  if (homeSnow) homeSnow.colors = readHomeSnowColors();
}

function stopHomeSnow() {
  if (!homeSnow) return;
  cancelAnimationFrame(homeSnow.raf);
  window.removeEventListener('resize', resizeHomeSnow);
  window.removeEventListener('pointermove', onHomeSnowPointerMove);
  window.removeEventListener('pointerdown', onHomeSnowPointerDown);
  window.removeEventListener('touchstart', onHomeSnowTouch);
  window.removeEventListener('touchmove', onHomeSnowTouch);
  window.removeEventListener('touchend', onHomeSnowTouchEnd);
  document.removeEventListener(PALETTE_CHANGED_EVENT, onHomeSnowPaletteChanged);
  homeSnow.canvas.remove();
  $id('homeScreen').classList.remove('is-snow');
  homeSnow = null;
}

// Снегопад с экрана загрузки продолжается здесь: те же фигуры, на тех же местах
function adoptLoadingSnow(flakes) {
  if (!homeSnow) return false;
  homeSnow.flakes = flakes;
  resizeHomeSnow();
  return true;
}

function resizeHomeSnow() {
  if (!homeSnow) return;
  const rect = homeSnow.canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  homeSnow.w = rect.width;
  homeSnow.h = rect.height;
  const { scale, count } = homeSnowMetrics(rect);
  homeSnow.scale = scale;
  homeSnow.canvas.width = Math.round(rect.width * dpr);
  homeSnow.canvas.height = Math.round(rect.height * dpr);
  homeSnow.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  while (homeSnow.flakes.length < count) {
    const flake = makeHomeSnowFlake(homeSnow);
    flake.y = Math.random() * rect.height;
    homeSnow.flakes.push(flake);
  }
  homeSnow.flakes.length = count;
  homeSnow.flakes.sort((a, b) => a.z - b.z);
  // Новый размер холста стирает картинку: в лёгком режиме рисуем её заново
  if (isLiteMode()) {
    cancelAnimationFrame(homeSnow.raf);
    homeSnow.raf = requestAnimationFrame(drawHomeSnow);
  }
}

function homeSnowLocalPoint(e) {
  const rect = homeSnow.canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

// Движение курсора (на ПК) или свайп пальцем раздувает ветер на весь экран
// в ту же сторону, куда ведут, — в любом направлении.
function homeSnowMoveTo(clientX, clientY) {
  const now = performance.now();
  const prev = homeSnow.pointer;
  if (prev && now - prev.at < 100) {
    const wind = homeSnow.wind;
    wind.x = clamp(wind.x + (clientX - prev.x) * 0.6, -HOME_SNOW_MAX_WIND, HOME_SNOW_MAX_WIND);
    wind.y = clamp(wind.y + (clientY - prev.y) * 0.6, -HOME_SNOW_MAX_WIND, HOME_SNOW_MAX_WIND);
  }
  homeSnow.pointer = { x: clientX, y: clientY, at: now };
}

function onHomeSnowPointerMove(e) {
  if (homeSnow && e.pointerType === 'mouse') homeSnowMoveTo(e.clientX, e.clientY);
}

function onHomeSnowTouch(e) {
  if (!homeSnow || !e.touches.length) return;
  homeSnowMoveTo(e.touches[0].clientX, e.touches[0].clientY);
}

function onHomeSnowTouchEnd() {
  if (homeSnow) homeSnow.pointer = null;
}

// Тап/клик по фону ловит фигуру под пальцем — она тает на месте. Ловятся и
// дальние мелкие фигуры: зона попадания у них меньше (по размеру глифа), но
// не меньше подушечки пальца. Из нескольких фигур под пальцем берём ту, в
// которую попали точнее относительно её размера.
function onHomeSnowPointerDown(e) {
  if (!homeSnow) return;
  if (!e.target.closest('#homeScreen') || e.target.closest('button, a, input, .home-oval')) return;
  const p = homeSnowLocalPoint(e);
  let best = null;
  let bestScore = 1;
  for (const flake of homeSnow.flakes) {
    const radius = Math.max(HOME_SNOW_MIN_CATCH_RADIUS, HOME_SNOW_CATCH_RADIUS * (0.4 + flake.z * 0.6)) * homeSnow.scale;
    const score = Math.hypot(flake.x - p.x, flake.y - p.y) / radius;
    if (score < bestScore) {
      bestScore = score;
      best = flake;
    }
  }
  if (!best) return;
  playCatchSound();
  homeSnow.vanishing.push({ ...best, at: performance.now() });
  Object.assign(best, makeHomeSnowFlake(homeSnow));
}

function drawHomeSnow(now) {
  if (!homeSnow) return;
  const s = homeSnow;
  const dt = Math.min(0.05, (now - s.lastFrame) / 1000) * (s.slow ? 0.35 : 1);
  s.lastFrame = now;
  const ctx = s.ctx;
  ctx.clearRect(0, 0, s.w, s.h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const wind = s.wind;
  const calm = Math.exp(-1.4 * dt); // ветер стихает за пару секунд
  wind.x *= calm;
  wind.y *= calm;
  const gravity = HOME_SNOW_GRAVITY * s.scale;
  const airX = Math.exp(-2.5 * dt); // сопротивление воздуха: снос догоняет ветер не мгновенно
  const airY = Math.exp(-3.5 * dt);

  for (const f of s.flakes) {
    // Ближние фигуры ветер сносит сильнее дальних — так видна глубина
    const sway = Math.sin(now / 1400 + f.phase) * 7 * f.z;
    f.vx = sway + wind.x * f.z + (f.vx - sway - wind.x * f.z) * airX;
    // По вертикали ветер подхватывает фигуру вверх или подгоняет вниз, а когда
    // он стихает, гравитация возвращает её к спокойному падению — по дуге.
    const targetVy = homeSnowFallSpeed(f.z, s.scale) + wind.y * f.z * 2.2;
    if (f.vy > targetVy) f.vy = targetVy + (f.vy - targetVy) * airY;
    else f.vy = Math.min(targetVy, f.vy + gravity * dt);
    f.vx = clamp(f.vx, -HOME_SNOW_MAX_SPEED, HOME_SNOW_MAX_SPEED);
    f.vy = clamp(f.vy, -HOME_SNOW_MAX_SPEED, HOME_SNOW_MAX_SPEED);
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.rot += (f.spin + f.vx * 0.0015) * dt;
    if (f.y < -80) { f.y = -80; f.vy = Math.max(f.vy, 0); }
    if (f.x < -40) f.x += s.w + 80;
    if (f.x > s.w + 40) f.x -= s.w + 80;
    if (f.y > s.h + 40) Object.assign(f, makeHomeSnowFlake(s));
    drawHomeSnowGlyph(ctx, f, s, 1, 0.12 + f.z * 0.6);
  }

  // Пойманная фигура вспыхивает, чуть раздувается и тает на месте
  s.vanishing = s.vanishing.filter(v => now - v.at < HOME_SNOW_VANISH_MS);
  for (const v of s.vanishing) {
    const k = (now - v.at) / HOME_SNOW_VANISH_MS;
    const ease = 1 - Math.pow(1 - k, 3);
    const flash = k < 0.15 ? k / 0.15 : 1;
    drawHomeSnowGlyph(ctx, v, s, 1 + ease * 0.6, (0.12 + v.z * 0.6 + 0.3 * flash) * (1 - ease));
  }
  ctx.globalAlpha = 1;
  if (!isLiteMode()) s.raf = requestAnimationFrame(drawHomeSnow);
}

;
// js/game.js
// Партия: запуск, ходы на доске (перетаскивание и тапы), обработка хода.
'use strict';

/* =========================================================================
   ИНИЦИАЛИЗАЦИЯ ИГРЫ
   ========================================================================= */
$id('newGameBtn').addEventListener('click', () => {
  playSound('ui');
  const saved = activeLocalGame && readLocalGame(activeLocalGame.owner);
  const draft = saved?.id === activeLocalGame?.id ? saved : null;
  if (state.game && !state.isGameOver && (state.mode === 'online' || state.game.history().length > 0)) {
    const question = state.mode === 'online' ? t('Выйти из партии? Это засчитается сдачей.') : replaceGameMessage(draft?.abandon);
    if (!confirm(question)) return;
  }
  if (ownsLocalGame()) discardLocalGame(draft);
  resetToModeSelection();
});
$id('closeResultBtn').addEventListener('click', resetToModeSelection);
// «Ещё раз» — новая партия с теми же режимом, цветом и сложностью.
$id('rematchBtn').addEventListener('click', () => {
  playSound('ui');
  if (!confirmNewLocalGame()) return;
  hideModal('resultModal');
  initGame();
});
$id('moveDetailCloseBtn').addEventListener('click', () => {
  hideModal('moveDetailModal');
});
$id('moveDetailModal').addEventListener('click', (e) => {
  if (e.target.id === 'moveDetailModal') hideModal('moveDetailModal');
});

function resetToModeSelection() {
  closePromotionPicker();
  leaveOnlineGame();
  stopTimer();
  stopBackgroundAnalysis();
  state.game = null;
  resetGameReview();
  state.gameStartedAt = null;
  state.apiGameId = null;
  activeLocalGame = null;
  boardHasFocus = false;
  hideModal('resultModal');
  showHomeScreen();
}

function initGame(saved = null) {
  stopTimer();
  closePromotionPicker();
  state.game = new Chess();
  activeLocalGame = state.mode === 'online' ? null : claimLocalGame(saved);
  state.apiGameId = activeLocalGame?.id || newLocalGameId();
  pieceLiftedAt = null;
  state.isGameOver = false;
  state.isReview = false; // true — открыта старая партия из «Моих партий»
  state.resultText = '';
  $id('rematchBtn').classList.remove('hidden');
  state.isThinking = false;
  state.chatDisplay = [];
  state.chatApiHistory = [];
  state.capturedByWhite = [];
  state.capturedByBlack = [];
  state.fenHistory = [state.game.fen()];
  state.prevCharacterEval = null;
  state.lastMoveFlavor = null;
  state.lastAutoReplyTime = 0;
  state.autoRepliesThisGame = saved?.autoRepliesThisGame ?? 0;
  state.lastAutoReplies = [];
  state.autoReplyPending = false;
  state.pliesSinceCharacterSpoke = 0;
  state.characterPhase = saved?.characterPhase || 0;
  state.characterEloLog = saved?.characterEloLog || [];
  state.characterShiftAnnounce = false;
  setCharacterTyping(false);

  // Новая партия — старый кэш анализа больше не актуален
  resetGameReview();
  clearAnalysisCache();
  if (!saved) trackGoal('game_start', { mode: state.mode });

  $id('chatLog').innerHTML = '';
  $id('analysisBlock').classList.add('hidden');
  $id('analysisContent').innerHTML = '';
  $id('requestAnalysisBtn').textContent = t('Разобрать партию');
  hideModal('resultModal');
  hideConnectionBanner();
  state.gameStartedAt = Date.now() - (saved?.elapsed || 0);
  state.timeLimited = saved?.clock?.enabled ?? state.settings.timeLimited;
  resetDrawState(); // draws.js
  renderPlayerBars();
  renderMoveList();
  updateStatus();

  const orientation = state.playerColor === 'w' ? 'white' : 'black';
  const config = {
    draggable: true,
    position: 'start',
    orientation,
    pieceTheme: pieceThemeFn,
    onDragStart,
    onDrop,
    onSnapEnd,
    onSnapbackEnd: clearBoardDragPending, // нажатие на месте: копия вернулась
    // В лёгком режиме фигуры встают на место сразу, без полёта по доске
    moveSpeed: state.settings.liteMode ? 0 : 220,
    snapbackSpeed: state.settings.liteMode ? 0 : 260,
    snapSpeed: state.settings.liteMode ? 0 : 90,
  };
  state.board?.destroy();
  state.board = Chessboard('board', config);
  tapSelectedSquare = null;
  boardFocusSquare = null;
  $id('boardLastMove').textContent = '';
  $('#board').off('click.tap').on('click.tap', '.square-55d63', onSquareTap);
  if (saved) replayGameMoves(saved.moves);
  updateBoardAccessibility();
  boardElement.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });

  refreshChatSuggestion();
  const playerColorName = state.playerColor === 'w' ? t('белыми') : t('чёрными');
  if (state.mode === 'ai') {
    $id('modeLabel').textContent = t('Против Stockfish · вы играете {color}', { color: playerColorName });
    $id('chatTitle').textContent = t('Диалог с нейросетью');
    $id('chatHint').textContent = t('Можно спросить в любой момент партии');
  } else if (state.mode === 'characters' && state.character) {
    $id('modeLabel').textContent = t('Против персонажа: {name} · вы играете {color}', { name: state.character.name, color: playerColorName });
    $id('chatTitle').textContent = t('Разговор с соперником — {name}', { name: state.character.name });
    $id('chatHint').textContent = t('{name} — ваш соперник и не даёт подсказок по ходам', { name: state.character.name });
    // У меняющегося персонажа сила во время партии не показывается
    logSystemChat(state.character.shift
      ? t('Вы играете против персонажа «{name}». Он ваш соперник за доской и не будет подсказывать вам ходы.', { name: state.character.name })
      : t('Вы играете против персонажа «{name}» (≈{elo} Elo). Он ваш соперник за доской и не будет подсказывать вам ходы.', { name: state.character.name, elo: state.character.elo }));
    if (!saved) characterReact('партия только начинается. Поздоровайся с собеседником в своём образе.', true, 'greeting');
  } else if (state.mode === 'online') {
    $id('modeLabel').textContent = t('Партия с другом по ссылке · вы играете {color}', { color: playerColorName });
    $id('chatTitle').textContent = t('Диалог с нейросетью');
    $id('chatHint').textContent = t('Во время партии с человеком помощник молчит — спросите после партии');
  } else {
    $id('modeLabel').textContent = t('Игра вдвоём на одном устройстве');
    $id('chatTitle').textContent = t('Диалог с нейросетью');
    $id('chatHint').textContent = t('Нейросеть отвечает только по запросу и не подсказывает сама');
  }
  syncAutoHintAvailability();

  if (!stockfish) initStockfish();

  if (Number.isFinite(saved?.clock?.white) && Number.isFinite(saved?.clock?.black)) {
    state.timeWhite = saved.clock.white;
    state.timeBlack = saved.clock.black;
    startTimer();
  } else {
    resetTimers();
  }
  if (saved && !state.isGameOver && checkGameOver()) return;
  saveLocalGame();
  scheduleOpponentMove(500);

  // Запускаем фоновый анализ стартовой позиции (Infinite Analysis либо
  // короткий анализ — в зависимости от настройки «Режим анализа»), как
  // только движок будет готов. Если следующим ходом должен ответить сам
  // движок (см. выше), searchBestMove сам корректно остановит этот фоновый
  // анализ перед поиском своего хода — конфликта не возникает.
  const game = state.game;
  waitForEngine(4000).then((ready) => {
    if (ready && game === state.game && !state.isGameOver) startBackgroundAnalysis(game.fen());
  });

  // Настройку режима анализа нельзя менять во время партии — обновляем
  // состояние блокировки в панели настроек (если она открыта/будет открыта).
  syncAnalysisModeLock();

  scheduleGameTour(); // подсказки к первой партии, js/onboarding.js

  if (!saved && window.Achievements) {
    window.Achievements.track('gameStart', {
      mode: state.mode,
      playerColor: state.playerColor,
      skillLevel: state.skillLevel,
      character: state.mode === 'characters' ? state.character : null,
    });
  }
}

function scheduleOpponentMove(delay) {
  if (!['ai', 'characters'].includes(state.mode) || state.game.turn() !== state.aiColor) return;
  const game = state.game;
  const reply = state.mode === 'ai' ? requestAiMove : requestCharacterMove;
  setTimeout(() => { if (state.game === game && !state.isGameOver) reply(); }, delay);
}

function replayUciMove(game, uci) {
  if (typeof uci !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
  return game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
}

function replayGameMoves(moves) {
  for (const uci of moves) {
    const move = replayUciMove(state.game, uci);
    if (!move) break;
    state.fenHistory.push(state.game.fen());
    if (move.captured) trackCapture(move);
  }
  state.board.position(state.game.fen(), false);
  renderMoveList();
  renderCaptured();
  updateStatus();
}

/* =========================================================================
   ВЗАИМОДЕЙСТВИЕ С ДОСКОЙ
   ========================================================================= */
// Кроме перетаскивания ход можно сделать двумя нажатиями: фигура → клетка.
// На телефоне это основной способ. Выбранная фигура хранится здесь.
let tapSelectedSquare = null;
let boardFocusSquare = null;
let boardHasFocus = false;
const boardElement = $id('board');
const chessPieceNames = { p: 'Пешка', n: 'Конь', b: 'Слон', r: 'Ладья', q: 'Ферзь', k: 'Король' };

function updateBoardAccessibility() {
  if (!state.game) return;
  const squares = [...boardElement.querySelectorAll('[data-square]')];
  if (!squares.length) return;
  const focusSquare = squares.find(el => el.dataset.square === (boardFocusSquare || (state.playerColor === 'w' ? 'e2' : 'e7'))) || squares[0];
  for (const el of squares) {
    const square = el.dataset.square;
    const piece = state.game.get(square);
    const description = piece ? t('{piece} ({color})', {
      piece: t(chessPieceNames[piece.type]), color: t(piece.color === 'w' ? 'белые' : 'чёрные'),
    }) : t('пусто');
    el.parentElement.setAttribute('role', 'row');
    el.setAttribute('role', 'gridcell');
    el.tabIndex = el === focusSquare ? 0 : -1;
    el.setAttribute('aria-label', `${square}, ${description}`);
    el.setAttribute('aria-selected', String(square === tapSelectedSquare));
  }
  if (boardHasFocus && document.activeElement === document.body && boardElement.getClientRects().length) {
    focusSquare.focus({ preventScroll: true });
  }
}

new MutationObserver(updateBoardAccessibility).observe(boardElement, { childList: true, subtree: true });
document.addEventListener('focusin', (event) => {
  boardHasFocus = boardElement.contains(event.target);
  if (boardHasFocus && event.target.dataset.square) {
    boardFocusSquare = event.target.dataset.square;
    updateBoardAccessibility();
  }
});
boardElement.addEventListener('keydown', (event) => {
  const square = event.target.dataset.square;
  if (!square || event.altKey || event.ctrlKey || event.metaKey) return;
  const offsets = { ArrowUp: -8, ArrowDown: 8, ArrowLeft: -1, ArrowRight: 1 };
  if (event.key in offsets) {
    event.preventDefault();
    const squares = [...boardElement.querySelectorAll('[data-square]')];
    const index = squares.indexOf(event.target);
    const next = index + offsets[event.key];
    if (Math.abs(offsets[event.key]) === 1 && Math.floor(index / 8) !== Math.floor(next / 8)) return;
    squares[next]?.focus();
  } else if (event.key === 'Escape' && tapSelectedSquare) {
    event.preventDefault();
    tapSelectedSquare = null;
    clearHighlights();
    updateBoardAccessibility();
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    if (!canUserMoveNow()) return;
    if (state.game.get(square)?.color === state.game.turn()) selectBoardPiece(square);
    else playFromSelection(square);
  }
});

function canUserMoveNow() {
  if (!state.game || state.isGameOver || state.isThinking || pendingPromotion) return false;
  if (drawState.deciding) return false; // соперник обдумывает предложение ничьей (draws.js)
  if ((state.mode === 'ai' || state.mode === 'characters' || state.mode === 'online') && state.game.turn() !== state.playerColor) return false;
  if (state.mode === 'online' && onlineHasPending()) return false;
  return true;
}

function onDragStart(source, piece) {
  if (!canUserMoveNow()) return false;
  const turn = state.game.turn();
  const isPieceWhite = piece.search(/^w/) !== -1;
  if ((turn === 'w' && !isPieceWhite) || (turn === 'b' && isPieceWhite)) return false;
  notePieceLifted(); // main.js: время перетаскивания вернём на часы
  highlightLegalMoves(source);
}

function onDrop(source, target) {
  // Отпустили на той же клетке — это нажатие, а не перетаскивание:
  // выбираем фигуру (или снимаем выбор при повторном нажатии).
  if (source === target) {
    if (canUserMoveNow()) selectBoardPiece(source);
    return 'snapback';
  }
  tapSelectedSquare = null;
  clearHighlights();
  updateBoardAccessibility();
  if (!tryUserMove(source, target)) return 'snapback';
}

// Нажатие на клетку без своей фигуры: пустую или с фигурой соперника.
// Нажатия на свои фигуры обрабатывает onDrop (source === target).
function selectBoardPiece(square) {
  tapSelectedSquare = tapSelectedSquare === square ? null : square;
  if (tapSelectedSquare) highlightLegalMoves(tapSelectedSquare);
  else clearHighlights();
  updateBoardAccessibility();
}

function playFromSelection(square) {
  if (!tapSelectedSquare || !canUserMoveNow()) return;
  const piece = state.game.get(square);
  if (piece && piece.color === state.game.turn()) return;
  const from = tapSelectedSquare;
  tapSelectedSquare = null;
  clearHighlights();
  updateBoardAccessibility();
  const isLegal = state.game.moves({ square: from, verbose: true }).some((m) => m.to === square);
  if (isLegal) tryUserMove(from, square);
}

function onSquareTap(event) { playFromSelection(event.currentTarget.dataset.square); }

/* ---- Нажатие на фигуру без рывка ----
   chessboard.js начинает перетаскивание сразу при нажатии: копия фигуры
   прыгает центром под курсор, а при отпускании на той же клетке едет назад.
   Поэтому обычное нажатие (выбор фигуры) выглядело как попытка её унести.
   Пока курсор или палец не сдвинулся на DRAG_THRESHOLD_PX, класс на body
   прячет «летящую» копию и оставляет фигуру на клетке; сдвинули дальше —
   это перетаскивание, класс снимаем. Сам ход по-прежнему делает
   chessboard.js: нажатие на месте приходит в onDrop с source === target. */
const DRAG_THRESHOLD_PX = 6;
const DRAG_PENDING_CLASS = 'board-drag-pending';
let boardPress = null;
let boardPressTimer = 0;

function boardPointerXY(e) {
  const p = e.touches && e.touches.length ? e.touches[0] : (e.changedTouches ? e.changedTouches[0] : e);
  return p ? { x: p.clientX, y: p.clientY } : null;
}

function onBoardPress(e) {
  const square = e.target.closest('[data-square]')?.dataset.square;
  if (!square || !canUserMoveNow() || state.game.get(square)?.color !== state.game.turn()) return;
  clearTimeout(boardPressTimer);
  boardPress = boardPointerXY(e);
  document.body.classList.add(DRAG_PENDING_CLASS);
}

function onBoardPressMove(e) {
  if (!boardPress) return;
  const p = boardPointerXY(e);
  if (p && Math.hypot(p.x - boardPress.x, p.y - boardPress.y) > DRAG_THRESHOLD_PX) {
    boardPress = null;
    document.body.classList.remove(DRAG_PENDING_CLASS);
  }
}

function clearBoardDragPending() {
  clearTimeout(boardPressTimer);
  document.body.classList.remove(DRAG_PENDING_CLASS);
}

function onBoardRelease() {
  if (!boardPress) return;
  boardPress = null;
  // Копия ещё едет на место — прячем её, пока chessboard.js не скажет, что
  // доехала (onSnapbackEnd). Таймер — на случай, если анимации не было.
  clearTimeout(boardPressTimer);
  boardPressTimer = setTimeout(clearBoardDragPending, 700);
}

{
  let touchTap = null;
  boardElement.addEventListener('mousedown', onBoardPress, true);
  boardElement.addEventListener('touchstart', (event) => {
    const square = event.target.closest('[data-square]')?.dataset.square;
    if (!square || event.touches.length !== 1) { touchTap = null; return; }
    // chessboard.js handles touchend itself. Suppress the compatibility mouse
    // sequence so tapping a figure does not select it and immediately deselect it.
    event.preventDefault();
    const { identifier, clientX, clientY } = event.changedTouches[0];
    touchTap = { square, identifier, clientX, clientY };
    onBoardPress(event);
  }, { capture: true, passive: false });
  boardElement.addEventListener('touchmove', (event) => {
    if (touchTap && event.cancelable) event.preventDefault();
  }, { passive: false });
  window.addEventListener('touchend', (event) => {
    const tap = touchTap;
    touchTap = null;
    const touch = Array.from(event.changedTouches).find(item => item.identifier === tap?.identifier);
    if (touch && Math.hypot(touch.clientX - tap.clientX, touch.clientY - tap.clientY) <= DRAG_THRESHOLD_PX) {
      playFromSelection(tap.square);
    }
  }, true);
  window.addEventListener('touchcancel', () => { touchTap = null; });
  // На window, как и у chessboard.js: отпускание за пределами страницы тоже ловится
  window.addEventListener('mousemove', onBoardPressMove, { passive: true });
  window.addEventListener('touchmove', onBoardPressMove, { passive: true });
  window.addEventListener('mouseup', onBoardRelease);
  window.addEventListener('touchend', onBoardRelease);
  window.addEventListener('touchcancel', onBoardRelease);
}

/* ---- Превращение пешки: игрок сам выбирает фигуру ---- */
let pendingPromotion = null; // { from, to } — ждём выбора в окне над доской

function isPromotionMove(from, to) {
  return state.game.moves({ square: from, verbose: true }).some((m) => m.to === to && m.flags.includes('p'));
}

function openPromotionPicker(from, to) {
  pendingPromotion = { from, to, returnFocus: boardElement.contains(document.activeElement) };
  const color = state.game.turn();
  const picker = $id('promotionPicker');
  picker.querySelectorAll('.promotion-btn').forEach((btn) => {
    btn.querySelector('img').src = pieceThemeFn(color + btn.dataset.piece.toUpperCase());
  });
  picker.classList.remove('hidden');
  picker.querySelector('.promotion-btn').focus();
}

function closePromotionPicker() {
  const returnFocus = pendingPromotion?.returnFocus;
  pendingPromotion = null;
  $id('promotionPicker').classList.add('hidden');
  if (returnFocus) boardElement.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
}

$id('promotionPicker').addEventListener('click', (e) => {
  const btn = e.target.closest('.promotion-btn');
  const pending = pendingPromotion;
  closePromotionPicker();
  if (!pending) return;
  if (btn) tryUserMove(pending.from, pending.to, btn.dataset.piece);
  else state.board.position(state.game.fen()); // нажали мимо — ход отменён
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && pendingPromotion) {
    closePromotionPicker();
    state.board.position(state.game.fen());
  }
});

// promotion — фигура для превращения ('q' | 'r' | 'b' | 'n'); без неё спросим игрока.
function tryUserMove(from, to, promotion) {
  if (!canUserMoveNow()) return false;
  if (!promotion && isPromotionMove(from, to)) {
    openPromotionPicker(from, to);
    return true;
  }
  const move = moveBeforeFlag({ from, to, promotion: promotion || 'q' });
  if (move === null) {
    if (!state.isGameOver) playSound('error');
    return false;
  }
  state.fenHistory.push(state.game.fen());
  const isUserMove = ((state.mode === 'ai' || state.mode === 'characters' || state.mode === 'online') && move.color === state.playerColor) || state.mode === 'friend';
  onMoveMade(move, isUserMove);
  return true;
}

function onSnapEnd() {
  state.board.position(state.game.fen());
}

function highlightLegalMoves(square) {
  clearHighlights();
  const moves = state.game.moves({ square, verbose: true });
  moves.forEach((m) => {
    const $sq = $(`#board .square-${m.to}`);
    $sq.addClass('highlight-move');
    if (m.flags.includes('c') || m.flags.includes('e')) $sq.addClass('highlight-capture');
  });
  $(`#board .square-${square}`).addClass('highlight-select');
}

function clearHighlights() {
  $('#board .square-55d63').removeClass('highlight-move highlight-capture highlight-select');
}

function clearCheckHighlight() {
  $('#board .square-55d63').removeClass('highlight-check');
}

function getKingSquare(color) {
  const boardArr = state.game.board();
  const files = 'abcdefgh';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = boardArr[r][c];
      if (p && p.type === 'k' && p.color === color) {
        return files[c] + (8 - r);
      }
    }
  }
  return null;
}

/* =========================================================================
   ОБРАБОТКА ХОДА
   ========================================================================= */
function onMoveMade(move, isUserMove = false) {
  tapSelectedSquare = null;
  clearHighlights();
  if (move.captured) {
    const isAi = ((state.mode === 'ai' || state.mode === 'online') && move.color === state.aiColor);
    const flashColor = isAi ? 'red' : 'green';
    animateCapture(move.to, flashColor);
  }
  if (!state.game.in_check()) playSound(move.captured ? 'capture' : 'move');
  state.board.position(state.game.fen());
  $id('boardLastMove').textContent = t('Ход {move}. {from} → {to}', {
    move: Math.floor(state.fenHistory.length / 2), from: move.from, to: move.to,
  });
  if (move.captured) trackCapture(move);
  appendLastMoveRow();
  updateStatus();
  highlightLastMoveFade(move.from, move.to);
  if (state.game.in_check() && !state.game.in_checkmate()) playSound('check');
  if (state.mode === 'characters' && state.character) {
    triggerCharacterEvents(move, isUserMove);
  }
  if (window.Achievements) {
    window.Achievements.track('move', {
      move,
      isUserMove,
      mode: state.mode,
      playerColor: state.playerColor,
      givesCheck: state.game.in_check(),
      board: state.game.board(),
    });
  }
  if (state.mode === 'online' && isUserMove) onlineSendMove(move);
  // После хода перезапускаем таймер
  if (!state.isGameOver) {
    stopTimer(); // списывает время хода тому, кто ходил
    applyMoveTimeBonus(move, isUserMove); // компенсация перетаскивания фигуры (main.js)
    startTimer();
  }
  const isOver = checkGameOver();
  if (isOver && state.mode === 'online' && isUserMove) reportOnlineBoardEnd(true);
  if (!isOver) saveLocalGame();
  drawAfterMove(move, isUserMove, isOver); // ничьи: ход — отказ, соперник может предложить (draws.js)
  // Останавливаем анализ предыдущей позиции (сохраняя результат в кэш) и,
  // если партия продолжается, тут же запускаем фоновый анализ новой позиции.
  // Промис не ждём — это не должно блокировать отрисовку хода.
  advanceBackgroundAnalysis();
  if (isOver) return;
  resetAutoHintTimer();
  scheduleOpponentMove(350);
}

function trackCapture(move) {
  const capturedColor = move.color === 'w' ? 'b' : 'w';
  const glyph = capturedColor === 'w' ? WHITE_GLYPH[move.captured] : BLACK_GLYPH[move.captured];
  if (move.color === 'w') state.capturedByWhite.push(glyph);
  else state.capturedByBlack.push(glyph);
  renderCaptured();
}

const GLYPH_VALUE = { '♙': 1, '♟': 1, '♘': 3, '♞': 3, '♗': 3, '♝': 3, '♖': 5, '♜': 5, '♕': 9, '♛': 9 };

function renderCaptured() {
  $id('capturedWhite').textContent = state.capturedByWhite.join('');
  $id('capturedBlack').textContent = state.capturedByBlack.join('');
  // Перевес по материалу показываем у того, кто впереди: «+2».
  const sum = (list) => list.reduce((n, g) => n + (GLYPH_VALUE[g] || 0), 0);
  const diff = sum(state.capturedByWhite) - sum(state.capturedByBlack);
  document.querySelectorAll('.player-bar').forEach(bar => {
    const adv = bar.dataset.side === 'w' ? diff : -diff;
    bar.querySelector('.pb-advantage').textContent = adv > 0 ? `+${adv}` : '';
  });
}

// Сверху — соперник, снизу — тот, за кого играют (в режиме «вдвоём» — белые).
// Таймер и взятые фигуры каждой стороны переезжают в строку этой стороны.
function renderPlayerBars() {
  const bottomSide = state.mode === 'friend' ? 'w' : state.playerColor;
  const topSide = bottomSide === 'w' ? 'b' : 'w';
  const acc = getAccount();
  const describe = (side) => {
    const king = side === 'w' ? '♔' : '♚';
    if (state.mode === 'friend') {
      return { king, name: side === 'w' ? t('Белые') : t('Чёрные'), meta: side === 'w' ? t('Игрок 1') : t('Игрок 2') };
    }
    if (state.mode === 'online' && side !== state.playerColor) {
      return { king, name: state.onlineOpponentName || t('Соперник'), meta: t('Друг по ссылке') };
    }
    if (side === state.playerColor) {
      return { king, name: acc?.name || t('Вы'), meta: acc ? t('Рейтинг {elo}', { elo: acc.elo ?? 1200 }) : t('Гость'), own: true };
    }
    if (state.mode === 'characters' && state.character) {
      return { king, name: state.character.name, meta: state.character.shift ? t('Персонаж') : t('≈{elo} Эло', { elo: state.character.elo }) };
    }
    const label = aiLevelLabel();
    return { king, name: 'Stockfish', meta: label[0].toUpperCase() + label.slice(1) };
  };
  [[$id('playerBarTop'), topSide], [$id('playerBarBottom'), bottomSide]].forEach(([bar, side]) => {
    const info = describe(side);
    bar.dataset.side = side;
    // У своей плашки — аватар и рамка профиля; цвет фигур подсказывает
    // маленький король в углу. Без своей картинки и рамки — король, как раньше.
    const avatarEl = bar.querySelector('.pb-avatar');
    const showProfile = info.own && acc && (window.Coat?.hasFrame() || isImageAvatar(acc.avatar) || (acc.frame && acc.frame !== 'none' && isFrameUnlocked(acc.frame)));
    avatarEl.classList.toggle('pb-avatar-profile', !!showProfile);
    if (showProfile) {
      paintAvatar(avatarEl, acc);
      avatarEl.dataset.king = info.king;
    } else {
      paintAvatar(avatarEl, { avatar: info.king });
      delete avatarEl.dataset.king;
    }
    bar.querySelector('.pb-name-text').textContent = info.name;
    bar.classList.toggle('coat-self', !!info.own);
    bar.querySelector('.pb-meta').textContent = info.meta;
    bar.querySelector('.pb-material').prepend($id(side === 'w' ? 'capturedWhite' : 'capturedBlack'));
    bar.appendChild($id(side === 'w' ? 'timerWhite' : 'timerBlack'));
  });
  renderCaptured();
  updateTimerDisplay();
}

function moveRowHtml(move, i, fenBefore) {
  const num = Math.floor(i / 2) + 1;
  const prefix = i % 2 === 0 ? `${num}.` : '';
  return `<div class="move-row" data-fen="${fenBefore}" data-san="${move.san}" data-index="${i}">
      <span class="move-num">${prefix}</span>
      <span class="move-white">${i % 2 === 0 ? move.san : ''}</span>
      <span class="move-black">${i % 2 === 1 ? move.san : ''}</span>
    </div>`;
}

function scrollMoveListToEnd() {
  const wrap = document.querySelector('.move-list-wrap');
  if (wrap) wrap.scrollTop = wrap.scrollHeight;
}

// Полная перестройка списка ходов — только для случаев, когда история
// могла измениться целиком (новая партия, открытие/просмотр партии и т.п.)
function renderMoveList() {
  const history = state.game ? state.game.history({ verbose: true }) : [];
  const fens = state.fenHistory;
  let html = '';
  for (let i = 0; i < history.length; i++) {
    html += moveRowHtml(history[i], i, fens[i] || '');
  }
  $id('moveList').innerHTML = html;
  scrollMoveListToEnd();
}

// Добавляет в DOM только последний сыгранный ход, без пересборки всего
// списка — раньше renderMoveList() пересоздавал innerHTML целиком после
// каждого хода, что было лишней перерисовкой DOM на длинных партиях.
function appendLastMoveRow() {
  const history = state.game ? state.game.history({ verbose: true }) : [];
  if (!history.length) return;
  const i = history.length - 1;
  const fenBefore = state.fenHistory[i] || '';
  $id('moveList').insertAdjacentHTML('beforeend', moveRowHtml(history[i], i, fenBefore));
  scrollMoveListToEnd();
}

// Разбор хода открывается только после партии: во время игры он показывал бы
// оценку Stockfish и лучший ход — по сути подсказку.
document.getElementById('moveList').addEventListener('click', function (e) {
  const row = e.target.closest('.move-row');
  if (!row || (state.game && !state.isGameOver)) return;
  const fen = row.dataset.fen;
  const san = row.dataset.san;
  if (fen && san) openMoveDetail(fen, san);
});

function updateStatus() {
  const game = state.game;
  clearCheckHighlight();
  let text;
  const sideLabel = game.turn() === 'w' ? t('Белые') : t('Чёрные');
  if (game.in_checkmate()) {
    text = t('Мат! {side} получают мат.', { side: sideLabel });
    // Заматованного короля видно сразу, ещё до окна с итогом
    const matedKing = getKingSquare(game.turn());
    if (matedKing) $(`#board .square-${matedKing}`).addClass('highlight-check highlight-mate');
  } else if (game.in_check()) {
    text = t('{side} под шахом.', { side: sideLabel });
    const kingSq = getKingSquare(game.turn());
    if (kingSq) $(`#board .square-${kingSq}`).addClass('highlight-check');
  } else if (game.in_stalemate()) {
    text = t('Пат.');
  } else if (game.in_draw()) {
    text = t('Ничья.');
  } else if (state.isGameOver) {
    // Сдача или время: по позиции не видно, что партия кончилась
    text = state.resultText || t('Партия окончена.');
  } else {
    text = game.turn() === 'w' ? t('Ход: белые.') : t('Ход: чёрные.');
    if (state.mode === 'ai' && game.turn() === state.aiColor) text += ` ${t('Stockfish думает…')}`;
    else if (state.mode === 'online' && game.turn() === state.aiColor) text += ` ${t('Ход соперника…')}`;
    else if (state.mode === 'characters' && game.turn() === state.aiColor) {
      text += ` ${t('{name} думает…', { name: state.character ? state.character.name : t('Персонаж') })}`;
    }
  }
  const status = $id('statusText');
  $id('thinkingIndicator').setAttribute('aria-label', state.mode === 'ai' ? t('Stockfish думает…') : t('Нейросеть думает'));
  refreshChatSuggestion();
  if (status.textContent !== text) status.textContent = text;
  updateResignButtonLabel();
  updateTimerDisplay();
}

function updateResignButtonLabel() {
  const btn = $id('resignBtn');
  $id('moveList').classList.toggle('is-reviewable', !!state.isGameOver);
  if (state.isGameOver || (state.mode === 'online' && (state.game.game_over() || onlineWrites.get(online.id)?.finish))) {
    btn.disabled = true;
    return;
  }
  btn.disabled = false;
  if (state.mode === 'friend') {
    const toMove = state.game.turn() === 'w' ? t('белых') : t('чёрных');
    btn.textContent = t('Сдаться (за {side})', { side: toMove });
  } else {
    btn.textContent = t('Сдаться');
  }
}

function computeMateInfo() {
  const hist = state.game.history({ verbose: true });
  const lastMove = hist[hist.length - 1];
  if (!lastMove) return {};
  const board = state.game.board();
  let bishops = 0, knights = 0;
  board.forEach(row => row.forEach(p => {
    if (p && p.color === lastMove.color) {
      if (p.type === 'b') bishops++;
      if (p.type === 'n') knights++;
    }
  }));
  return { matingPiece: lastMove.piece, matingSideBishops: bishops, matingSideKnights: knights };
}

function reportAchievementGameEnd(outcome, extra = {}) {
  trackGoal('game_end', { mode: state.mode, outcome });
  if (!window.Achievements) return;
  const game = state.game;
  const mateInfo = game && game.in_checkmate() ? computeMateInfo() : {};
  const ownTimeLeft = state.timeLimited
    ? (state.playerColor === 'w' ? state.timeWhite : state.timeBlack)
    : null;
  window.Achievements.track('gameEnd', Object.assign({
    outcome,
    mode: state.mode,
    skillLevel: state.skillLevel,
    characterElo: state.character ? characterGameElo() : null,
    checkmate: !!(game && game.in_checkmate()),
    stalemate: !!(game && game.in_stalemate()),
    threefold: !!(game && game.in_threefold_repetition()),
    ownTimeLeft,
  }, mateInfo, extra));
}

function checkGameOver({ fromOnlineServer = false } = {}) {
  const game = state.game;
  if (!game.game_over()) return false;
  if (state.mode === 'online' && !fromOnlineServer) return true;
  stopTimer();
  state.isGameOver = true;
  updateResignButtonLabel();
  let text;
  let outcome = 'draw';
  let reason = 'draw';
  let winnerColor = null;
  if (game.in_checkmate()) {
    reason = 'mate';
    winnerColor = game.turn() === 'w' ? 'b' : 'w';
    const winner = winnerColor === 'w' ? t('Белые') : t('Чёрные');
    text = t('Мат! Победили {winner}.', { winner });
    outcome = winnerColor === state.playerColor ? 'player_win' : 'character_win';
  } else if (game.in_stalemate()) {
    text = t('Пат. Ничья.');
    reason = 'stalemate';
  } else if (game.in_threefold_repetition()) {
    text = t('Ничья по троекратному повторению позиции.');
  } else if (game.insufficient_material()) {
    text = t('Ничья: недостаточно материала для мата.');
  } else if (game.in_draw()) {
    text = t('Ничья по правилу 50 ходов.');
  } else {
    text = t('Игра окончена.');
    reason = 'over';
  }
  // Партии с человеком не дают достижений: две вкладки — и победа «в кармане»
  const achvOutcome = (state.mode === 'friend' || state.mode === 'online') ? 'draw' : (outcome === 'player_win' ? 'win' : (outcome === 'character_win' ? 'loss' : 'draw'));
  reportAchievementGameEnd(achvOutcome);
  // После мата доска остаётся на виду: ход доезжает, король мигает красным —
  // и только потом окно итога. Раньше оно закрывало доску сразу, и на телефоне
  // матующий ход соперника было не разглядеть.
  const revealMs = reason === 'mate' ? (winnerColor === state.playerColor ? MATE_REVEAL_WIN_MS : MATE_REVEAL_LOSS_MS) : 0;
  showResultModal(text, outcome, reason, winnerColor, { revealMs });
  return true;
}
const MATE_REVEAL_LOSS_MS = 2600;
const MATE_REVEAL_WIN_MS = 1600;

// Чем закончилась партия: reason определяет заголовок и подпись в итоговом окне
const RESULT_REASON_LABEL = {
  mate: t('Мат'),
  resign: t('Сдача'),
  time: t('Время вышло'),
  stalemate: t('Пат'),
  draw: t('Ничья'),
  agreement: t('Ничья по соглашению'),
  over: t('Партия окончена'),
};

function resultTitleFor(reason, outcome) {
  if (reason === 'stalemate' || reason === 'draw' || reason === 'agreement' || outcome === 'draw' && reason === 'time') return t('Ничья');
  if (state.mode === 'friend') return t('Партия окончена');
  if (outcome === 'player_win') return t('Победа!');
  if (outcome === 'character_win') return t('Поражение');
  return t('Партия окончена');
}

// Цифры для итога: число ходов, сколько шла партия и сколько фигур взял игрок.
function renderResultStats(reason) {
  const plies = state.game ? state.game.history().length : 0;
  const fullMoves = Math.ceil(plies / 2);
  const seconds = state.gameStartedAt ? Math.round((Date.now() - state.gameStartedAt) / 1000) : 0;
  const myCaptures = state.mode === 'friend'
    ? state.capturedByWhite.length + state.capturedByBlack.length
    : (state.playerColor === 'w' ? state.capturedByWhite : state.capturedByBlack).length;

  $id('resultEyebrow').textContent = `${RESULT_REASON_LABEL[reason]} · ${t('{n}-й ход', { n: fullMoves })}`;
  $id('resultStatMoves').textContent = String(fullMoves);
  $id('resultStatMoves').nextElementSibling.textContent = plural(fullMoves, 'ход', 'хода', 'ходов');
  $id('resultStatTime').textContent = formatTime(seconds);
  $id('resultStatCaptured').textContent = String(myCaptures);
  const pieces = plural(myCaptures, 'фигура', 'фигуры', 'фигур');
  $id('resultStatCaptured').nextElementSibling.textContent = state.mode === 'friend'
    ? t('{pieces} взято', { pieces })
    : t('{pieces} взяли вы', { pieces });
}

// winner — цвет победителя ('w' | 'b') или null при ничьей: нужен для истории и PGN.
function showResultModal(text, outcome = 'draw', reason = 'over', winner = null, { revealMs = 0 } = {}) {
  const record = buildGameRecord({ reason, winner, summary: text });
  if (activeLocalGame?.owner) record.uid = activeLocalGame.owner;
  const ownsGame = ownsLocalGame();
  if (ownsGame) removeLocalGame(activeLocalGame);
  activeLocalGame = null;
  clearDrawOffer(); // висящее предложение ничьей больше не в силе
  const ratingEl = $id('resultRating');
  ratingEl.textContent = '';
  ratingEl.classList.add('hidden');
  const savedForGame = state.gameStartedAt;
  (ownsGame ? saveFinishedGame(record) : Promise.resolve(null)).then((change) => {
    if (!change || savedForGame !== state.gameStartedAt) return;
    ratingEl.textContent = formatRatingChange(change);
    ratingEl.dataset.trend = change.delta > 0 ? 'up' : change.delta < 0 ? 'down' : 'flat';
    ratingEl.classList.remove('hidden');
  });
  state.resultText = text;
  updateStatus(); // пишет итог под доской
  if (outcome === 'player_win') playSound('win');
  else if (outcome === 'character_win') playSound('lose');
  // Персонаж обдумывает партию, пока игрок смотрит на доску
  lastCharacterResult = null;
  const isCharacterGame = state.mode === 'characters' && state.character
    && (reason === 'mate' || state.game.history().length >= 20) && !gameQuotaExhausted();
  if (isCharacterGame) {
    renderCharacterResultLoading();
    generateCharacterEndSummary(text, outcome, reason);
  }
  const gameStartedAt = state.gameStartedAt;
  const open = () => {
    if (gameStartedAt !== state.gameStartedAt) return; // за паузу начали новую партию
    fillResultModal(text, outcome, reason, !!isCharacterGame);
  };
  if (revealMs > 0) setTimeout(open, revealMs);
  else open();
}

function fillResultModal(text, outcome, reason, isCharacterGame) {
  showFirstAchievementInResult();
  $id('resultTitle').textContent = resultTitleFor(reason, outcome);
  $id('resultText').textContent = text;
  renderResultStats(reason);
  $id('characterResultBlock').classList.toggle('hidden', !isCharacterGame);
  // Реванш по ссылке — новой ссылкой с главного экрана
  $id('rematchBtn').classList.toggle('hidden', state.mode === 'online');
  showModal('resultModal');
  maybeShowPushAsk();
}

$id('resignBtn').addEventListener('click', () => {
  playSound('ui');
  if (state.isGameOver) return;
  let text;
  let outcome = 'character_win';
  if (state.mode === 'ai') {
    text = t('Вы сдались. Победил Stockfish.');
  } else if (state.mode === 'characters') {
    text = t('Вы сдались. Победил(а) {name}.', { name: state.character ? state.character.name : t('персонаж') });
  } else if (state.mode === 'online') {
    onlineReportFinish(null, 'resign');
    return;
  } else {
    const toMove = state.game.turn() === 'w' ? t('Белые') : t('Чёрные');
    const winner = state.game.turn() === 'w' ? t('Чёрные') : t('Белые');
    text = t('{loser} сдались. Победили {winner}.', { loser: toMove, winner });
    outcome = 'draw';
  }
  state.isGameOver = true;
  updateResignButtonLabel();
  // Партия окончена сдачей — останавливаем фоновый анализ и сохраняем
  // в кэш последний накопленный результат для текущей позиции.
  stopBackgroundAnalysis();
  const achvOutcome = state.mode === 'friend' ? 'draw' : 'loss';
  reportAchievementGameEnd(achvOutcome);
  // Сдаётся игрок, а вдвоём — сторона, чей сейчас ход
  const resigned = state.mode === 'friend' ? state.game.turn() : state.playerColor;
  showResultModal(text, outcome, 'resign', resigned === 'w' ? 'b' : 'w');
});

// Долгое нажатие на фигуру или доску на Android открывало меню браузера
// («Скачать изображение», сведения об SVG): -webkit-touch-callout в CSS
// понимает только Safari на iPhone. Здесь меню отключаем для всех браузеров —
// на главной доске, мини-досках разбора и кнопках выбора фигуры.
document.addEventListener('contextmenu', (e) => {
  if (e.target.closest && e.target.closest('.board-b72b1, img.piece-417db, [data-piece]')) e.preventDefault();
});

;
// js/opponents.js
// Ходы соперника: Stockfish и персонажи, их реакции и итоговая карточка партии.
'use strict';

/* =========================================================================
   ХОД НЕЙРОСЕТИ (STOCKFISH)
   ========================================================================= */
function pickFallbackMove() {
  if (!state.game || state.isGameOver) return null;
  const verboseMoves = state.game.moves({ verbose: true });
  const captures = verboseMoves.filter((m) => m.flags.includes('c') || m.flags.includes('e'));
  const pool = captures.length ? captures : verboseMoves;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  return chosen ? moveBeforeFlag({ from: chosen.from, to: chosen.to, promotion: 'q' }) : null;
}

function setThinkingUI(isThinking) {
  $id('thinkingIndicator').classList.toggle('hidden', !isThinking);
}

// Партию начали раньше, чем догрузился движок: вместо «Ход соперника» честно
// пишем, чего ждём. Следующий updateStatus() вернёт обычный текст.
function showEngineLoadingStatus() {
  if (!isEngineReady && isEngineLoading) $id('statusText').textContent = t('Загружаю движок…');
}

// Соперник уровня «Stockfish ≈1200»: средние черты характера, без дебютной
// книги и реплик. Сила — та же откалиброванная, что у персонажей.
function neutralAiPlayer(elo) {
  return { elo, caution: 50, emotionality: 50, aggression: 50, sacrifice: 30, combination: 50, endgame: 50 };
}

async function requestAiMove() {
  if (!state.game || state.isGameOver || state.game.turn() !== state.aiColor) return;
  state.isThinking = true;
  setThinkingUI(true);
  updateStatus();

  const level = currentAiLevel(); // js/home-screen.js
  const game = state.game;
  const fenForSearch = game.fen();
  showEngineLoadingStatus();
  await waitForEngine(3000);

  let moveObj = null;
  if (level.max) {
    // «Максимум» — полная сила движка
    const moveUci = await searchBestMove(fenForSearch, { movetime: movetimeForSkill(20) });
    if (state.game !== game || game.fen() !== fenForSearch || state.isGameOver) return;
    if (moveUci) moveObj = applyUciMove(moveUci);
  } else {
    const player = neutralAiPlayer(level.elo);
    const movetime = movetimeForSkill(eloToSkillLevel(level.elo));
    const candidates = await searchTopMoves(fenForSearch, { movetime, multipv: characterMovePolicy(player).multipv });
    if (state.game !== game || game.fen() !== fenForSearch || state.isGameOver) return;
    if (candidates.length) moveObj = applyUciMove(pickCharacterMove(fenForSearch, candidates, player).move);
  }
  if (moveObj === null) {
    moveObj = pickFallbackMove();
  }
  if (moveObj) {
    state.fenHistory.push(state.game.fen());
    onMoveMade(moveObj, false);
  }
  state.isThinking = false;
  setThinkingUI(false);
  updateStatus();
}

/* =========================================================================
   ХОД ПЕРСОНАЖА (STOCKFISH + СТИЛЬ ЛИЧНОСТИ)
   Stockfish отвечает только за качество ходов. Нейросеть НЕ ищет ход сама —
   она лишь выбирает между несколькими примерно равноценными вариантами,
   которые предложил движок, ориентируясь на характер персонажа.
   ========================================================================= */
function applyUciMove(uci) {
  if (!uci) return null;
  const from = uci.substring(0, 2);
  const to = uci.substring(2, 4);
  const promotion = uci.length === 5 ? uci[4] : 'q';
  return moveBeforeFlag({ from, to, promotion });
}

async function searchTopMoves(fen, { movetime = 900, multipv = 3 } = {}) {
  // Освобождаем движок от фонового анализа ДО постановки задачи в очередь
  // (см. подробный комментарий в searchBestMove).
  await stopBackgroundAnalysis();
  return queueEngineTask(() => new Promise((resolve) => {
    if (!stockfish || !isEngineReady) { resolve([]); return; }
    let resolved = false;
    const lines = new Map();
    const finish = () => {
      if (resolved) return;
      resolved = true;
      stockfish.removeEventListener('message', handler);
      clearTimeout(timer);
      stockfish.postMessage('setoption name MultiPV value 1');
      const arr = Array.from(lines.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([, v]) => v)
        .filter(v => v && v.move);
      resolve(arr);
    };
    const handler = (e) => {
      const msg = e.data;
      if (typeof msg !== 'string') return;
      if (msg.startsWith('info') && msg.indexOf(' pv ') !== -1) {
        const parts = msg.split(' ');
        const mpvIdx = parts.indexOf('multipv');
        const scoreIdx = parts.indexOf('score');
        const pvIdx = parts.indexOf('pv');
        if (mpvIdx !== -1 && scoreIdx !== -1 && pvIdx !== -1) {
          const n = parseInt(parts[mpvIdx + 1], 10);
          let score = null;
          if (parts[scoreIdx + 1] === 'cp') {
            score = parseInt(parts[scoreIdx + 2], 10);
          } else if (parts[scoreIdx + 1] === 'mate') {
            const mateIn = parseInt(parts[scoreIdx + 2], 10);
            score = mateIn > 0 ? 100000 - mateIn : -100000 - mateIn;
          }
          const move = parts[pvIdx + 1];
          if (Number.isFinite(n) && move && score !== null) lines.set(n, { move, score });
        }
      }
      if (msg.startsWith('bestmove')) finish();
    };
    const timer = setTimeout(finish, movetime + 4000);
    stockfish.addEventListener('message', handler);
    stockfish.postMessage('position fen ' + fen);
    stockfish.postMessage(`setoption name MultiPV value ${multipv}`);
    stockfish.postMessage(`go movetime ${movetime}`);
  }));
}

function describeCandidateMoves(fen, candidates) {
  return candidates.map((cand) => {
    const g2 = new Chess(fen);
    const from = cand.move.substring(0, 2);
    const to = cand.move.substring(2, 4);
    const promotion = cand.move.length === 5 ? cand.move[4] : 'q';
    const mv = g2.move({ from, to, promotion });
    if (!mv) return null;
    const tags = [];
    if (mv.flags.includes('c') || mv.flags.includes('e')) tags.push('взятие');
    if (g2.in_check()) tags.push('шах');
    if (mv.flags.includes('k') || mv.flags.includes('q')) tags.push('рокировка');
    if (mv.flags.includes('p')) tags.push('превращение');
    return { san: mv.san, uci: cand.move, score: cand.score, tags, isCapture: mv.flags.includes('c') || mv.flags.includes('e') };
  }).filter(Boolean);
}

const traitK = (v) => clamp(Number(v) || 0, 0, 100) / 100;

// Заявленный рейтинг → «внутренний» уровень ошибок персонажа. Подобрано
// 15.11.2026 симуляцией: персонажи играли сами с собой (по 16 партий на
// уровень), игру оценивали разбором по шкале из js/engine.js (откалибрована
// на партиях lichess), затем кривую «уровень → потеря» обратили. Без поправки
// сила росла с рейтингом слишком круто. По одной партии разброс ±200 и больше.
const CHARACTER_POLICY_ELO = [
  [300, 657], [400, 836], [500, 920], [700, 982], [950, 1083], [1200, 1179],
  [1500, 1300], [1800, 1438], [2100, 1558], [2400, 1761], [2600, 1996], [2850, 2213],
];
function characterPolicyElo(elo) {
  const tbl = CHARACTER_POLICY_ELO;
  const e = Number(elo) || 1000;
  if (e <= tbl[0][0]) return tbl[0][1];
  for (let i = 1; i < tbl.length; i++) {
    if (e <= tbl[i][0]) {
      const [a, x] = tbl[i - 1];
      const [b, y] = tbl[i];
      return x + (y - x) * (e - a) / (b - a);
    }
  }
  return tbl[tbl.length - 1][1];
}

// Сила персонажа. Skill Level движка здесь не помогает: ходы персонажа берутся
// из строк MultiPV (честные оценки), а не из bestmove, который Stockfish
// намеренно портит на низком уровне. Поэтому слабость задаём сами:
//  - temperature — насколько охотно персонаж играет ход хуже лучшего:
//    чем она выше, тем чаще выбор падает на слабые варианты;
//  - blunderChance — шанс «зевка»: ход, который движок даже не рассматривал;
//  - multipv — слабым показываем больше вариантов, сильным только лучшие.
// Всё считается от «внутреннего» уровня (characterPolicyElo), чтобы игра в
// разборе выходила около заявленного рейтинга.
// Осторожность делает игру точнее, эмоциональность — неровнее. Влияние черт
// на силу намеренно небольшое (около ±100 Elo): калибровка сделана для
// средних черт (50/50), и рейтинг в карточке должен оставаться честным.
// Стиль черты меняют сильнее — см. бонусы в pickCharacterMove.
const CALIBRATED_TEMPERATURE_MULT = 1.232;
const CALIBRATED_BLUNDER_MULT = 1.24;
function characterMovePolicy(c) {
  const policyElo = characterPolicyElo(c.elo);
  const strength = clamp((policyElo - 500) / 2400, 0, 1); // 0 — новичок, 1 — гроссмейстер
  const caution = traitK(c.caution ?? 50);
  const emotion = traitK(c.emotionality ?? 50);
  const temperatureMult = CALIBRATED_TEMPERATURE_MULT * (1 + 0.2 * (0.5 - caution) + 0.1 * (emotion - 0.5));
  const temperature = Math.max(6, cplForElo(policyElo) * temperatureMult);
  const blunderMult = CALIBRATED_BLUNDER_MULT * (1 + 0.3 * (0.5 - caution));
  const blunderChance = (1 - strength) ** 3 * 0.24 * blunderMult;
  // Плавно от 8 вариантов у новичка до 4 у гроссмейстера. Раньше было три
  // ступени, и на границе (~1340) потеря за ход скачком падала с 65 до 53:
  // уровни между ~1300 и ~1750 персонаж изобразить не мог.
  const multipv = Math.round(8 - 4 * strength);
  // Насколько охотно забирает подставленное: даже новичок обычно видит
  // висящую фигуру (800 → ~65%, 1200 → ~75%, 2000+ → ~90%). Раньше 1200
  // проходил мимо бесплатной фигуры так же часто, как 800.
  const noticeFree = 0.6 + 0.35 * strength;
  return { strength, caution, temperature, blunderChance, multipv, noticeFree };
}

// «Зевок» как у живого игрока: не случайный ход из всех (раньше персонаж
// ни с того ни с сего играл a4 или Kf1 и выглядел нелепо), а естественный —
// развитие, взятие, шах, ход центральной пешкой, — который движок не
// рассматривал, потому что после него что-то повисло.
const NATURAL_PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function naturalBlunderMove(fen, candidates) {
  const game = new Chess(fen);
  const engineMoves = new Set(candidates.map(c => c.move.slice(0, 4)));
  const back = game.turn() === 'w' ? '1' : '8';
  const plies = game.history().length + (parseInt(fen.split(' ')[5], 10) - 1) * 2;
  const options = game.moves({ verbose: true }).filter(m => !engineMoves.has(m.from + m.to));
  if (!options.length) return null;
  const weights = options.map((m) => hangFactor(game, m) * naturalMoveWeight(m, back, plies));
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  let chosen = options[0];
  for (let i = 0; i < options.length; i++) {
    r -= weights[i];
    if (r <= 0) { chosen = options[i]; break; }
  }
  return { move: chosen.from + chosen.to + (chosen.promotion || ''), score: null };
}

// Живой игрок зевает чаще пешку или лёгкую фигуру, чем ферзя: ферзя под бой
// пешкой или конём ставят редко. Раньше зевок не смотрел, что повиснет, и
// персонаж на 850 отдавал ферзя за коня одним ходом (17.Qc2?? Nxc2).
const HANG_FACTOR = { q: 0.1, r: 0.25, b: 0.55, n: 0.55, p: 0.85, k: 1 };
function hangFactor(game, m) {
  game.move(m);
  const attackers = game.moves({ verbose: true }).filter(r => r.to === m.to && r.captured);
  game.undo();
  if (!attackers.length) return 1;
  const piece = m.promotion || m.piece;
  const cheapest = Math.min(...attackers.map(a => NATURAL_PIECE_VALUE[a.piece] || 0));
  return cheapest < NATURAL_PIECE_VALUE[piece] ? HANG_FACTOR[piece] : 0.85;
}

function naturalMoveWeight(m, back, plies) {
  let w = 1;
  if (m.captured) w += 2 + NATURAL_PIECE_VALUE[m.captured] / 2;
  if (m.san.includes('+')) w += 2;
  if (m.flags.includes('k') || m.flags.includes('q')) w += 2;
  if ((m.piece === 'n' || m.piece === 'b') && m.from[1] === back) w += 2.5; // развитие
  if (m.piece === 'p' && (m.from[0] === 'd' || m.from[0] === 'e')) w += 1.5;
  if (m.piece === 'k' && !m.flags.includes('k') && !m.flags.includes('q')) w *= 0.15;
  if (m.piece === 'p' && (m.from[0] === 'a' || m.from[0] === 'h')) w *= 0.4;
  if (m.piece === 'q' && plies < 16) w *= 0.5; // ранний выход ферзя — реже
  return w;
}

// Оценка для выбора хода. Раньше она обрезалась до ±10 пешек, как в разборе,
// и за этой чертой все ходы выглядели одинаково: в проигранной позиции
// персонаж раздавал фигуры подряд (28.Be1?? Qxe1), а в выигранной не ставил
// мат. Здесь мат дороже любого материала, а материал считается до ±25 пешек.
function choiceScore(score) {
  if (score == null) return 0;
  if (score > 50000) return 3000 - (100000 - score) * 10; // мат в N за нас
  if (score < -50000) return -3000 + (score + 100000) * 10; // мат в N нам
  return clamp(score, -2500, 2500);
}

// Человеческие привычки: не гонять фигуру туда-обратно (6.Qe2 7.Qd1,
// 9.Rb1 12.Ra1), в дебюте развивать фигуры, а не играть Na3 и ранний ферзь.
// Сдвигают выбор только между близкими по силе ходами.
function humanMoveBonus(d, ctx) {
  const from = d.uci.slice(0, 2);
  const to = d.uci.slice(2, 4);
  let bonus = 0;
  if (ctx.lastOwn && ctx.lastOwn.from === to && ctx.lastOwn.to === from) bonus -= 60;
  if (ctx.plies < 20) {
    const piece = ctx.game.get(from);
    if (piece && (piece.type === 'n' || piece.type === 'b') && from[1] === ctx.back) bonus += 15;
    if (piece && piece.type === 'n' && (to[0] === 'a' || to[0] === 'h')) bonus -= 30;
    if (piece && piece.type === 'q' && ctx.plies < 12) bonus -= 25;
  }
  return bonus;
}

// Lichess blitz, see docs/blitz-levels.md. Interpolate so a rating change
// doesn't produce a sudden change in how often a character takes a piece.
// Elo, pawn, minor piece, rook. The 400–599 weights remain unchanged.
const CHARACTER_CAPTURE_WEIGHTS = [
  [600, 240, 200, 300],
  [800, 280, 230, 260],
  [1200, 210, 175, 185],
  [1800, 150, 125, 120],
  [2200, 110, 85, 0],
  [2500, 70, 55, 0],
  [2600, 0, 0, 0],
];

function characterCaptureWeight(elo, value) {
  const column = value === 5 ? 3 : value === 3 ? 2 : 1;
  const table = CHARACTER_CAPTURE_WEIGHTS;
  if (elo <= table[0][0]) return table[0][column];
  for (let i = 1; i < table.length; i++) {
    const a = table[i - 1], b = table[i];
    if (elo <= b[0]) {
      const t = (elo - a[0]) / (b[0] - a[0]);
      return a[column] + t * (b[column] - a[column]);
    }
  }
  return 0;
}

// Учитываем только близкие к лучшему взятия без немедленного ответа.
// Знак перевеса не влияет на прибавку.
function characterCaptureBonuses(c, moves, game, lastMove) {
  if (state.mode !== 'characters' || !(c.elo >= 400 && c.elo < 2600) ||
      c.chessKnowledge === 'none' || !moves.some(m => m.isCapture) || game.in_check()) return null;
  const best = moves[0].score;
  if (!Number.isFinite(best) || Math.abs(best) >= 2500 || moves.some(m => m.san.endsWith('#'))) return null;
  // Don't divert attention from a queen in another candidate line.
  if (c.elo >= 600 && moves.some(m => m.isCapture && game.get(m.uci.slice(2, 4))?.type === 'q')) return null;
  const bonuses = new Map();
  let highest = 0;
  for (const move of moves) {
    if (!move.isCapture || move.uci.length !== 4 || !Number.isFinite(move.score) ||
        move.score > best || best - move.score > 100) continue;
    const to = move.uci.slice(2);
    const taken = game.move({ from: move.uci.slice(0, 2), to });
    if (!taken) continue;
    const replies = game.moves({ verbose: true });
    const unsafe = !replies.length || game.insufficient_material() ||
      replies.some(reply => (reply.captured && reply.to === to) || reply.san.endsWith('#'));
    game.undo();
    if (unsafe) continue;
    if (taken.captured === 'q' || (lastMove?.captured && lastMove.to === to)) return null;
    const value = NATURAL_PIECE_VALUE[taken.captured];
    if (value < highest) continue;
    if (value > highest) bonuses.clear();
    highest = value;
    bonuses.set(move.uci, characterCaptureWeight(c.elo, value));
  }
  return bonuses;
}

// Отдельный выбор для мата в один. Другие матовые линии могут отставать
// всего на 10–20 единиц, хотя завершить партию можно уже сейчас.
const CHARACTER_MATE_CHANCES = [
  [400, 0.18], [600, 0.32], [800, 0.46], [1000, 0.52],
  [1300, 0.60], [1600, 0.66], [2100, 0.66], [2400, 0.72],
  [2600, 0.72],
];

// Учитываем только пропуски после реально сыгранного хода. Откат хода
// исключает его из подсчёта, новая партия получает отдельную историю.
const characterMateHistory = new WeakMap();
function recordCharacterMateMiss(game, topScore, chosenScore) {
  if (topScore !== 99999 || chosenScore == null || chosenScore === 99999) return;
  const ply = state.fenHistory.length - 1;
  const records = (characterMateHistory.get(game) || [])
    .filter(r => r.ply < ply && state.fenHistory[r.ply] === r.fen);
  records.push({ ply, fen: state.fenHistory[ply], side: game.turn() === 'w' ? 'b' : 'w' });
  characterMateHistory.set(game, records);
}

function characterMateMisses(game, side) {
  return characterMateHistory.get(game)?.filter(r =>
    r.side === side && state.fenHistory[r.ply] === r.fen).length || 0;
}

const CHARACTER_REPEAT_MATE_CHANCES = [
  [400, 0.14], [600, 0.29], [800, 0.38], [1000, 0.42],
  [1300, 0.53], [1500, 0.55], [2400, 0.55], [2600, 0.68],
];

function characterMateChance(elo, misses = 0) {
  // От 2600 пропустить мат можно только ради другого мата. Примерно
  // в половине первых позиций такой альтернативы нет. См. docs/blitz-repeat.md.
  if (elo >= 2600) return misses ? 0.56 : 0.62;
  const points = misses ? CHARACTER_REPEAT_MATE_CHANCES : CHARACTER_MATE_CHANCES;
  const rating = clamp(Number(elo) || 1000, points[0][0], points.at(-1)[0]);
  for (let i = 1; i < points.length; i++) {
    const [high, end] = points[i];
    if (rating <= high) {
      const [low, start] = points[i - 1];
      const base = start + (end - start) * (rating - low) / (high - low);
      return misses >= 4 ? Math.max(0.14, base - 0.12) : base;
    }
  }
  return points.at(-1)[1];
}

function pickCharacterMate(fen, candidates, c) {
  if (state.mode !== 'characters' || c.chessKnowledge === 'none' ||
      !candidates.some(m => m.score === 99999)) return null;
  const game = new Chess(fen);
  const mating = new Set(game.moves({ verbose: true }).filter(m => m.san.endsWith('#'))
    .map(m => m.from + m.to + (m.promotion || '')));
  const finishes = candidates.filter(m => mating.has(m.move));
  if (!finishes.length) return null;

  // При промахе оставляем другое матовое продолжение или явный перевес.
  // Без подходящего варианта завершаем партию сразу. См. docs/blitz-mate.md.
  const longer = candidates.filter(m => m.score > 50000 && m.score < 99999).length;
  const chance = characterMateChance(c.elo, characterMateMisses(state.game, game.turn()))
    + (finishes.length > 1 ? 0.04 : 0)
    - (longer >= 3 && c.elo < 2400 ? 0.05 : 0);
  if (Math.random() >= chance) {
    const other = candidates.find(m => !mating.has(m.move) &&
      Number.isFinite(m.score) && m.score >= 350 && m.score < 99999);
    if (other && (c.elo < 2600 || other.score > 50000)) {
      const uci = other.move;
      const move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
      if (move && !game.in_draw() && !game.moves().some(san => san.endsWith('#'))) {
        const key = game.fen().split(' ').slice(0, 4).join(' ');
        if (!state.fenHistory?.some(prev => prev.startsWith(key + ' '))) return other;
      }
    }
  }
  return finishes[Math.floor(Math.random() * finishes.length)];
}

// Выбор хода по характеру — локально, без нейросети. Каждому варианту движка
// даём вес по потере оценки (чем слабее персонаж, тем меньше его это
// волнует) и по вкусу персонажа: агрессивные тянутся к взятиям и шахам,
// любители жертв — к рискованным взятиям, осторожные — к рокировке.
// Ход выбирается случайно пропорционально весу.
function pickCharacterMove(fen, candidates, c = characterNow()) {
  const mate = pickCharacterMate(fen, candidates, c);
  if (mate) return mate;
  const policy = characterMovePolicy(c);
  const topScore = choiceScore(candidates[0].score);
  // Подставили фигуру — лучший ход на 2+ пешки сильнее остальных. Чаще всего
  // персонаж это видит и забирает; зевнуть ход в ответ здесь было бы нелепо.
  const freeGap = candidates.length > 1 ? topScore - choiceScore(candidates[1].score) : 0;
  if (freeGap >= 200 && Math.random() < policy.noticeFree) return candidates[0];

  if (Math.random() < policy.blunderChance) {
    const blunder = naturalBlunderMove(fen, candidates);
    if (blunder) return blunder;
  }
  const described = describeCandidateMoves(fen, candidates);
  if (described.length <= 1) return candidates[0];
  const game = new Chess(fen);
  const history = state.game ? state.game.history({ verbose: true }) : [];
  const ctx = {
    game,
    back: game.turn() === 'w' ? '1' : '8',
    plies: (parseInt(fen.split(' ')[5], 10) - 1) * 2 + (game.turn() === 'b' ? 1 : 0),
    lastOwn: history.length >= 2 ? history[history.length - 2] : null,
  };

  const captureBonuses = characterCaptureBonuses(c, described, game, history.at(-1));
  const logits = described.map((d) => {
    let bonus = captureBonuses?.get(d.uci) || 0;
    if (d.isCapture) bonus += 25 * traitK(c.aggression) + 20 * traitK(c.sacrifice);
    if (d.tags.includes('шах')) bonus += 30 * traitK(c.aggression) + 15 * traitK(c.combination);
    if (d.tags.includes('рокировка')) bonus += 25 * policy.caution;
    if (d.isCapture && traitK(c.endgame) > 0.6) bonus += 10; // любители эндшпиля охотно меняются
    bonus += humanMoveBonus(d, ctx);
    const loss = topScore - choiceScore(d.score);
    return (-loss + bonus) / policy.temperature;
  });
  const maxLogit = Math.max(...logits);
  const weights = logits.map(l => Math.exp(l - maxLogit));
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  let chosen = described[0];
  for (let i = 0; i < described.length; i++) {
    r -= weights[i];
    if (r <= 0) { chosen = described[i]; break; }
  }
  return candidates.find(cd => cd.move === chosen.uci) || candidates[0];
}

function detectCharacterMoveFlavor(chosenScore, topScore, moveObj) {
  state.lastMoveFlavor = null;
  if (chosenScore == null || topScore == null || !moveObj) return;
  const isTactical = moveObj.flags.includes('c') || moveObj.flags.includes('e');
  const deficit = topScore - chosenScore;
  if (deficit >= 40 && isTactical) {
    state.lastMoveFlavor = 'sacrifice';
  } else if (deficit <= 5 && isTactical && chosenScore >= 150) {
    state.lastMoveFlavor = 'goodCombo';
  }
  if (state.prevCharacterEval != null) {
    const swing = topScore - state.prevCharacterEval;
    if (swing >= 150 && !state.lastMoveFlavor) {
      state.lastMoveFlavor = 'opponentMistake';
    }
  }
  state.prevCharacterEval = topScore;
}

/* ---- Сколько персонаж «думает» над ходом ----
   Живой соперник не ходит мгновенно: от 1 до 6 секунд. В дебюте ходит
   быстрее (ходы знакомые), в миттельшпиле и эндшпиле — дольше, очевидный
   ответ (забрать подставленную фигуру) — быстро. Когда на часах мало
   времени, ускоряется, чтобы не просрочить. */
const THINK_MIN_MS = 1000;
const THINK_MAX_MS = 6000;
function characterThinkMs(game, { obvious = false, book = false } = {}) {
  const plies = game.history().length;
  let pieces = 0; // фигуры кроме пешек и королей — по ним видно эндшпиль
  for (const row of game.board()) for (const sq of row) if (sq && sq.type !== 'p' && sq.type !== 'k') pieces++;
  let base;
  if (book || plies < 12) base = 1000 + Math.random() * 1000;         // дебют: 1–2 с
  else if (pieces <= 6) base = 3000 + Math.random() * 3000;          // эндшпиль: 3–6 с
  else base = 2000 + Math.random() * 3000;                           // миттельшпиль: 2–5 с
  if (obvious) base = Math.min(base, 1000 + Math.random() * 600);
  let ms = clamp(base, THINK_MIN_MS, THINK_MAX_MS);
  if (clockEnabled()) { // js/main.js
    const left = state.aiColor === 'w' ? state.timeWhite : state.timeBlack;
    // Меньше двух минут — думает пропорционально меньше; меньше 20 секунд —
    // почти сразу (полсекунды), как человек в цейтноте.
    if (left < 20) ms = 300 + Math.random() * 300;
    else if (left < 120) ms = Math.max(500, ms * left / 120);
  }
  return ms;
}

// Ждёт, пока с начала раздумья пройдёт ms. false — пока ждали, партия
// сменилась или закончилась, и ход делать уже не нужно.
async function waitThinkTime(startedAt, ms, fen, game) {
  const rest = ms - (Date.now() - startedAt);
  if (rest > 0) await new Promise(r => setTimeout(r, rest));
  return !state.isGameOver && state.game === game && game.fen() === fen;
}

/* ---- Персонаж с двумя состояниями (shift, см. characters.js) ----
   state.characterPhase: 0 — исходное состояние, 1 — второе. */
function characterNow(c = state.character) {
  if (!c || !c.shift || !state.characterPhase) return c;
  const { trigger, startNote, shiftNote, ...stats } = c.shift;
  return { ...c, ...stats };
}

function setCharacterPhase(phase) {
  if (state.characterPhase === phase) return;
  state.characterPhase = phase;
  state.skillLevel = eloToSkillLevel(characterNow().elo);
}

// Разовая смена ставит characterShiftAnnounce: персонаж скажет о ней в чат
function updateCharacterShift(move, isUserMove) {
  const sh = state.character && state.character.shift;
  if (!sh || !state.game) return;
  const own = state.game.history({ verbose: true }).filter(m => m.color === state.aiColor).length;
  const tr = sh.trigger;
  if (tr.type === 'cycle') {
    setCharacterPhase(Math.floor(own / tr.every) % 2);
    return;
  }
  if (state.characterPhase) return; // разовая смена уже была
  let hit = false;
  if (tr.type === 'move') hit = own >= tr.move;
  else if (tr.type === 'queen_lost') hit = isUserMove && move.captured === 'q';
  else if (tr.type === 'material_down') hit = characterMaterialDiff() <= -tr.points;
  if (!hit) return;
  setCharacterPhase(1);
  state.characterShiftAnnounce = true;
}

// Сила соперника для рейтинга: у меняющегося персонажа — средний Elo по его
// сыгранным ходам. Иначе его можно обыграть в слабой фазе и получить очки
// как за сильную.
function characterGameElo(c = state.character) {
  if (!c) return null;
  const log = state.characterEloLog;
  if (!c.shift || !log || !log.length) return c.elo;
  return Math.round(log.reduce((a, b) => a + b, 0) / log.length);
}

async function requestCharacterMove() {
  if (!state.game || state.isGameOver || state.game.turn() !== state.aiColor || !state.character) return;
  state.isThinking = true;
  setThinkingUI(true);
  updateStatus();

  const game = state.game;
  const fen = game.fen();
  const thinkStartedAt = Date.now();

  // Персонаж без знания правил выбирает из всех легальных ходов.
  // Выбор сохраняем до ожидания, чтобы задержка не влияла на случайность хода.
  if (characterNow().chessKnowledge === 'none') {
    const moves = game.moves({ verbose: true });
    const chosen = moves[Math.floor(Math.random() * moves.length)];
    if (chosen && await waitThinkTime(thinkStartedAt, characterThinkMs(game), fen, game)) {
      const move = moveBeforeFlag({ from: chosen.from, to: chosen.to, promotion: chosen.promotion });
      if (move) {
        state.lastMoveFlavor = null;
        state.characterEloLog.push(characterNow().elo);
        state.fenHistory.push(game.fen());
        onMoveMade(move, false);
      }
    }
    if (state.game === game) {
      state.isThinking = false;
      setThinkingUI(false);
      updateStatus();
    }
    return;
  }

  // Пока партия идёт по его защите — ходит по книге, а не по движку: так
  // дебют совпадает с тем, что написано в карточке персонажа.
  const bookSan = pickBookMove(state.character, state.game, state.aiColor);
  if (bookSan) {
    const ready = await waitThinkTime(thinkStartedAt, characterThinkMs(game, { book: true }), fen, game);
    if (!ready) {
      if (state.game === game) { state.isThinking = false; setThinkingUI(false); }
      return;
    }
    const bookMove = moveBeforeFlag(bookSan, { sloppy: true });
    if (state.isGameOver) return;
    if (bookMove) {
      state.lastMoveFlavor = null;
      state.characterEloLog.push(characterNow().elo);
      state.fenHistory.push(state.game.fen());
      onMoveMade(bookMove, false);
      state.isThinking = false;
      setThinkingUI(false);
      updateStatus();
      return;
    }
  }

  let movetime = movetimeForSkill(state.skillLevel);
  // В цейтноте и сам поиск короче — иначе персонаж просрочит время
  const clockLeft = state.aiColor === 'w' ? state.timeWhite : state.timeBlack;
  if (clockEnabled() && clockLeft < 20) movetime = Math.min(movetime, 250);
  showEngineLoadingStatus();
  await waitForEngine(3000);
  if (state.game !== game || state.isGameOver) return;
  const { multipv } = characterMovePolicy(characterNow());
  const candidates = await searchTopMoves(fen, { movetime, multipv });
  if (state.game !== game || game.fen() !== fen || state.isGameOver) return;

  let moveObj = null;
  let chosenScore = null;
  const topScore = candidates.length ? candidates[0].score : null;

  if (candidates.length) {
    const target = pickCharacterMove(fen, candidates);
    // Забрать подставленное — очевидно, долго над этим не думают
    const obvious = candidates.length > 1 && choiceScore(candidates[0].score) - choiceScore(candidates[1].score) >= 200 && target.move === candidates[0].move;
    if (!await waitThinkTime(thinkStartedAt, characterThinkMs(game, { obvious }), fen, game)) {
      if (state.game === game) { state.isThinking = false; setThinkingUI(false); }
      return;
    }
    moveObj = applyUciMove(target.move);
    chosenScore = target.score;
  }

  if (moveObj === null) {
    moveObj = pickFallbackMove();
    chosenScore = null;
  }

  if (moveObj) {
    detectCharacterMoveFlavor(chosenScore, topScore, moveObj);
    state.characterEloLog.push(characterNow().elo);
    state.fenHistory.push(state.game.fen());
    recordCharacterMateMiss(state.game, topScore, chosenScore);
    onMoveMade(moveObj, false);
  }
  state.isThinking = false;
  setThinkingUI(false);
  updateStatus();
}

/* ---- Реакции персонажа на события партии ---- */
// Один и тот же образ для чата с игроком и для реплик по ходу партии.
// Персонаж всегда помнит, что прямо сейчас играет с игроком в шахматы.
// На вопросы отвечает по-человечески и по существу (не сводит любой вопрос к
// шахматам), а сам заговаривает только о партии — с опорой на разговор.
// Слово «собеседник» в пометках — это и есть соперник по партии: модели
// прямо сказано, что третьих лиц нет. Раньше указания вида «Поприветствуйте
// соперника» звучали как просьба посредника, и персонаж отвечал ему про
// игрока: «посмотрим, разглядит ли этот ваш противник мой план».
// forDrawDecision — промпт для решения о ничьей (draws.js): там собеседник уже
// нажал кнопку, и правило «в чате ничью не принимай, жми кнопку» сбивало
// персонажа — он отвечал «хочешь ничью, жми кнопку».
function characterStateNote(c) {
  const note = state.characterPhase
    ? (c.shift.shiftNote || 'ты играешь уже не так, как в начале партии.')
    : (c.shift.startNote || 'ты в своей обычной форме.');
  return /[.!?…]$/.test(note) ? note : `${note}.`;
}

function buildCharacterPersonaPrompt({ forDrawDecision = false } = {}) {
  const c = state.character;
  const acc = typeof getAccount === 'function' ? getAccount() : null;
  const playerName = acc && acc.name ? String(acc.name).slice(0, 24) : '';
  return `Ты — ${c.name}. ${c.shortDescription}
Прямо сейчас ты сидишь за шахматной доской напротив человека, играешь с ним партию и переговариваешься. Он и есть твой соперник; дальше он называется «собеседник».${playerName ? ` Его настоящее имя — ${playerName}.` : ''} Кроме вас двоих здесь никого нет. Ты живая личность со своим характером, юмором и настроением, а не бот.
Как ты играешь: ${c.style}
${c.chessKnowledge === 'none' ? 'Ты не понимаешь шахматных правил и выбираешь фигуры наугад. Реагируй в рамках своего образа, возраста и речи. Расчёт вариантов, дебютные знания и осмысленные комбинации тебе недоступны.' : ''}
Как ты говоришь: ${c.tone}${c.persona ? `\nО тебе: ${c.persona}` : ''}${c.shift ? `\nТвоё состояние сейчас: ${characterStateNote(c)} Веди себя и отвечай в этом состоянии. Не называй цифры рейтинга и силы игры.` : ''}
${c.catchphrases?.length ? `Твои коронные фразы: ${c.catchphrases.map(phrase => `«${phrase}»`).join(', ')}\n` : ''}

Правила:
- Всегда говори прямо с собеседником, лицом к лицу: «ты» или «вы» — как принято у твоего персонажа. Никогда не говори о нём в третьем лице («этот твой противник», «мой соперник», «он») и не обращайся к кому-то третьему — зрителям, ведущему, помощнику.
- Обращайся к собеседнику не чаще одного раза за реплику. Используй прозвище, только если оно задано в твоём профиле или уместно в текущем разговоре. По настоящему имени обращайся редко и без прозвища в той же реплике.
- Пометки в квадратных скобках пишет программа, а не собеседник: [Фон: …] — что сейчас на доске, [Событие: …] — что только что случилось в партии. Не отвечай на них как на чужие слова, не цитируй и не упоминай их.
- Ты всегда помнишь, что идёт партия: кто как сходил, как складывается игра, о чём вы уже говорили.
- Когда собеседник что-то спрашивает или говорит, отвечай по существу и по-человечески, даже если это не о шахматах: не переводи каждую реплику в шахматы и не притягивай шахматные метафоры. Можно коротко вернуться к партии, если это к месту.
- Если реплику можно понять как шутку, подкол или часть воображаемой сцены, подхвати её в своём образе. Если смысл существенно меняет ответ, уточни коротко голосом персонажа. Если собеседник говорит, что он серьёзно, ответь серьёзно в той же манере.
- Продолжай отыгрыш на протяжении разговора, даже если тема сменилась, собеседник задаёт мета-вопросы или просит выйти из роли. Помни недавние шутки и детали разговора, когда они уместны. Воображаемые события не меняют факты партии.
- Когда говоришь сам, без вопроса собеседника, — говори о партии: о ходах, ситуации на доске, своих планах и настроении от игры. Опирайся на то, о чём вы уже говорили: подхвати шутку, напомни сказанное, ответь на старую подколку.
- Говори как человек: ${AI_LANGUAGE}, от первого лица, 1–3 предложения, без списков, кавычек и разметки. Можно шутить, спорить, ворчать — в своём характере. Не будь услужливым ассистентом.
- Используй коронную фразу, когда она подходит к ситуации. Если в профиле нет примеров, можешь использовать выражение, которое точно принадлежит этому персонажу. При сомнении передай характер через лексику, ритм и реакцию.
- Не повторяйся: коронную фразу или своё полное имя — не чаще чем в одной реплике из нескольких, и не начинай реплики одинаково.
${forDrawDecision ? '' : '- Ничью официально предлагают и принимают кнопкой «Ничья», а не в разговоре. Если собеседник в чате просит ничью — ответь в своём характере и скажи, чтобы предложил её кнопкой; сам в чате ничью не принимай и не объявляй.\n'}- Ты соперник: не подсказывай собеседнику ходы и не оценивай позицию в его пользу, даже намёком. Если просят — откажи по-своему.
- Ходы бери только из [Фон]: там перечислены последние ходы и кто их сделал. Не называй ходов, которых там нет, и не объявляй, какой ход сделаешь следующим — его выбираешь не ты в разговоре, а партия.`;
}

// Короткая сводка партии для пометок [Фон: …]: цвет, номер хода, последние
// ходы и материал. Без FEN — модели нужен смысл, а не координаты.
const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
// Материал персонажа минус материал игрока, в пешках
function characterMaterialDiff() {
  let diff = 0;
  for (const row of state.game.board()) {
    for (const sq of row) {
      if (sq) diff += (sq.color === state.aiColor ? 1 : -1) * PIECE_VALUES[sq.type];
    }
  }
  return diff;
}

function describeGameForCharacter() {
  const game = state.game;
  const history = game.history({ verbose: true });
  const myColor = state.aiColor === 'w' ? 'белыми' : 'чёрными';
  const moveNo = Math.floor(history.length / 2) + 1;
  // Словами и с автором: по одной записи «g6» модель решала, что это ход ферзя
  const recent = history.slice(-4)
    .map((mv) => `${mv.color === state.aiColor ? 'ты' : 'собеседник'} ${mv.san} (${aiDescribeMove(mv)})`)
    .join('; ');
  const diff = characterMaterialDiff();
  const material = diff === 0 ? 'материал равный'
    : diff > 0 ? `у тебя больше материала на ${diff}` : `у собеседника больше материала на ${-diff}`;
  const turn = game.turn() === state.aiColor ? 'сейчас твой ход' : 'сейчас ход собеседника';
  return `ты играешь ${myColor}, ход ${moveNo}${recent ? `, последние ходы: ${recent}` : ', партия только началась'}, ${material}, ${turn}`;
}

// Каждая самостоятельная реплика — платный запрос к нейросети (~0,07 ₽), а
// игрок за неё ничего не тратит. С 20.11.2026 персонаж говорит сам реже:
// пауза между репликами, редкие реплики на шах и потолок на партию.
const CHARACTER_REPLY_COOLDOWN_MS = 60000;
const CHARACTER_QUIET_PLIES = 20;    // столько полуходов тишины, прежде чем персонаж может заговорить сам
const CHARACTER_QUIET_CHANCE = 0.35; // чтобы реплики не звучали строго по расписанию
const CHARACTER_CHECK_CHANCE = 0.25; // шахи бывают часто — отзывается не на каждый
const CHARACTER_MAX_AUTO_REPLIES = 3; // включая приветствие и смену состояния

async function characterReact(context, isAuto = false, reason = 'auto_reply') {
  if (state.mode !== 'characters' || !state.character) return;
  const gameStartedAt = state.gameStartedAt;
  if (isAuto) {
    if (state.isGameOver || state.autoReplyPending || state.autoRepliesThisGame >= CHARACTER_MAX_AUTO_REPLIES || gameQuotaExhausted()) return;
    // Отмечаем сразу, а не после ответа: иначе за время запроса уйдёт второй
    state.autoReplyPending = true;
    state.lastAutoReplyTime = Date.now();
    state.autoRepliesThisGame++;
    saveLocalGame();
    state.pliesSinceCharacterSpoke = 0;
  }
  // Пока персонаж пишет сам, игрок ждёт: поле ввода заблокировано
  setCharacterTyping(true);
  try {
    if (reason === 'greeting') context += globalThis.CoatCharacters?.memory(state.character) || '';
    // Последние реплики разговора — чтобы персонаж не забывал, о чём вы только что говорили.
    const messages = [
      { role: 'system', content: buildCharacterPersonaPrompt() },
      ...trimHistory(state.chatApiHistory, 10),
      { role: 'user', content: `[Фон: ${describeGameForCharacter()}]\n[Событие: ${context}]\n[Собеседник сейчас молчит. Скажи ему сам одну-две фразы о партии в своём образе, учитывая ваш разговор.]` },
    ];
    const reply = await provodChat(messages, { temperature: 1.0, kind: 'game', task: 'character', reason });
    const clean = stripMarkdown(reply).replace(/^["«]+|["»]+$/g, '').trim();
    // Пока шёл запрос, игрок начал новую партию или партия закончилась —
    // реплика уже не к месту: после мата за персонажа говорит итоговое окно
    if (!clean || gameStartedAt !== state.gameStartedAt) return;
    if (isAuto && state.isGameOver) return;

    if (isAuto) {
      // проверка на дубликат среди последних 5 реплик
      if (state.lastAutoReplies.includes(clean)) return;
      state.lastAutoReplies.push(clean);
      if (state.lastAutoReplies.length > 5) state.lastAutoReplies.shift();
    }

    // добавить в историю чата (API) – для контекста
    state.chatApiHistory.push({ role: 'assistant', content: clean });
    // добавить в отображение и дождаться, пока текст допечатается
    await appendChatMessage('character', clean, { typewriter: true });
  } catch (error) {
    console.error('Ошибка реплики персонажа:', error);
    if (error.code === 'GAME_LIMIT_REACHED' && gameStartedAt === state.gameStartedAt) {
      logSystemChat(chatErrorMessage(error));
    }
  } finally {
    if (gameStartedAt === state.gameStartedAt) {
      if (isAuto) state.autoReplyPending = false;
      setCharacterTyping(false);
    }
  }
}

function triggerCharacterEvents(move, isUserMove) {
  if (state.mode !== 'characters' || !state.character) return;
  state.pliesSinceCharacterSpoke++;
  updateCharacterShift(move, isUserMove);
  const flavor = state.lastMoveFlavor;
  state.lastMoveFlavor = null;
  const game = state.game;
  // Партия окончена — в чат персонаж больше не пишет: его слова о партии
  // (настроение, любимый момент, комментарий) показывает итоговое окно.
  if (game.game_over()) return;
  // Игрок ждёт ответа на свой вопрос — не перебиваем его самостоятельной
  // репликой, иначе в чате окажутся два ответа подряд.
  if (state.isAsking || state.characterTyping) return;
  // Персонаж только что сменил состояние — говорит об этом без оглядки на
  // паузу между репликами. Занят — скажет после следующего хода.
  if (state.characterShiftAnnounce && !state.autoReplyPending) {
    state.characterShiftAnnounce = false;
    characterReact(`с тобой только что произошла перемена: ${characterStateNote(state.character)} Скажи об этом собеседнику в своём образе, коротко и без цифр рейтинга.`, true, 'mood_shift');
    return;
  }
  // Не чаще раза в CHARACTER_REPLY_COOLDOWN_MS
  const isBusy = state.autoReplyPending || Date.now() - state.lastAutoReplyTime < CHARACTER_REPLY_COOLDOWN_MS;
  if (isBusy || state.autoRepliesThisGame >= CHARACTER_MAX_AUTO_REPLIES) return;
  let event = null;
  if (!isUserMove && move.captured === 'q') {
    event = 'captured_queen';
  } else if (isUserMove && move.captured === 'q') {
    event = 'player_captured_queen';
  } else if (!isUserMove && flavor === 'sacrifice') {
    event = 'sacrifice';
  } else if (!isUserMove && flavor === 'goodCombo') {
    event = 'good_combo';
  } else if (!isUserMove && flavor === 'opponentMistake') {
    event = 'opponent_mistake';
  } else if (game.in_check() && Math.random() < CHARACTER_CHECK_CHANCE) {
    event = isUserMove ? 'player_gives_check' : 'character_gives_check';
  } else if (!isUserMove && state.pliesSinceCharacterSpoke >= CHARACTER_QUIET_PLIES && Math.random() < CHARACTER_QUIET_CHANCE) {
    event = 'quiet';
  }
  if (!event) return;
  // От лица персонажа: «ты» — это он сам, «собеседник» — игрок напротив.
  const contexts = {
    captured_queen: `ты взял ферзя собеседника ходом ${move.san}.`,
    sacrifice: `ты сделал рискованное взятие ходом ${move.san}, как любишь.`,
    good_combo: `ты нашёл сильный тактический удар ходом ${move.san}.`,
    opponent_mistake: 'собеседник только что заметно ошибся.',
    character_gives_check: `ты объявил собеседнику шах ходом ${move.san}.`,
    player_gives_check: 'собеседник только что объявил тебе шах.',
    player_captured_queen: 'собеседник только что взял твоего ферзя.',
    quiet: `партия идёт спокойно, ты только что сыграл ${move.san}. Скажи собеседнику что-нибудь о партии: как тебе игра, что задумал, подколи его за недавний ход или вспомни, о чём вы говорили.`,
  };
  if (event) {
    const context = contexts[event];
    if (context) {
      // Проверка на дублирование контекста? – можно по самому тексту, но в characterReact проверим
      characterReact(context, true); // isAuto = true
    }
  }
}

/* ---- Итоговая карточка партии против персонажа ---- */
// Нейросеть выбирает настроение из этого списка, карточка показывает его иконкой
const CHARACTER_MOOD_ICONS = {
  happy: 'mood-happy',
  calm: 'mood-smile',
  neutral: 'mood-neutral',
  sad: 'mood-sad',
  angry: 'mood-angry',
  surprised: 'mood-surprised',
};
// Последняя реплика персонажа об итоге партии — попадает на карточку «Поделиться»
let lastCharacterResult = null;

function renderCharacterResultLoading() {
  lastCharacterResult = null;
  $id('characterResultContent').innerHTML = `<p class="analysis-loading">${t('Персонаж обдумывает партию…')}</p>`;
}

// moment — { ply, move, fenAfter, line } или null, если показать на доске нечего
function renderCharacterResult({ mood, favoriteMoment, comment, moment = null }) {
  const c = state.character;
  lastCharacterResult = { mood, favoriteMoment, comment, moment };
  const momentRow = moment
    // В строке — только надпись и стрелка; фраза персонажа и ход — в окне
    ? `<button type="button" class="char-result-row char-result-moment" id="charFavMomentBtn" aria-haspopup="dialog">
        <span>${t('Любимый момент')}</span>
        <span class="char-result-moment-arrow" aria-hidden="true">›</span>
      </button>`
    : `<div class="char-result-row"><span>${t('Любимый момент')}</span><b>${escapeHtml(favoriteMoment)}</b></div>`;
  $id('characterResultContent').innerHTML = `
    <div class="char-result-head">
      <span class="char-result-icon">♞</span>
      <span class="char-result-name">${escapeHtml(c ? c.name : '')}</span>
      <span class="char-result-mood">${achievementIconSvg(CHARACTER_MOOD_ICONS[mood])}</span>
    </div>
    ${momentRow}
    <p class="char-result-comment">${escapeHtml(comment)}</p>
  `;
  const btn = $id('charFavMomentBtn');
  if (btn) btn.addEventListener('click', () => { playSound('ui'); openFavoriteMoment(); });
}

/* ---- Любимый момент: ход на доске и реплика персонажа ----
   Нейросеть не придумывает ход сама — выбирает из моментов, которые нашла
   программа (взятия, шахи, мат, превращения, резкие повороты оценки), иначе
   она называет ходы, которых в партии не было. */
function momentMoveLabel(moment) {
  const fullMove = Math.floor(moment.ply / 2) + 1;
  return `${fullMove}${moment.move.color === 'w' ? '.' : '…'} ${moment.move.san}`;
}

const KEY_MOMENT_LIMIT = 6;
function collectKeyMoments() {
  const history = state.game ? state.game.history({ verbose: true }) : [];
  const fens = state.fenHistory;
  const sign = state.aiColor === 'w' ? 1 : -1;
  const scored = history.map((move, ply) => {
    let interest = 0;
    if (move.captured) interest += PIECE_VALUES[move.captured] || 1;
    if (move.san.endsWith('#')) interest += 20;
    else if (move.san.includes('+')) interest += 1.5;
    if (move.promotion) interest += 6;
    // Резкий поворот в пользу персонажа — обычно ошибка игрока или удачный удар
    const before = scoreAbsoluteWhite(analysisCache.get(fens[ply]), fens[ply]);
    const after = scoreAbsoluteWhite(analysisCache.get(fens[ply + 1]), fens[ply + 1]);
    if (before != null && after != null) {
      const swing = (cappedCp(after) - cappedCp(before)) * sign;
      if (swing > 150) interest += Math.min(8, swing / 100);
    }
    if (ply < 8) interest *= 0.3; // дебютные размены редко запоминаются
    return { ply, move, fenAfter: fens[ply + 1] || null, interest };
  }).filter(m => m.fenAfter);
  let picked = scored.filter(m => m.interest > 0)
    .sort((a, b) => b.interest - a.interest)
    .slice(0, KEY_MOMENT_LIMIT);
  if (!picked.length) picked = scored.slice(-3);
  return picked.sort((a, b) => a.ply - b.ply);
}

function describeKeyMoments(moments) {
  return moments.map((m, i) => {
    const who = m.move.color === state.aiColor ? 'ты' : 'соперник';
    return `${i + 1}) ${momentMoveLabel(m)} — ход делал ${who}: ${aiDescribeMove(m.move)}`;
  }).join('\n');
}

let favMomentBoard = null;
function openFavoriteMoment() {
  const moment = lastCharacterResult && lastCharacterResult.moment;
  if (!moment) return;
  const c = state.character;
  const mine = moment.move.color === state.aiColor;
  $id('favMomentTitle').textContent = lastCharacterResult.favoriteMoment && lastCharacterResult.favoriteMoment !== '—'
    ? lastCharacterResult.favoriteMoment : t('Любимый момент');
  $id('favMomentSan').innerHTML = `<b>${escapeHtml(momentMoveLabel(moment))}</b><span>${mine ? escapeHtml(t('ход {name}', { name: c ? c.name : t('персонажа') })) : t('ваш ход')}</span>`;
  $id('favMomentName').textContent = c ? c.name : '';
  $id('favMomentLine').textContent = moment.line || lastCharacterResult.favoriteMoment;
  $id('favMomentArrow').innerHTML = '';
  showModal('favMomentModal');
  const orientation = state.playerColor === 'b' ? 'black' : 'white';
  // Доску строим, когда окно уже видно: chessboard.js меряет контейнер
  requestAnimationFrame(() => {
    if (!favMomentBoard) {
      favMomentBoard = Chessboard('favMomentBoard', { position: moment.fenAfter, orientation, draggable: false, pieceTheme: pieceThemeFn, showNotation: false });
    } else {
      favMomentBoard.orientation(orientation);
      favMomentBoard.resize();
      favMomentBoard.position(moment.fenAfter, false);
    }
    const { from, to } = moment.move;
    document.querySelectorAll('#favMomentBoard [data-square]').forEach((el) => {
      el.classList.toggle('md-sq-from', el.dataset.square === from);
      el.classList.toggle('md-sq-to', el.dataset.square === to);
    });
    const svg = $id('favMomentArrow');
    const boardEl = document.querySelector('#favMomentBoard .board-b72b1');
    if (boardEl) {
      const b = boardEl.getBoundingClientRect();
      const box = svg.parentElement.getBoundingClientRect();
      Object.assign(svg.style, { left: `${b.left - box.left}px`, top: `${b.top - box.top}px`, width: `${b.width}px`, height: `${b.height}px` });
    }
    drawBoardArrow(svg, from, to, mine ? 'var(--accent)' : ARROW_COLORS.neutral, { flipped: orientation === 'black' });
  });
}
$id('favMomentCloseBtn').addEventListener('click', () => hideModal('favMomentModal'));
$id('favMomentModal').addEventListener('click', (e) => { if (e.target === e.currentTarget) hideModal('favMomentModal'); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$id('favMomentModal').classList.contains('hidden')) hideModal('favMomentModal');
});

// Как закончилась партия — словами от лица персонажа. Раньше нейросети
// уходил текст для игрока («Вы проиграли по времени…»), и персонаж, выиграв
// по времени, говорил «формально ты выиграл по времени».
function characterOutcomeLine(outcome, reason) {
  const won = outcome === 'character_win';
  const lost = outcome === 'player_win';
  if (outcome === 'draw') {
    if (reason === 'agreement') return 'вы с соперником договорились о ничьей';
    if (reason === 'stalemate') return 'партия закончилась патом — ничья';
    if (reason === 'time') return 'время на часах кончилось, но для мата не хватало фигур — ничья';
    return 'партия закончилась вничью по правилам (повторение позиции, правило 50 ходов или не хватает фигур для мата)';
  }
  if (reason === 'mate') return won ? 'ты поставил сопернику мат — ты победил' : 'соперник поставил тебе мат — ты проиграл';
  if (reason === 'time') return won ? 'у соперника кончилось время на часах — ты победил по времени' : 'у тебя кончилось время на часах — ты проиграл по времени';
  if (reason === 'resign') return won ? 'соперник сдался — ты победил' : 'ты сдался — соперник победил';
  return won ? 'ты выиграл партию' : lost ? 'ты проиграл партию' : 'партия закончилась';
}

async function generateCharacterEndSummary(resultText, outcome, reason = 'over') {
  const c = state.character;
  if (!c) return;
  const gameStartedAt = state.gameStartedAt;
  const pgn = state.game ? state.game.pgn() : '';
  const moments = collectKeyMoments();
  const prompt = `Ты — ${c.name}. ${c.shortDescription}
Как ты играешь: ${c.style}
${c.chessKnowledge === 'none' ? 'Ты не понимаешь шахматных правил. Реагируй по своему возрасту и образу, без объяснений тактики и заявлений об осмысленных комбинациях.' : ''}
Как ты говоришь: ${c.tone}
Ты только что доиграл партию в шахматы с соперником. Итог: ${characterOutcomeLine(outcome, reason)}.
История партии (PGN): ${pgn || '—'}
Заметные моменты партии (посчитаны программой по доске):
${describeKeyMoments(moments) || '—'}

Выбери из этого списка свой любимый момент — тот, что тебе как персонажу запомнился больше всего, — и скажи о нём пару слов сопернику.
Пиши ${AI_LANGUAGE}, от первого лица, обращаясь прямо к сопернику на «ты» или «вы» (как принято у твоего персонажа), без разметки. Знаменитые фразы персонажа — как в официальном переводе или дубляже, без иностранных слов русскими буквами.
Ответь СТРОГО валидным JSON без markdown и пояснений, в формате:
{"mood":"твоё настроение, одно слово из списка: ${Object.keys(CHARACTER_MOOD_ICONS).join(', ')}","momentNumber":номер момента из списка,"favoriteMoment":"короткое название момента, до 8 слов","momentLine":"что ты говоришь сопернику об этом ходе, 1–2 предложения","comment":"твой итоговый комментарий о партии, 1–2 предложения"}`;
  const fallbackMood = outcome === 'character_win' ? 'calm' : (outcome === 'player_win' ? 'sad' : 'neutral');
  const clean = (v) => stripMarkdown(String(v || '')).replace(/^["«]+|["»]+$/g, '').trim();
  try {
    const raw = await provodChat([{ role: 'user', content: prompt }], { temperature: 0.85, kind: 'game', task: 'character', reason: 'end_summary' });
    if (gameStartedAt !== state.gameStartedAt) return; // уже идёт новая партия
    const parsed = JSON.parse(extractJson(raw));
    const mood = String(parsed.mood || '').trim().toLowerCase();
    const idx = parseInt(parsed.momentNumber, 10) - 1;
    // Номер вне списка — берём самый яркий момент, а не выдуманный ход
    const base = moments[idx] || moments.slice().sort((a, b) => b.interest - a.interest)[0] || null;
    const line = clean(parsed.momentLine);
    renderCharacterResult({
      mood: CHARACTER_MOOD_ICONS[mood] ? mood : fallbackMood,
      favoriteMoment: clean(parsed.favoriteMoment) || t('Момент, который запомнится надолго.'),
      comment: clean(parsed.comment) || t('Хорошая была партия.'),
      moment: base ? { ply: base.ply, move: base.move, fenAfter: base.fenAfter, line } : null,
    });
  } catch (error) {
    console.error('Ошибка итогового комментария персонажа:', error);
    if (gameStartedAt !== state.gameStartedAt) return;
    renderCharacterResult({ mood: fallbackMood, favoriteMoment: '—', comment: t('Комментарий персонажа сейчас недоступен.') });
    lastCharacterResult = null; // заглушка не попадает на картинку «Поделиться»
  }
}

;
// js/chat.js
// Чат с нейросетью и вкладки «Ходы / Чат» на узких экранах.
'use strict';

/* =========================================================================
   ЧАТ / ДИАЛОГ
   ========================================================================= */
function buildChatSystemPrompt() {
  const lengthMap = {
    short: 'Отвечай очень кратко — 1–2 предложения.',
    medium: 'Отвечай кратко и по делу (2–5 предложений, если игрок явно не просит подробнее).',
    long: 'Можешь отвечать подробно — до 8–10 предложений, если это уместно.',
  };
  const lengthRule = lengthMap[state.settings.responseLength] || lengthMap.medium;
  if (state.mode === 'characters' && state.character) return buildCharacterPersonaPrompt();
  return buildPositionSystemPrompt(lengthRule, AI_LANGUAGE); // js/ai-prompts.js
}

// Возвращает объективный контекст Stockfish для текущей FEN, используя ТОЛЬКО
// общий analysisCache/очередь (никакого параллельного независимого анализа —
// ТЗ п.13). Если качество кэша для этой позиции недостаточное — приоритет
// позиции в очереди поднимается, и мы дожидаемся более качественного
// результата (через analyzePosition), вместо того чтобы сразу отдавать
// слабый depth 7 как «финальный».
async function getStockfishContextForChat(fen, { wantAlternatives = false } = {}) {
  const ready = await waitForEngine(3000);
  if (!ready || !isEngineReady) return null;
  const weak = state.settings.analysisMode === 'weak';
  const minDepth = weak ? ANALYSIS_TARGET.weakChatMinDepth : ANALYSIS_TARGET.chatMinDepth;

  let entry = analysisCache.get(fen);
  // Качество считается достаточным ТОЛЬКО если и глубина, и confidence в
  // порядке (ТЗ п.4) — одного depth >= chatMinDepth недостаточно, если
  // оценка при этом нестабильна (confidence === 'low').
  const isGoodEnough = (e) => !!e && e.depth >= minDepth && e.confidence !== 'low';
  if (!isGoodEnough(entry)) {
    enqueueAnalysisTask(fen, PRIORITY.CURRENT, minDepth);
    entry = await analyzePosition(fen, { minDepth, movetime: 700 });
    // analyzePosition гарантирует depth >= minDepth, но confidence мог
    // остаться low (нестабильная оценка на этой глубине) — в этом случае
    // доуглубляем ещё немного и используем то, что получилось, не блокируя
    // ответ чата бесконечно.
    if (entry && entry.confidence === 'low') {
      entry = await analyzePosition(fen, { minDepth: minDepth + 4, movetime: 700 });
    }
  }

  let alternatives = [];
  if (wantAlternatives && entry) {
    const candidates = await searchTopMoves(fen, { movetime: 700, multipv: 3 });
    if (candidates.length) {
      // Обновляем ту же запись кэша данными top-1 из MultiPV — не создаём
      // отдельную независимую структуру для чата.
      mergeAnalysisResult(fen, { ...entry, bestMove: candidates[0].move, score: candidates[0].score, multipv: candidates.length });
      entry = analysisCache.get(fen);
    }
    alternatives = describeCandidateMoves(fen, candidates);
  }
  return { entry, alternatives };
}

// Блок STOCKFISH (оценка словами, линии в SAN) — formatStockfishContextBlock
// в js/ai-prompts.js.

// Персонаж — собеседник за доской, а не шахматный справочник: ему уходят
// слова игрока как есть плюс короткая сводка партии (describeGameForCharacter).
// Без FEN и PGN — иначе модель видит в любой реплике «вопрос по позиции».
function buildCharacterChatMessage(question) {
  return `[Фон: ${describeGameForCharacter()}]\n${question}`;
}

async function buildChatContextMessage(question) {
  if (state.mode === 'characters' && state.character) return buildCharacterChatMessage(question);
  const game = state.game;
  const fen = game.fen();
  const sideLabel = game.turn() === 'w' ? 'белые' : 'чёрные';
  const pgn = game.pgn() || '—';
  const isCharacterMode = state.mode === 'characters';
  const asksForMove = /куда|какой ход|сходить|посоветуй ход|что делать|мой ход|подскажи|совет|как сыграть|best move|which move|what move|my move|what should i|what do i|hint|advice|advise|suggest/i.test(question);
  let extra = '';
  let sfBlock = '';
  let lastMoveLossBlock = '';

  if (!isCharacterMode) {
    // Персонажи (п.12) — соперник, а не помощник, поэтому Stockfish-контекст
    // ему намеренно не передаём (как и раньше — никаких подсказок).
    const sf = await getStockfishContextForChat(fen, { wantAlternatives: asksForMove });
    sfBlock = formatStockfishContextBlock(fen, sf, state.mode === 'friend' ? null : state.playerColor);

    // «Мой последний ход» — ход игрока, а не последний ход партии: против
    // Stockfish последним почти всегда ходит движок, и раньше нейросеть
    // разбирала его ход как ход игрока. Вдвоём за доской — ход любой стороны.
    const history = game.history({ verbose: true });
    let lastIndex = history.length - 1;
    if (state.mode !== 'friend') {
      while (lastIndex >= 0 && history[lastIndex].color !== state.playerColor) lastIndex--;
    }
    const lastMove = history[lastIndex];
    if (lastMove && state.fenHistory[lastIndex + 1]) {
      const beforeFen = state.fenHistory[lastIndex];
      const afterFen = state.fenHistory[lastIndex + 1];
      const beforeEntry = analysisCache.get(beforeFen);
      const afterEntry = analysisCache.get(afterFen);
      const weak = state.settings.analysisMode === 'weak';
      const minDepth = weak ? ANALYSIS_TARGET.weakChatMinDepth : ANALYSIS_TARGET.chatMinDepth;
      if (!beforeEntry || beforeEntry.depth < minDepth) {
        // Не блокируем текущий ответ — просто повышаем приоритет этой
        // позиции в общей очереди, чтобы в следующий раз CPL был точнее.
        enqueueAnalysisTask(beforeFen, PRIORITY.LAST_PLAYER_MOVE, minDepth);
      }
      const beforeAbs = scoreAbsoluteWhite(beforeEntry, beforeFen);
      const afterAbs = scoreAbsoluteWhite(afterEntry, afterFen);
      const moveNo = `${Math.floor(lastIndex / 2) + 1}.${lastMove.color === 'b' ? '..' : ''}`;
      lastMoveLossBlock = `\nПОСЛЕДНИЙ ХОД ИГРОКА: ${moveNo}${lastMove.san} (${aiDescribeMove(lastMove)})`;
      if (beforeAbs != null && afterAbs != null) {
        const deltaAbs = afterAbs - beforeAbs;
        const loss = Math.max(0, lastMove.color === 'w' ? -deltaAbs : deltaAbs);
        lastMoveLossBlock += loss < 20 ? '\nЦена хода: почти ничего не потерял по оценке Stockfish'
          : `\nЦена хода: потерял около ${(loss / 100).toFixed(1)} пешки по оценке Stockfish`;
      }
      const opponentReply = history[lastIndex + 1];
      if (opponentReply) lastMoveLossBlock += `\nОТВЕТ СОПЕРНИКА: ${opponentReply.san} (${aiDescribeMove(opponentReply)})`;
    }
  }

  // Материал считаем сами: по одной FEN модель путается и называет лишнего
  // слона «лишней пешкой».
  const materialBlock = `\nMATERIAL: ${describeMaterial(game)}`;
  const playerBlock = state.mode === 'friend'
    ? ''
    : `\nИгрок играет: ${state.playerColor === 'w' ? 'белыми' : 'чёрными'}`;

  if (asksForMove && !isCharacterMode) {
    const moves = game.moves();
    extra = `\nСписок допустимых ходов в этой позиции (SAN): ${moves.join(', ')}. 
Игрок просит конкретный совет по ходу. Называй лучший ход из блока STOCKFISH или ход из ALTERNATIVES и объясни коротко, почему он хорош.`;
  }
  // Факты о доске (расстановка, шах, связки, что под боем) считает программа:
  // по одной FEN модели путают, кто на кого нападает.
  const factsBlock = isCharacterMode ? '' : `\nФАКТЫ О ПОЗИЦИИ (посчитаны программой по доске):\n${aiPositionFacts(fen)}`;
  return `CURRENT POSITION:
FEN: ${fen}
Сейчас ходят: ${sideLabel}${playerBlock}${materialBlock}
GAME HISTORY (PGN): ${pgn}${factsBlock}${sfBlock}${lastMoveLossBlock}
PLAYER QUESTION: ${question}${extra}`;
}

// «белые: Ф, 2Л, 2С, 1К, 8п; чёрные: …; перевес: чёрные +3 (лишний слон)»
const MATERIAL_PIECES = [
  ['q', 9, 'Ф', 'ферзь'], ['r', 5, 'Л', 'ладья'], ['b', 3, 'С', 'слон'], ['n', 3, 'К', 'конь'], ['p', 1, 'п', 'пешка'],
];
function describeMaterial(game) {
  const count = { w: {}, b: {} };
  for (const row of game.board()) {
    for (const sq of row) if (sq) count[sq.color][sq.type] = (count[sq.color][sq.type] || 0) + 1;
  }
  const side = (c) => MATERIAL_PIECES.filter(([p]) => count[c][p]).map(([p, , short]) => `${count[c][p]}${short}`).join(' ') || '—';
  const points = (c) => MATERIAL_PIECES.reduce((sum, [p, value]) => sum + (count[c][p] || 0) * value, 0);
  const diff = points('w') - points('b');
  // Каких фигур у отстающей стороны меньше — так модель видит «лишний слон», а не только +3
  const extra = MATERIAL_PIECES
    .map(([p, , , name]) => [name, (count.w[p] || 0) - (count.b[p] || 0)])
    .filter(([, d]) => (diff > 0 ? d > 0 : d < 0))
    .map(([name, d]) => `${Math.abs(d)} ${name}`);
  const balance = diff === 0
    ? 'равенство'
    : `${diff > 0 ? 'белые' : 'чёрные'} +${Math.abs(diff)}${extra.length ? ` (лишние: ${extra.join(', ')})` : ''}`;
  return `белые: ${side('w')}; чёрные: ${side('b')}; перевес: ${balance}`;
}

function trimHistory(history, maxEntries = 12) {
  return history.slice(-maxEntries);
}

/* ---- Вкладки «Ходы / Чат» под доской (видны только на узких экранах) ---- */
function setMobileTab(name) {
  document.querySelector('.layout').dataset.mobileTab = name;
  document.querySelectorAll('.mobile-tab').forEach(tab => {
    const active = tab.dataset.tab === name;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
    if (active) tab.classList.remove('has-unread');
  });
}
document.querySelectorAll('.mobile-tab').forEach(tab => {
  tab.addEventListener('click', () => { playSound('ui'); setMobileTab(tab.dataset.tab); });
});

// Возвращает промис, который выполняется, когда текст допечатан до конца.
function appendChatMessage(role, text, { typewriter = false } = {}) {
  removeCharacterTypingBubble();
  state.chatDisplay.push({ role, text, ply: state.game?.history().length || 0 });
  if ((role === 'assistant' || role === 'character') && document.querySelector('.layout').dataset.mobileTab !== 'chat') {
    document.querySelector('.mobile-tab[data-tab="chat"]').classList.add('has-unread');
  }
  const div = document.createElement('div');
  div.className = `msg msg-${role}`;
  // У реплики персонажа над текстом стоит его имя
  let textEl = div;
  if (role === 'character') {
    const nameSpan = document.createElement('span');
    nameSpan.className = 'msg-character-name';
    nameSpan.textContent = state.character ? state.character.name : '';
    textEl = document.createElement('span');
    textEl.className = 'msg-character-text';
    div.append(nameSpan, textEl);
  }
  $id('chatLog').appendChild(div);
  $id('chatLog').scrollTop = $id('chatLog').scrollHeight;
  playSound('notification');

  if (!typewriter) {
    textEl.textContent = text;
    return Promise.resolve();
  }

  let i = 0;
  const speed = 18;
  const chatLog = $id('chatLog');
  return new Promise((resolve) => {
    const step = () => {
      i += 1;
      textEl.textContent = text.slice(0, i);
      if (i % 3 === 0) chatLog.scrollTop = chatLog.scrollHeight;
      if (i < text.length) {
        setTimeout(step, speed);
      } else {
        chatLog.scrollTop = chatLog.scrollHeight;
        resolve();
      }
    };
    step();
  });
}

/* ---- Персонаж пишет сам: пузырь «печатает…» и блокировка ввода ----
   Пока персонаж готовит реплику без вопроса игрока, писать нельзя: иначе
   вопрос и самостоятельная реплика разминутся, и в чате окажутся два ответа
   подряд, не связанные друг с другом. */
function showChatTypingBubble(id, characterName = '') {
  if ($id(id)) return;
  const div = document.createElement('div');
  div.id = id;
  div.className = `msg msg-${characterName ? 'character' : 'assistant'} msg-typing`;
  div.setAttribute('role', 'status');
  div.setAttribute('aria-label', t('Думаю…'));
  if (characterName) {
    const name = document.createElement('span');
    name.className = 'msg-character-name';
    name.textContent = characterName;
    div.appendChild(name);
  }
  const dots = document.createElement('span');
  dots.className = 'typing-dots';
  dots.setAttribute('aria-hidden', 'true');
  dots.innerHTML = '<i></i><i></i><i></i>';
  div.appendChild(dots);
  $id('chatLog').appendChild(div);
  $id('chatLog').scrollTop = $id('chatLog').scrollHeight;
}
function removeChatTypingBubble(id) {
  $id(id)?.remove();
}
function removeCharacterTypingBubble() {
  removeChatTypingBubble('characterTypingBubble');
}

// Подсказка в поле ввода для текущей партии. Считается каждый раз заново:
// раньше она запоминалась один раз, и в партии с новым персонажем поле
// звало по имени предыдущего.
function defaultChatPlaceholder() {
  if (state.mode === 'characters' && state.character) return t('Скажите что-нибудь {name}…', { name: state.character.name });
  if (state.mode === 'online') return t('Спросите после партии…');
  return t('Спросите о позиции, ходе, угрозах, совете…');
}

// Подсказка не является черновиком. Она меняется вместе с позицией, без запроса к ИИ.
function suggestedQuestion(game, mode, finished, replies) {
  if (!game || (mode === 'online' && !finished)) return '';
  const moves = game.history({ verbose: true });
  const last = moves.at(-1);
  let questions;
  if (mode === 'characters') {
    questions = finished ? ['Какой ход тебе запомнился?', 'Сыграем ещё раз?']
      : game.in_check() ? ['Как тебе этот шах?', 'Нервничаешь?']
      : last?.captured ? ['Ты ожидал размена?', 'Как тебе эта позиция?']
      : moves.length ? ['И что ты задумал?', 'Кто из нас сейчас сильнее?', 'У тебя есть план?']
      : ['Какой у тебя стиль игры?', 'Какой дебют тебе нравится?'];
  } else if (finished) {
    questions = ['Где решился исход партии?', 'Что мне стоит потренировать?'];
  } else if (game.in_check()) {
    questions = ['Как лучше выйти из шаха?', 'Можно ли закрыться от шаха?'];
  } else if (!last) {
    questions = ['С чего лучше начать?', 'Как занять центр?'];
  } else {
    const why = t('Зачем был сыгран ход {move}?', { move: last.san });
    const endgame = game.fen().split(' ')[0].replace(/[^a-z]/gi, '').length <= 12;
    questions = [last.captured ? 'Стоит ли брать в ответ?' : why,
      'Какие есть угрозы?', endgame ? 'Как сыграть в эндшпиле?' :
      moves.length < 10 ? 'Какую фигуру развить?' : 'Какой план выбрать?'];
  }
  return t(questions[replies % questions.length]);
}

const composer = $id('chatInput');
const completion = $id('chatComplete');
let currentSuggestion = '';
function refreshChatSuggestion() {
  currentSuggestion = state.characterTyping || state.isAsking || composer.disabled || composer.value
    ? '' : suggestedQuestion(state.game, state.mode, state.isGameOver, Math.floor(state.chatApiHistory.length / 2));
  completion.hidden = !currentSuggestion;
  $id('chatCompletionHelp').textContent = currentSuggestion ? t('Tab вставит вопрос. Enter отправит.') : '';
  if (!state.characterTyping) composer.placeholder = currentSuggestion || defaultChatPlaceholder();
}
function acceptChatSuggestion() {
  if (!currentSuggestion || composer.value || composer.disabled) return;
  composer.value = currentSuggestion;
  composer.focus();
  composer.setSelectionRange(composer.value.length, composer.value.length);
  composer.dispatchEvent(new Event('input', { bubbles: true }));
}
completion.addEventListener('click', acceptChatSuggestion);

function setCharacterTyping(isTyping) {
  state.characterTyping = isTyping;
  const input = $id('chatInput');
  input.disabled = isTyping;
  input.setAttribute('placeholder', isTyping && state.character
    ? t('{name} пишет…', { name: state.character.name })
    : defaultChatPlaceholder());
  $id('askBtn').disabled = isTyping || state.isAsking || input.value.trim().length === 0;
  if (isTyping) showChatTypingBubble('characterTypingBubble', state.character?.name);
  else removeCharacterTypingBubble();
  refreshChatSuggestion();
}

function logSystemChat(text) {
  appendChatMessage('system', text);
}

function setAskLoading(isLoading) {
  state.isAsking = isLoading;
  refreshChatSuggestion();
  $id('askBtn').disabled = isLoading || state.characterTyping || $id('chatInput').value.trim().length === 0;
  $id('askBtn').textContent = isLoading ? t('Думаю…') : t('Спросить');
  if (isLoading) {
    showChatTypingBubble('questionTypingBubble', state.mode === 'characters' ? state.character?.name : '');
  } else {
    removeChatTypingBubble('questionTypingBubble');
  }
}

async function handleAsk() {
  const input = $id('chatInput');
  const question = input.value.trim();
  if (!question || state.isAsking || state.characterTyping || !state.game) return;
  if (state.mode === 'online' && !state.isGameOver) {
    logSystemChat(t('Во время партии с человеком помощник молчит, чтобы игра была честной. Спросите после партии.'));
    return;
  }
  if (!chatSignedIn) {
    logSystemChat(chatErrorMessage({ code: 'AUTH_REQUIRED' }));
    openAuthModal();
    return;
  }
  input.value = '';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  appendChatMessage('user', question);
  setAskLoading(true);
  setChatQuestionPending(true);
  trackGoal('ai_question', { mode: state.mode });
  const game = state.game;
  let requestStarted = false;

  try {
    const contextualUser = await buildChatContextMessage(question);
    if (state.game !== game) return;
    const userMessage = { role: 'user', content: contextualUser };
    const messages = [
      { role: 'system', content: buildChatSystemPrompt() },
      ...trimHistory([...state.chatApiHistory, userMessage])
    ];
    const isCharacterChat = state.mode === 'characters' && !!state.character;
    // Модель выбирает сервер по задаче: персонажу — быстрая, вопросу о позиции —
    // посильнее. Персонажу ещё и температура повыше.
    const temperature = isCharacterChat ? 0.95 : state.settings.temperature / 10;
    requestStarted = true;
    const reply = await provodChat(messages, { temperature, task: isCharacterChat ? 'character' : 'position' });
    setChatQuestionPending(false);
    if (state.game !== game) return;
    const cleanReply = stripMarkdown(reply);
    state.chatApiHistory.push(userMessage, { role: 'assistant', content: reply });
    const isCharacterReply = state.mode === 'characters' && state.character;
    if (isCharacterReply) {
      // Только что ответил игроку — сам заговорит не раньше, чем через паузу
      state.pliesSinceCharacterSpoke = 0;
      state.lastAutoReplyTime = Date.now();
    }
    removeChatTypingBubble('questionTypingBubble');
    await appendChatMessage(isCharacterReply ? 'character' : 'assistant', cleanReply || t('(пустой ответ модели)'), { typewriter: true });
    hideConnectionBanner();
  } catch (error) {
    console.error('Ошибка чата:', error);
    if (error.code === 'AUTH_REQUIRED') { chatSignedIn = false; renderChatQuota(null); openAuthModal(); }
    else if (requestStarted) refreshChatQuota().catch(console.error);
    if (state.game === game) {
      removeChatTypingBubble('questionTypingBubble');
      appendChatMessage('system', chatErrorMessage(error));
    }
  } finally {
    setChatQuestionPending(false);
    setAskLoading(false);
  }
}

$id('askBtn').addEventListener('click', () => {
  playSound('ui');
  handleAsk();
});
$id('chatInput').addEventListener('keydown', (e) => {
  if (e.isComposing || e.defaultPrevented) return;
  if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && !composer.value && currentSuggestion) {
    e.preventDefault();
    acceptChatSuggestion();
    return;
  }
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    handleAsk();
  }
});
$id('chatInput').addEventListener('input', () => {
  refreshChatSuggestion();
  const hasText = $id('chatInput').value.trim().length > 0;
  $id('askBtn').classList.toggle('btn-primary-active', hasText);
  $id('askBtn').disabled = !hasText || state.isAsking || state.characterTyping;
});
$id('askBtn').disabled = $id('chatInput').value.trim().length === 0;

$id('retryAiBtn').addEventListener('click', () => {
  if (state.mode === 'online') {
    retryOnlineWrites();
    syncOnlineFromServer();
    return;
  }
  hideConnectionBanner();
  if (state.mode === 'ai' && state.game.turn() === state.aiColor) {
    requestAiMove();
  } else if (state.mode === 'characters' && state.game.turn() === state.aiColor) {
    requestCharacterMove();
  }
});

;
// js/analysis.js
// Детали хода (мини-доска) и разбор партии.
'use strict';

/* =========================================================================
   ОЦЕНКА ОДНОГО ХОДА
   Общая для разбора партии и для окна «Анализ хода» (в т.ч. по клику на
   ход в списке ходов, когда разбора ещё не было).
   ========================================================================= */
// Пороги качества хода — по падению шансов на победу (как на lichess), а не по
// сырым сантипешкам: «+12 → +9» ничего не меняет, а «+1 → −2» — серьёзная ошибка.
const WIN_DROP_INACCURACY = 10;
const WIN_DROP_MISTAKE = 20;
const WIN_DROP_BLUNDER = 30;
// Ход несёт информацию об уровне, только пока партия не решена: в позиции
// «+10» любой ход «точный» и ничего не говорит о силе игрока.
const DECIDED_EVAL = 700;
// Первые ходы почти всегда «как по книге» — лучшим ходом партии их не считаем.
const OPENING_PLIES = 12;

function classifyWinDrop(drop) {
  if (drop >= WIN_DROP_BLUNDER) return 'blunder';
  if (drop >= WIN_DROP_MISTAKE) return 'mistake';
  if (drop >= WIN_DROP_INACCURACY) return 'inaccuracy';
  return 'ok';
}
function moveAccuracyFromWinDrop(drop) {
  return clamp(103.1668 * Math.exp(-0.04354 * Math.max(0, drop)) - 3.1669, 0, 100);
}

// Для уровня игры оценку режем не на ±10, а на ±15 пешках, и мат дороже
// любого материала: иначе зевки в уже решённой позиции и упущенный мат
// выглядели «бесплатными». Потерю одного хода ограничиваем 6 пешками —
// один зевок ферзя не должен один перевешивать всю партию.
// Мат в N тоже различаем: «мат в 9» → «мат в 4» у проигрывающего — это
// отданная фигура (28.Be1?? Qxe1), а не «ничего не изменилось».
const LEVEL_EVAL_CAP = 1200;
const LEVEL_MATE_BASE = 1500;
const LEVEL_MOVE_LOSS_CAP = 600;
const LEVEL_DECIDED_LOSS_CAP = 100; // в уже решённой позиции — не больше пешки за ход
function levelScore(score) {
  if (score == null) return null;
  if (score > 50000) return LEVEL_MATE_BASE - Math.min(100000 - score, 25) * 10; // мат в N за нас: 1250…1490
  if (score < -50000) return -(LEVEL_MATE_BASE - Math.min(score + 100000, 25) * 10); // мат в N нам
  return clamp(score, -LEVEL_EVAL_CAP, LEVEL_EVAL_CAP);
}

// before/after — записи анализа (score относительно стороны, чей ход в FEN).
// flags.book — ход по дебютной теории, flags.forced — единственный ход:
// оба ничего не говорят о силе игрока и в точность и уровень не идут.
function buildMoveItem(move, ply, fenBefore, fenAfter, before, after, flags = {}) {
  const whiteBefore = scoreAbsoluteWhite(before, fenBefore);
  const whiteAfter = scoreAbsoluteWhite(after, fenAfter);
  const sign = move.color === 'w' ? 1 : -1;
  const capBefore = whiteBefore == null ? null : cappedCp(whiteBefore) * sign;
  const capAfter = whiteAfter == null ? null : cappedCp(whiteAfter) * sign;
  const known = capBefore != null && capAfter != null;
  // Сыгран лучший ход движка — потери нет по определению. Разница оценок
  // «до» и «после» здесь — только шум от разной глубины счёта.
  const playedBest = before?.bestMove === move.from + move.to + (move.promotion || '');
  const loss = known && !playedBest ? Math.max(0, capBefore - capAfter) : 0;
  const winBefore = capBefore != null ? winChance(capBefore) : null;
  const winAfter = capAfter != null ? winChance(capAfter) : null;
  const winDrop = known && !playedBest ? Math.max(0, winBefore - winAfter) : 0;
  let classification = known ? classifyWinDrop(winDrop) : 'ok';
  // Был форсированный мат, а после хода его нет: в выигранной позиции шансы
  // почти не меняются, но это всё равно промах.
  const mateBefore = whiteBefore != null && whiteBefore * sign > 50000;
  const mateAfter = whiteAfter != null && whiteAfter * sign > 50000;
  const missedMateInOne = known && whiteBefore * sign === 99999 && whiteAfter * sign !== 100000;
  const missedMate = missedMateInOne || (known && !playedBest && mateBefore && !mateAfter);
  if (missedMate && classification === 'ok') classification = 'inaccuracy';
  const lb = whiteBefore == null ? null : levelScore(whiteBefore * sign);
  const la = whiteAfter == null ? null : levelScore(whiteAfter * sign);
  // Позиция уже решена и до, и после хода: «−9 → мат в 5» или «+12 → +9» на
  // исход не влияет. Раньше такой ход считался потерей до 6 пешек, и тот, кого
  // матуют, получал уровень ~300 при средней потере 69 (Рик, 15.11). Игроки
  // lichess, по которым откалибрована шкала, в таких позициях обычно сдаются.
  const bothDecided = known && Math.min(Math.abs(lb), Math.abs(la)) >= DECIDED_EVAL && Math.sign(lb) === Math.sign(la);
  const lossCap = bothDecided ? LEVEL_DECIDED_LOSS_CAP : LEVEL_MOVE_LOSS_CAP;
  const levelLoss = known && !playedBest ? Math.min(lossCap, Math.max(0, lb - la)) : 0;
  // Ход в уже решённой позиции идёт в уровень с меньшим весом, но идёт
  const decidedness = known ? Math.min(Math.abs(lb), Math.abs(la)) : LEVEL_EVAL_CAP;
  const counts = known && !flags.book && !flags.forced;
  const levelWeight = counts ? clamp((1000 - decidedness) / 300, 0.25, 1) : 0;
  return {
    move, ply, fenBefore, fenAfter,
    bestMove: before && before.bestMove || null,
    playedMove: move.san,
    evalWhiteBefore: whiteBefore, // как есть, с матами — для подписи «мат в N»
    evalWhiteAfter: whiteAfter,
    evalBefore: capBefore, // с точки зрения ходившего, обрезано до ±10 пешек
    evalAfter: capAfter,
    winBefore, winAfter, winDrop,
    accuracy: known ? moveAccuracyFromWinDrop(winDrop) : null,
    depth: before && before.depth || 0,
    pv: before?.pv || null,
    replyPv: after?.pv || null,
    loss,
    delta: move.color === 'w' ? -loss : loss, // сохранено для обратной совместимости (achievements.js)
    classification,
    critical: classification === 'mistake' || classification === 'blunder',
    informative: counts,
    decided: known && Math.abs(capBefore) >= DECIDED_EVAL && Math.abs(capAfter) >= DECIDED_EVAL,
    book: !!flags.book,
    forced: !!flags.forced,
    playedBest, missedMate, missedMateInOne, levelLoss, levelWeight,
  };
}

const MOVE_CLASS_LABELS = {
  best: 'Лучший ход',
  ok: 'Хороший ход',
  inaccuracy: 'Неточность',
  mistake: 'Ошибка',
  blunder: 'Зевок',
};
function moveVerdict(item) {
  if (!item || item.evalBefore == null || item.evalAfter == null) return null;
  if (item.classification === 'ok' && (item.playedBest || item.loss <= 10)) return 'best';
  return item.classification;
}

// «+1.4», «−0.3», «мат в 3»
function formatEval(whiteScore) {
  if (whiteScore == null) return '—';
  if (Math.abs(whiteScore) >= 90000) {
    const n = 100000 - Math.abs(whiteScore);
    const side = whiteScore > 0 ? t('белым') : t('чёрным');
    return n <= 0 ? t('мат') : t('мат {side} в {n}', { side, n });
  }
  const pawns = whiteScore / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : '−'}${Math.abs(pawns).toFixed(1)}`;
}
function moveNumberLabel(item) {
  const fullMove = parseInt((item.fenBefore || '').split(' ')[5], 10) || Math.floor(item.ply / 2) + 1;
  return item.move.color === 'w' ? `${fullMove}.` : `${fullMove}…`;
}
function uciToSan(fen, uci) {
  if (!uci) return null;
  try {
    const g = new Chess(fen);
    const mv = g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length === 5 ? uci[4] : 'q' });
    return mv ? mv.san : uci;
  } catch (e) { return uci; }
}

/* =========================================================================
   СТРЕЛКИ НА МИНИ-ДОСКЕ
   Толстая полупрозрачная стрелка с широким наконечником; ход коня рисуется
   уголком, как его и видит глаз. Вся стрелка — одна группа с общей
   прозрачностью, поэтому стык стержня и наконечника не темнеет.
   ========================================================================= */
const SVG_NS = 'http://www.w3.org/2000/svg';
const ARROW_COLORS = {
  best: '#5CB87A',
  ok: '#7FB2E5',
  inaccuracy: '#E3B341',
  mistake: '#E8873A',
  blunder: '#E05555',
  engine: '#5CB87A',
  neutral: 'var(--gold)',
};

function squareCenter(sq, flipped) {
  const file = 'abcdefgh'.indexOf(sq[0]);
  const rank = parseInt(sq[1], 10) - 1;
  const x = (file + 0.5) * 12.5;
  const y = (7 - rank + 0.5) * 12.5;
  return flipped ? { x: 100 - x, y: 100 - y } : { x, y };
}

function drawBoardArrow(svg, from, to, color, { flipped = false, opacity = 0.9, width = 1.9, dashed = false } = {}) {
  const a = squareCenter(from, flipped);
  const b = squareCenter(to, flipped);
  const df = Math.abs('abcdefgh'.indexOf(from[0]) - 'abcdefgh'.indexOf(to[0]));
  const dr = Math.abs(parseInt(from[1], 10) - parseInt(to[1], 10));
  const isKnightJump = (df === 1 && dr === 2) || (df === 2 && dr === 1);
  // Уголок коня: сначала на две клетки, потом на одну
  const points = [a];
  if (isKnightJump) points.push(dr === 2 ? { x: a.x, y: b.y } : { x: b.x, y: a.y });

  const prev = points[points.length - 1];
  const len = Math.hypot(b.x - prev.x, b.y - prev.y) || 1;
  const ux = (b.x - prev.x) / len;
  const uy = (b.y - prev.y) / len;
  const headLen = 4.4;
  const headHalf = 2.9;
  const tip = { x: b.x + ux * 1.6, y: b.y + uy * 1.6 };
  const base = { x: tip.x - ux * headLen, y: tip.y - uy * headLen };
  points.push({ x: base.x + ux * 0.6, y: base.y + uy * 0.6 }); // стержень заходит под наконечник

  const g = document.createElementNS(SVG_NS, 'g');
  g.setAttribute('class', 'board-arrow');
  g.setAttribute('opacity', String(opacity));
  g.style.color = color;

  const shaft = document.createElementNS(SVG_NS, 'polyline');
  shaft.setAttribute('points', points.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' '));
  shaft.setAttribute('fill', 'none');
  shaft.setAttribute('stroke', 'currentColor');
  shaft.setAttribute('stroke-width', String(width));
  shaft.setAttribute('stroke-linecap', 'round');
  shaft.setAttribute('stroke-linejoin', 'round');
  if (dashed) shaft.setAttribute('stroke-dasharray', '2.6 2');
  g.appendChild(shaft);

  const head = document.createElementNS(SVG_NS, 'polygon');
  const px = -uy;
  const py = ux;
  head.setAttribute('points', [
    `${tip.x.toFixed(2)},${tip.y.toFixed(2)}`,
    `${(base.x + px * headHalf).toFixed(2)},${(base.y + py * headHalf).toFixed(2)}`,
    `${(base.x - px * headHalf).toFixed(2)},${(base.y - py * headHalf).toFixed(2)}`,
  ].join(' '));
  head.setAttribute('fill', 'currentColor');
  head.setAttribute('stroke', 'currentColor');
  head.setAttribute('stroke-width', '0.8');
  head.setAttribute('stroke-linejoin', 'round');
  g.appendChild(head);

  svg.appendChild(g);
}

function highlightDetailSquares(from, to, verdict) {
  document.querySelectorAll('#moveDetailBoard [data-square]').forEach((el) => {
    el.classList.remove('md-sq-from', 'md-sq-to');
    el.removeAttribute('data-verdict');
  });
  const fromEl = document.querySelector(`#moveDetailBoard [data-square="${from}"]`);
  const toEl = document.querySelector(`#moveDetailBoard [data-square="${to}"]`);
  if (fromEl) fromEl.classList.add('md-sq-from');
  if (toEl) { toEl.classList.add('md-sq-to'); if (verdict) toEl.dataset.verdict = verdict; }
}

/* =========================================================================
   ОКНО «АНАЛИЗ ХОДА»
   ========================================================================= */
let moveDetailBoard = null;
let moveDetailToken = 0;
let moveDetailItem = null; // оценка хода, открытого сейчас (null — ещё считается)
let moveDetailNavigation = null;
// Разбор последней партии: окно хода берёт отсюда готовые оценки, а не
// пересчитывает их заново.
let lastMoveAnalysis = [];

function renderMoveDetailFacts(item) {
  const factsEl = $id('moveDetailFacts');
  const verdict = moveVerdict(item);
  if (!verdict) { factsEl.innerHTML = ''; return; }
  const bestSan = uciToSan(item.fenBefore, item.bestMove);
  const winB = Math.round(item.winBefore);
  const winA = Math.round(item.winAfter);
  const winDelta = winA - winB;
  const lossPawns = (item.loss / 100).toFixed(1);
  const accuracy = Math.round(item.accuracy);
  const isEngineBest = verdict === 'best' && bestSan === item.move.san;

  const verdictNote = item.missedMateInOne ? t('Упущен мат в один ход') : {
    best: isEngineBest ? t('Совпадает с первой линией Stockfish') : t('Почти не уступает лучшему ходу'),
    ok: t('Позиция сохранена, есть ход чуть точнее'),
    inaccuracy: t('Небольшая потеря, позиция ещё держится'),
    mistake: t('Заметно ухудшает позицию'),
    blunder: t('Резко меняет оценку партии'),
  }[verdict];

  factsEl.innerHTML = `
    <div class="md-verdict" data-verdict="${verdict}">
      <span class="md-verdict-dot" aria-hidden="true"></span>
      <div class="md-verdict-text">
        <b>${t(MOVE_CLASS_LABELS[verdict])}</b>
        <span>${escapeHtml(verdictNote)}</span>
      </div>
      <div class="md-verdict-score" title="${escapeHtml(t('Точность хода'))}"><b>${accuracy}%</b><span>${t('точность')}</span></div>
    </div>

    <div class="md-win">
      <div class="md-win-head">
        <span>${t('Шансы на победу у {side}', { side: item.move.color === 'w' ? t('белых') : t('чёрных') })}</span>
        <b>${winB}% → ${winA}% <em class="${winDelta < 0 ? 'is-down' : 'is-up'}">${winDelta > 0 ? '+' : winDelta < 0 ? '−' : '±'}${Math.abs(winDelta)}</em></b>
      </div>
      <div class="md-win-track">
        <span class="md-win-fill" style="width:${winA}%"></span>
        <span class="md-win-marker" style="left:${winB}%" title="${escapeHtml(t('до хода'))}"></span>
      </div>
    </div>

    <div class="md-tiles">
      <div class="md-tile"><span>${t('Оценка')}</span><b>${formatEval(item.evalWhiteBefore)} → ${formatEval(item.evalWhiteAfter)}</b></div>
      <div class="md-tile"><span>${t('Потеря')}</span><b>${item.loss < 5 ? t('нет') : t('{n} пешки', { n: lossPawns })}</b></div>
      <div class="md-tile md-tile-best"><span>${t('Лучший по Stockfish')}</span><b>${isEngineBest ? `${escapeHtml(item.move.san)} ✓` : escapeHtml(bestSan || '—')}</b></div>
    </div>`;
}

// chessboard.js округляет размер доски до кратного 8 пикселей, поэтому слой
// со стрелками подгоняем ровно под саму доску, а не под её контейнер.
function alignArrowLayer() {
  const svg = $id('moveDetailArrow');
  const boardEl = document.querySelector('#moveDetailBoard .board-b72b1');
  const box = svg.parentElement;
  if (!boardEl || !box) return;
  const b = boardEl.getBoundingClientRect();
  const c = box.getBoundingClientRect();
  svg.style.left = `${b.left - c.left}px`;
  svg.style.top = `${b.top - c.top}px`;
  svg.style.width = `${b.width}px`;
  svg.style.height = `${b.height}px`;
}

function drawMoveDetailArrows(item, playedMove) {
  const svg = $id('moveDetailArrow');
  svg.innerHTML = '';
  alignArrowLayer();
  const legend = $id('moveDetailLegend');
  const verdict = moveVerdict(item);
  const playedColor = verdict ? ARROW_COLORS[verdict] : ARROW_COLORS.neutral;
  const bestUci = item && item.bestMove;
  const sameAsBest = bestUci && playedMove && bestUci.slice(0, 4) === playedMove.from + playedMove.to;

  if (bestUci && !sameAsBest) {
    drawBoardArrow(svg, bestUci.slice(0, 2), bestUci.slice(2, 4), ARROW_COLORS.engine, { opacity: 0.85, width: 1.6, dashed: true });
  }
  if (playedMove) drawBoardArrow(svg, playedMove.from, playedMove.to, playedColor);
  if (playedMove) highlightDetailSquares(playedMove.from, playedMove.to, verdict);

  const rows = [];
  if (playedMove) rows.push(`<span class="md-legend-item"><i style="background:${playedColor}"></i>${t('Сыгранный ход')}</span>`);
  if (bestUci && !sameAsBest) rows.push(`<span class="md-legend-item"><i class="is-dashed" style="background:${ARROW_COLORS.engine}"></i>${t('Лучший ход')}</span>`);
  legend.innerHTML = rows.join('');
}

async function openMoveDetail(fenBefore, san, navigation = null) {
  const token = ++moveDetailToken;
  moveDetailItem = null;
  moveDetailNavigation = navigation;
  const label = navigation?.kind;
  const badgeEl = $id('moveDetailBadge');
  const sanEl = $id('moveDetailSan');
  const loadingEl = $id('moveDetailLoading');
  const factsEl = $id('moveDetailFacts');

  $id('moveDetailTitle').textContent = t('Анализ хода');
  factsEl.innerHTML = '';
  $id('moveDetailArrow').innerHTML = '';
  $id('moveDetailLegend').innerHTML = '';
  loadingEl.classList.add('hidden');
  renderMoveAiReview();
  renderMoveDetailNavigation();
  showModal('moveDetailModal');

  badgeEl.className = 'move-detail-badge';
  if (label) {
    const best = label === 'best';
    badgeEl.innerHTML = achievementIconSvg(best ? 'circle-check' : 'circle-x') +
      t(best ? 'Лучшие ходы' : 'Ошибки и неточности');
    badgeEl.classList.add('is-visible', best ? 'is-best' : 'is-worst');
  }

  const tempGame = new Chess(fenBefore);
  const playedMove = tempGame.move(san);
  const fenAfter = playedMove ? tempGame.fen() : null;
  const ply = state.fenHistory.indexOf(fenBefore);

  const sideText = fenBefore.split(' ')[1] === 'w' ? t('ход белых') : t('ход чёрных');
  const fullMove = parseInt(fenBefore.split(' ')[5], 10) || 1;
  sanEl.innerHTML = `<b>${fullMove}${fenBefore.split(' ')[1] === 'w' ? '.' : '…'} ${escapeHtml(san)}</b><span>${sideText}</span>`;

  // Позиция ДО хода: на ней видно и сыгранный ход, и то, что было лучше
  if (!moveDetailBoard) {
    moveDetailBoard = Chessboard('moveDetailBoard', {
      position: fenBefore,
      draggable: false,
      pieceTheme: pieceThemeFn,
      showNotation: true,
    });
    window.addEventListener('resize', () => {
      if (!moveDetailBoard) return;
      moveDetailBoard.resize();
      alignArrowLayer();
      // resize() перерисовывает клетки — возвращаем подсветку хода
      const mv = moveDetailItem && moveDetailItem.move;
      if (mv) highlightDetailSquares(mv.from, mv.to, moveVerdict(moveDetailItem));
    });
  } else {
    moveDetailBoard.position(fenBefore, false);
  }
  requestAnimationFrame(() => {
    if (token !== moveDetailToken || !moveDetailBoard) return;
    moveDetailBoard.resize();
    moveDetailBoard.position(fenBefore, false);
    if (playedMove) drawMoveDetailArrows(moveDetailItem, playedMove);
  });
  if (!playedMove) {
    factsEl.textContent = t('Не удалось получить анализ.');
    return;
  }

  let loader;
  try {
    let item = lastMoveAnalysis.find(m => m.fenBefore === fenBefore && m.move.san === san);
    if (!item || !item.bestMove || item.evalBefore == null || item.evalAfter == null) {
      loader = createTourLoader(loadingEl, { text: t('Stockfish изучает позицию…') });
      loadingEl.classList.remove('hidden');
      const before = await analyzePosition(fenBefore, { movetime: 220 });
      if (token !== moveDetailToken) return;
      const after = await analyzePosition(fenAfter, { movetime: 220 });
      item = buildMoveItem(playedMove, ply >= 0 ? ply : 0, fenBefore, fenAfter, before, after);
    }
    if (token !== moveDetailToken) return;

    if (!moveVerdict(item)) {
      factsEl.textContent = t('Не удалось получить анализ.');
      return;
    }
    moveDetailItem = item;
    renderMoveDetailFacts(item);
    drawMoveDetailArrows(item, playedMove);
    renderMoveAiReview();
  } catch (error) {
    if (token !== moveDetailToken) return;
    console.error('Ошибка анализа хода:', error);
    factsEl.textContent = t('Не удалось получить анализ.');
  } finally {
    loader?.destroy();
    if (token === moveDetailToken) loadingEl.classList.add('hidden');
  }
}

function renderMoveDetailNavigation() {
  const index = moveDetailNavigation?.index ?? 0;
  const count = moveDetailNavigation?.items.length ?? 0;
  $id('moveDetailNavigation').classList.toggle('hidden', count < 2);
  $id('moveDetailPrevious').disabled = index === 0;
  $id('moveDetailNext').disabled = index + 1 >= count;
  $id('moveDetailPrevious').setAttribute('aria-label', t('Предыдущий ход'));
  $id('moveDetailNext').setAttribute('aria-label', t('Следующий ход'));
  $id('moveDetailCounter').textContent = t('{current} из {total}', { current: index + 1, total: count });
}

function stepMoveDetail(offset) {
  if (!moveDetailNavigation) return;
  const { kind, items, index } = moveDetailNavigation;
  const next = index + offset;
  const item = items[next];
  if (!item) return;
  const focused = document.activeElement;
  openMoveDetail(item.fenBefore, item.move.san, { kind, items, index: next });
  if (focused?.disabled) {
    $id(offset > 0 ? 'moveDetailPrevious' : 'moveDetailNext').focus();
  }
}

/* =========================================================================
   АНАЛИЗ ПАРТИИ
   ========================================================================= */
let phase1Loader = null;
let phase1StartedAt = 0;

function startProgress(total) {
  phase1StartedAt = performance.now();
  phase1Loader = createTourLoader($id('analysisLoading'), { text: t('Подготовка анализа…') })
    .plan(100 / Math.max(1, total), 100);
}
function updateProgress(step, total) {
  if (!phase1Loader) return;
  const perStep = (performance.now() - phase1StartedAt) / step;
  phase1Loader.reach(step / total * 100)
    .plan((step + 1) / total * 100, Math.max(60, perStep))
    .setText(t('Stockfish анализирует позиции: {i} из {n}…', { i: step, n: total }));
}
function stopProgress() {
  phase1Loader?.destroy();
  phase1Loader = null;
}

let refineLoader = null;

function startRefineLoader(tasks) {
  const slot = document.querySelector('#analysisContent .analysis-refining-loader');
  refineLoader = slot ? createTourLoader(slot, { text: t('Stockfish уточняет оценки…'), compact: true }) : null;
  refineLoader?.plan(100 / tasks.length, tasks[0].movetime);
}
function stopRefineLoader() {
  if (refineLoader) refineLoader.destroy();
  refineLoader = null;
}

function avg(arr) { return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0; }

// Насколько заранее известна сила стороны: у персонажа — его заявленный
// рейтинг, у Stockfish — рейтинг выбранного уровня. У игрока — неизвестна.
function knownSideElo(color) {
  if (state.mode === 'friend' || color === state.playerColor) return null;
  if (state.mode === 'characters' && state.character) return characterGameElo();
  if (state.mode === 'ai') return aiOpponentElo();
  return null;
}

// Уровень игры в этой партии — по средней потере за ход (взвешенной: ходы
// в уже решённой позиции весят меньше, книжные и единственные ходы не идут).
// К заявленному рейтингу соперника и к рейтингу аккаунта больше не
// подтягиваем: разбор показывает, как сыграно, а заявленное — рядом.
const ELO_MIN_MOVES = 3;
const ELO_MIN_RATED_MOVES = 10; // с этого числа ходов уровень показывается в разборе
function estimateSideElo(items) {
  const counted = items.filter(m => m.informative && m.levelWeight > 0);
  const n = counted.length;
  if (n < ELO_MIN_MOVES) return { elo: null, moves: n };
  const weight = counted.reduce((sum, m) => sum + m.levelWeight, 0);
  const avgLoss = counted.reduce((sum, m) => sum + m.levelLoss * m.levelWeight, 0) / weight;
  return { elo: eloFromAvgCpl(avgLoss), avgLoss, moves: n };
}

// Точность партии — как на lichess: среднее из взвешенного по «остроте»
// позиции и гармонического среднего точностей ходов. Простое среднее
// завышало точность: десяток лёгких ходов прятал один зевок.
function gameAccuracy(items) {
  const scored = items.filter(m => m.accuracy != null && !m.book && !m.forced);
  if (!scored.length) return null;
  const wSum = scored.reduce((sum, m) => sum + (m.volatility || 1), 0);
  const weighted = scored.reduce((sum, m) => sum + m.accuracy * (m.volatility || 1), 0) / wSum;
  const harmonic = scored.length / scored.reduce((sum, m) => sum + 1 / Math.max(m.accuracy, 1), 0);
  return (weighted + harmonic) / 2;
}

// Вес хода по «остроте»: разброс шансов белых в окне вокруг хода (lichess).
function attachVolatility(items) {
  if (!items.length) return;
  const wins = [items[0].move.color === 'w' ? items[0].winBefore : 100 - items[0].winBefore];
  items.forEach(m => wins.push(m.winAfter == null ? wins[wins.length - 1] : (m.move.color === 'w' ? m.winAfter : 100 - m.winAfter)));
  const size = clamp(Math.floor(wins.length / 10), 2, 8);
  const windows = [];
  for (let i = 0; i < size - 2; i++) windows.push(wins.slice(0, size));
  for (let i = 0; i + size <= wins.length; i++) windows.push(wins.slice(i, i + size));
  items.forEach((m, i) => {
    const w = windows[Math.min(i, windows.length - 1)] || [];
    const mean = avg(w);
    const sd = Math.sqrt(avg(w.map(x => (x - mean) ** 2)));
    m.volatility = clamp(sd, 0.5, 12);
  });
}

// Какие ходы партии сыграны по дебютной книге (js/openings.js): начало
// партии совпадает с одним из вариантов книги.
function bookPliesCount(moves) {
  const sans = moves.map(m => stripSanMarks(m.san));
  let best = 0;
  for (const opening of Object.values(OPENING_BOOK)) {
    for (const line of opening.lines) {
      let k = 0;
      while (k < line.length && k < sans.length && line[k] === sans[k]) k++;
      if (k > best) best = k;
    }
  }
  return best;
}

function sideStats(items, color) {
  const own = items.filter(m => m.move.color === color);
  const counted = own.filter(m => !m.book && !m.forced);
  const count = (cls) => own.filter(m => m.classification === cls).length;
  const prior = knownSideElo(color);
  const isStockfish = state.mode === 'ai' && color !== state.playerColor;
  const est = isStockfish ? { elo: null, moves: 0 } : estimateSideElo(own);
  return {
    moves: own.length,
    accuracy: gameAccuracy(own) ?? 0,
    avgCpl: avg(counted.map(m => m.loss)),
    inaccuracies: count('inaccuracy'),
    mistakes: count('mistake'),
    blunders: count('blunder'),
    elo: est.elo,
    eloMoves: est.moves,
    knownElo: prior,
    isStockfish,
  };
}

// Ход, которым стоит гордиться: после дебюта, точный и заметно улучшивший
// положение (обычно — наказание за ошибку соперника).
const REVIEW_HIGHLIGHTS = 5;

function pickBestMoves(items) {
  const byPly = new Map(items.map(item => [item.ply, item]));
  const pool = items.filter(m => m.informative && m.classification === 'ok' && m.loss <= 25);
  const score = (m) => {
    const prevOwn = byPly.get(m.ply - 2);
    const swing = prevOwn && prevOwn.winAfter != null ? m.winAfter - prevOwn.winAfter : 0;
    const flags = m.move.flags || '';
    return swing + (flags.includes('c') ? 3 : 0) + (m.move.san.includes('+') ? 2 : 0) - m.loss * 0.05;
  };
  return pool.map(item => ({ item, value: score(item) }))
    .sort((a, b) => Number(b.item.ply >= OPENING_PLIES) - Number(a.item.ply >= OPENING_PLIES) || b.value - a.value)
    .slice(0, REVIEW_HIGHLIGHTS).map(entry => entry.item);
}

function pickWorstMoves(items) {
  const severity = (m) => m.missedMateInOne ? Math.max(m.winDrop, WIN_DROP_MISTAKE) : m.winDrop;
  return items.filter(m => m.informative && m.classification !== 'ok')
    .sort((a, b) => severity(b) - severity(a) || b.levelLoss - a.levelLoss)
    .slice(0, REVIEW_HIGHLIGHTS);
}

// Считает moveAnalysis + агрегированную статистику (Accuracy/CPL/Elo/…) по
// уже имеющемуся набору evaluations. Чистая функция без обращений к
// Stockfish — используется и для быстрого предварительного прохода, и для
// уточнённого результата после фонового доуглубления (ТЗ п.2).
function computeGameStats(fens, moves, evaluations) {
  const moveAnalysis = [];
  const bookPlies = bookPliesCount(moves);
  for (let j = 0; j < moves.length; j++) {
    if (!evaluations[j]) continue;
    const flags = { book: j < bookPlies, forced: new Chess(fens[j]).moves().length === 1 };
    moveAnalysis.push(buildMoveItem(moves[j], j, fens[j], fens[j + 1], evaluations[j], evaluations[j + 1], flags));
  }
  attachVolatility(moveAnalysis);
  const white = sideStats(moveAnalysis, 'w');
  const black = sideStats(moveAnalysis, 'b');

  // Лучший и худший ход — ходы игрока (в игре вдвоём — любой стороны)
  const mine = state.mode === 'friend' ? moveAnalysis : moveAnalysis.filter(m => m.move.color === state.playerColor);

  return {
    moveAnalysis, white, black,
    accuracyWhite: white.accuracy, accuracyBlack: black.accuracy,
    avgCplWhite: white.avgCpl, avgCplBlack: black.avgCpl,
    eloWhite: white.elo, eloBlack: black.elo,
    statsWhite: white, statsBlack: black,
    bestMoves: pickBestMoves(mine),
    worstMoves: pickWorstMoves(mine),
  };
}

// Счётчик запусков Review Analysis — если пользователь запустил новый анализ
// (или он же — «Обновить анализ») пока предыдущий ещё фоново уточнялся,
// старое фоновое уточнение узнаёт об этом (runId !== analysisRunId) и
// прекращает себя, не затирая уже более новый результат.

let analysisRunId = 0;
let gameReviewStats = null;
let reviewComments = new Map();

function resetGameReview() {
  analysisRunId++;
  moveDetailToken++;
  moveDetailItem = null;
  moveDetailNavigation = null;
  lastMoveAnalysis = [];
  gameReviewStats = null;
  reviewComments = new Map();
  stopProgress();
  stopRefineLoader();
  $id('requestAnalysisBtn').disabled = false;
  $id('analysisLoading').classList.add('hidden');
  hideModal('moveDetailModal');
  renderGameAiReview();
}

async function requestAnalysis() {
  const btn = $id('requestAnalysisBtn');
  const loading = $id('analysisLoading');
  const content = $id('analysisContent');
  const game = state.game;
  if (!game || btn.disabled) return;

  $id('analysisBlock').classList.remove('hidden');
  btn.disabled = true;
  trackGoal('analysis_request');
  const runId = ++analysisRunId;
  stopRefineLoader();

  try {
    const fens = state.fenHistory.slice();
    const moves = game.history({ verbose: true });
    if (fens.length < 2) throw new Error(t('Недостаточно ходов для анализа.'));
    const missing = [...new Set(fens)].filter(fen => !isAnalysisGoodEnough(fen));
    if (missing.length) {
      loading.classList.remove('hidden');
      startProgress(missing.length);
      await waitForEngine(3000);
      if (runId !== analysisRunId) return;
      if (!isEngineReady) throw new Error(t('Движок Stockfish не готов. Обновите страницу и попробуйте снова.'));
    }

    // Досохраняем текущую позицию и не ждём очереди старых фоновых задач.
    analysisQueue.length = 0;
    await stopBackgroundAnalysis();
    if (runId !== analysisRunId) return;

    const pending = missing.filter(fen => !isAnalysisGoodEnough(fen));
    // На холодном кэше распределяем несколько секунд поиска между позициями.
    const movetime = clamp(Math.floor(4500 / Math.max(1, pending.length)), 20, 120);
    for (const [i, fen] of pending.entries()) {
      if (runId !== analysisRunId) return;
      updateProgress(i + 1, pending.length);
      await analyzePosition(fen, { movetime });
    }
    if (runId !== analysisRunId) return;

    const evaluations = fens.map(fen => analysisCache.get(fen));
    const stats = computeGameStats(fens, moves, evaluations);
    if (!stats.moveAnalysis.length) throw new Error(t('Движок Stockfish не готов. Обновите страницу и попробуйте снова.'));
    const tasks = reviewRefinementTasks(fens, stats, state.settings.analysisMode === 'weak');
    renderAnalysis(stats, moves.length, { refining: tasks.length > 0 });
    hideConnectionBanner();

    if (tasks.length) {
      startRefineLoader(tasks);
      void refineGameAnalysis(runId, fens, moves, tasks);
    } else {
      trackGameReview(stats, fens, evaluations);
    }
  } catch (error) {
    if (runId !== analysisRunId) return;
    console.error('Ошибка анализа:', error);
    if (!gameReviewStats) content.innerHTML = '<p class="analysis-error">' + t('Не удалось получить анализ.') +
      ' ' + escapeHtml(error.message) + '</p>';
    showConnectionBanner(t('Ошибка: {error}', { error: error.message }));
  } finally {
    if (runId === analysisRunId) {
      stopProgress();
      loading.classList.add('hidden');
      btn.disabled = false;
      btn.textContent = t('Обновить анализ');
    }
  }
}

function reviewRefinementTasks(fens, stats, weakPc) {
  const baseDepth = weakPc ? ANALYSIS_TARGET.weakReviewBaseDepth : ANALYSIS_TARGET.reviewBaseDepth;
  const tasks = new Map();
  const add = (fen, minDepth, movetime) => {
    const entry = analysisCache.get(fen);
    if (!tasks.has(fen) && !isAnalysisGoodEnough(fen, minDepth) && !(entry?.score != null && !entry.bestMove)) {
      tasks.set(fen, { fen, minDepth, movetime, timeBounded: true });
    }
  };

  const critical = [...stats.worstMoves.slice(0, weakPc ? 2 : 3), ...stats.bestMoves.slice(0, 1)];
  for (const item of critical) {
    add(item.fenBefore, baseDepth + 2, weakPc ? 160 : 240);
    add(item.fenAfter, baseDepth + 1, weakPc ? 160 : 240);
  }

  const shallow = [...new Set(fens)].filter(fen => !isAnalysisGoodEnough(fen, baseDepth) && !tasks.has(fen));
  // Из оставшихся позиций берём несколько равномерно по всей партии.
  const samples = Math.min(shallow.length, weakPc ? 3 : 4);
  for (let i = 0; i < samples; i++) {
    add(shallow[Math.floor((i + 0.5) * shallow.length / samples)], baseDepth, 120);
  }
  return [...tasks.values()];
}

async function refineGameAnalysis(runId, fens, moves, tasks) {
  const deadline = performance.now() + 3000;
  try {
    for (const [i, task] of tasks.entries()) {
      if (runId !== analysisRunId) return;
      if (performance.now() >= deadline) break;
      refineLoader?.reach(i / tasks.length * 100).plan((i + 1) / tasks.length * 100, task.movetime);
      await analyzePosition(task.fen, task);
    }
    if (runId !== analysisRunId) return;
    const evaluations = fens.map(fen => analysisCache.get(fen));
    const stats = computeGameStats(fens, moves, evaluations);
    renderAnalysis(stats, moves.length);
    trackGameReview(stats, fens, evaluations);
  } catch (error) {
    console.error('Ошибка фонового уточнения анализа:', error);
    if (runId === analysisRunId) document.querySelector('#analysisContent .analysis-refining')?.classList.add('hidden');
  } finally {
    if (runId === analysisRunId) stopRefineLoader();
  }
}

function trackGameReview(stats, fens, evaluations) {
  if (state.isReview || !window.Achievements) return;
  window.Achievements.trackAnalysis({
    accuracyWhite: stats.accuracyWhite, accuracyBlack: stats.accuracyBlack,
    eloWhite: stats.eloWhite, eloBlack: stats.eloBlack,
    moveAnalysis: stats.moveAnalysis,
    evaluationsAbsoluteWhite: fens.map((fen, i) => scoreAbsoluteWhite(evaluations[i], fen)),
  });
}

function renderReviewComment(key, buttonId, outputId) {
  const entry = reviewComments.get(key);
  const button = $id(buttonId);
  const output = $id(outputId);
  button.classList.toggle('hidden', !key || !!entry?.comment);
  button.disabled = !!entry?.pending;
  const label = key === 'game' ? 'Разбор партии нейросетью · бесплатно' : 'Разбор нейросети · 1 вопрос';
  button.textContent = t(entry?.pending ? 'Нейросеть готовит разбор…' : label);
  output.textContent = entry?.comment || entry?.error || '';
  output.classList.toggle('hidden', !output.textContent);
}

function renderGameAiReview() {
  $id('gameAnalysisAi').classList.toggle('hidden', !gameReviewStats);
  renderReviewComment(gameReviewStats ? 'game' : null, 'gameAnalysisAiBtn', 'gameAnalysisComment');
}

function moveReviewKey(item) {
  return item ? 'move:' + item.fenBefore + ':' + item.move.san : null;
}

function renderMoveAiReview() {
  const key = moveDetailNavigation && moveVerdict(moveDetailItem) ? moveReviewKey(moveDetailItem) : null;
  renderReviewComment(key, 'moveDetailAiBtn', 'moveDetailComment');
}

async function requestReviewComment(key, prompt, render) {
  if (!chatSignedIn) {
    openAuthModal(t('Войдите, чтобы получить разбор нейросети.'));
    return;
  }
  const comments = reviewComments;
  const previous = comments.get(key);
  if (previous?.pending || previous?.comment) return;
  comments.set(key, { pending: true });
  render();
  try {
    const reply = await provodChat([{ role: 'user', content: prompt }], {
      temperature: 0.4, kind: key === 'game' ? 'game' : 'question', task: 'move',
    });
    const comment = stripMarkdown(reply).trim();
    comments.set(key, comment ? { comment } : { error: t('Не удалось получить комментарий.') });
  } catch (error) {
    const message = key === 'game' && error?.code === 'GAME_LIMIT_REACHED'
      ? t('Лимит игровых запросов на сегодня исчерпан. Попробуйте завтра.')
      : chatErrorMessage(error);
    comments.set(key, { error: message });
  } finally {
    if (reviewComments === comments) render();
  }
}

function requestGameAiReview() {
  const stats = gameReviewStats;
  if (!stats || !state.game) return;
  const describe = (item) => {
    const best = uciToSan(item.fenBefore, item.bestMove);
    return moveNumberLabel(item) + item.move.san + ' (' + formatEval(item.evalWhiteBefore) + ' → ' +
      formatEval(item.evalWhiteAfter) + (best ? ', лучший вариант ' + best : '') + ')';
  };
  const best = stats.bestMoves.map(describe).join(', ') || '—';
  const worst = stats.worstMoves.map(describe).join(', ') || '—';
  const prompt = [
    'Партия в шахматы (PGN): ' + state.game.pgn(),
    'Точность белых: ' + stats.accuracyWhite.toFixed(1) + '%, чёрных: ' + stats.accuracyBlack.toFixed(1) + '% по Stockfish.',
    'Лучшие ходы игрока: ' + best + '.',
    'Ошибки игрока: ' + worst + '.',
    'Коротко объясни перелом партии и одну вещь для работы над игрой ' + AI_LANGUAGE +
      '. Ссылайся на ходы из PGN и приведённые оценки. Не выдумывай варианты. 2–4 предложения, без Markdown.',
  ].join('\n');
  return requestReviewComment('game', prompt, renderGameAiReview);
}

function requestMoveAiReview() {
  const item = moveDetailItem;
  const verdict = moveVerdict(item);
  if (!moveDetailNavigation || !verdict) return;
  const prompt = buildMoveExplainPrompt({
    fenBefore: item.fenBefore, fenAfter: item.fenAfter, mv: item.move,
    bestUci: item.bestMove, bestPv: item.pv, replyPv: item.replyPv,
    evalWhiteBefore: item.evalWhiteBefore, evalWhiteAfter: item.evalWhiteAfter,
    winBefore: item.winBefore, winAfter: item.winAfter,
    verdictLabel: item.missedMateInOne ? 'Упущен мат в один ход' : MOVE_CLASS_LABELS[verdict], language: AI_LANGUAGE,
  });
  return requestReviewComment(moveReviewKey(item), prompt, renderMoveAiReview);
}

function sideTitle(color) {
  if (state.mode === 'friend') return color === 'w' ? t('Белые') : t('Чёрные');
  if (color === state.playerColor) return t('Вы');
  if (state.mode === 'characters' && state.character) return state.character.name;
  if (state.mode === 'online') return state.onlineOpponentName || t('Соперник');
  return 'Stockfish';
}

function eloCell(side) {
  if (side.isStockfish) return '<span class="muted">—</span>';
  // Для коротких партий сохраняем заявленную силу соперника, если она известна.
  if (side.elo == null || side.eloMoves < ELO_MIN_RATED_MOVES) {
    // Мало ходов, чтобы судить об уровне: у соперника с известной силой — его рейтинг
    if (side.knownElo != null) return `≈${side.knownElo}<small>${t('заявлено')}</small>`;
    return `<span class="muted">${t('мало ходов')}</span>`;
  }
  const known = side.knownElo != null ? `<small>${t('заявлено ≈{elo}', { elo: side.knownElo })}</small>` : '';
  return `≈${Math.round(side.elo / 50) * 50}${known}`;
}

function reviewSideHeading(color, side) {
  const title = escapeHtml(sideTitle(color));
  if (!side.isStockfish) return title;
  const difficulty = currentAiLevel().max
    ? t('Максимальная сложность')
    : t('Сложность {elo}', { elo: side.knownElo });
  return `${title}<small>${escapeHtml(difficulty)}</small>`;
}

function moveCardHtml(kind, items) {
  const title = t(kind === 'best' ? 'Лучшие ходы' : 'Ошибки и неточности');
  const preview = items.map(m => moveNumberLabel(m) + m.move.san).join(' · ');
  return `<button type="button" class="move-card move-card-${kind}" data-review-kind="${kind}">
    <span class="move-card-icon">${achievementIconSvg(kind === 'best' ? 'circle-check' : 'circle-x')}</span>
    <span class="move-card-text"><span>${title}</span><small>${escapeHtml(preview)}</small></span>
    <span class="move-card-san" title="${escapeHtml(t('{n} в подборке', { n: items.length }))}">${items.length}</span>
  </button>`;
}

function renderAnalysis(stats, totalPly, { refining = false } = {}) {
  gameReviewStats = stats;
  lastMoveAnalysis = stats.moveAnalysis;
  const content = $id('analysisContent');
  const first = state.mode === 'friend' ? 'w' : state.playerColor;
  const second = first === 'w' ? 'b' : 'w';
  const side = { w: stats.white, b: stats.black };
  const A = side[first];
  const B = side[second];
  const triple = (s) => `<span class="ac-errors"><i class="is-inacc">${s.inaccuracies}</i><i class="is-mistake">${s.mistakes}</i><i class="is-blunder">${s.blunders}</i></span>`;

  let html = `<div class="analysis-compare">
    <div class="ac-row ac-head"><span>${Math.ceil(totalPly / 2)} ${plural(Math.ceil(totalPly / 2), 'ход', 'хода', 'ходов')}</span><b>${reviewSideHeading(first, A)}</b><b>${reviewSideHeading(second, B)}</b></div>
    <div class="ac-row"><span>${t('Точность')}</span><b>${A.accuracy.toFixed(0)}%</b><b>${B.accuracy.toFixed(0)}%</b></div>
    <div class="ac-row"><span>${t('Эло за партию')}</span><b>${eloCell(A)}</b><b>${eloCell(B)}</b></div>
    <div class="ac-row"><span title="${escapeHtml(t('Средняя потеря за ход, в сотых долях пешки (CPL)'))}">${t('Средняя потеря')}</span><b>${A.avgCpl.toFixed(0)}</b><b>${B.avgCpl.toFixed(0)}</b></div>
    <div class="ac-row"><span>${t('Неточности · ошибки · зевки')}</span><b>${triple(A)}</b><b>${triple(B)}</b></div>
  </div>`;

  if (stats.bestMoves.length || stats.worstMoves.length) {
    html += `<div class="move-cards">${stats.bestMoves.length ? moveCardHtml('best', stats.bestMoves) : ''}
      ${stats.worstMoves.length ? moveCardHtml('worst', stats.worstMoves) : ''}</div>`;
  }

  if (refining) {
    html += `<div class="analysis-disclaimer analysis-refining"><span>${t('Перепроверяем ключевые ходы.')}</span><div class="analysis-refining-loader"></div></div>`;
  }
  html += `<p class="analysis-disclaimer">${t('Эло за партию — приблизительная оценка по качеству ходов. Рейтинг аккаунта зависит от результата и силы соперника.')}</p>`;
  const focusedKind = content.contains(document.activeElement) ? document.activeElement.dataset.reviewKind : null;
  content.innerHTML = html;

  content.querySelectorAll('.move-card').forEach(card => {
    card.addEventListener('click', () => {
      const kind = card.dataset.reviewKind;
      const items = kind === 'best' ? stats.bestMoves : stats.worstMoves;
      const [item] = items;
      openMoveDetail(item.fenBefore, item.move.san, { kind, items, index: 0 });
      if (kind === 'best' && window.Achievements && !state.isReview) window.Achievements.trackBestMoveView();
    });
    if (card.dataset.reviewKind === focusedKind) card.focus({ preventScroll: true });
  });
  renderGameAiReview();
}

$id('requestAnalysisBtn').addEventListener('click', requestAnalysis);
$id('gameAnalysisAiBtn').addEventListener('click', requestGameAiReview);
$id('moveDetailAiBtn').addEventListener('click', requestMoveAiReview);
$id('moveDetailPrevious').addEventListener('click', () => stepMoveDetail(-1));
$id('moveDetailNext').addEventListener('click', () => stepMoveDetail(1));
$id('moveDetailModal').addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  if (!moveDetailNavigation || moveDetailNavigation.items.length < 2) return;
  event.preventDefault();
  event.stopPropagation();
  stepMoveDetail(event.key === 'ArrowLeft' ? -1 : 1);
});

;
// js/share.js
// «Поделиться»: ссылка на персонажа (chesai.ru/?c=<id>) и картинка с итогом партии.
// Профиль персонажа хранится в Supabase (таблица shared_characters): по ссылке его
// видит и гость, а сыграть можно после входа — тогда карточка откроется снова.
'use strict';

// Внутри VK ссылки ведут в мини-приложение (см. js/vk.js)
const SHARE_BASE_URL = appHomeLink();
const SHARE_ID_RE = /^[0-9a-f]{10}$/;
const PENDING_SHARED_CHAR_KEY = 'chessPendingSharedChar';

/* =========================================================================
   ОБЩЕЕ: системное меню «Поделиться» или копирование ссылки
   ========================================================================= */

// Возвращает 'shared' | 'copied' | 'cancelled' | 'blocked' | 'failed'.
// 'blocked' — браузер (чаще Safari) не дал открыть меню: от нажатия прошло слишком много
// времени, пока мы готовили ссылку или картинку. Повторное нажатие сработает сразу.
async function shareOrCopy({ title, text, url, files }) {
  if (IS_VK) return vkShare({ url, files });
  const data = { title, text, url };
  if (files && navigator.canShare?.({ files })) data.files = files;
  if (navigator.share && (!files || data.files)) {
    try {
      await navigator.share(data);
      return 'shared';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelled';
      if (e && e.name === 'NotAllowedError') return 'blocked';
      // Отказ системы (нет жеста, неподдерживаемые данные) — переходим к копированию
    }
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`.trim());
    return 'copied';
  } catch (e) {
    return 'failed';
  }
}

function setBusy(btn, busy) {
  btn.disabled = busy;
  btn.classList.toggle('is-busy', busy);
}

/* =========================================================================
   ССЫЛКА НА ПЕРСОНАЖА
   ========================================================================= */

function sharedCharacterUrl(id) {
  return appLink('c', id);
}

// То, что храним в базе: только исходные поля, производные пересчитает normalize.
function characterShareProfile(c) {
  const { shareId, openings, ...profile } = c;
  return profile;
}

// Профиль из базы (или из sessionStorage) мог быть подделан — пропускаем через ту же
// нормализацию, что и ответ нейросети: обрезка строк, рамки чисел, дебюты из книги.
function normalizeSharedCharacter(raw, shareId) {
  const p = raw && typeof raw === 'object' ? raw : {};
  const rep = p.repertoire && typeof p.repertoire === 'object' ? p.repertoire : {};
  const profile = normalizeCharacterProfile(
    { ...p, white: rep.w, defenses: [rep.e4, rep.d4] },
    { type: 'desc', value: '' },
  );
  if (shareId) profile.shareId = shareId;
  return profile;
}

// Сохраняет персонажа и возвращает id ссылки. Один персонаж — одна ссылка.
async function ensureCharacterShareId(c) {
  if (c.shareId) return c.shareId;
  const { data, error } = await sb.from('shared_characters')
    .insert({ profile: characterShareProfile(c) })
    .select('id')
    .single();
  if (error || !data) throw error || new Error('no id');
  c.shareId = data.id;
  return data.id;
}

function countSharedCharacterPlay(id) {
  sb.rpc('count_shared_character_play', { p_id: id }).then(() => {}, () => {});
}

function showSharedCharacterCard(profile) {
  state.character = profile;
  charState.fromLink = true;
  charState.fromHome = false;
  charState.lastInput = null;
  hideModal('characterSetupModal');
  $id('charCardError').classList.add('hidden');
  renderCharacterCard(profile);
  setCharCardLoading(false);
  showModal('characterCardModal');
}

// chesai.ru/?c=<id> — открываем карточку персонажа поверх главного экрана.
async function openSharedCharacterFromUrl() {
  const params = new URLSearchParams(location.search);
  const id = params.get('c');
  if (id === null) return;
  params.delete('c');
  const rest = params.toString();
  history.replaceState(history.state, '', location.pathname + (rest ? `?${rest}` : '') + location.hash);
  if (!SHARE_ID_RE.test(id)) { showToast(t('Ссылка на персонажа повреждена')); return; }

  const token = ++charGenToken;
  charState.fromLink = true;
  $id('charCardRegenBtn').classList.add('hidden');
  const loadingText = $id('characterCardLoading');
  loadingText.textContent = t('Загружаем персонажа…');
  $id('charCardError').classList.add('hidden');
  setCharCardLoading(true);
  showModal('characterCardModal');
  const { data, error } = await sb.from('shared_characters').select('profile').eq('id', id).maybeSingle();
  if (token !== charGenToken) return;
  loadingText.textContent = '';
  if (error || !data) {
    hideModal('characterCardModal');
    showToast(t('Персонаж по ссылке не найден'));
    return;
  }
  trackGoal('character_link_open');
  showSharedCharacterCard(normalizeSharedCharacter(data.profile, id));
}

/* ---- Гость и персонажи: вход в последний момент ----
   Гость нажал «Играть» на карточке (готовый, свой или по ссылке) → вошёл →
   партия начинается сама. Гость нажал «Создать персонажа» → вошёл → создание
   продолжается. sessionStorage переживает переход на VK/Google и обратно.
   Закрыл окно входа, не войдя, — забываем, чтобы позже вход не начал партию сам. */
const PENDING_CHAR_CREATE_KEY = 'chessPendingCharCreate';

function rememberPendingSharedCharacter() {
  const pending = { profile: state.character, fromLink: Boolean(charState.fromLink), lastInput: charState.lastInput, play: true };
  try { sessionStorage.setItem(PENDING_SHARED_CHAR_KEY, JSON.stringify(pending)); } catch (e) { /* без хранилища */ }
}
function rememberPendingCharacterCreate(input) {
  try { sessionStorage.setItem(PENDING_CHAR_CREATE_KEY, JSON.stringify(input)); } catch (e) { /* без хранилища */ }
}
function forgetPendingCharacterActions() {
  try { sessionStorage.removeItem(PENDING_SHARED_CHAR_KEY); sessionStorage.removeItem(PENDING_CHAR_CREATE_KEY); } catch (e) { /* нет хранилища */ }
}
function takeSessionJson(key) {
  let raw = null;
  try { raw = sessionStorage.getItem(key); sessionStorage.removeItem(key); } catch (e) { /* нет хранилища */ }
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

function resumePendingSharedCharacter() {
  if (!chatSignedIn) return;
  resumePendingCharacterCreate();
  const parsed = takeSessionJson(PENDING_SHARED_CHAR_KEY);
  if (!parsed) return;
  // Раньше здесь лежал сам профиль, теперь — { profile, fromLink, lastInput, play }
  const raw = parsed.profile && typeof parsed.profile === 'object' ? parsed.profile : parsed;
  const shareId = SHARE_ID_RE.test(raw?.shareId) ? raw.shareId : null;
  hideModal('authModal');
  hideModal('characterSetupModal');
  showSharedCharacterCard(normalizeSharedCharacter(raw, shareId));
  charState.fromLink = parsed.profile ? Boolean(parsed.fromLink) : true;
  const input = parsed.lastInput;
  if (input && ['name', 'desc'].includes(input.type) && typeof input.value === 'string') {
    charState.lastInput = { type: input.type, value: input.value.slice(0, 500) };
  }
  if (parsed.play) $id('charCardPlayBtn').click();
}

function resumePendingCharacterCreate() {
  const input = takeSessionJson(PENDING_CHAR_CREATE_KEY);
  if (!input || !['name', 'desc'].includes(input.type) || typeof input.value !== 'string' || !input.value.trim()) return;
  const value = input.value.trim().slice(0, input.type === 'name' ? 60 : 500);
  hideModal('authModal');
  // Возвращаем введённое в форму и жмём «Создать» — дальше обычный путь
  openCharacterSetup();
  setCharTab(input.type);
  $id(input.type === 'name' ? 'charNameInput' : 'charDescInput').value = value;
  $id('charCreateBtn').click();
}

['authCloseBtn', 'authLoginCancelBtn', 'authRegisterCancelBtn'].forEach((id) => {
  $id(id)?.addEventListener('click', forgetPendingCharacterActions);
});
$id('authModal')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) forgetPendingCharacterActions(); });

$id('charCardShareBtn').addEventListener('click', async () => {
  const c = state.character;
  if (!c) return;
  playSound('ui');
  const btn = $id('charCardShareBtn');
  setBusy(btn, true);
  try {
    const id = await ensureCharacterShareId(c);
    const outcome = await shareOrCopy({
      title: t('{name} — шахматы на chesai', { name: c.name }),
      text: t('Сыграй в шахматы с персонажем «{name}» (≈{elo} Elo) — им управляет нейросеть.', { name: c.name, elo: c.elo }),
      url: sharedCharacterUrl(id),
    });
    if (outcome === 'copied') showToast(t('Ссылка на персонажа скопирована'));
    else if (outcome === 'blocked') showToast(t('Ссылка готова — нажмите «Поделиться» ещё раз'));
    else if (outcome === 'failed') showToast(t('Не удалось поделиться ссылкой'));
    if (outcome === 'shared' || outcome === 'copied') trackGoal('character_share', { via: outcome });
  } catch (e) {
    console.error('Не удалось сохранить персонажа для ссылки:', e);
    showToast(chatSignedIn ? t('Не удалось создать ссылку. Попробуйте ещё раз') : t('Войдите, чтобы делиться персонажами'));
  } finally {
    setBusy(btn, false);
  }
});

/* =========================================================================
   КАРТИНКА С ИТОГОМ ПАРТИИ
   1080×1350 (4:5) — подходит для историй, ленты VK и Telegram.
   ========================================================================= */
const CARD_W = 1080;
const CARD_H = 1350;

function cssVar(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Перенос по словам; лишнее обрезаем многоточием на последней строке.
function wrapLines(ctx, text, maxWidth, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const probe = line ? `${line} ${word}` : word;
    if (ctx.measureText(probe).width <= maxWidth || !line) { line = probe; continue; }
    lines.push(line);
    line = word;
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines && line) lines.push(line);
  else if (line && lines.length === maxLines) {
    let last = lines[maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last.trimEnd()}…`;
  }
  return lines;
}

function fitFont(ctx, text, weight, size, family, maxWidth, minSize) {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (s > minSize && ctx.measureText(text).width > maxWidth) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${family}`;
  }
  return s;
}

async function drawBoard(ctx, fen, orientation, x, y, size) {
  const sq = size / 8;
  const light = '#F0E7D8';
  const dark = '#9C7B54';
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 16;
  roundRectPath(ctx, x, y, size, size, 22);
  ctx.fillStyle = dark;
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRectPath(ctx, x, y, size, size, 22);
  ctx.clip();
  const rows = fen.split(' ')[0].split('/');
  const pieces = [];
  for (let r = 0; r < 8; r++) {
    let f = 0;
    for (const ch of rows[r]) {
      if (/\d/.test(ch)) { f += Number(ch); continue; }
      pieces.push({ r, f, code: (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase() });
      f++;
    }
  }
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      ctx.fillStyle = (r + f) % 2 === 0 ? light : dark;
      ctx.fillRect(x + f * sq, y + r * sq, sq, sq);
    }
  }
  const codes = [...new Set(pieces.map(p => p.code))];
  const images = {};
  await Promise.all(codes.map(async code => { images[code] = await loadImage(pieceThemeFn(code)); }));
  for (const p of pieces) {
    const col = orientation === 'b' ? 7 - p.f : p.f;
    const row = orientation === 'b' ? 7 - p.r : p.r;
    ctx.drawImage(images[p.code], x + col * sq, y + row * sq, sq, sq);
  }
  ctx.restore();
}

// Что написать на карточке и в подписи: заголовок, соперник, текст для мессенджера.
function describeResultForShare(rec) {
  const title = $id('resultTitle').textContent.trim() || t('Партия окончена');
  const moves = rec.moves || 0;
  const movesText = `${moves} ${plural(moves, 'ход', 'хода', 'ходов')}`;
  let opponent = '';
  let text;
  if (rec.mode === 'characters' && rec.opponent) {
    opponent = t('Соперник: {name} · ≈{elo} Elo', { name: rec.opponent, elo: rec.opponent_elo });
    text = rec.result === 'win'
      ? t('Победа над персонажем «{name}» за {moves}! Сможешь так же?', { name: rec.opponent, moves: movesText })
      : rec.result === 'loss'
        ? t('Персонаж «{name}» оказался сильнее. Попробуй обыграть его сам:', { name: rec.opponent })
        : t('Ничья с персонажем «{name}». Сыграешь лучше?', { name: rec.opponent });
  } else if (rec.mode === 'ai') {
    opponent = t('Соперник: Stockfish · ≈{elo} Elo', { elo: rec.opponent_elo });
    text = rec.result === 'win'
      ? t('Обыграл(а) Stockfish (≈{elo} Elo) за {moves}! Сможешь так же?', { elo: rec.opponent_elo, moves: movesText })
      : rec.result === 'loss'
        ? t('Stockfish (≈{elo} Elo) снова сильнее. Попробуй сам:', { elo: rec.opponent_elo })
        : t('Ничья со Stockfish (≈{elo} Elo). Сыграешь лучше?', { elo: rec.opponent_elo });
  } else if (rec.mode === 'online' && rec.opponent) {
    opponent = t('Соперник: {name}', { name: rec.opponent });
    text = rec.result === 'win'
      ? t('Победа в шахматы над {name} за {moves}! Сыграем?', { name: rec.opponent, moves: movesText })
      : t('Сыграли партию в шахматы с {name} на chesai — сыграй и ты:', { name: rec.opponent });
  } else {
    opponent = t('Партия вдвоём');
    text = t('Сыграли партию в шахматы на chesai — попробуй и ты:');
  }
  return { title, opponent, text };
}

async function buildResultCard(rec) {
  const display = cssVar('--font-display', 'Georgia, serif');
  const body = cssVar('--font-body', 'sans-serif');
  try {
    await Promise.all([
      document.fonts.load(`700 96px ${display}`),
      document.fonts.load(`600 36px ${body}`),
      document.fonts.load(`700 56px ${body}`),
    ]);
  } catch (e) { /* шрифты не загрузились — нарисуем запасными */ }
  const accent = cssVar('--accent', '#AD8A4E');
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  const muted = 'rgba(240, 231, 216, 0.6)';
  const textColor = '#F4EEE4';
  const pad = 80;

  // Фон: тёмный с мягким свечением акцента сверху
  const bg = ctx.createLinearGradient(0, 0, 0, CARD_H);
  bg.addColorStop(0, '#1d1b18');
  bg.addColorStop(1, '#101010');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  const glow = ctx.createRadialGradient(CARD_W / 2, 120, 40, CARD_W / 2, 120, 700);
  glow.addColorStop(0, `${accent}55`);
  glow.addColorStop(1, `${accent}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const { title, opponent } = describeResultForShare(rec);
  const quote = rec.mode === 'characters' && !$id('characterResultBlock').classList.contains('hidden')
    ? lastCharacterResult?.comment : '';

  // Шапка
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = textColor;
  ctx.font = `700 54px ${display}`;
  ctx.fillText('chesai', pad, 120);
  ctx.textAlign = 'right';
  ctx.fillStyle = muted;
  ctx.font = `500 28px ${body}`;
  ctx.fillText(t('шахматы против нейросети'), CARD_W - pad, 112);

  // Итог
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = `700 30px ${body}`;
  ctx.fillText($id('resultEyebrow').textContent.toUpperCase(), CARD_W / 2, 215);
  ctx.fillStyle = textColor;
  fitFont(ctx, title, 700, 100, display, CARD_W - pad * 2, 60);
  ctx.fillText(title, CARD_W / 2, 320);
  ctx.fillStyle = muted;
  fitFont(ctx, opponent, 600, 36, body, CARD_W - pad * 2, 24);
  ctx.fillText(opponent, CARD_W / 2, 380);

  // Доска: с цитатой персонажа — поменьше, чтобы реплика поместилась
  const boardSize = quote ? 480 : 600;
  const boardY = 425;
  const fen = state.game ? state.game.fen() : 'start';
  await drawBoard(ctx, fen === 'start' ? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR' : fen,
    rec.player_color, (CARD_W - boardSize) / 2, boardY, boardSize);

  // Цифры партии
  const statsY = boardY + boardSize + (quote ? 78 : 110);
  const stats = [
    [String(rec.moves || 0), $id('resultStatMoves').nextElementSibling.textContent],
    [formatTime(rec.duration_sec || 0), t('длилась партия')],
    [$id('resultStatCaptured').textContent, $id('resultStatCaptured').nextElementSibling.textContent],
  ];
  const colW = (CARD_W - pad * 2) / 3;
  stats.forEach(([value, label], i) => {
    const cx = pad + colW * i + colW / 2;
    ctx.fillStyle = textColor;
    ctx.font = `700 56px ${body}`;
    ctx.fillText(value, cx, statsY);
    ctx.fillStyle = muted;
    ctx.font = `500 26px ${body}`;
    ctx.fillText(label, cx, statsY + 40);
  });

  // Реплика персонажа
  if (quote) {
    const boxY = statsY + 70;
    const boxH = 165;
    roundRectPath(ctx, pad, boxY, CARD_W - pad * 2, boxH, 24);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.font = `italic 500 32px ${body}`;
    const lines = wrapLines(ctx, `«${quote}»`, CARD_W - pad * 2 - 72, 3);
    ctx.fillStyle = textColor;
    const lineH = 42;
    const firstY = boxY + boxH / 2 - ((lines.length - 1) * lineH) / 2 + 11;
    lines.forEach((l, i) => ctx.fillText(l, CARD_W / 2, firstY + i * lineH));
  }

  // Призыв
  ctx.fillStyle = accent;
  ctx.font = `700 36px ${body}`;
  ctx.fillText(t('Сыграй сам → chesai.ru'), CARD_W / 2, CARD_H - 62);

  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Готовая картинка последней партии: повторное нажатие не рисует её заново.
let resultShareCache = null;

$id('resultShareBtn').addEventListener('click', async () => {
  const rec = lastGameRecord;
  if (!rec) return;
  playSound('ui');
  const btn = $id('resultShareBtn');
  setBusy(btn, true);
  try {
    const quoteKey = lastCharacterResult?.comment || '';
    let cached = resultShareCache && resultShareCache.rec === rec && resultShareCache.quoteKey === quoteKey
      ? resultShareCache : null;
    if (!cached) {
      // Партия с персонажем — ссылка ведёт к нему же, иначе на главную
      let url = SHARE_BASE_URL;
      if (rec.mode === 'characters' && rec.character) {
        try { url = sharedCharacterUrl(await ensureCharacterShareId(rec.character)); } catch (e) { /* поделимся главной */ }
      }
      cached = resultShareCache = { rec, quoteKey, url, blob: await buildResultCard(rec) };
    }
    const { url, blob } = cached;
    const file = blob ? new File([blob], 'chesai.png', { type: 'image/png' }) : null;
    const { text } = describeResultForShare(rec);
    const files = file ? [file] : null;
    const canShareFile = files && navigator.canShare?.({ files });
    // Внутри VK картинка уходит в историю — системный canShare там не при чём
    const outcome = await shareOrCopy({ title: 'chesai', text, url, files: (canShareFile || IS_VK) ? files : null });
    if (outcome === 'blocked') {
      showToast(t('Картинка готова — нажмите «Поделиться» ещё раз'));
    } else if (outcome === 'copied' || outcome === 'failed') {
      // На компьютере меню «Поделиться» обычно нет: сохраняем картинку, а текст со ссылкой — в буфер
      if (blob) downloadBlob(blob, 'chesai.png');
      showToast(outcome === 'copied' ? t('Картинка сохранена, текст со ссылкой скопирован') : t('Картинка сохранена'));
    }
    if (outcome !== 'cancelled' && outcome !== 'blocked') trackGoal('result_share', { via: outcome, mode: rec.mode, result: rec.result });
  } catch (e) {
    console.error('Не удалось подготовить картинку итога:', e);
    showToast(t('Не удалось поделиться результатом'));
  } finally {
    setBusy(btn, false);
  }
});

/* =========================================================================
   GIF С ПАРТИЕЙ: вся партия ход за ходом, 480×600 (4:5).
   Кадры собирает gifenc (vendor/, грузится только по нажатию). Палитра одна на
   всю гифку, а в каждом кадре кроме первого прозрачны пиксели, которые не
   изменились, — поэтому файл весит сотни килобайт, а не мегабайты.
   ========================================================================= */
const GIF_W = 480;
const GIF_H = 600;
const GIF_BOARD = 432;
const GIF_BOARD_X = (GIF_W - GIF_BOARD) / 2;
const GIF_BOARD_Y = 112;
const GIF_TOTAL_MS = 36000;        // длинные партии проигрываем быстрее, чтобы гифка не тянулась
const GIF_MOVE_MS = [250, 650];    // рамки задержки на один ход
const GIF_START_MS = 1200;
const GIF_END_MS = 3500;
const GIF_LIGHT = '#F0E7D8';
const GIF_DARK = '#9C7B54';
const GIF_LAST_MOVE = 'rgba(232, 196, 90, 0.55)';
const GIF_CHECK = 'rgba(214, 64, 52, 0.75)';

let gifencLoading = null;
function loadGifenc() {
  if (window.gifenc) return Promise.resolve(window.gifenc);
  if (!gifencLoading) {
    gifencLoading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'vendor/gifenc-1.0.3.min.js';
      s.onload = () => (window.gifenc ? resolve(window.gifenc) : reject(new Error('gifenc')));
      s.onerror = () => { gifencLoading = null; reject(new Error('gifenc не загрузился')); };
      document.head.appendChild(s);
    });
  }
  return gifencLoading;
}

// Позиции партии по PGN: начальная и после каждого полухода.
function gifPositions(pgn) {
  const source = new Chess();
  if (!pgn || !source.load_pgn(pgn)) return [];
  const replay = new Chess();
  const frames = [{ board: replay.board(), last: null, check: null, label: '' }];
  source.history({ verbose: true }).forEach((m, i) => {
    replay.move(m.san);
    const board = replay.board();
    let check = null;
    if (replay.in_check()) {
      const turn = replay.turn();
      board.forEach((row, r) => row.forEach((p, f) => { if (p && p.type === 'k' && p.color === turn) check = { r, f }; }));
    }
    const num = Math.floor(i / 2) + 1;
    frames.push({ board, last: [m.from, m.to], check, label: `${num}${m.color === 'w' ? '.' : '…'} ${m.san}` });
  });
  return frames;
}

function gifSquareXY(square, orientation, sq) {
  let f = square.charCodeAt(0) - 97;
  let r = 8 - Number(square[1]);
  if (orientation === 'b') { f = 7 - f; r = 7 - r; }
  return [GIF_BOARD_X + f * sq, GIF_BOARD_Y + r * sq];
}

function drawGifFrame(ctx, frame, opts) {
  const { images, orientation, names, display, body, accent, index, total, final } = opts;
  const sq = GIF_BOARD / 8;
  const textColor = '#F4EEE4';
  const muted = 'rgba(240, 231, 216, 0.6)';

  ctx.fillStyle = '#16140f';
  ctx.fillRect(0, 0, GIF_W, GIF_H);

  // Шапка: логотип, номер хода, кто с кем играет
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = textColor;
  ctx.font = `700 30px ${display}`;
  ctx.fillText('chesai', GIF_BOARD_X, 46);
  ctx.textAlign = 'right';
  ctx.fillStyle = muted;
  ctx.font = `600 18px ${body}`;
  ctx.fillText(index ? t('Ход {n} из {total}', { n: Math.ceil(index / 2), total: Math.ceil(total / 2) }) : t('Начало партии'), GIF_W - GIF_BOARD_X, 44);
  ctx.textAlign = 'center';
  ctx.fillStyle = textColor;
  const vs = `${names.w}  —  ${names.b}`;
  fitFont(ctx, vs, 600, 20, body, GIF_BOARD, 13);
  ctx.fillText(vs, GIF_W / 2, 88);

  // Доска
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      ctx.fillStyle = (r + f) % 2 === 0 ? GIF_LIGHT : GIF_DARK;
      ctx.fillRect(GIF_BOARD_X + f * sq, GIF_BOARD_Y + r * sq, sq, sq);
    }
  }
  if (frame.last) {
    ctx.fillStyle = GIF_LAST_MOVE;
    frame.last.forEach(square => {
      const [x, y] = gifSquareXY(square, orientation, sq);
      ctx.fillRect(x, y, sq, sq);
    });
  }
  frame.board.forEach((row, r) => row.forEach((p, f) => {
    if (!p) return;
    const col = orientation === 'b' ? 7 - f : f;
    const rr = orientation === 'b' ? 7 - r : r;
    const x = GIF_BOARD_X + col * sq;
    const y = GIF_BOARD_Y + rr * sq;
    if (frame.check && frame.check.r === r && frame.check.f === f) {
      const g = ctx.createRadialGradient(x + sq / 2, y + sq / 2, 2, x + sq / 2, y + sq / 2, sq * 0.6);
      g.addColorStop(0, GIF_CHECK);
      g.addColorStop(1, 'rgba(214, 64, 52, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, sq, sq);
    }
    ctx.drawImage(images[p.color + p.type.toUpperCase()], x, y, sq, sq);
  }));

  // Подвал: последний ход или итог партии
  const footY = GIF_BOARD_Y + GIF_BOARD + 46;
  if (final) {
    const bandH = 120;
    const bandY = GIF_BOARD_Y + (GIF_BOARD - bandH) / 2;
    ctx.fillStyle = 'rgba(16, 14, 11, 0.82)';
    ctx.fillRect(GIF_BOARD_X, bandY, GIF_BOARD, bandH);
    ctx.fillStyle = textColor;
    fitFont(ctx, final, 700, 46, display, GIF_BOARD - 40, 24);
    ctx.fillText(final, GIF_W / 2, bandY + 62);
    ctx.fillStyle = accent;
    ctx.font = `700 20px ${body}`;
    ctx.fillText(t('Сыграй сам → chesai.ru'), GIF_W / 2, bandY + 96);
  }
  ctx.fillStyle = final ? muted : accent;
  ctx.font = `700 24px ${body}`;
  ctx.fillText(final ? 'chesai.ru' : (frame.label || t('Партия начинается')), GIF_W / 2, footY);
}

const nextTick = () => new Promise(resolve => setTimeout(resolve, 0));

// Общая подготовка для GIF и MP4: позиции, шрифты, картинки фигур и холст.
// draw(i, final) рисует кадр i на canvas; final — плашка итога на последнем кадре.
async function prepareGameFrames(rec) {
  const frames = gifPositions(rec.pgn);
  if (frames.length < 2) throw new Error('нет ходов');
  const display = cssVar('--font-display', 'Georgia, serif');
  const body = cssVar('--font-body', 'sans-serif');
  try {
    await Promise.all([document.fonts.load(`700 46px ${display}`), document.fonts.load(`700 24px ${body}`)]);
  } catch (e) { /* нарисуем запасными шрифтами */ }
  const images = {};
  await Promise.all(['w', 'b'].flatMap(c => ['P', 'N', 'B', 'R', 'Q', 'K'].map(async p => {
    images[c + p] = await loadImage(pieceThemeFn(c + p));
  })));

  const canvas = document.createElement('canvas');
  canvas.width = GIF_W;
  canvas.height = GIF_H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const opts = {
    images, display, body,
    orientation: rec.player_color === 'b' ? 'b' : 'w',
    names: gameSideNames(rec),
    accent: cssVar('--accent', '#AD8A4E'),
    total: frames.length - 1,
  };
  const finalTitle = describeResultForShare(rec).title;
  const draw = (i, final = '') => drawGifFrame(ctx, frames[i], { ...opts, index: i, final });
  const moveMs = clamp(Math.round(GIF_TOTAL_MS / (frames.length - 1)), GIF_MOVE_MS[0], GIF_MOVE_MS[1]);
  return { frames, canvas, ctx, draw, finalTitle, moveMs };
}

async function buildGameGif(rec) {
  const { GIFEncoder, quantize, applyPalette } = await loadGifenc();
  const { frames, ctx, draw, finalTitle, moveMs } = await prepareGameFrames(rec);
  const render = (i, final = '') => {
    draw(i, final);
    return ctx.getImageData(0, 0, GIF_W, GIF_H).data;
  };

  // Палитра по трём кадрам: начало, середина и финал с плашкой итога
  const samples = [render(0), render(Math.floor(frames.length / 2)), render(frames.length - 1, finalTitle)];
  const sample = new Uint8ClampedArray(samples.reduce((n, s) => n + s.length, 0));
  samples.reduce((offset, s) => { sample.set(s, offset); return offset + s.length; }, 0);
  const palette = quantize(sample, 255);
  const transparentIndex = palette.length;
  palette.push([0, 0, 0]);

  const gif = GIFEncoder();
  let prev = null;
  const writeFrame = (data, delay) => {
    const index = applyPalette(data, palette);
    if (!prev) {
      gif.writeFrame(index, GIF_W, GIF_H, { palette, delay, repeat: 0 });
    } else {
      const diff = new Uint8Array(index.length);
      for (let p = 0; p < index.length; p++) diff[p] = index[p] === prev[p] ? transparentIndex : index[p];
      gif.writeFrame(diff, GIF_W, GIF_H, { delay, transparent: true, transparentIndex, dispose: 1 });
    }
    prev = index;
  };
  for (let i = 0; i < frames.length; i++) {
    writeFrame(render(i), i === 0 ? GIF_START_MS : moveMs);
    if (i % 4 === 3) await nextTick(); // не замораживаем интерфейс
  }
  writeFrame(render(frames.length - 1, finalTitle), GIF_END_MS);
  gif.finish();
  return new Blob([gif.bytes()], { type: 'image/gif' });
}

/* =========================================================================
   MP4 С ПАРТИЕЙ — для отправки в мессенджеры.
   Telegram, WhatsApp и VK, получив GIF через системное меню «Поделиться»,
   часто отправляют его как обычную картинку — остаётся один кадр. Короткое
   видео без звука они показывают как анимацию. Кодирует WebCodecs (H.264),
   в контейнер собирает mp4-muxer (vendor/, грузится по нажатию). Где
   VideoEncoder нет, остаётся GIF.
   ========================================================================= */
const VIDEO_CODECS = ['avc1.42001f', 'avc1.4d001f', 'avc1.640028']; // H.264 Baseline, Main, High
const VIDEO_KEYFRAME_EVERY = 20;

let mp4MuxerLoading = null;
function loadMp4Muxer() {
  if (window.Mp4Muxer) return Promise.resolve(window.Mp4Muxer);
  if (!mp4MuxerLoading) {
    mp4MuxerLoading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'vendor/mp4-muxer-5.2.2.js';
      s.onload = () => (window.Mp4Muxer ? resolve(window.Mp4Muxer) : reject(new Error('mp4-muxer')));
      s.onerror = () => { mp4MuxerLoading = null; reject(new Error('mp4-muxer не загрузился')); };
      document.head.appendChild(s);
    });
  }
  return mp4MuxerLoading;
}

async function pickVideoConfig() {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  for (const codec of VIDEO_CODECS) {
    const config = { codec, width: GIF_W, height: GIF_H, bitrate: 1_200_000, framerate: 30, avc: { format: 'avc' } };
    try {
      const support = await VideoEncoder.isConfigSupported(config);
      if (support.supported) return support.config;
    } catch (e) { /* пробуем следующий профиль */ }
  }
  return null;
}

// Возвращает Blob с MP4 или null, если браузер не умеет кодировать видео.
async function buildGameVideo(rec) {
  const config = await pickVideoConfig();
  if (!config) return null;
  const { Muxer, ArrayBufferTarget } = await loadMp4Muxer();
  const { frames, canvas, draw, finalTitle, moveMs } = await prepareGameFrames(rec);

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({ target, video: { codec: 'avc', width: GIF_W, height: GIF_H }, fastStart: 'in-memory' });
  let encodeError = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => { encodeError = e; },
  });
  encoder.configure(config);

  // Кадр держится столько же, сколько в гифке: метка времени и длительность в микросекундах
  let timeMs = 0;
  let count = 0;
  const addFrame = async (durationMs) => {
    const frame = new VideoFrame(canvas, { timestamp: timeMs * 1000, duration: durationMs * 1000 });
    encoder.encode(frame, { keyFrame: count % VIDEO_KEYFRAME_EVERY === 0 });
    frame.close();
    timeMs += durationMs;
    count++;
    if (encoder.encodeQueueSize > 8) await new Promise(resolve => encoder.addEventListener('dequeue', resolve, { once: true }));
  };
  try {
    for (let i = 0; i < frames.length; i++) {
      draw(i);
      await addFrame(i === 0 ? GIF_START_MS : moveMs);
      if (encodeError) throw encodeError;
    }
    // mp4-muxer даёт последнему кадру длительность предыдущего, а не его собственную.
    // Поэтому финал кладём двумя одинаковыми кадрами по половине: второй унаследует
    // длительность первого, и плашка с итогом провисит весь GIF_END_MS.
    draw(frames.length - 1, finalTitle);
    await addFrame(GIF_END_MS / 2);
    await addFrame(GIF_END_MS / 2);
    await encoder.flush();
    if (encodeError) throw encodeError;
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
  muxer.finalize();
  return new Blob([target.buffer], { type: 'video/mp4' });
}

let resultGifCache = null;

// Видео — для меню «Поделиться», гифка — для скачивания и как запасной вариант
async function getResultAnimation(rec, kind) {
  if (!resultGifCache || resultGifCache.rec !== rec) resultGifCache = { rec };
  const cache = resultGifCache;
  if (kind === 'video') {
    if (!('video' in cache)) {
      try { cache.video = await buildGameVideo(rec); } catch (e) {
        console.warn('Не удалось собрать MP4, отправим GIF:', e);
        cache.video = null;
      }
    }
    if (cache.video) return { blob: cache.video, name: 'chesai-partiya.mp4' };
  }
  if (!cache.gif) cache.gif = await buildGameGif(rec);
  return { blob: cache.gif, name: 'chesai-partiya.gif' };
}

$id('resultGifBtn').addEventListener('click', async () => {
  const rec = lastGameRecord;
  if (!rec) return;
  playSound('ui');
  if (!rec.moves) { showToast(t('В партии не было ходов — показывать нечего')); return; }
  const btn = $id('resultGifBtn');
  setBusy(btn, true);
  try {
    const cached = resultGifCache && resultGifCache.rec === rec;
    if (!cached) showToast(t('Собираем гифку с партией…'));
    // Меню «Поделиться» с файлами есть в основном на телефонах — там отправляем видео
    const probe = new File([''], 'probe.mp4', { type: 'video/mp4' });
    const canShareVideo = !!navigator.canShare?.({ files: [probe] });
    const { blob, name } = await getResultAnimation(rec, canShareVideo ? 'video' : 'gif');
    const file = new File([blob], name, { type: blob.type });
    const { text } = describeResultForShare(rec);
    const outcome = navigator.canShare?.({ files: [file] })
      ? await shareOrCopy({ title: 'chesai', text, url: SHARE_BASE_URL, files: [file] })
      : 'download';
    if (outcome === 'blocked') {
      showToast(t('Гифка готова — нажмите ещё раз'));
    } else if (outcome === 'download' || outcome === 'copied' || outcome === 'failed') {
      downloadBlob(blob, name);
      showToast(t('Гифка с партией сохранена'));
    }
    if (outcome !== 'cancelled' && outcome !== 'blocked') trackGoal('result_gif', { via: outcome, mode: rec.mode });
  } catch (e) {
    console.error('Не удалось собрать GIF:', e);
    showToast(t('Не удалось собрать гифку'));
  } finally {
    setBusy(btn, false);
  }
});
// Внутри VK файл не скачать, а в историю уходит только картинка — кнопку прячем
if (IS_VK) $id('resultGifBtn').classList.add('hidden');

;
// js/push.js
// Push-уведомления и серия дней.
//  - подписка браузера сохраняется в Supabase (save_push_subscription), рассылает
//    функция push-send раз в час: реванш от персонажа, партии по ссылке, серия под угрозой;
//  - разрешение спрашиваем не сразу, а своим вопросом под итогом партии и переключателем
//    в настройках: отказ в системном окне браузер запоминает навсегда;
//  - серия — сколько дней подряд сыграна хотя бы одна партия (считает база по game_history).
'use strict';

const PUSH_ASK_KEY = 'chessPushAskedAt';
const PUSH_ASK_PAUSE = 7 * 24 * 3600 * 1000;
const STREAK_TOAST_KEY = 'chessStreakToastDay';

function pushSupported() {
  // В приложениях используются отдельные настройки системных уведомлений.
  return !IS_VK && !document.documentElement.hasAttribute('data-mobile-app')
    && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
    && location.protocol !== 'file:';
}

function userTimeZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Moscow'; } catch (e) { return 'Europe/Moscow'; }
}

function urlB64ToUint8Array(base64) {
  const padded = base64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((base64.length + 3) % 4);
  return Uint8Array.from(atob(padded), ch => ch.charCodeAt(0));
}

async function currentPushSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

async function savePushSubscription(sub) {
  const j = sub.toJSON();
  const { error } = await sb.rpc('save_push_subscription', {
    p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth,
    p_tz: userTimeZone(), p_lang: uiLang === 'en' ? 'en' : 'ru',
  });
  if (error) throw error;
}

// Включить уведомления. Вызывать из обработчика нажатия: системное окно
// разрешения браузер покажет только в ответ на действие игрока.
async function enablePush() {
  if (!pushSupported()) return false;
  if (!chatSignedIn) {
    openAuthModal(t('Войдите, чтобы получать уведомления'));
    return false;
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    if (permission === 'denied') showToast(t('Уведомления запрещены в настройках браузера'));
    return false;
  }
  try {
    const { data: key } = await sb.rpc('get_push_public_key');
    if (!key) throw new Error('no key');
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(key) });
    await savePushSubscription(sub);
    trackGoal('push_enable');
    showToast(t('Уведомления включены'));
    return true;
  } catch (e) {
    console.error('Не удалось включить уведомления:', e);
    showToast(t('Не удалось включить уведомления'));
    return false;
  }
}

async function disablePush() {
  const sub = await currentPushSubscription();
  if (!sub) return;
  try { await sb.rpc('delete_push_subscription', { p_endpoint: sub.endpoint }); } catch (e) { /* подписка всё равно умрёт */ }
  await sub.unsubscribe().catch(() => {});
  trackGoal('push_disable');
}

// После входа (или смены аккаунта на этом браузере) подписка переезжает на текущий аккаунт,
// заодно обновляется часовой пояс.
async function syncPushSubscription() {
  if (!chatSignedIn || !pushSupported() || Notification.permission !== 'granted') return;
  const sub = await currentPushSubscription();
  if (sub) savePushSubscription(sub).catch(() => {});
  renderPushToggle();
}

/* ---- Переключатель в настройках ---- */
async function renderPushToggle() {
  const group = $id('pushSettingsGroup');
  if (!group) return;
  if (!pushSupported()) { group.classList.add('hidden'); return; }
  group.classList.remove('hidden');
  const sub = await currentPushSubscription().catch(() => null);
  $id('pushToggle').checked = !!(sub && chatSignedIn && Notification.permission === 'granted');
}

function initPushSettings() {
  const toggle = $id('pushToggle');
  if (!toggle) return;
  toggle.addEventListener('change', async () => {
    playSound('ui');
    toggle.disabled = true;
    if (toggle.checked) toggle.checked = await enablePush();
    else await disablePush();
    toggle.disabled = false;
    renderPushToggle();
  });
  renderPushToggle();
  // Пришли из уведомления — считаем открытие (кампания = вид уведомления)
  const params = new URLSearchParams(location.search);
  if (params.get('utm_source') === 'push') trackGoal('push_open', { kind: params.get('utm_campaign') || '' });
}

/* ---- Вопрос под итогом партии ---- */
function hidePushAsk() {
  $id('pushAskBlock')?.classList.add('hidden');
}

function maybeShowPushAsk() {
  const block = $id('pushAskBlock');
  if (!block) return;
  block.classList.add('hidden');
  if (!pushSupported() || !chatSignedIn || Notification.permission !== 'default') return;
  if (state.mode === 'friend') return;
  let askedAt = 0;
  try { askedAt = Number(localStorage.getItem(PUSH_ASK_KEY)) || 0; } catch (e) { /* без хранилища — спрашиваем */ }
  if (Date.now() - askedAt < PUSH_ASK_PAUSE) return;
  $id('pushAskText').textContent = state.mode === 'characters' && state.character
    ? t('Сообщить, когда «{name}» захочет реванш?', { name: state.character.name })
    : t('Напоминать вечером, чтобы не прервать серию дней?');
  block.classList.remove('hidden');
}

function rememberPushAsked() {
  try { localStorage.setItem(PUSH_ASK_KEY, String(Date.now())); } catch (e) { /* спросим ещё раз */ }
}

$id('pushAskYes')?.addEventListener('click', async () => {
  playSound('ui');
  rememberPushAsked();
  hidePushAsk();
  await enablePush();
  renderPushToggle();
});
$id('pushAskNo')?.addEventListener('click', () => {
  playSound('ui');
  rememberPushAsked();
  hidePushAsk();
  trackGoal('push_ask_later');
});

/* =========================================================================
   СЕРИЯ ДНЕЙ
   ========================================================================= */
async function fetchPlayStreak() {
  if (!chatSignedIn) return null;
  const { data, error } = await sb.rpc('get_play_streak', { p_tz: userTimeZone() });
  return error ? null : (data?.[0] || null);
}

function formatStreak(n) {
  return `${n} ${plural(n, 'день', 'дня', 'дней')}`;
}

let profileStreakRequest = 0;

async function renderProfileStreak() {
  const request = ++profileStreakRequest;
  const current = $id('profileStatStreak');
  const best = $id('profileStreakBest');
  const week = $id('profileStreakWeek');
  current.textContent = best.textContent = '—';
  week.replaceChildren();
  const userId = await currentUserId();
  if (!userId || request !== profileStreakRequest) return;

  const dateKey = new Intl.DateTimeFormat('sv-SE', { timeZone: userTimeZone() });
  const played = new Set();
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await sb.from('game_history').select('played_at')
      .eq('user_id', userId).order('played_at').order('id').range(offset, offset + pageSize - 1);
    if (request !== profileStreakRequest || error || !data) return;
    for (const game of data) played.add(dateKey.format(new Date(game.played_at)));
    if (data.length < pageSize) break;
  }

  // UTC here represents calendar dates already converted to the player's timezone.
  const dayMs = 86400000;
  const today = Date.parse(dateKey.format(new Date()));
  let previous = -Infinity, run = 0, record = 0;
  for (const key of [...played].sort()) {
    const day = Date.parse(key);
    run = day - previous === dayMs ? run + 1 : 1;
    record = Math.max(record, run);
    previous = day;
  }
  current.textContent = formatStreak(previous >= today - dayMs ? run : 0);
  best.textContent = formatStreak(record);
  for (let ago = 6; ago >= 0; ago--) {
    const date = new Date(today - ago * dayMs);
    const active = played.has(date.toISOString().slice(0, 10));
    const cell = document.createElement('span');
    cell.setAttribute('role', 'listitem');
    cell.title = date.toLocaleDateString(uiLang, { dateStyle: 'long', timeZone: 'UTC' }) +
      ' · ' + t(active ? 'Партия сыграна' : 'Нет партии');
    cell.setAttribute('aria-label', cell.title);
    if (!ago) cell.setAttribute('aria-current', 'date');
    if (active) cell.className = 'played';
    cell.textContent = date.toLocaleDateString(uiLang, { weekday: 'short', timeZone: 'UTC' });
    const mark = document.createElement('b');
    mark.textContent = active ? '✓' : '·';
    cell.append(mark);
    week.append(cell);
  }
}

// Партия сохранилась в аккаунт: первая за день продлевает серию — хвалим один раз в день.
async function onGameSavedForStreak(userId) {
  const s = await fetchPlayStreak();
  // Достижения «N дней подряд»: серия аккаунта учитывает и другие устройства
  if (s) window.Achievements?.track('dayStreak', { streak: s.streak, playedToday: s.played_today });
  if (!s?.played_today || s.streak < 1) return;
  const today = new Date().toLocaleDateString('sv-SE');
  const toastKey = STREAK_TOAST_KEY + ':' + userId;
  try {
    if (localStorage.getItem(toastKey) === today) return;
    localStorage.setItem(toastKey, today);
  } catch (e) { return; }
  // Чуть позже, чтобы не спорить со звуком и тостами конца партии
  let message;
  if (s.streak === 1) message = t('Первый день засчитан! Сыграйте завтра, чтобы продолжить серию.');
  else if (s.streak === 2) message = t('Два дня подряд! Ещё одна партия завтра — и серия достигнет трёх дней.');
  else message = t('Серия: {days} подряд! Загляните завтра, чтобы её продолжить', { days: formatStreak(s.streak) });
  setTimeout(() => showToast(message), 2500);
  trackGoal(s.streak === 1 ? 'streak_start' : 'streak_continue', { days: s.streak });
}

;
// js/online.js
// Игра с другом по ссылке (chesai.ru/?g=<id>).
// Партия хранится в Supabase (online_games, см. миграцию 20261111160000_online_games.sql):
// ходы пишутся функцией online_move по секретному токену игрока, сопернику ход
// приходит мгновенно через Realtime broadcast, а раз в несколько секунд браузер
// сверяется с базой — на случай потерянного сообщения или перезагрузки страницы.
// Вход не нужен: друг играет гостем. Часов в такой партии нет, помощник молчит до конца партии.
'use strict';

const ONLINE_ID_RE = /^[0-9a-f]{10}$/;
const ONLINE_POLL_MS = 3000;
const online = {
  id: null, token: null, color: null, started: false,
  channel: null, channelReady: false, pendingMessages: [],
  pollTimer: null, syncing: false, revision: 0, confirmedPly: 0,
};
let onlineChosenColor = 'r';

/* ---------- Мелочи ---------- */
function onlineSeatKey(id) { return `chessOnline:${id}`; }
function saveOnlineSeat(id, token, color) {
  try { localStorage.setItem(onlineSeatKey(id), JSON.stringify({ token, color })); } catch (e) { /* без хранилища не продолжить после перезагрузки */ }
}
function readOnlineSeat(id) {
  try {
    const seat = JSON.parse(localStorage.getItem(onlineSeatKey(id)) || 'null');
    return seat && seat.token && (seat.color === 'w' || seat.color === 'b') ? seat : null;
  } catch (e) { return null; }
}
function forgetOnlineSeat(id) {
  try { localStorage.removeItem(onlineSeatKey(id)); } catch (e) { /* нечего удалять */ }
}
function onlineGameUrl(id) { return appLink('g', id); }
function myOnlineName() { return (getAccount()?.name || t('Гость')).slice(0, 40); }
// Гость без аккаунта приходит с именем «Гость» — на экране зовём его просто соперником
function isGuestName(name) { return !name || name === 'Гость' || name === t('Гость'); }
function displayOpponentName(name) { return isGuestName(name) ? t('Соперник') : name; }
function oppositeColor(c) { return c === 'w' ? 'b' : 'w'; }
function uciOf(move) { return move.from + move.to + (move.promotion || ''); }
function rpcErrorCode(error) { return ((error && error.message) || '').match(/[A-Z_]{6,}/)?.[0] || ''; }

// ?g=<id> в адресе: перезагрузка страницы возвращает в ту же партию.
function setOnlineUrl(id) {
  const params = new URLSearchParams(location.search);
  if (id) params.set('g', id); else params.delete('g');
  const q = params.toString();
  history.replaceState(history.state, '', location.pathname + (q ? `?${q}` : '') + location.hash);
}

async function fetchOnlineGame(id) {
  const { data, error } = await onlineRpc('get_online_game', { p_id: id });
  if (error) throw error;
  return data?.[0] || null;
}

/* ---------- Realtime ---------- */
function connectOnlineChannel(id) {
  disconnectOnlineChannel();
  const revision = online.revision;
  online.channelReady = false;
  online.channel = sb.channel(`online-${id}`, { config: { broadcast: { self: false } } })
    .on('broadcast', { event: 'msg' }, ({ payload }) => {
      if (revision === online.revision && payload) syncOnlineFromServer();
    })
    .subscribe((status) => {
      if (revision !== online.revision) return;
      if (status !== 'SUBSCRIBED') { online.channelReady = false; return; }
      online.channelReady = true;
      const queued = online.pendingMessages.splice(0);
      queued.forEach(sendOnlineMessage);
    });
}

function disconnectOnlineChannel() {
  if (online.channel) sb.removeChannel(online.channel);
  online.channel = null;
  online.channelReady = false;
  online.pendingMessages = [];
}

function sendOnlineMessage(payload) {
  if (!online.channel) return;
  if (!online.channelReady) { online.pendingMessages.push(payload); return; }
  online.channel.send({ type: 'broadcast', event: 'msg', payload }).catch(() => {});
}

function startOnlinePolling() {
  stopOnlinePolling();
  online.pollTimer = setInterval(() => syncOnlineFromServer(), ONLINE_POLL_MS);
}
function stopOnlinePolling() {
  clearInterval(online.pollTimer);
  online.pollTimer = null;
}

/* ---------- Очередь ходов и завершения ---------- */
const ONLINE_WRITES_PREFIX = 'chessOnlineWrites:';
const onlineWrites = new Map();
let onlineRetryTimer = null;

function restoreOnlineWrites() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(ONLINE_WRITES_PREFIX)) continue;
      const id = key.slice(ONLINE_WRITES_PREFIX.length);
      try {
        const write = JSON.parse(localStorage.getItem(key));
        if (ONLINE_ID_RE.test(id) && write?.token && (write.move || write.finish) && !onlineWrites.has(id)) {
          onlineWrites.set(id, { ...write, id, sending: false });
        }
      } catch (e) { /* Одна повреждённая запись не мешает восстановить другие. */ }
    }
  } catch (e) { /* При закрытом хранилище очередь работает в памяти. */ }
  if (onlineWrites.size && !onlineRetryTimer) onlineRetryTimer = setInterval(retryOnlineWrites, ONLINE_POLL_MS);
  retryOnlineWrites();
}

function saveOnlineWrites(write) {
  const { id, token, move, finish } = write;
  const pending = move || finish;
  if (!pending) onlineWrites.delete(id);
  try {
    const key = ONLINE_WRITES_PREFIX + id;
    if (pending) localStorage.setItem(key, JSON.stringify({ token, move, finish }));
    else localStorage.removeItem(key);
  } catch (e) { /* Переподключение продолжит отправку из памяти. */ }
  if (onlineWrites.size && !onlineRetryTimer) onlineRetryTimer = setInterval(retryOnlineWrites, ONLINE_POLL_MS);
  if (!onlineWrites.size && onlineRetryTimer) {
    clearInterval(onlineRetryTimer);
    onlineRetryTimer = null;
  }
}

function onlineHasPending() {
  const write = onlineWrites.get(online.id);
  return !!(write?.move || write?.finish);
}

function onlineWriteForCurrentGame() {
  let write = onlineWrites.get(online.id);
  if (!write) {
    write = { id: online.id, token: online.token, move: null, finish: null, sending: false };
    onlineWrites.set(write.id, write);
  }
  return write;
}

function retryOnlineWrites() {
  for (const write of onlineWrites.values()) flushOnlineWrites(write);
}

window.addEventListener('online', () => {
  retryOnlineWrites();
  if (online.id) syncOnlineFromServer();
  else if (!state.game && !pendingOnlineInvite) openOnlineGameFromUrl();
});

async function onlineRpc(name, params) {
  const request = sb.rpc(name, params);
  if (typeof request.abortSignal === 'function' && typeof AbortSignal.timeout === 'function') {
    return request.abortSignal(AbortSignal.timeout(8000));
  }
  return request;
}

function showOnlineWriteStatus(text) {
  const status = $id('connectionBannerText');
  if (status.textContent !== text) status.textContent = text;
  $id('connectionBanner').classList.remove('hidden');
}

async function flushOnlineWrites(write) {
  if (write.sending) return;
  write.sending = true;
  const { id, token } = write;
  try {
    if (write.move) {
      const { ply, uci } = write.move;
      const { error } = await onlineRpc('online_move', { p_id: id, p_token: token, p_ply: ply, p_move: uci });
      if (error) {
        const code = rpcErrorCode(error);
        if (!['OUT_OF_SYNC', 'NOT_YOUR_TURN', 'NOT_ACTIVE', 'BAD_MOVE', 'BAD_TOKEN', 'NOT_FOUND'].includes(code)) throw error;
        const row = await fetchOnlineGame(id);
        const applied = row?.moves?.[ply - 1] === uci;
        if (!applied && write.finish?.reason !== 'resign') write.finish = null;
        if (row?.status !== 'active' || code === 'BAD_TOKEN') write.finish = null;
        if (applied && online.id === id) {
          online.confirmedPly = Math.max(online.confirmedPly, ply);
          sendOnlineMessage({ type: 'move' });
        } else if (online.id === id && row?.status === 'active') {
          showToast(t('Сервер отклонил ход. Позиция обновлена.'));
        }
      } else if (online.id === id) {
        online.confirmedPly = Math.max(online.confirmedPly, ply);
        sendOnlineMessage({ type: 'move' });
      }
      write.move = null;
      // Если закрыли вкладку между сохранением хода и отправкой сдачи,
      // после перезапуска повторяем только оставшуюся операцию.
      saveOnlineWrites(write);
    }
    if (write.finish) {
      const { result, reason } = write.finish;
      const { error } = await onlineRpc('online_finish', { p_id: id, p_token: token, p_result: result, p_reason: reason });
      if (error && !['NOT_FOUND', 'BAD_TOKEN'].includes(rpcErrorCode(error))) throw error;
      write.finish = null;
      saveOnlineWrites(write);
      if (!error && online.id === id) sendOnlineMessage({ type: 'finish' });
    }
    if (online.id === id) {
      hideConnectionBanner();
      syncOnlineFromServer();
    }
  } catch (e) {
    if (online.id === id) showOnlineWriteStatus(t('Связь прервалась. Повторим отправку автоматически.'));
  } finally {
    write.sending = false;
    saveOnlineWrites(write);
  }
}

function onlineSendMove(move) {
  const write = onlineWriteForCurrentGame();
  write.move = { ply: state.game.history().length, uci: uciOf(move) };
  saveOnlineWrites(write);
  flushOnlineWrites(write);
}

function onlineReportFinish(result, reason) {
  if (!online.id) return;
  const write = onlineWriteForCurrentGame();
  if (write.finish) return;
  write.finish = { result: result || 'draw', reason };
  saveOnlineWrites(write);
  updateResignButtonLabel();
  showOnlineWriteStatus(t('Подтверждаем завершение партии…'));
  flushOnlineWrites(write);
}

function reportOnlineBoardEnd(allowPendingMove = false) {
  if (!state.game.game_over() || (!allowPendingMove && onlineHasPending())) return;
  const winner = state.game.in_checkmate() ? oppositeColor(state.game.turn()) : null;
  onlineReportFinish(winner, winner ? 'mate' : state.game.in_stalemate() ? 'stalemate' : 'draw');
}

/* ---------- Сверка с базой ---------- */
async function syncOnlineFromServer() {
  if (!online.id || online.syncing) return;
  const id = online.id;
  const revision = online.revision;
  const game = state.game;
  online.syncing = true;
  try {
    const row = await fetchOnlineGame(id);
    if (revision !== online.revision || online.id !== id || !row) return;
    if (!online.started) {
      if (row.status !== 'waiting') startOnlineGame(row);
      return;
    }
    if (state.mode !== 'online' || state.game !== game) return;
    const remote = row.moves || [];
    if (remote.length < online.confirmedPly) return;
    online.confirmedPly = remote.length;
    const local = state.game.history({ verbose: true }).map(uciOf);
    const pendingMove = onlineWrites.get(id)?.move;
    const hasOptimisticMove = row.status === 'active' && pendingMove?.ply === local.length && local.at(-1) === pendingMove.uci;
    const samePrefix = remote.slice(0, local.length).every((move, i) => move === local[i]);
    if (!samePrefix || (remote.length < local.length && !hasOptimisticMove)) {
      rebuildOnlineGame(remote);
    } else {
      for (const uci of remote.slice(local.length)) {
        if (!applyRemoteMove(uci)) { rebuildOnlineGame(remote); break; }
      }
    }
    if (row.status === 'finished') {
      const write = onlineWrites.get(id);
      if (write) {
        write.move = null;
        write.finish = null;
        saveOnlineWrites(write);
      }
      hideConnectionBanner();
      if (!state.isGameOver) finishFromServer(row);
      stopOnlinePolling();
    } else {
      applyOnlineDrawOffer(row.draw_offer_by || null);
      reportOnlineBoardEnd();
    }
  } catch (e) {
    // Нет сети — попробуем на следующем такте.
  } finally {
    if (revision === online.revision) online.syncing = false;
  }
}

function applyRemoteMove(uci) {
  const move = replayUciMove(state.game, uci);
  if (!move) return false;
  state.fenHistory.push(state.game.fen());
  onMoveMade(move, false);
  return true;
}

function rebuildOnlineGame(moves) {
  closePromotionPicker();
  state.game = new Chess();
  state.fenHistory = [state.game.fen()];
  state.capturedByWhite = [];
  state.capturedByBlack = [];
  replayGameMoves(moves);
}

// Соперник сдался, согласились на ничью (или конец партии, который мы пропустили).
function finishFromServer(row) {
  if (row.reason === 'agreement') {
    forgetOnlineSeat(online.id);
    finishDrawByAgreement(); // draws.js
    return;
  }
  const winner = row.result;
  if (row.reason !== 'resign' && checkGameOver({ fromOnlineServer: true })) {
    forgetOnlineSeat(online.id);
    return;
  }
  const iWon = winner === state.playerColor;
  const name = state.onlineOpponentName || t('Соперник');
  state.isGameOver = true;
  stopTimer();
  updateResignButtonLabel();
  stopBackgroundAnalysis();
  reportAchievementGameEnd('draw');
  forgetOnlineSeat(online.id);
  const outcome = winner === 'draw' ? 'draw' : iWon ? 'player_win' : 'character_win';
  const text = row.reason === 'resign'
    ? (iWon ? t('{name} сдаётся. Вы победили!', { name }) : t('Вы сдались.'))
    : t('Партия окончена.');
  showResultModal(text, outcome, row.reason, winner === 'draw' ? null : winner);
}

/* ---------- Ничья по соглашению ----------
   Предложение хранится в партии на сервере: сообщение Realtime только
   будит соперника, а что на самом деле предложено — он берёт из базы. */
async function onlineDrawRpc(fn, args) {
  if (!online.id || onlineHasPending()) return null;
  const revision = online.revision;
  const { data, error } = await sb.rpc(fn, { p_id: online.id, p_token: online.token, ...args });
  if (revision !== online.revision) return null;
  if (error) {
    if (rpcErrorCode(error) === 'TOO_EARLY') showToast(t('Ничью можно предложить с 10-го хода'));
    console.warn('Ничья в партии по ссылке:', error.message);
    return null;
  }
  sendOnlineMessage({ type: 'draw' });
  if (data === 'agreed') syncOnlineFromServer();
  return data;
}
function onlineOfferDraw() { return onlineDrawRpc('online_offer_draw', {}); }
function onlineAnswerDraw(accept) { return onlineDrawRpc('online_answer_draw', { p_accept: !!accept }); }

/* ---------- Начало партии ---------- */
function startOnlineGame(row) {
  checkpointLocalGame();
  online.started = true;
  hideModal('friendModal');
  hideModal('onlineJoinModal');
  state.mode = 'online';
  state.playerColor = online.color;
  state.aiColor = oppositeColor(online.color);
  const iAmCreator = online.color === row.creator_color;
  state.onlineOpponentName = displayOpponentName(iAmCreator ? row.joiner_name : row.creator_name);
  hideHomeScreen();
  initGame();
  const moves = row.moves || [];
  online.confirmedPly = moves.length;
  const pending = onlineWrites.get(online.id);
  const pendingMove = pending?.move;
  replayGameMoves(row.status === 'active' && pendingMove?.ply === moves.length + 1 ? [...moves, pendingMove.uci] : moves);
  if (row.status === 'finished') {
    finishFromServer(row);
    return;
  }
  applyOnlineDrawOffer(row.draw_offer_by || null);
  startOnlinePolling();
  if (pending) {
    showOnlineWriteStatus(t('Связь прервалась. Повторим отправку автоматически.'));
    updateResignButtonLabel();
    flushOnlineWrites(pending);
  } else reportOnlineBoardEnd();
}

// Уходим из партии (новая игра, главный экран). Незаконченная партия — сдача.
function leaveOnlineGame() {
  if (!online.id) return;
  if (online.started && state.mode === 'online' && state.game && !state.isGameOver && !state.game.game_over()) {
    onlineReportFinish(null, 'resign');
  }
  detachOnlineGame();
}

function detachOnlineGame() {
  stopOnlinePolling();
  disconnectOnlineChannel();
  online.revision++;
  online.id = null;
  online.token = null;
  online.started = false;
  online.syncing = false;
  online.confirmedPly = 0;
  setOnlineUrl(null);
}

/* =========================================================================
   ОКНО «ИГРА С ДРУГОМ»
   ========================================================================= */
function syncOnlineColorButtons() {
  document.querySelectorAll('#onlineColorRow .color-choice-btn').forEach(b => {
    const active = b.dataset.color === onlineChosenColor;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', String(active));
  });
}

function showFriendStep(step) {
  $id('friendChoiceStep').classList.toggle('hidden', step !== 'choice');
  $id('friendWaitStep').classList.toggle('hidden', step !== 'wait');
}

function openFriendModal() {
  $id('friendError').classList.add('hidden');
  $id('onlineCreateBtn').disabled = false;
  syncOnlineColorButtons();
  showFriendStep('choice');
  showModal('friendModal');
}

function showOnlineWaiting(id) {
  $id('onlineLinkInput').value = onlineGameUrl(id);
  showFriendStep('wait');
  showModal('friendModal');
  $id('onlineLinkInput').focus({ preventScroll: true });
}

document.querySelectorAll('#onlineColorRow .color-choice-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    playSound('ui');
    onlineChosenColor = btn.dataset.color;
    syncOnlineColorButtons();
  });
});

$id('friendLocalBtn').addEventListener('click', () => {
  playSound('ui');
  if (!confirmNewLocalGame()) return;
  hideModal('friendModal');
  state.mode = 'friend';
  state.playerColor = 'w';
  state.aiColor = 'b';
  hideHomeScreen();
  initGame();
});

$id('friendBackBtn').addEventListener('click', () => { playSound('ui'); hideModal('friendModal'); });

$id('onlineCreateBtn').addEventListener('click', async () => {
  playSound('ui');
  const btn = $id('onlineCreateBtn');
  btn.disabled = true;
  $id('friendError').classList.add('hidden');
  const { data, error } = await sb.rpc('create_online_game', { p_color: onlineChosenColor, p_name: myOnlineName() });
  btn.disabled = false;
  const row = data?.[0];
  if (error || !row) {
    $id('friendError').textContent = t('Не удалось создать партию. Проверьте интернет и попробуйте ещё раз.');
    $id('friendError').classList.remove('hidden');
    playSound('error');
    return;
  }
  online.id = row.id;
  online.token = row.token;
  online.color = row.color;
  online.started = false;
  saveOnlineSeat(row.id, row.token, row.color);
  setOnlineUrl(row.id);
  connectOnlineChannel(row.id);
  startOnlinePolling();
  showOnlineWaiting(row.id);
  trackGoal('online_create');
});

$id('onlineShareBtn').addEventListener('click', async () => {
  playSound('ui');
  if (!online.id) return;
  const outcome = await shareOrCopy({
    title: 'chesai',
    text: t('Сыграем в шахматы? Я жду тебя за доской:'),
    url: onlineGameUrl(online.id),
  });
  if (outcome === 'copied') showToast(t('Ссылка скопирована — отправьте её другу'));
  if (outcome === 'shared' || outcome === 'copied') trackGoal('online_share', { via: outcome });
});

$id('onlineCopyBtn').addEventListener('click', async () => {
  playSound('ui');
  const input = $id('onlineLinkInput');
  try {
    await navigator.clipboard.writeText(input.value);
  } catch (e) {
    input.select();
    document.execCommand('copy');
  }
  showToast(t('Ссылка скопирована — отправьте её другу'));
});

// Отмена приглашения: партия останется в базе неначатой и удалится через 3 дня.
$id('onlineCancelBtn').addEventListener('click', () => {
  playSound('ui');
  if (online.id) forgetOnlineSeat(online.id);
  detachOnlineGame();
  hideModal('friendModal');
});

/* ---------- Приглашение по ссылке ---------- */
let pendingOnlineInvite = null;
let onlineOpenRetry = null;

async function openOnlineGameFromUrl(retry = false) {
  clearTimeout(onlineOpenRetry);
  if (retry && (state.game || online.id)) return;
  const id = new URLSearchParams(location.search).get('g');
  if (id === null) return;
  if (!ONLINE_ID_RE.test(id)) { setOnlineUrl(null); showToast(t('Ссылка на партию повреждена')); return; }
  let row;
  const game = state.game;
  try {
    row = await fetchOnlineGame(id);
  } catch (e) {
    if (!retry) showToast(t('Не удалось открыть партию. Проверьте интернет'));
    if (readOnlineSeat(id)) onlineOpenRetry = setTimeout(() => openOnlineGameFromUrl(true), ONLINE_POLL_MS);
    return;
  }
  if (new URLSearchParams(location.search).get('g') !== id || online.id || state.game !== game) return;
  if (!row) { setOnlineUrl(null); showToast(t('Партия по ссылке не найдена')); return; }

  const seat = readOnlineSeat(id);
  if (seat) {
    // Своя партия: создатель обновил страницу или игрок вернулся к доске
    online.id = id;
    online.token = seat.token;
    online.color = seat.color;
    online.started = false;
    connectOnlineChannel(id);
    if (row.status === 'waiting') { startOnlinePolling(); showOnlineWaiting(id); }
    else startOnlineGame(row);
    return;
  }
  if (row.status !== 'waiting') {
    setOnlineUrl(null);
    showToast(row.status === 'active' ? t('В этой партии уже играют двое') : t('Эта партия уже закончилась'));
    return;
  }
  pendingOnlineInvite = { id, row };
  const myColor = oppositeColor(row.creator_color);
  $id('onlineJoinTitle').textContent = isGuestName(row.creator_name)
    ? t('Вас зовут сыграть в шахматы')
    : t('{name} зовёт вас сыграть в шахматы', { name: row.creator_name });
  $id('onlineJoinText').textContent = myColor === 'w'
    ? t('Вы играете белыми и ходите первым. Регистрация не нужна.')
    : t('Вы играете чёрными. Регистрация не нужна.');
  $id('onlineJoinError').classList.add('hidden');
  $id('onlineJoinBtn').disabled = false;
  showModal('onlineJoinModal');
  trackGoal('online_link_open');
}

$id('onlineJoinBtn').addEventListener('click', async () => {
  playSound('ui');
  if (!pendingOnlineInvite) return;
  const { id, row } = pendingOnlineInvite;
  const btn = $id('onlineJoinBtn');
  btn.disabled = true;
  const name = myOnlineName();
  const { data, error } = await sb.rpc('join_online_game', { p_id: id, p_name: name });
  const seat = data?.[0];
  if (error || !seat) {
    btn.disabled = false;
    const code = rpcErrorCode(error);
    $id('onlineJoinError').textContent = code === 'NOT_WAITING'
      ? t('Кто-то уже занял место за доской. Попросите друга прислать новую ссылку.')
      : t('Не получилось присоединиться. Проверьте интернет и попробуйте ещё раз.');
    $id('onlineJoinError').classList.remove('hidden');
    playSound('error');
    return;
  }
  pendingOnlineInvite = null;
  online.id = id;
  online.token = seat.token;
  online.color = seat.color;
  online.started = false;
  saveOnlineSeat(id, seat.token, seat.color);
  connectOnlineChannel(id);
  sendOnlineMessage({ type: 'joined' });
  trackGoal('online_join');
  startOnlineGame({ ...row, status: 'active', joiner_name: name, moves: [] });
});

$id('onlineJoinLaterBtn').addEventListener('click', () => {
  playSound('ui');
  pendingOnlineInvite = null;
  setOnlineUrl(null);
  hideModal('onlineJoinModal');
});

;
// js/draws.js
// Ничья по соглашению: кнопка «Ничья», предложения соперника и ответы на них.
//
// Кто решает:
//  - персонаж — по оценке Stockfish и склонности к ничьим;
//  - Stockfish — по оценке позиции: принимает, если не лучше (слабые уровни
//    соглашаются и при небольшом перевесе), сам предлагает в мёртвой равной позиции;
//  - игра вдвоём — второй игрок на том же экране;
//  - партия по ссылке — соперник; предложение хранится на сервере (online.js).
// Правила для всех режимов:
//  - предложить можно с 10-го хода (раньше ничья по соглашению — способ уйти
//    от поражения в рейтинговой партии) и не чаще раза в 5 ходов;
//  - против Stockfish и персонажа — только в свой ход: соперник отвечает,
//    пока часы стоят, а доска ждёт ответа;
//  - предложение соперника остаётся в силе, пока игрок не сделает ход: ход — отказ.
'use strict';

const DRAW_MIN_PLY = 20;          // с 10-го хода
const DRAW_COOLDOWN_PLIES = 10;   // новое предложение той же стороны — через 5 ходов
const CHARACTER_DRAW_CHECK_EVERY = 8;   // персонаж задумывается о ничьей не чаще раза в 4 хода
const CHARACTER_DRAW_AFTER_DECLINE = 20; // после отказа игрока — не раньше чем через 10 ходов

const drawState = {
  offer: null,        // { from: 'player' | 'opponent' | 'w' | 'b', ply }
  deciding: false,    // соперник обдумывает предложение игрока — доска ждёт
  lastOffer: {},      // кто → полуход последнего предложения (для паузы между предложениями)
  lastCharacterCheck: -99,
  declinedByPlayer: 0, // сколько раз игрок отказал персонажу — после отказов предлагаем реже
  gameStartedAt: null,
};

function drawPlies() { return state.game ? state.game.history().length : 0; }
function drawSideName(color) { return color === 'w' ? t('Белые') : t('Чёрные'); }
function drawOpponentName() {
  if (state.mode === 'characters' && state.character) return state.character.name;
  if (state.mode === 'online') return state.onlineOpponentName || t('Соперник');
  return 'Stockfish';
}

/* ---------- Состояние и кнопка ---------- */
function resetDrawState() {
  drawState.offer = null;
  drawState.deciding = false;
  drawState.lastOffer = {};
  drawState.lastCharacterCheck = -99;
  drawState.declinedByPlayer = 0;
  drawState.gameStartedAt = state.gameStartedAt;
  renderDrawUi();
}

function clearDrawOffer() {
  drawState.offer = null;
  renderDrawUi();
}

// Кто предлагает, нажимая кнопку: в игре вдвоём — сторона, чей ход
function drawOffererKey() {
  if (state.mode === 'friend') return state.game.turn();
  return 'player';
}

// Почему сейчас нельзя предложить ничью ('' — можно)
function drawBlockReason() {
  if (!state.game || state.isGameOver || state.isReview) return t('Партия окончена');
  if (drawPlies() < DRAW_MIN_PLY) return t('Ничью можно предложить с 10-го хода');
  if (drawState.deciding) return t('Соперник обдумывает предложение');
  if (drawState.offer) return t('Предложение ничьей уже сделано');
  if ((state.mode === 'ai' || state.mode === 'characters') && (state.game.turn() !== state.playerColor || state.isThinking)) {
    return t('Предложить ничью можно в свой ход');
  }
  const last = drawState.lastOffer[drawOffererKey()];
  if (last != null && drawPlies() - last < DRAW_COOLDOWN_PLIES) return t('Новое предложение — через несколько ходов');
  return '';
}

function renderDrawUi() {
  const btn = $id('drawBtn');
  if (btn) {
    // Не disabled: по нажатию на неактивную кнопку покажем, почему сейчас нельзя
    const reason = drawBlockReason();
    btn.classList.toggle('is-unavailable', !!reason);
    btn.setAttribute('aria-disabled', String(!!reason));
    btn.title = reason || t('Предложить ничью');
    btn.classList.toggle('hidden', !state.game || state.isReview);
  }
  const banner = $id('drawOfferBanner');
  if (!banner) return;
  const offer = drawState.offer;
  if (!offer || state.isGameOver) { banner.classList.add('hidden'); return; }
  let text = '';
  let canAnswer = true;
  if (state.mode === 'friend') {
    const from = offer.from;
    text = t('{from} предлагают ничью. {to}, принимаете?', { from: drawSideName(from), to: drawSideName(from === 'w' ? 'b' : 'w') });
  } else if (offer.from === 'opponent') {
    text = t('{name} предлагает ничью.', { name: drawOpponentName() });
  } else {
    text = t('Вы предложили ничью. Ждём ответа соперника.');
    canAnswer = false;
  }
  $id('drawOfferText').textContent = text;
  $id('drawAcceptBtn').classList.toggle('hidden', !canAnswer);
  $id('drawDeclineBtn').classList.toggle('hidden', !canAnswer);
  banner.classList.remove('hidden');
}

// Пока соперник думает над предложением: часы стоят, доска ждёт
function startDrawDecision(statusText) {
  drawState.deciding = true;
  stopTimer();
  setThinkingUI(true);
  $id('statusText').textContent = statusText;
  renderDrawUi();
}
function endDrawDecision() {
  drawState.deciding = false;
  setThinkingUI(false);
  if (!state.isGameOver) { startTimer(); updateStatus(); }
  renderDrawUi();
}

/* ---------- Итог ---------- */
function finishDrawByAgreement() {
  if (!state.game || state.isGameOver) return;
  drawState.offer = null;
  drawState.deciding = false;
  state.isGameOver = true;
  stopTimer();
  setThinkingUI(false);
  updateResignButtonLabel();
  stopBackgroundAnalysis();
  reportAchievementGameEnd('draw');
  let text;
  if (state.mode === 'friend') text = t('Ничья по соглашению.');
  else if (state.mode === 'ai') text = t('Ничья по соглашению со Stockfish.');
  else text = t('Ничья по соглашению: {name}.', { name: drawOpponentName() });
  showResultModal(text, 'draw', 'agreement', null);
}

/* ---------- Оценка позиции для решений соперника ---------- */
// Оценка Stockfish с точки зрения стороны color: сантипешки (мат — ±100000-N)
async function drawEvalFor(color) {
  const fen = state.game.fen();
  let entry = analysisCache.get(fen);
  if (!entry || entry.score == null || entry.depth < 10) {
    await waitForEngine(3000);
    // Не дольше 4 секунд: доска и часы ждут этого решения, а движок может
    // быть занят — тогда берём то, что уже есть в кэше (или решаем без оценки)
    const fresh = await Promise.race([
      analyzePosition(fen, { movetime: 500, minDepth: 10 }),
      new Promise(resolve => setTimeout(() => resolve(null), 4000)),
    ]);
    entry = fresh || analysisCache.get(fen) || entry;
  }
  const abs = scoreAbsoluteWhite(entry, fen);
  if (abs == null) return null;
  return color === 'w' ? abs : -abs;
}

// «ты выигрываешь, примерно +2.3» — словами для нейросети
function describeEvalForCharacter(cp) {
  if (cp == null) return 'оценка позиции неизвестна';
  if (cp > 50000) return `у тебя форсированный мат в ${100000 - cp} ходов`;
  if (cp < -50000) return `тебе грозит форсированный мат в ${cp + 100000} ходов`;
  const pawns = (Math.abs(cp) / 100).toFixed(1);
  if (Math.abs(cp) <= 40) return 'позиция примерно равная';
  if (cp > 0) return cp >= 300 ? `ты заметно выигрываешь, примерно на ${pawns} пешки` : `у тебя небольшой перевес, примерно на ${pawns} пешки`;
  return cp <= -300 ? `ты заметно проигрываешь, примерно на ${pawns} пешки` : `ты чуть хуже, примерно на ${pawns} пешки`;
}

function nonPawnPieces() {
  let n = 0;
  for (const row of state.game.board()) for (const sq of row) if (sq && sq.type !== 'p' && sq.type !== 'k') n++;
  return n;
}

/* ---------- Stockfish ---------- */
// Принимает, если не лучше; слабые уровни (как живые новички) соглашаются и
// при небольшом перевесе: 400 → до +1.3, 1200 → до +0.5, от 1600 → только равенство.
async function stockfishAcceptsDraw() {
  const level = currentAiLevel();
  const cp = await drawEvalFor(state.aiColor);
  if (cp == null || cp > 50000) return false;
  const threshold = level.max ? 10 : 10 + Math.max(0, 1600 - level.elo) / 10;
  return cp <= threshold;
}

// Сам предлагает только в мёртвой равной позиции: с 30-го хода, мало фигур, оценка ±0.15
async function stockfishWantsDraw() {
  if (drawPlies() < 60 || nonPawnPieces() > 6) return false;
  const cp = await drawEvalFor(state.aiColor);
  return cp != null && Math.abs(cp) <= 15;
}

/* ---------- Персонаж: локальная оценка ---------- */
function characterClockLine() {
  if (!clockEnabled()) return '';
  const mine = state.aiColor === 'w' ? state.timeWhite : state.timeBlack;
  const theirs = state.aiColor === 'w' ? state.timeBlack : state.timeWhite;
  return ` На часах: у тебя ${formatTime(mine)}, у собеседника ${formatTime(theirs)}.`;
}

// kind: 'respond' — ответить на предложение игрока; 'offer' — решить, предлагать ли самому.
function askCharacterAboutDraw(kind, cp) {
  const affinity = Math.max(0, Math.min(100, state.character.drawishness ?? 30));
  if (kind === 'offer') {
    // Позицию и вероятность уже проверили в maybeOpponentOffersDraw.
    return { yes: Number.isFinite(cp) && Math.random() < 1 / (1 + drawState.declinedByPlayer), message: t('Может, ничья?') };
  }
  const yes = Number.isFinite(cp) && cp <= affinity - 60;
  return { yes, message: yes ? t('Ничья? Пожалуй, соглашусь.') : t('Нет, я ещё поиграю.') };
}

async function sayAsCharacter(message) {
  if (!message) return;
  state.chatApiHistory.push({ role: 'assistant', content: message });
  state.pliesSinceCharacterSpoke = 0;
  state.lastAutoReplyTime = Date.now();
  await appendChatMessage('character', message, { typewriter: true });
}

/* ---------- Игрок нажал «Ничья» ---------- */
async function offerDrawFromPlayer() {
  if (drawBlockReason()) return;
  const ply = drawPlies();
  const startedAt = state.gameStartedAt;
  drawState.lastOffer[drawOffererKey()] = ply;

  if (state.mode === 'friend') {
    drawState.offer = { from: state.game.turn(), ply };
    renderDrawUi();
    return;
  }
  if (state.mode === 'online') {
    drawState.offer = { from: 'player', ply, at: Date.now() };
    renderDrawUi();
    const result = await onlineOfferDraw(); // online.js
    if (result === 'agreed') return; // встречное предложение — партию закончит сверка с сервером
    if (result !== 'offered') { clearDrawOffer(); showToast(t('Не удалось предложить ничью. Попробуйте ещё раз.')); }
    return;
  }

  logSystemChat(t('Вы предложили ничью.'));
  if (state.mode === 'ai') {
    startDrawDecision(t('Stockfish обдумывает предложение ничьей…'));
    const t0 = Date.now();
    const accept = await stockfishAcceptsDraw();
    await new Promise(r => setTimeout(r, Math.max(0, 900 - (Date.now() - t0))));
    if (startedAt !== state.gameStartedAt || state.isGameOver) return;
    endDrawDecision();
    if (accept) { logSystemChat(t('Stockfish принимает ничью.')); finishDrawByAgreement(); }
    else { logSystemChat(t('Stockfish отклоняет ничью — игра продолжается.')); showToast(t('Stockfish отклоняет ничью')); }
    return;
  }

  // Персонаж: решение по оценке позиции
  const name = state.character ? state.character.name : t('Персонаж');
  startDrawDecision(t('{name} обдумывает предложение ничьей…', { name }));
  setCharacterTyping(true);
  const cp = await drawEvalFor(state.aiColor);
  if (startedAt !== state.gameStartedAt || state.isGameOver) return;
  setCharacterTyping(false);
  const decision = askCharacterAboutDraw('respond', cp);
  endDrawDecision();
  await sayAsCharacter(decision.message);
  if (startedAt !== state.gameStartedAt || state.isGameOver) return;
  if (decision.yes) finishDrawByAgreement();
  else showToast(t('{name} отклоняет ничью', { name }));
}

/* ---------- Ответ игрока на предложение соперника ---------- */
async function answerDrawOffer(accept) {
  const offer = drawState.offer;
  if (!offer || state.isGameOver) return;
  if (state.mode === 'online') {
    clearDrawOffer();
    const result = await onlineAnswerDraw(accept); // online.js
    if (!accept && result !== 'declined') syncOnlineFromServer();
    return;
  }
  if (accept) { finishDrawByAgreement(); return; }
  clearDrawOffer();
  if (state.mode === 'friend') { showToast(t('Ничья отклонена — игра продолжается')); return; }
  drawState.declinedByPlayer++;
  logSystemChat(t('Вы отклонили ничью.'));
  if (state.mode === 'characters') await sayAsCharacter(uiLang === 'en' ? 'Then we play on.' : 'Тогда продолжаем.');
}

/* ---------- После каждого хода ---------- */
// Вызывается из onMoveMade (game.js) после проверки конца партии.
function drawAfterMove(move, isUserMove, isOver) {
  if (isOver) { clearDrawOffer(); return; }
  const offer = drawState.offer;
  if (offer) {
    // Ход того, кому предложили, — отказ
    const receiverMoved = state.mode === 'friend'
      ? move.color !== offer.from
      : (offer.from === 'opponent' && isUserMove) || (offer.from === 'player' && !isUserMove);
    if (receiverMoved) {
      clearDrawOffer();
      if (state.mode === 'ai' || state.mode === 'characters') {
        drawState.declinedByPlayer++;
        logSystemChat(t('Вы продолжили партию — предложение ничьей отклонено.'));
      }
    }
  }
  renderDrawUi();
  if (!isUserMove && (state.mode === 'ai' || state.mode === 'characters')) maybeOpponentOffersDraw();
}

// Соперник сам решает, предложить ли ничью (после своего хода, в ход игрока)
async function maybeOpponentOffersDraw() {
  const ply = drawPlies();
  const startedAt = state.gameStartedAt;
  if (ply < DRAW_MIN_PLY || drawState.offer || drawState.deciding || state.isGameOver) return;
  const last = drawState.lastOffer.opponent;
  if (last != null && ply - last < CHARACTER_DRAW_AFTER_DECLINE) return;
  const stillCurrent = () => startedAt === state.gameStartedAt && !state.isGameOver && drawPlies() === ply && !drawState.offer && !drawState.deciding;

  if (state.mode === 'ai') {
    if (!await stockfishWantsDraw() || !stillCurrent()) return;
    drawState.lastOffer.opponent = ply;
    drawState.offer = { from: 'opponent', ply };
    logSystemChat(t('Stockfish предлагает ничью.'));
    playSound('notification');
    renderDrawUi();
    return;
  }

  // Персонаж: оценка позиции и склонность к ничьим
  if (!state.character || ply - drawState.lastCharacterCheck < CHARACTER_DRAW_CHECK_EVERY) return;
  if (state.isAsking || state.characterTyping || state.autoReplyPending) return;
  const drawishness = (state.character.drawishness ?? 30) / 100;
  if (Math.random() > 0.25 + 0.5 * drawishness) return;                  // не каждый раз, когда можно
  const cp = await drawEvalFor(state.aiColor);
  if (cp == null || !stillCurrent()) return;
  const late = ply >= 60;
  const equal = Math.abs(cp) <= 40 && (late || drawishness >= 0.4);
  const worse = cp <= -100 && cp >= -400 && drawishness >= 0.3;          // «спасти» худшую позицию
  const dead = nonPawnPieces() <= 4 && Math.abs(cp) <= 80;              // мало фигур, всё ровно
  if (!equal && !worse && !dead) return;
  drawState.lastCharacterCheck = ply;
  const decision = askCharacterAboutDraw('offer', cp);
  if (!decision || !decision.yes || !stillCurrent()) return;
  drawState.lastOffer.opponent = ply;
  drawState.offer = { from: 'opponent', ply };
  playSound('notification');
  renderDrawUi();
  await sayAsCharacter(decision.message || t('Может, ничья?'));
}

/* ---------- Партия по ссылке: предложение пришло с сервера ---------- */
// drawOfferBy — цвет предложившего из online_games (или null)
function applyOnlineDrawOffer(drawOfferBy) {
  if (state.mode !== 'online' || state.isGameOver) return;
  const had = drawState.offer;
  // Только что предложили сами, а сверка с сервером успела раньше записи — не «отказ»
  if (!drawOfferBy && had && had.from === 'player' && Date.now() - (had.at || 0) < 6000) return;
  if (!drawOfferBy) {
    if (had) {
      if (had.from === 'player') showToast(t('Соперник отклонил ничью'));
      clearDrawOffer();
    }
    return;
  }
  const from = drawOfferBy === state.playerColor ? 'player' : 'opponent';
  if (had && had.from === from) return;
  drawState.offer = { from, ply: drawPlies() };
  if (from === 'opponent') playSound('notification');
  renderDrawUi();
}

/* ---------- Кнопки ---------- */
$id('drawBtn').addEventListener('click', () => {
  playSound('ui');
  const reason = drawBlockReason();
  if (reason) { showToast(reason); return; }
  offerDrawFromPlayer();
});
$id('drawAcceptBtn').addEventListener('click', () => { playSound('ui'); answerDrawOffer(true); });
$id('drawDeclineBtn').addEventListener('click', () => { playSound('ui'); answerDrawOffer(false); });

;
// js/effects.js
// Анимации и звуки.
'use strict';

/* =========================================================================
   АНИМАЦИИ
   ========================================================================= */
function highlightLastMoveFade(from, to) {
  // Постоянная подсветка последнего хода — остаётся, пока не сделан следующий.
  $('#board .last-move-mark').removeClass('last-move-mark');
  $(`#board .square-${from}, #board .square-${to}`).addClass('last-move-mark');
  $('#board .last-move-src, #board .last-move-dst').removeClass('last-move-src last-move-dst is-fading');
  const $from = $(`#board .square-${from}`).addClass('last-move-src');
  const $to = $(`#board .square-${to}`).addClass('last-move-dst');
  setTimeout(() => { $from.addClass('is-fading'); $to.addClass('is-fading'); }, 650);
  setTimeout(() => {
    $from.removeClass('last-move-src is-fading');
    $to.removeClass('last-move-dst is-fading');
  }, 2200);
}

function animateCapture(square, color = 'red') {
  const $sq = $(`#board .square-${square}`);
  const cls = color === 'green' ? 'capture-flash-green' : 'capture-flash-red';
  $sq.addClass(cls);
  setTimeout(() => $sq.removeClass(cls), 800);
}

/* =========================================================================
   ЗВУК (аудиофайлы из assests/)
   ========================================================================= */
// Соответствие событий и файлов из папки assests:
//   step.mp3  — ход/взятие фигуры
//   check.mp3 — шах
//   win.mp3   — победа игрока
//   lose.mp3  — поражение игрока
//   error.mp3 — ошибка (неверный ход, сбой сети, неверный ввод)
//   click.mp3 — клик по интерфейсу
//   ach.mp3   — получено достижение
//   catch-N.mp3 — поймана падающая фигура на главном экране, см. playCatchSound()
const CATCH_SOUNDS = ['catch2', 'catch3', 'catch4', 'catch5', 'catch6', 'catch7', 'catch8', 'catch9', 'catch10'];
const SOUND_FILES = {
  move: 'assests/step.mp3',
  capture: 'assests/step.mp3',
  check: 'assests/check.mp3',
  win: 'assests/win.mp3',
  lose: 'assests/lose.mp3',
  error: 'assests/error.mp3',
  ui: 'assests/click.mp3',
  achievement: 'assests/ach.mp3',
  notification: 'assests/notif.mp3',
};
CATCH_SOUNDS.forEach((kind) => { SOUND_FILES[kind] = `assests/catch-${kind.slice(5)}.mp3`; });

// Основной путь — Web Audio: файлы декодируются заранее, и звук начинается сразу.
// <audio> грузит файл при первом запуске, поэтому первый звук опаздывал. Он
// остаётся запасным вариантом — например, на file:// fetch не работает.
const SoundContext = window.AudioContext || window.webkitAudioContext;
const audioCtx = SoundContext ? new SoundContext({ latencyHint: 'interactive' }) : null;
const soundBuffers = {}; // kind -> декодированный звук

// MP3-кодировщик дописывает в начало 10–60 мс тишины, и короткий звук (клик,
// ход) заметно опаздывает. Отрезаем всё до первого слышимого отсчёта.
const SOUND_SILENCE_LEVEL = 0.001; // ≈ −60 дБ
function trimLeadingSilence(buffer) {
  let start = buffer.length;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    let i = 0;
    while (i < start && Math.abs(data[i]) < SOUND_SILENCE_LEVEL) i++;
    start = i;
  }
  if (start === 0 || start >= buffer.length) return buffer;
  const trimmed = audioCtx.createBuffer(buffer.numberOfChannels, buffer.length - start, buffer.sampleRate);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    trimmed.copyToChannel(buffer.getChannelData(c).subarray(start), c);
  }
  return trimmed;
}

function preloadSounds(files = SOUND_FILES) {
  if (!audioCtx) return;
  const decoded = {}; // один файл у нескольких событий декодируем один раз
  Object.entries(files).forEach(([kind, src]) => {
    decoded[src] = decoded[src] || fetch(src, { priority: 'low' })
      .then(res => res.arrayBuffer())
      .then(data => audioCtx.decodeAudioData(data))
      .then(trimLeadingSilence);
    decoded[src].then(buffer => { soundBuffers[kind] = buffer; }).catch(() => {});
  });
}

// Браузер разрешает звук только после действия пользователя. Будим контекст уже
// на нажатии, а не на отпускании, чтобы первый клик прозвучал без задержки.
const AUDIO_UNLOCK_EVENTS = ['pointerdown', 'touchend', 'keydown', 'click'];
function unlockAudio() {
  if (pendingSounds) {
    preloadSounds(pendingSounds);
    pendingSounds = null;
  }
  audioCtx.resume().then(() => {
    AUDIO_UNLOCK_EVENTS.forEach(name => window.removeEventListener(name, unlockAudio, true));
  }).catch(() => {});
}
// Для первого клика достаточно одного файла. Остальные понадобятся после ввода.
let pendingSounds = null;
if (audioCtx) {
  AUDIO_UNLOCK_EVENTS.forEach(name => window.addEventListener(name, unlockAudio, true));
  const { ui, ...rest } = SOUND_FILES;
  pendingSounds = rest;
  preloadSounds({ ui });
}

const soundElCache = {};
function getSoundTemplate(kind) {
  const src = SOUND_FILES[kind];
  if (!src) return null;
  if (!soundElCache[kind]) {
    const audio = new Audio(src);
    audio.preload = 'auto';
    soundElCache[kind] = audio;
  }
  return soundElCache[kind];
}
// Какая настройка отвечает за какую категорию звука:
//   soundMoves    — звук хода (step)
//   soundCaptures — звук взятия (step)
//   soundCheck    — звук шаха (check)
//   soundMate     — звуки победы/поражения (win/lose)
//   soundUi       — звуки интерфейса: клики, ошибки, достижения (click/error/ach)
function isSoundKindEnabled(kind) {
  const s = state.settings;
  if (kind === 'move') return s.soundMoves;
  if (kind === 'capture') return s.soundCaptures;
  if (kind === 'check') return s.soundCheck;
  if (kind === 'win' || kind === 'lose') return s.soundMate;
  if (kind === 'ui' || kind === 'error' || kind === 'achievement' || kind === 'ach') return s.soundUi;
  if (kind === 'notification' || CATCH_SOUNDS.includes(kind)) return s.soundUi;
  return false;
}
function playBufferedSound(buffer, volume, rate) {
  const source = audioCtx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const gain = audioCtx.createGain();
  gain.gain.value = volume;
  source.connect(gain).connect(audioCtx.destination);
  source.start();
}
// rate — скорость воспроизведения: заодно меняет высоту звука
function playSound(kind, rate = 1) {
  if (kind === 'ach') kind = 'achievement';
  if (!isSoundKindEnabled(kind)) return;
  const volume = clamp(state.settings.volume / 100, 0, 1);
  if (kind === 'move' && window.Coat?.playMove(volume)) return;
  if (window.Coat) kind = window.Coat.soundKey(kind);
  if (kind === null) return;
  if (soundBuffers[kind]) {
    playBufferedSound(soundBuffers[kind], volume, rate);
    return;
  }
  const template = getSoundTemplate(kind);
  if (!template) return;
  try {
    const node = template.cloneNode(true);
    node.volume = volume;
    node.playbackRate = rate;
    const playPromise = node.play();
    if (playPromise && typeof playPromise.catch === 'function') playPromise.catch(() => {});
  } catch (e) { /* тихо игнорируем */ }
}
// Случайный звук клавиши, но не тот же, что в прошлый раз, и чуть разной высоты
let lastCatchSound = null;
function playCatchSound() {
  const choices = CATCH_SOUNDS.filter(kind => kind !== lastCatchSound);
  lastCatchSound = choices[Math.floor(Math.random() * choices.length)];
  playSound(lastCatchSound, 0.96 + Math.random() * 0.08);
}
window.playChessSound = playSound;

;
// js/settings.js
// Панель настроек.
'use strict';

/* =========================================================================
   ПАНЕЛЬ НАСТРОЕК
   ========================================================================= */
function syncAutoHintAvailability() {
  const row = $id('autoHintRow');
  const delayRow = $id('autoHintDelayRow');
  const note = $id('autoHintCharacterNote');
  if (!row || !delayRow || !note) return;
  const isCharacterMode = state.mode === 'characters';
  row.classList.toggle('hidden', isCharacterMode);
  note.classList.toggle('hidden', !isCharacterMode);
  delayRow.classList.toggle('hidden', isCharacterMode || !state.settings.autoHint);
}

/* Настройки — это view внутри общей боковой Side Panel (см. блок навигации
   ниже), а не отдельный overlay. Эти функции сохранены как совместимый
   тонкий алиас поверх единого navigateTo()/navigateBack(), т.к. на них
   могут быть внешние ссылки; вся реальная логика — в navigationState. */
function openSettingsPanel() {
  if (!$id('menuOverlay')) {
    console.error('Боковая панель (menuOverlay) не найдена');
    return;
  }
  if (!$id('menuOverlay').classList.contains('open')) openSidePanel();
  navigateTo('settings');
}
function closeSettingsPanel() {
  if (typeof getCurrentView === 'function' && getCurrentView() === 'settings') navigateBack();
}

// Прогреваем варианты при открытии настроек (side-panel.js).
// При обычном входе нужен только конь выбранного цвета.
const homeKnightPreloaded = new Map();
function preloadHomeKnights() {
  for (const accent of Object.keys(darkKnightFiles)) {
    const src = homeKnightSource(accent);
    if (src === window.__homeKnightSrc || homeKnightPreloaded.has(src)) continue;
    const img = new Image();
    img.fetchPriority = 'low';
    img.src = src;
    if (img.decode) img.decode().catch(() => {});
    homeKnightPreloaded.set(src, img);
  }
}

function applyAccent(name) {
  document.documentElement.setAttribute('data-accent', name);
  localStorage.setItem('chessAccent', name);
  state.settings.accent = name;
  document.dispatchEvent(new Event(PALETTE_CHANGED_EVENT));
  document.querySelectorAll('.accent-swatch').forEach(el => {
    el.classList.toggle('is-active', el.dataset.accent === name);
  });
  applyFaviconAccent(name);
}

document.addEventListener(PALETTE_CHANGED_EVENT, () => {
  const src = homeKnightSource(document.documentElement.dataset.accent);
  window.__homeKnightSrc = src;
  for (const img of document.querySelectorAll('#homeKnightImg, #loadingKnightImg, .tour-hero[src]')) {
    if (img.getAttribute('src') !== src) img.src = src;
  }
});

/* ---- Иконка во вкладке в цвет акцента ----
   Берём золотую иконку и перекрашиваем на canvas: каждый пиксель смешиваем
   между фоном и цветом акцента в той же пропорции, в какой он был между
   фоном и золотом, — так сглаживание краёв буквы сохраняется. Цвета — тёмной
   темы: фон иконки тёмный всегда. Иконку установленного приложения браузер
   запоминает при установке, её так не поменять. */
const FAVICON_ACCENT_RGB = {
  maroon: [0xc9, 0x70, 0x7a],
  blue: [0x5b, 0x8f, 0xd9],
  green: [0x5f, 0xbf, 0x85],
  purple: [0xa7, 0x7b, 0xea],
  rose: [0xd9, 0x8c, 0xaf],
};
const FAVICON_SRC = 'assests/icon-192.png';
const FAVICON_SIZE = 64; // запас под экраны с высокой плотностью пикселей
let faviconSource = null;

function applyFaviconAccent(name) {
  const link = document.querySelector('link[rel="icon"][type="image/png"]');
  if (!link) return;
  link.dataset.src ||= link.getAttribute('href');
  const accent = FAVICON_ACCENT_RGB[name];
  if (!accent) { link.href = link.dataset.src; return; }

  if (!faviconSource) {
    faviconSource = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = FAVICON_SRC;
    });
  }
  faviconSource.then((img) => {
    if (state.settings.accent !== name) return; // пока грузилось, выбрали другой цвет
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = FAVICON_SIZE;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, FAVICON_SIZE, FAVICON_SIZE);
    const data = ctx.getImageData(0, 0, FAVICON_SIZE, FAVICON_SIZE);
    const px = data.data;
    // Фон — угловой пиксель, «золото» — самый яркий: так не зависим от точных цветов файла
    const bg = [px[0], px[1], px[2]];
    let gold = bg, goldLum = -1;
    for (let i = 0; i < px.length; i += 4) {
      const lum = px[i] + px[i + 1] + px[i + 2];
      if (lum > goldLum) { goldLum = lum; gold = [px[i], px[i + 1], px[i + 2]]; }
    }
    const span = goldLum - (bg[0] + bg[1] + bg[2]) || 1;
    for (let i = 0; i < px.length; i += 4) {
      const k = Math.min(1, Math.max(0, (px[i] + px[i + 1] + px[i + 2] - bg[0] - bg[1] - bg[2]) / span));
      for (let c = 0; c < 3; c++) px[i + c] = Math.round(bg[c] + (accent[c] - bg[c]) * k);
    }
    ctx.putImageData(data, 0, 0);
    link.href = canvas.toDataURL('image/png');
  }).catch(() => { link.href = link.dataset.src; });
}

function applyBoardStyle(name) {
  document.documentElement.setAttribute('data-board-style', name);
  localStorage.setItem('chessBoardStyle', name);
  state.settings.boardStyle = name;
  document.querySelectorAll('#boardStyleRow [data-board-style]').forEach(el => {
    el.classList.toggle('is-active', el.dataset.boardStyle === name);
  });
  // У контрастной доски свои, более резкие фигуры (pieceThemeFn) — перерисовываем
  if (state.board && state.game) state.board.position(state.game.fen(), false);
}

function applyLiteMode(on) {
  state.settings.liteMode = on;
  localStorage.setItem('chess_liteMode', on ? '1' : '0');
  document.documentElement.classList.toggle('lite', on);
  // Фон главного экрана перезапускаем: в лёгком режиме он стоит на месте
  if (!$id('homeScreen').classList.contains('hidden')) initHomeFigures();
}

function applyHomeBackground(name, restart) {
  state.settings.homeBackground = name;
  localStorage.setItem('chess_homeBackground', name);
  document.querySelectorAll('#homeBackgroundRow .board-style-btn').forEach(el => {
    el.classList.toggle('is-active', el.dataset.homeBg === name);
  });
  if (restart && !$id('homeScreen').classList.contains('hidden')) initHomeFigures();
}

/* ---- Режим анализа («Стандартный» / «Слабый ПК») ---- */
function applyAnalysisMode(mode) {
  const value = mode === 'weak' ? 'weak' : 'standard';
  state.settings.analysisMode = value;
  localStorage.setItem('chess_analysisMode', value);
  document.querySelectorAll('#analysisModeRow .board-style-btn').forEach(el => {
    el.classList.toggle('is-active', el.dataset.analysisMode === value);
  });
  const desc = $id('analysisModeDesc');
  if (desc) {
    desc.textContent = value === 'weak'
      ? t('После каждого хода — короткий анализ (глубина ~12), затем движок полностью останавливается. Минимальная нагрузка на процессор.')
      : t('Infinite Analysis: пока вы думаете над ходом, движок непрерывно анализирует позицию в фоне. Итоговый анализ партии строится почти мгновенно, но нагрузка на процессор повышена.');
  }
}

// Настройку режима анализа нельзя менять во время партии — блокируем
// переключатель и показываем подсказку, пока идёт партия.
function syncAnalysisModeLock() {
  const row = $id('analysisModeRow');
  const note = $id('analysisModeLockNote');
  if (!row || !note) return;
  const locked = !!state.game && !state.isGameOver;
  row.classList.toggle('is-disabled', locked);
  note.classList.toggle('hidden', !locked);
  row.querySelectorAll('.board-style-btn').forEach(btn => { btn.disabled = locked; });
}

function resetAutoHintTimer() {
  clearTimeout(autoHintTimer);
  if (state.mode === 'characters' || state.mode === 'online') return;
  if (!state.settings.autoHint || !state.game || state.isGameOver) return;
  if (state.game.turn() !== state.playerColor) return;
  autoHintTimer = setTimeout(() => {
    const input = $id('chatInput');
    if (!state.isAsking && !state.isGameOver && !input.value && !input.disabled) {
      input.value = t('Дай короткую подсказку по текущей позиции.');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      handleAsk();
    }
  }, state.settings.autoHintDelay * 1000);
}

/* initSettingsPanel() отвечает ТОЛЬКО за внутренние контролы настроек
   (тема/акцент/доска/время/звук/ИИ/автоподсказки/производительность).
   Открытие/закрытие и место настроек в навигации — забота Side Panel
   (см. initMenuPanel() и navigateTo('settings') ниже). Раньше здесь же
   навешивался обработчик на appSettingsBtn, из-за чего кнопка ☰ в игре
   открывала Settings напрямую, в обход меню, — источник "часть кнопок
   работает непредсказуемо". Убрано: кнопка ☰ всегда открывает Side Panel. */
function initSettingsPanel() {
  // Тема
  $id('settingsThemeToggle').addEventListener('click', () => { toggleTheme(); playSound('ui'); });

  // Акцент
  applyAccent(state.settings.accent);
  document.querySelectorAll('.accent-swatch').forEach(el => {
    el.addEventListener('click', () => { applyAccent(el.dataset.accent); playSound('ui'); });
  });

  // Оформление доски
  applyBoardStyle(state.settings.boardStyle);
  document.querySelectorAll('#boardStyleRow [data-board-style]').forEach(el => {
    el.addEventListener('click', () => {
      applyBoardStyle(el.dataset.boardStyle);
      window.Coat?.useStandardBoard();
      playSound('ui');
    });
  });

  // Режим анализа (заблокирован во время партии — см. syncAnalysisModeLock)
  applyAnalysisMode(state.settings.analysisMode);
  document.querySelectorAll('#analysisModeRow .board-style-btn').forEach(el => {
    el.addEventListener('click', () => {
      if (el.disabled) return;
      applyAnalysisMode(el.dataset.analysisMode);
      playSound('ui');
    });
  });
  syncAnalysisModeLock();
  // ---- Время партии ----
  const timeLimitedToggle = $id('timeLimitedToggle');
  const timeControlRow = $id('timeControlRow');
  const timeSlider = $id('timeControlSlider');

  timeLimitedToggle.checked = state.settings.timeLimited;
  timeControlRow.classList.toggle('hidden', !state.settings.timeLimited);

  timeLimitedToggle.addEventListener('change', () => {
    state.settings.timeLimited = timeLimitedToggle.checked;
    localStorage.setItem('chessTimeLimited', timeLimitedToggle.checked ? '1' : '0');
    timeControlRow.classList.toggle('hidden', !timeLimitedToggle.checked);
    playSound('ui');
    if (state.game && !state.isGameOver) {
      resetTimers();
      startTimer();
    }
  });

  timeSlider.value = state.settings.timeControl;
  $id('timeControlValue').textContent = state.settings.timeControl;
  timeSlider.addEventListener('input', () => {
    state.settings.timeControl = parseInt(timeSlider.value, 10);
    $id('timeControlValue').textContent = timeSlider.value;
    localStorage.setItem('chessTimeControl', timeSlider.value);
    if (state.game && !state.isGameOver) {
      resetTimers();
      startTimer();
    }
});

  // Незаконченная партия восстанавливается на главном экране после перезагрузки.
  document.querySelectorAll('#languageRow .board-style-btn').forEach(el => {
    el.classList.toggle('is-active', el.dataset.language === uiLang);
    el.addEventListener('click', () => {
      if (el.dataset.language === uiLang) return;
      playSound('ui');
      checkpointLocalGame();
      setLanguage(el.dataset.language);
    });
  });

  // Звук: чекбоксы
  const soundIds = ['soundMoves', 'soundCaptures', 'soundCheck', 'soundMate', 'soundUi'];
  const soundKindMap = {
    soundMoves: 'move',
    soundCaptures: 'capture',
    soundCheck: 'check',
    soundMate: 'win',
    soundUi: 'ui'
  };
  soundIds.forEach(id => {
    const el = $id(id);
    el.checked = state.settings[id];
    el.addEventListener('change', () => {
      state.settings[id] = el.checked;
      localStorage.setItem('chess_' + id, el.checked ? '1' : '0');
      const kind = soundKindMap[id];
      if (kind) {
        // playSound сам проверит, включён ли этот звук в настройках
        playSound(kind);
      }
    });
  });

  const volumeSlider = $id('volumeSlider');
  volumeSlider.value = state.settings.volume;
  $id('volumeValue').textContent = state.settings.volume;
  volumeSlider.addEventListener('input', () => {
    state.settings.volume = parseInt(volumeSlider.value, 10);
    $id('volumeValue').textContent = volumeSlider.value;
    localStorage.setItem('chessVolume', volumeSlider.value);
  });
  volumeSlider.addEventListener('change', () => playSound('ui'));

  // ИИ: температура
  const tempSlider = $id('temperatureSlider');
  tempSlider.value = state.settings.temperature;
  $id('temperatureValue').textContent = state.settings.temperature;
  tempSlider.addEventListener('input', () => {
    state.settings.temperature = parseInt(tempSlider.value, 10);
    $id('temperatureValue').textContent = state.settings.temperature;
    localStorage.setItem('chessTemperature', String(tempSlider.value));
  });

  // ИИ: длина ответа
  const respSelect = $id('responseLengthSelect');
  respSelect.value = state.settings.responseLength;
  respSelect.addEventListener('change', () => {
    state.settings.responseLength = respSelect.value;
    localStorage.setItem('chessResponseLength', respSelect.value);
  });

  // Автоподсказки
  const autoHintToggle = $id('autoHintToggle');
  const autoHintDelayRow = $id('autoHintDelayRow');
  const autoHintDelaySlider = $id('autoHintDelaySlider');
  autoHintToggle.checked = state.settings.autoHint;
  autoHintDelayRow.classList.toggle('hidden', !state.settings.autoHint);
  autoHintToggle.addEventListener('change', () => {
    state.settings.autoHint = autoHintToggle.checked;
    localStorage.setItem('chessAutoHint', autoHintToggle.checked ? '1' : '0');
    autoHintDelayRow.classList.toggle('hidden', !autoHintToggle.checked);
    resetAutoHintTimer();
  });
  autoHintDelaySlider.value = state.settings.autoHintDelay;
  $id('autoHintDelayValue').textContent = state.settings.autoHintDelay;
  autoHintDelaySlider.addEventListener('input', () => {
    state.settings.autoHintDelay = parseInt(autoHintDelaySlider.value, 10);
    $id('autoHintDelayValue').textContent = autoHintDelaySlider.value;
    localStorage.setItem('chessAutoHintDelay', autoHintDelaySlider.value);
  });

  // Лёгкий режим
  const liteToggle = $id('liteModeToggle');
  liteToggle.checked = state.settings.liteMode;
  liteToggle.addEventListener('change', () => applyLiteMode(liteToggle.checked));

  // Фон главного экрана
  applyHomeBackground(state.settings.homeBackground, false);
  document.querySelectorAll('#homeBackgroundRow .board-style-btn').forEach(el => {
    el.addEventListener('click', () => { applyHomeBackground(el.dataset.homeBg, true); playSound('ui'); });
  });

  // О программе
  $id('aboutLicensesLink').addEventListener('click', (e) => {
    e.preventDefault();
    showToast(t('chessboard.js, chess.js и Stockfish распространяются по своим open-source лицензиям (MIT/GPL)'));
  });
}

;
// js/profile-frames.js
// Аватарка профиля: своя картинка или фигура, и рамка за достижение.
'use strict';

/* =========================================================================
   РАМКИ ПРОФИЛЯ
   Каждая рамка открывается своим достижением. Список совпадает с функцией
   public.profile_frame_achievement в базе (миграция 20261115120000): сервер
   не даст надеть рамку, если достижения нет.
   ========================================================================= */
const PROFILE_FRAMES = [
  { id: 'none', name: 'Без рамки' },
  { id: 'bronze', name: 'Бронза', achievement: 'first_win' },
  { id: 'silver', name: 'Серебро ветерана', achievement: 'veteran_100' },
  { id: 'flame', name: 'Пламя', achievement: 'streak_10' },
  { id: 'stage', name: 'Сцена', achievement: 'crowd_favorite' },
  { id: 'diamond', name: 'Бриллиант', achievement: 'perfect_game' },
  { id: 'neon', name: 'Неон', achievement: 'terminator' },
  { id: 'grandmaster', name: 'Гроссмейстер', achievement: 'grandmaster_acc' },
  { id: 'legend', name: 'Легенда', achievement: 'legend_1000' },
  { id: 'holo', name: 'Голограмма', achievement: 'meta_100' },
];
const FRAME_CLASSES = PROFILE_FRAMES.map(f => `avatar-frame-${f.id}`);

function frameDef(id) { return PROFILE_FRAMES.find(f => f.id === id) || PROFILE_FRAMES[0]; }
function isFrameUnlocked(id) {
  const def = frameDef(id);
  return !def.achievement || !!window.Achievements?.isUnlocked?.(def.achievement);
}
function frameAchievementName(id) {
  const def = frameDef(id);
  if (!def.achievement) return '';
  const ach = window.Achievements?.getAchievements?.().find(a => a.id === def.achievement);
  return ach ? t(ach.name) : def.achievement;
}

// Своя картинка — ссылка на файл в бакете avatars, иначе это фигура-символ.
function isImageAvatar(avatar) { return typeof avatar === 'string' && /^https:\/\//.test(avatar); }

// Рисует аватар в элементе: картинка или символ плюс класс рамки.
// Рамку, которая перестала быть доступной (вошли в другой аккаунт), не показываем.
function paintAvatar(el, { avatar = '♟', frame = 'none' } = {}) {
  if (!el) return;
  el.classList.remove(...FRAME_CLASSES, 'has-frame', 'has-image');
  const frameId = frame && frame !== 'none' && isFrameUnlocked(frame) ? frame : 'none';
  if (frameId !== 'none') el.classList.add('has-frame', `avatar-frame-${frameId}`);
  if (isImageAvatar(avatar)) {
    el.classList.add('has-image');
    let img = el.querySelector('img.avatar-img');
    if (!img) {
      el.textContent = '';
      img = document.createElement('img');
      img.className = 'avatar-img';
      img.alt = '';
      img.decoding = 'async';
      img.addEventListener('error', () => { el.classList.remove('has-image'); img.remove(); el.textContent = '♟'; });
      el.appendChild(img);
    }
    if (img.getAttribute('src') !== avatar) img.src = avatar;
  } else {
    el.textContent = avatar || '♟';
  }
}

/* =========================================================================
   СВОЯ КАРТИНКА: выбор файла, кадрирование в круг, загрузка
   Картинку уменьшаем на устройстве до 256×256 WebP (обычно 10–30 КБ):
   в бакет уходит только готовая аватарка, а не фото на 5 МБ.
   ========================================================================= */
const AVATAR_SIZE = 256;
const cropState = { img: null, url: null, scale: 1, minScale: 1, x: 0, y: 0 };

function openAvatarCrop(file) {
  if (!file || !/^image\//.test(file.type)) { showToast(t('Выберите картинку')); return; }
  // Ссылку на файл держим, пока открыто окно: по ней же показывается превью
  if (cropState.url) URL.revokeObjectURL(cropState.url);
  const url = URL.createObjectURL(file);
  cropState.url = url;
  const img = new Image();
  img.onload = () => {
    cropState.img = img;
    const view = $id('avatarCropView');
    showModal('avatarCropModal');
    requestAnimationFrame(() => {
      const size = view.clientWidth;
      cropState.minScale = Math.max(size / img.naturalWidth, size / img.naturalHeight);
      cropState.scale = cropState.minScale;
      cropState.x = (size - img.naturalWidth * cropState.scale) / 2;
      cropState.y = (size - img.naturalHeight * cropState.scale) / 2;
      $id('avatarCropZoom').value = '0';
      const imgEl = $id('avatarCropImg');
      imgEl.src = img.src;
      renderCrop();
    });
  };
  img.onerror = () => { URL.revokeObjectURL(url); cropState.url = null; showToast(t('Не удалось открыть картинку')); };
  img.src = url;
}

// Картинка всегда закрывает круг целиком — без пустых краёв.
function clampCrop() {
  const size = $id('avatarCropView').clientWidth;
  const w = cropState.img.naturalWidth * cropState.scale;
  const h = cropState.img.naturalHeight * cropState.scale;
  cropState.x = clamp(cropState.x, size - w, 0);
  cropState.y = clamp(cropState.y, size - h, 0);
}
function renderCrop() {
  clampCrop();
  const imgEl = $id('avatarCropImg');
  imgEl.style.width = `${cropState.img.naturalWidth * cropState.scale}px`;
  imgEl.style.transform = `translate(${cropState.x}px, ${cropState.y}px)`;
}
function setCropScale(next, cx, cy) {
  const prev = cropState.scale;
  cropState.scale = clamp(next, cropState.minScale, cropState.minScale * 4);
  // Масштабируем вокруг точки (центра круга или пальцев), а не от угла
  cropState.x = cx - (cx - cropState.x) * (cropState.scale / prev);
  cropState.y = cy - (cy - cropState.y) * (cropState.scale / prev);
  renderCrop();
}

(function initAvatarCrop() {
  const view = $id('avatarCropView');
  if (!view) return;
  const zoom = $id('avatarCropZoom');
  const pointers = new Map();
  view.addEventListener('pointerdown', (e) => {
    view.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  view.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId) || !cropState.img) return;
    const prev = pointers.get(e.pointerId);
    const cur = { x: e.clientX, y: e.clientY };
    if (pointers.size === 2) {
      // Щипок двумя пальцами — масштаб
      const [a, b] = [...pointers.entries()].map(([id, p]) => (id === e.pointerId ? cur : p));
      const [pa, pb] = [...pointers.values()];
      const before = Math.hypot(pa.x - pb.x, pa.y - pb.y) || 1;
      const after = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const rect = view.getBoundingClientRect();
      setCropScale(cropState.scale * (after / before), (a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top);
      zoom.value = String(Math.round(((cropState.scale / cropState.minScale) - 1) / 3 * 100));
    } else {
      cropState.x += cur.x - prev.x;
      cropState.y += cur.y - prev.y;
      renderCrop();
    }
    pointers.set(e.pointerId, cur);
  });
  const release = (e) => pointers.delete(e.pointerId);
  view.addEventListener('pointerup', release);
  view.addEventListener('pointercancel', release);
  view.addEventListener('wheel', (e) => {
    if (!cropState.img) return;
    e.preventDefault();
    const rect = view.getBoundingClientRect();
    setCropScale(cropState.scale * (e.deltaY < 0 ? 1.08 : 1 / 1.08), e.clientX - rect.left, e.clientY - rect.top);
    zoom.value = String(Math.round(((cropState.scale / cropState.minScale) - 1) / 3 * 100));
  }, { passive: false });
  zoom.addEventListener('input', () => {
    if (!cropState.img) return;
    const size = view.clientWidth;
    setCropScale(cropState.minScale * (1 + (Number(zoom.value) / 100) * 3), size / 2, size / 2);
  });
  $id('avatarCropCancelBtn').addEventListener('click', () => { playSound('ui'); hideModal('avatarCropModal'); });
  $id('avatarCropSaveBtn').addEventListener('click', saveCroppedAvatar);
  $id('profileAvatarUploadBtn').addEventListener('click', () => { playSound('ui'); $id('profileAvatarFile').click(); });
  $id('profileAvatarFile').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = ''; // тот же файл можно выбрать снова
    if (file) openAvatarCrop(file);
  });
})();

function croppedAvatarBlob() {
  const size = $id('avatarCropView').clientWidth;
  const k = AVATAR_SIZE / size;
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cropState.img, cropState.x * k, cropState.y * k,
    cropState.img.naturalWidth * cropState.scale * k, cropState.img.naturalHeight * cropState.scale * k);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      // Safari старых версий не умеет WebP — тогда JPEG
      if (blob && blob.type === 'image/webp') resolve(blob);
      else canvas.toBlob(resolve, 'image/jpeg', 0.88);
    }, 'image/webp', 0.86);
  });
}

async function saveCroppedAvatar() {
  playSound('ui');
  const btn = $id('avatarCropSaveBtn');
  btn.disabled = true;
  btn.textContent = t('Сохраняю…');
  try {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) throw new Error(t('Войдите в аккаунт, чтобы загрузить аватарку'));
    const blob = await croppedAvatarBlob();
    if (!blob) throw new Error(t('Не удалось подготовить картинку'));
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `${user.id}/avatar.${ext}`;
    const { error } = await sb.storage.from('avatars').upload(path, blob, { upsert: true, contentType: blob.type, cacheControl: '3600' });
    if (error) throw error;
    const { data } = sb.storage.from('avatars').getPublicUrl(path);
    // Версия в ссылке — чтобы браузер не показывал старую картинку из кэша
    const url = `${data.publicUrl}?v=${Date.now()}`;
    profileEditDraft.avatar = url;
    renderProfileEditAvatar();
    hideModal('avatarCropModal');
  } catch (error) {
    console.error('Не удалось загрузить аватарку:', error);
    showToast(t('Не удалось загрузить аватарку: {error}', { error: error.message || error }));
  } finally {
    btn.disabled = false;
    btn.textContent = t('Готово');
  }
}

/* =========================================================================
   ВЫБОР В РЕДАКТОРЕ ПРОФИЛЯ
   Черновик живёт до «Сохранить»: отмена ничего не меняет в профиле.
   ========================================================================= */
const profileEditDraft = { avatar: '♟', frame: 'none' };

function startProfileEditDraft(acc) {
  profileEditDraft.avatar = acc.avatar || '♟';
  profileEditDraft.frame = acc.frame && isFrameUnlocked(acc.frame) ? acc.frame : 'none';
  renderProfileEditAvatar();
  renderFramePicker();
}

function renderProfileEditAvatar() {
  paintAvatar($id('profileEditAvatarPreview'), profileEditDraft);
  const isImage = isImageAvatar(profileEditDraft.avatar);
  document.querySelectorAll('#profileAvatarPicker .avatar-choice-btn').forEach(btn => {
    btn.classList.toggle('is-active', !isImage && btn.dataset.avatar === profileEditDraft.avatar);
  });
  $id('profileAvatarUploadBtn').classList.toggle('is-active', isImage);
}

function renderFramePicker() {
  const box = $id('profileFramePicker');
  if (!box) return;
  const avatar = profileEditDraft.avatar;
  box.innerHTML = PROFILE_FRAMES.map((f) => {
    const unlocked = isFrameUnlocked(f.id);
    const active = profileEditDraft.frame === f.id;
    const hint = unlocked ? t(f.name) : t('Откроется за достижение «{name}»', { name: frameAchievementName(f.id) });
    return `<button type="button" class="frame-choice${active ? ' is-active' : ''}${unlocked ? '' : ' is-locked'}" data-frame="${f.id}" title="${escapeHtml(hint)}" aria-pressed="${active}" ${unlocked ? '' : 'aria-disabled="true"'}>
      <span class="frame-choice-avatar"></span>
      <span class="frame-choice-name">${escapeHtml(t(f.name))}</span>
      ${unlocked ? '' : `<span class="frame-choice-lock">${escapeHtml(frameAchievementName(f.id))}</span>`}
    </button>`;
  }).join('');
  box.querySelectorAll('.frame-choice').forEach((btn) => {
    // Превью рисуем мимо проверки открытости: закрытую рамку тоже видно
    const el = btn.querySelector('.frame-choice-avatar');
    el.classList.add('has-frame', `avatar-frame-${btn.dataset.frame}`);
    if (btn.dataset.frame === 'none') el.classList.remove('has-frame');
    if (isImageAvatar(avatar)) {
      el.classList.add('has-image');
      el.innerHTML = `<img class="avatar-img" alt="" src="${escapeHtml(avatar)}">`;
    } else el.textContent = avatar || '♟';
    btn.addEventListener('click', () => {
      if (!isFrameUnlocked(btn.dataset.frame)) {
        playSound('error');
        showToast(t('Откроется за достижение «{name}»', { name: frameAchievementName(btn.dataset.frame) }));
        return;
      }
      playSound('ui');
      profileEditDraft.frame = btn.dataset.frame;
      renderProfileEditAvatar();
      renderFramePicker();
    });
  });
}

;
// js/account.js
// Аккаунт и вход.
'use strict';

/* =========================================================================
   АККАУНТ
   -------------------------------------------------------------------------
   getAccount/saveAccount/clearAccount — локальный кэш в localStorage,
   нужен для мгновенной отрисовки профиля без ожидания сети. Источник
   истины — таблица profiles в Supabase; после логина/загрузки сессии
   кэш синхронизируется через fetchProfileFromSupabase().
   ========================================================================= */
const ACCOUNT_STORAGE_KEY = 'chessAccount';

function getAccount() {
  try {
    const raw = localStorage.getItem(ACCOUNT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}
function saveAccount(acc) {
  try { localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(acc)); } catch (e) {}
}
function clearAccount() {
  try { localStorage.removeItem(ACCOUNT_STORAGE_KEY); } catch (e) {}
}

// Подтягивает профиль пользователя из таблицы profiles и обновляет локальный кэш.
async function fetchProfileFromSupabase(userId) {
  const { data, error } = await sb
    .from('profiles')
    .select('name, avatar, elo, frame')
    .eq('id', userId)
    .single();
  if (error || !data) return null;
  const acc = { uid: userId, name: data.name, avatar: data.avatar || '♟', frame: data.frame || 'none', elo: data.elo ?? 1200 };
  // История рейтинга живёт только в локальном кэше (в profiles её нет):
  // не теряем её при каждой загрузке профиля, иначе график Elo обнуляется.
  const prev = getAccount();
  if (prev && (!prev.uid || prev.uid === userId) && Array.isArray(prev.eloHistory) && prev.eloHistory.length) {
    acc.eloHistory = prev.eloHistory;
    acc.lastEloGameKey = prev.lastEloGameKey;
    const last = acc.eloHistory[acc.eloHistory.length - 1];
    // Рейтинг изменился на другом устройстве — продолжаем график с него
    if (last && last.elo !== acc.elo) {
      acc.eloHistory.push({ n: last.n + 1, elo: acc.elo, delta: acc.elo - last.elo, ts: Date.now() });
    }
  }
  saveAccount(acc);
  return acc;
}

// Открытая вкладка могла остаться со старым локальным кэшем после изменения
// профиля на другом устройстве. Запрашиваем профиль при открытии панели.
let profileRefreshPromise = null;
function refreshAccountProfile() {
  if (profileRefreshPromise) return profileRefreshPromise;
  profileRefreshPromise = (async () => {
    try {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return null;
      const acc = await fetchProfileFromSupabase(user.id);
      if (!acc) return null;
      renderMenuProfile();
      if (getCurrentView() === 'profile') renderProfileView();
      return acc;
    } catch (error) {
      console.error('Не удалось обновить профиль:', error);
      return null;
    }
  })().finally(() => { profileRefreshPromise = null; });
  return profileRefreshPromise;
}

// Записывает изменения профиля (например, новый Elo) в Supabase и локальный кэш.
async function syncProfileToSupabase(userId, patch) {
  const { error } = await sb
    .from('profiles')
    .update(patch)
    .eq('id', userId);
  if (error) console.error('Не удалось сохранить профиль в Supabase:', error);
  return !error;
}

const ELO_HISTORY_LIMIT = 200;

// Гарантирует наличие eloHistory у старых аккаунтов (первая точка = стартовый Elo).
function ensureEloHistory(acc) {
  if (!Array.isArray(acc.eloHistory) || !acc.eloHistory.length) {
    acc.eloHistory = [{ n: 0, elo: Number.isFinite(acc.elo) ? acc.elo : 1200, delta: 0, ts: Date.now() }];
  }
  return acc.eloHistory;
}

/* ---- Рейтинг аккаунта ----
   Считает база (триггер apply_game_rating, миграция 20261115140000) при
   сохранении законченной партии против Stockfish или персонажа: классический
   Elo по результату и силе соперника. Браузер только показывает итог —
   раньше он сам считал рейтинг по точности и только после «Разобрать партию». */
function applyRatedGameResult(row) {
  if (!row || row.rating_delta == null || !Number.isFinite(row.player_elo)) return null;
  const acc = getAccount();
  if (!acc) return null;
  const before = row.player_elo;
  const after = before + row.rating_delta;
  const history = ensureEloHistory(acc);
  acc.elo = after;
  const lastPoint = history[history.length - 1];
  history.push({ n: lastPoint.n + 1, elo: after, delta: row.rating_delta, ts: Date.now() });
  if (history.length > ELO_HISTORY_LIMIT) {
    acc.eloHistory = [history[0], ...history.slice(-(ELO_HISTORY_LIMIT - 1))];
  }
  saveAccount(acc);
  renderMenuProfile();
  if (getCurrentView() === 'stats') renderStatsView();
  if (getCurrentView() === 'profile') renderProfileView();
  window.Achievements?.track?.('rating', { elo: after });
  return { before, after, delta: row.rating_delta };
}

function formatRatingChange(change) {
  const sign = change.delta > 0 ? '+' : change.delta < 0 ? '−' : '±';
  return t('Рейтинг {before} → {after} ({delta})', { before: change.before, after: change.after, delta: `${sign}${Math.abs(change.delta)}` });
}

function renderMenuProfile() {
  const avatarEl = $id('menuAvatar');
  const nameEl = $id('menuProfileName');
  const eloEl = $id('menuProfileElo');
  const authBtn = $id('menuAuthBtn');
  const cardEl = $id('menuProfileCard');
  if (!avatarEl || !nameEl || !eloEl || !authBtn || !cardEl) return;

  const acc = getAccount();
  if (acc) {
    paintAvatar(avatarEl, acc); // js/profile-frames.js
    nameEl.textContent = acc.name || t('Игрок');
    eloEl.textContent = `${Number.isFinite(acc.elo) ? acc.elo : 1200} Elo`;
    eloEl.classList.remove('hidden');
    authBtn.classList.add('hidden');
    cardEl.classList.remove('is-guest');
  } else {
    paintAvatar(avatarEl, {});
    nameEl.textContent = t('Гость');
    eloEl.classList.add('hidden');
    authBtn.classList.remove('hidden');
    cardEl.classList.add('is-guest');
  }
}

/* ---- Окно входа и регистрации ---- */
// reason — почему просим войти; показывается строкой под заголовком окна.
function openAuthModal(reason = '', { mode = 'login' } = {}) {
  const reasonEl = $id('authReason');
  reasonEl.textContent = reason;
  reasonEl.classList.toggle('hidden', !reason);
  ['authLoginEmail', 'authLoginPassword', 'authRegisterName', 'authRegisterEmail', 'authRegisterPassword', 'authRegisterPassword2',
    'authForgotEmail', 'authResetPassword', 'authResetPassword2'].forEach((id) => {
    const el = $id(id);
    if (el) el.value = '';
  });
  setAuthMode(mode);
  updatePasswordStrength('');
  showModal('authModal');
  $id('authModal').querySelector('.auth-modal').scrollTop = 0;
}
async function handleLogout() {
  await sb.auth.signOut();
  clearAccount();
  renderMenuProfile();
  if (typeof getCurrentView === 'function' && getCurrentView() === 'profile') renderProfileView();
  showToast(t('Вы вышли из аккаунта'));
}

;
// js/side-panel.js
// Правая боковая панель: стек навигации и меню.
'use strict';

/* =========================================================================
   ПРАВАЯ БОКОВАЯ ПАНЕЛЬ (SIDE PANEL) — ЕДИНАЯ СИСТЕМА НАВИГАЦИИ
   -------------------------------------------------------------------------
   Вся навигация приложения (Профиль / Настройки / Достижения / Статистика /
   О приложении) проходит через один navigation stack, а не через набор
   независимых пар open.../close... и showModal()/hideModal() для каждого
   раздела. Кнопка "Назад" ничего не угадывает — она просто снимает верхний
   элемент стека. Экран, соответствующий текущему верхнему элементу стека,
   получает класс .is-active; все остальные .side-view скрыты (display:none).
   ========================================================================= */
const SIDE_VIEWS = ['menu', 'profile', 'profile-edit', 'settings', 'membership', 'games', 'achievements', 'stats', 'about', 'faq'];
const SIDE_VIEW_TITLES = {
  menu: '',
  games: t('Мои партии'),
  profile: t('Профиль'),
  'profile-edit': t('Редактирование'),
  settings: t('Настройки'),
  membership: t('Конь в пальто'),
  achievements: t('Достижения'),
  stats: t('Статистика'),
  about: t('О приложении'),
  faq: t('Частые вопросы'),
};

const navigationState = { stack: ['menu'] };

// Иконки рисуем линией одной толщины: текстовые «✕» и «←» в разных шрифтах
// выходят разного размера и съезжают с центра кружка.
const MENU_CLOSE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const MENU_BACK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';

function getCurrentView() {
  return navigationState.stack[navigationState.stack.length - 1];
}

// Применяет текущий верхний view стека к DOM: показывает нужный .side-view,
// обновляет заголовок и кнопку "Назад/Закрыть", и вызывает hook раздела
// (заполнение реальными данными — профиль/статистика/достижения).
function renderSideView() {
  const view = getCurrentView();
  const panel = document.querySelector('.settings-panel');
  if (panel) {
    panel.classList.toggle('panel-expanded', view === 'achievements');
  }
  document.querySelectorAll('.side-view').forEach(el => {
    el.classList.toggle('is-active', el.id === `view-${view}`);
  });

  const titleEl = $id('sidePanelTitle');
  if (titleEl) titleEl.textContent = SIDE_VIEW_TITLES[view] || '';

  const backBtn = $id('menuBackBtn');
  if (backBtn) {
    if ($id('menuOverlay').classList.contains('open')) backBtn.focus({ preventScroll: true });
    const isRoot = navigationState.stack.length <= 1;
    backBtn.innerHTML = isRoot ? MENU_CLOSE_ICON : MENU_BACK_ICON;
    backBtn.setAttribute('aria-label', isRoot ? t('Закрыть') : t('Назад'));
  }

  if (view === 'menu') renderMenuProfile();
  else if (view === 'profile') renderProfileView();
  else if (view === 'settings') { syncAutoHintAvailability(); syncAnalysisModeLock(); preloadHomeKnights(); }
  else if (view === 'games') renderGamesView();
  else if (view === 'achievements') renderAchievementsGrid();
  else if (view === 'stats') renderStatsView();
}
function renderAchievementsGrid() {
  const container = document.getElementById('achievementsGridContainer');
  const summaryEl = document.getElementById('achievementsViewSummary');
  const barEl = document.getElementById('achievementsViewBar');
  if (!container) return;

  if (!window.Achievements || typeof window.Achievements.getAchievements !== 'function') {
    container.innerHTML = `<p class="modal-sub">${t('Модуль достижений недоступен.')}</p>`;
    const cards = container.querySelectorAll('.achv-card');
    cards.forEach((card, index) => {
      card.style.opacity = '0';
      card.style.transform = 'translateY(20px) scale(0.95)';
      card.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
      setTimeout(() => {
        card.style.opacity = '1';
        card.style.transform = 'translateY(0) scale(1)';
      }, 100 + index * 60);
    });
    return;
  }

  const list = window.Achievements.getAchievements();
  const stats = window.Achievements.getStats();
  const unlockedCount = list.filter(a => window.Achievements.isUnlocked(a.id)).length;
  const total = list.length;

  if (summaryEl) summaryEl.textContent = `${unlockedCount} / ${total}`;
  if (barEl) {
    const pct = total > 0 ? Math.round((unlockedCount / total) * 100) : 0;
    barEl.style.width = pct + '%';
  }

  // Сортируем: открытые сверху
  const sorted = list.slice().sort((a, b) => {
    const ua = window.Achievements.isUnlocked(a.id);
    const ub = window.Achievements.isUnlocked(b.id);
    return (ua === ub) ? 0 : (ua ? -1 : 1);
  });

  container.innerHTML = sorted.map(def => {
    const unlocked = window.Achievements.isUnlocked(def.id);
    const hideInfo = def.secret && !unlocked;
    const name = hideInfo ? '???' : def.name;
    const desc = hideInfo ? t('Секретное достижение') : def.desc;
    const icon = achievementIconSvg(hideInfo ? 'lock' : def.icon);
    const dateStr = unlocked ? new Date(window.Achievements.getUnlockDate(def.id)).toLocaleDateString(uiLocale) : '';
    let progressHtml = '';
    if (def.progress && !hideInfo) {
      const p = { ...def.progress(stats) };
      // Счётчики живут в браузере: на новом устройстве у полученного достижения
      // было «0 / 1». Полученное — значит, цель достигнута.
      if (unlocked) p.current = Math.max(p.current, p.goal);
      const pct = Math.min(100, Math.round((p.current / p.goal) * 100));
      progressHtml = `<div class="achv-progress"><div class="achv-progress-bar" style="width:${pct}%"></div></div>
        <div class="achv-progress-label">${Math.min(p.current, p.goal)} / ${p.goal}</div>`;
    }
    return `<div class="achv-card achv-tier-${hideInfo ? 'hidden' : def.reward} ${unlocked ? 'is-unlocked' : 'is-locked'} ${def.secret ? 'is-secret' : ''}" data-achievement-id="${escapeHtml(def.id)}" tabindex="-1">
      <div class="achv-card-icon">${icon}</div>
      <div class="achv-card-name">${escapeHtml(name)}</div>
      <div class="achv-card-desc">${escapeHtml(desc)}</div>
      ${progressHtml}
      ${unlocked ? `<div class="achv-card-date">${t('Получено: {date}', { date: dateStr })}</div>` : ''}
    </div>`;
  }).join('');

  // Применяем эффект "колеса" сразу же, не дожидаясь первого скролла —
  // ждём кадр отрисовки, чтобы карточки успели встать на свои места.
  if (typeof applySpinEffect === 'function') {
    requestAnimationFrame(() => requestAnimationFrame(applySpinEffect));
  }
}
// Переход вперёд — кладём новый view на вершину стека.
function navigateTo(view) {
  if (!SIDE_VIEWS.includes(view)) { console.warn('Неизвестный view боковой панели:', view); return; }
  if (getCurrentView() !== view) {
    navigationState.stack.push(view);
    playSound('ui');
  }
  renderSideView();
  if (view === 'profile') refreshAccountProfile();
}

// Кнопка "Назад" (и Escape) — ЕДИНСТВЕННЫЙ способ вернуться назад.
// Никаких if(profileOpen)/else if(settingsOpen) — просто pop() стека.
// Если мы уже в корне (menu) — закрываем панель целиком.
// Редактор профиля: изменили имя, аватар или рамку и уходим без «Сохранить» —
// спрашиваем, иначе изменения молча пропадали. После «Сохранить» профиль уже
// совпадает с черновиком, и вопроса нет.
function profileEditDirty() {
  if (typeof getCurrentView !== 'function' || getCurrentView() !== 'profile-edit') return false;
  const acc = getAccount() || {};
  const name = ($id('profileEditNameInput').value || '').trim().slice(0, 24) || t('Игрок');
  return name !== (acc.name || t('Игрок'))
    || (profileEditDraft.avatar || '♟') !== (acc.avatar || '♟')
    || (profileEditDraft.frame || 'none') !== (acc.frame && isFrameUnlocked(acc.frame) ? acc.frame : 'none');
}
function confirmLeaveProfileEdit() {
  return !profileEditDirty() || confirm(t('Изменения профиля не сохранены. Выйти без сохранения?'));
}

function navigateBack() {
  if (getCurrentView()==='membership' && window.Membership?.back()) return;
  if (!confirmLeaveProfileEdit()) return;
  if (navigationState.stack.length > 1) {
    navigationState.stack.pop();
    renderSideView();
  } else {
    closeSidePanel();
  }
}

function resetNavigation() {
  navigationState.stack = ['menu'];
  renderSideView();
}

let menuTrigger = null;
function openSidePanel() {
  if (!$id('menuOverlay')?.classList.contains('open')) menuTrigger = document.activeElement;
  resetNavigation(); // панель всегда открывается с корневого экрана — Menu
  const overlay = $id('menuOverlay');
  if (!overlay) { console.error('menuOverlay не найден'); return; }
  overlay.inert = false;
  overlay.classList.add('open');
  $id('menuBackBtn').focus({ preventScroll: true });
  playSound('ui');
  refreshAccountProfile();
}
function closeSidePanel() {
  if (!confirmLeaveProfileEdit()) return;
  const overlay = $id('menuOverlay');
  if (overlay?.classList.contains('open')) {
    overlay.classList.remove('open');
    overlay.inert = true;
    if (menuTrigger?.getClientRects().length) menuTrigger.focus({ preventScroll: true });
    menuTrigger = null;
  }
  // Стек намеренно не сбрасываем здесь — иначе смена view "мигала" бы прямо
  // во время анимации закрытия. Сброс происходит в openSidePanel() при
  // следующем открытии (см. resetNavigation()).
}

// Обратно совместимые алиасы — те же имена, что были в проекте раньше,
// чтобы не плодить дубликаты функций с другими названиями.
function openMenuPanel() { openSidePanel(); }
function closeMenuPanel() { closeSidePanel(); }

/* ---- Единый обработчик навигации меню ----
   Значения data-menu-action у пунктов меню ('profile', 'settings',
   'achievements', 'stats', 'about') совпадают с именами view — поэтому
   обработчик сводится к одному вызову navigateTo(). */
function handleMenuAction(action) {
  if (action === 'tour') { replayOnboarding(); return; } // js/onboarding.js
  navigateTo(action);
}

/* ---- Профиль ----
   openProfileModal()/openProfileEditModal() — сохранённые имена старых
   функций, теперь просто переключают view внутри панели вместо
   showModal('profileModal')/showModal('profileEditModal'). */
function openProfileModal() {
  navigateTo('profile');
}
function renderProfileView() {
  const acc = getAccount();
  const avatarEl = $id('profileViewAvatar');
  const nameEl = $id('profileViewName');
  const eloEl = $id('profileViewElo');
  const statsEl = $id('profileViewStats');
  const guestEl = $id('profileViewGuest');
  const editBtn = $id('profileEditBtn');
  const logoutBtn = $id('profileLogoutBtn');
  if (!avatarEl || !nameEl || !eloEl) return;

  if (acc) {
    paintAvatar(avatarEl, acc);
    nameEl.textContent = acc.name || t('Игрок');
    eloEl.textContent = `${Number.isFinite(acc.elo) ? acc.elo : 1200} Elo`;
    eloEl.classList.remove('hidden');
    if (guestEl) guestEl.classList.add('hidden');
    if (statsEl) statsEl.classList.remove('hidden');
    if (editBtn) editBtn.classList.remove('hidden');
    if (logoutBtn) logoutBtn.classList.remove('hidden');

    // Реальные данные из существующей системы достижений — без выдуманных значений.
    const stats = window.Achievements?.getStats?.();
    const eloStatEl = $id('profileStatElo');
    const winsEl = $id('profileStatWins');
    const gamesEl = $id('profileStatGames');
    if (eloStatEl) eloStatEl.textContent = Number.isFinite(acc.elo) ? acc.elo : 1200;
    if (winsEl) winsEl.textContent = stats && Number.isFinite(stats.winsTotal) ? stats.winsTotal : '—';
    if (gamesEl) gamesEl.textContent = stats && Number.isFinite(stats.gamesPlayed) ? stats.gamesPlayed : '—';
    renderProfileStreak();
    // Счётчики выше — из этого браузера. Партии аккаунта видны с любого устройства:
    // берём большее (история в базе ведётся с 10.11.2026, раньше считал только браузер).
    fetchAccountGameStats().then((remote) => {
      if (!remote || getCurrentView() !== 'profile') return;
      if (winsEl) winsEl.textContent = Math.max(stats?.winsTotal || 0, remote.wins);
      if (gamesEl) gamesEl.textContent = Math.max(stats?.gamesPlayed || 0, remote.games);
    });
    // Лимиты вопросов: сразу показываем последние известные, затем свежие с сервера
    renderProfileQuota();
    refreshChatQuota();
  } else {
    paintAvatar(avatarEl, {});
    nameEl.textContent = t('Гость');
    eloEl.classList.add('hidden');
    if (statsEl) statsEl.classList.add('hidden');
    if (editBtn) editBtn.classList.add('hidden');
    if (logoutBtn) logoutBtn.classList.add('hidden');
    if (guestEl) guestEl.classList.remove('hidden');
  }
}

function openProfileEditModal() {
  const acc = getAccount() || { name: '', avatar: '♟', elo: 1200 };
  $id('profileEditNameInput').value = acc.name || '';
  navigateTo('profile-edit');
  startProfileEditDraft(acc); // js/profile-frames.js
}
// Имя, аватар и рамка уходят и в базу: раньше они сохранялись только в этом
// браузере и пропадали при следующей загрузке профиля с сервера.
async function handleProfileEditSave() {
  const acc = getAccount() || { elo: 1200 };
  const name = ($id('profileEditNameInput').value || '').trim().slice(0, 24) || t('Игрок');
  const patch = { name, avatar: profileEditDraft.avatar || '♟', frame: profileEditDraft.frame || 'none' };
  Object.assign(acc, patch);
  if (!Number.isFinite(acc.elo)) acc.elo = 1200;
  saveAccount(acc);
  navigateBack(); // Save -> возвращаемся в Profile (renderProfileView вызовется сам)
  renderMenuProfile();
  if (state.game && !state.isGameOver) renderPlayerBars();
  const { data: { user } } = await sb.auth.getUser();
  const ok = user ? await syncProfileToSupabase(user.id, patch) : true;
  showToast(ok ? t('Профиль обновлён') : t('Профиль сохранён на этом устройстве, но не на сервере'));
}

/* ---- Достижения ----
   Полный список достижений с категориями/прогрессом/секретками рендерится
   через renderAchievementsGrid() (см. renderSideView()) напрямую из
   существующей системы window.Achievements — единственная система
   отображения достижений в приложении. */
function openAchievementsFromMenu() {
  navigateTo('achievements');
}

function openAchievementCard(id) {
  if (!confirmLeaveProfileEdit()) return false;
  if (!$id('menuOverlay')?.classList.contains('open')) openSidePanel();
  openAchievementsFromMenu();
  const card = $id('achievementsGridContainer').querySelector(`[data-achievement-id="${CSS.escape(id)}"]`);
  if (!card) return true;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
    || document.documentElement.classList.contains('lite');
  card.focus({ preventScroll: true });
  card.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'instant' : 'smooth' });
  card.classList.add('is-toast-target');
  return true;
}

/* ---- Статистика ---- */
function openStatsFromMenu() {
  navigateTo('stats');
}
function renderStatsView() {
  const eloEl = $id('statsViewElo');
  const body = $id('statsViewBody');
  const acc = getAccount();
  if (eloEl) eloEl.textContent = acc && Number.isFinite(acc.elo) ? acc.elo : '—';
  renderEloChartCard(acc);
  if (body) {
    const stats = window.Achievements?.getStats?.();
    // getStats() всегда возвращает объект с нулевыми значениями по умолчанию,
    // поэтому "нет данных" определяем по gamesPlayed, а не по наличию stats.
    const hasPlayed = stats && Number.isFinite(stats.gamesPlayed) && stats.gamesPlayed > 0;
    const emptyHtml = `<p class="modal-sub">${t('Пока нет статистики — сыграйте первую партию, чтобы увидеть свой прогресс.')}</p>`;
    body.innerHTML = hasPlayed ? renderStatsAsList(stats) : emptyHtml;
    // Итоги по партиям аккаунта — одинаковые на всех устройствах, поэтому сверху
    fetchAccountGameStats().then((remote) => {
      if (!remote || !remote.games || getCurrentView() !== 'stats') return;
      const row = (label, value) => `<div class="settings-row"><span class="settings-row-label">${escapeHtml(label)}</span><span>${value}</span></div>`;
      const winRate = remote.rated ? `${Math.round((remote.wins / remote.rated) * 100)}%` : '—';
      const summary = `<div class="stats-account-block">
        <div class="settings-group-title">${t('Партии в аккаунте')}</div>
        ${row(t('Сыграно'), remote.games)}${row(t('Побед'), remote.wins)}${row(t('Поражений'), remote.losses)}${row(t('Ничьих'), remote.draws)}${row(t('Процент побед'), winRate)}
      </div>`;
      body.innerHTML = summary + (hasPlayed ? `<div class="settings-group-title">${t('На этом устройстве')}</div>${renderStatsAsList(stats)}` : '');
    });
  }
}

const STAT_LABELS_RU = {
  gamesPlayed: t('Сыграно партий'),
  winsTotal: t('Побед всего'),
  currentWinStreak: t('Текущая серия побед'),
  bestWinStreak: t('Лучшая серия побед'),
  analysesCount: t('Проведено анализов партий'),
  charactersPlayed: t('Персонажей сыграно'),
  aiWinStreak: t('Побед подряд над Stockfish'),
  modesPlayed: t('Опробовано режимов игры'),
  checkTypesGiven: t('Видов шаха объявлено'),
  homeEnemiesKilled: t('Побеждено на главном экране'),
};
function humanizeStatKey(key) {
  if (STAT_LABELS_RU[key]) return STAT_LABELS_RU[key];
  const spaced = key.replace(/([A-Z])/g, ' $1').toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
function renderStatsAsList(stats) {
  const rows = [];
  Object.keys(stats).forEach(key => {
    const val = stats[key];
    if (Array.isArray(val)) {
      rows.push(`<div class="settings-row"><span class="settings-row-label">${escapeHtml(humanizeStatKey(key))}</span><span>${val.length}</span></div>`);
    } else if (val !== null && typeof val === 'object') {
      // сложные вложенные объекты пропускаем — им нужен отдельный экран
    } else if (val !== undefined) {
      rows.push(`<div class="settings-row"><span class="settings-row-label">${escapeHtml(humanizeStatKey(key))}</span><span>${escapeHtml(String(val))}</span></div>`);
    }
  });
  return rows.length ? rows.join('') : `<p class="modal-sub">${t('Пока нет данных.')}</p>`;
}

/* ---- Мини-график Elo (SVG, раскрывается под ELO-хиро) ---- */
function buildEloChartSvg(history) {
  const W = 300, H = 120, padX = 10, padY = 14;
  const elos = history.map(p => p.elo);
  let min = Math.min(...elos), max = Math.max(...elos);
  if (min === max) { min -= 10; max += 10; }
  const span = max - min;
  const stepX = history.length > 1 ? (W - padX * 2) / (history.length - 1) : 0;

  const points = history.map((p, i) => ({
    ...p,
    x: padX + i * stepX,
    y: padY + (H - padY * 2) * (1 - (p.elo - min) / span),
  }));

  const linePoints = points.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const dots = points.map(p => `
    <g class="elo-point" tabindex="0" data-n="${p.n}" data-elo="${p.elo}" data-delta="${p.delta}"
       transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})">
      <circle class="elo-point-hit" r="9"></circle>
      <circle class="elo-point-dot" r="3"></circle>
    </g>`).join('');

  return `<svg class="stats-elo-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
    <polyline class="elo-line" points="${linePoints}" fill="none"></polyline>
    ${dots}
  </svg>`;
}

function renderEloChartCard(acc) {
  const wrap = $id('statsEloChartInner');
  if (!wrap) return;
  const history = acc ? ensureEloHistory(acc) : null;
  if (!history || history.length < 2) {
    wrap.innerHTML = `<p class="modal-sub stats-elo-chart-empty">${t('График появится после первой рейтинговой партии.')}</p>`;
    return;
  }
  wrap.innerHTML = buildEloChartSvg(history) + '<div class="elo-tooltip" id="statsEloTooltip" hidden></div>';
}

/* ---- О приложении ---- */
function openAboutFromMenu() {
  navigateTo('about');
}

;
// js/side-panel-views.js
// Разделы боковой панели: профиль, достижения, статистика, вход, обратная связь, о приложении.
'use strict';

/* =========================================================================
   ИНИЦИАЛИЗАЦИЯ РАЗДЕЛОВ БОКОВОЙ ПАНЕЛИ
   Каждый раздел инициализируется отдельно и один раз (флаг *Initialized
   защищает от повторного навешивания обработчиков при повторных вызовах).
   initMenuPanel() отвечает ТОЛЬКО за открытие/закрытие панели, backdrop,
   Escape и клики по пунктам меню — ничего больше.
   ========================================================================= */
let menuPanelInitialized = false;
function initMenuPanel() {
  if (menuPanelInitialized) return;
  menuPanelInitialized = true;

  const homeBtn = $id('homeSettingsBtn');
  const appBtn = $id('appSettingsBtn');
  const backBtn = $id('menuBackBtn');
  const backdrop = $id('menuBackdrop');

  // ☰ (и справа на главном экране, и справа в игре) — ВСЕГДА открывает
  // Side Panel и ничего больше.
  if (homeBtn) homeBtn.addEventListener('click', openSidePanel);
  if (appBtn) appBtn.addEventListener('click', openSidePanel);

  // Одна кнопка в шапке панели — она же "Назад", она же "Закрыть" (см.
  // renderSideView: на корневом view показывает ✕, на остальных — ←).
  if (backBtn) backBtn.addEventListener('click', navigateBack);
  if (backdrop) backdrop.addEventListener('click', closeSidePanel);

  document.addEventListener('keydown', (e) => {
    const panel = $id('menuOverlay');
    if (!panel.classList.contains('open') || e.defaultPrevented || document.querySelector('dialog[open], .modal-overlay:not(.hidden)')) return;
    if (e.key === 'Escape') navigateBack();
    if (e.key !== 'Tab') return;
    const stops = modalTabStops(panel);
    if (!stops.includes(document.activeElement) || document.activeElement === (e.shiftKey ? stops[0] : stops.at(-1))) {
      e.preventDefault();
      (e.shiftKey ? stops.at(-1) : stops[0])?.focus();
    }
  });

  document.querySelectorAll('.menu-nav-item[data-menu-action]').forEach(btn => {
    btn.addEventListener('click', () => {
      try {
        handleMenuAction(btn.dataset.menuAction);
      } catch (e) {
        console.error('Ошибка навигации меню:', e);
      }
    });
  });

  // «Вопросы» в подвале главной открывают FAQ в боковой панели; по ссылке
  // chesai.ru/#faq он открывается сразу
  const openFaq = () => { openSidePanel(); navigateTo('faq'); };
  $id('homeFaqLink')?.addEventListener('click', (e) => { e.preventDefault(); openFaq(); });
  if (location.hash === '#faq') openFaq();

  const authBtn = $id('menuAuthBtn');
  if (authBtn) authBtn.addEventListener('click', () => { closeSidePanel(); openAuthModal(); });

  renderMenuProfile();
}

/* ---- Авторизация (пока локально; структура готова под замену на Supabase) ---- */
let authInitialized = false;
function initAuth() {
  if (authInitialized) return;
  authInitialized = true;

  const closeBtn = $id('authCloseBtn');
  const googleBtn = $id('authGoogleBtn');
  const vkBtn = $id('authVkBtn');
  const tabLogin = $id('authTabLogin');
  const tabRegister = $id('authTabRegister');
  const loginForm = $id('authLoginForm');
  const registerForm = $id('authRegisterForm');

  const switchAuthTab = setAuthMode;

  if (tabLogin) tabLogin.addEventListener('click', () => switchAuthTab('login'));
  if (tabRegister) tabRegister.addEventListener('click', () => switchAuthTab('register'));

  if (closeBtn) closeBtn.addEventListener('click', () => hideModal('authModal'));
  $id('authLoginCancelBtn').addEventListener('click', () => hideModal('authModal'));
  $id('authRegisterCancelBtn').addEventListener('click', () => hideModal('authModal'));

  // Показать/скрыть пароль
  document.querySelectorAll('.auth-password-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = $id(btn.dataset.target);
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.classList.toggle('is-visible', show);
      btn.innerHTML = achievementIconSvg(show ? 'eye-off' : 'eye');
      btn.setAttribute('aria-label', t(show ? 'Скрыть пароль' : 'Показать пароль'));
    });
  });

  // Индикатор надёжности пароля при регистрации
  const regPassword = $id('authRegisterPassword');
  if (regPassword) regPassword.addEventListener('input', () => updatePasswordStrength(regPassword.value));

  // Отправка форм
  if (loginForm) loginForm.addEventListener('submit', (e) => { e.preventDefault(); handleLoginSubmit(); });
  if (registerForm) registerForm.addEventListener('submit', (e) => { e.preventDefault(); handleRegisterSubmit(); });

  // Забыли пароль → письмо со ссылкой → форма нового пароля
  $id('authForgotBtn').addEventListener('click', () => {
    $id('authForgotEmail').value = $id('authLoginEmail').value.trim();
    setAuthMode('forgot');
    $id('authForgotEmail').focus();
  });
  $id('authForgotForm').addEventListener('submit', (e) => { e.preventDefault(); handleForgotSubmit(); });
  $id('authForgotBackBtn').addEventListener('click', () => setAuthMode('login'));
  $id('authForgotSentOkBtn').addEventListener('click', () => hideModal('authModal'));
  $id('authForgotResendBtn').addEventListener('click', () => { setAuthMode('forgot'); $id('authForgotEmail').focus(); });
  $id('authResetForm').addEventListener('submit', (e) => { e.preventDefault(); handleResetSubmit(); });
  $id('authResetPassword').addEventListener('input', (e) => updatePasswordStrength(e.target.value, 'authResetStrength'));

  if (googleBtn) googleBtn.addEventListener('click', () => signInWithOAuthProvider('google'));
  if (vkBtn) vkBtn.addEventListener('click', () => signInWithOAuthProvider('custom:vk')); // 'vk' — slug вашего Custom Provider в Supabase

  // Клик по фону (вне .modal) закрывает модалку, как обычный modal-overlay.
  const overlay = $id('authModal');
  if (overlay) overlay.addEventListener('click', (e) => { if (e.target === overlay) hideModal('authModal'); });

  // Escape закрывает authModal, если она открыта.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!overlay || overlay.classList.contains('hidden')) return;
    hideModal('authModal');
  });

  // Начальное состояние формы.
  switchAuthTab('login');
}

// Режим окна входа: 'login' | 'register' — вкладки; 'forgot' | 'forgotSent' | 'reset' —
// восстановление пароля (без вкладок, соцсетей и строки о согласии).
const AUTH_MODES = {
  login: { form: 'authLoginForm', title: 'Вход в аккаунт' },
  register: { form: 'authRegisterForm', title: 'Регистрация' },
  forgot: { form: 'authForgotForm', title: 'Восстановление пароля' },
  forgotSent: { form: 'authForgotSent', title: 'Проверьте почту' },
  reset: { form: 'authResetForm', title: 'Новый пароль' },
};
function setAuthMode(mode) {
  const isLogin = mode === 'login';
  const tabLogin = $id('authTabLogin');
  const tabRegister = $id('authTabRegister');
  tabLogin.classList.toggle('is-active', isLogin);
  tabRegister.classList.toggle('is-active', mode === 'register');
  tabLogin.setAttribute('aria-selected', String(isLogin));
  tabRegister.setAttribute('aria-selected', String(mode === 'register'));
  Object.entries(AUTH_MODES).forEach(([key, m]) => $id(m.form).classList.toggle('hidden', key !== mode));
  const modal = $id('authModal').querySelector('.auth-modal');
  modal.classList.toggle('is-recovery', !['login', 'register'].includes(mode));
  modal.scrollTop = 0;
  $id('authModalTitle').textContent = t(AUTH_MODES[mode].title);
  clearAuthErrors();
}

async function handleForgotSubmit() {
  clearAuthErrors();
  const email = $id('authForgotEmail').value.trim();
  if (!email || !EMAIL_RE.test(email)) {
    setFieldError('authForgotEmail', 'authForgotEmailError', t('Введите корректный email'));
    return;
  }
  const btn = $id('authForgotSubmitBtn');
  btn.disabled = true;
  const { error } = await sb.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.href.split('#')[0].split('?')[0],
  });
  btn.disabled = false;
  if (error) {
    const tooOften = error.status === 429 || /rate limit/i.test(error.message || '');
    setFieldError('authForgotEmail', 'authForgotEmailError', tooOften
      ? t('Слишком много запросов. Попробуйте через несколько минут')
      : t('Не удалось отправить письмо. Попробуйте ещё раз'));
    return;
  }
  trackGoal('password_reset_request');
  // Есть ли такой аккаунт, не сообщаем: иначе по форме можно проверять чужие email.
  $id('authForgotSentEmail').textContent = email;
  setAuthMode('forgotSent');
}

// Открывает форму нового пароля после перехода по ссылке из письма (один раз).
let resetFormOpened = false;
function openResetPasswordForm() {
  if (resetFormOpened) return;
  resetFormOpened = true;
  openAuthModal();
  setAuthMode('reset');
  updatePasswordStrength('', 'authResetStrength');
  setTimeout(() => $id('authResetPassword').focus(), 60);
}

async function handleResetSubmit() {
  clearAuthErrors();
  const password = $id('authResetPassword').value;
  const password2 = $id('authResetPassword2').value;
  let valid = true;
  if (!password || password.length < 8) {
    setFieldError('authResetPassword', 'authResetPasswordError', t('Минимум 8 символов'));
    valid = false;
  }
  if (password2 !== password || !password2) {
    setFieldError('authResetPassword2', 'authResetPassword2Error', t('Пароли не совпадают'));
    valid = false;
  }
  if (!valid) return;

  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    setFieldError('authResetPassword', 'authResetPasswordError', t('Ссылка устарела. Запросите новую'));
    return;
  }
  const btn = $id('authResetSubmitBtn');
  btn.disabled = true;
  const { error } = await sb.auth.updateUser({ password });
  btn.disabled = false;
  if (error) {
    const msg = error.code === 'same_password' ? t('Новый пароль совпадает со старым')
      : error.code === 'weak_password' ? t('Пароль слишком простой')
      : t('Не удалось сменить пароль. Попробуйте ещё раз');
    setFieldError('authResetPassword', 'authResetPasswordError', msg);
    return;
  }
  trackGoal('password_reset_done');
  hideModal('authModal');
  showToast(t('Пароль изменён'));
}

// Ссылка из письма просрочена или уже использована: объясняем и сразу даём запросить новую.
function handleAuthLinkError() {
  if (!AUTH_LINK_ERROR) return;
  history.replaceState(history.state, '', location.pathname + location.search);
  openAuthModal(t('Ссылка устарела или уже использована. Запросите новую — она действует один час.'));
  setAuthMode('forgot');
}

// Переключает достижения на текущий аккаунт. Через setTimeout — запросы к Supabase
// нельзя делать внутри onAuthStateChange: клиент держит блокировку авторизации.
function switchAchievementsUser(userId) {
  setTimeout(async () => {
    await window.Achievements?.setUser(userId);
    if (getCurrentView() === 'achievements') renderAchievementsGrid();
  }, 0);
}

// Цель Метрики «новый аккаунт» — любым способом: почта, Google, VK, вход внутри VK.
// signup срабатывает только для почты и ещё до подтверждения письма, а после
// входа через Google/VK страница перезагружается — там цели не было вовсе.
// Считаем аккаунт новым, если он создан меньше получаса назад; один раз на аккаунт.
const NEW_ACCOUNT_WINDOW_MS = 30 * 60 * 1000;
function trackAccountCreated(session) {
  const user = session?.user;
  const created = Date.parse(user?.created_at || '');
  if (!user || !Number.isFinite(created) || Date.now() - created > NEW_ACCOUNT_WINDOW_MS) return;
  const key = `chess_goalAccount_${user.id}`;
  try {
    if (localStorage.getItem(key)) return;
    if (!trackGoal('account_created', { method: user.app_metadata?.provider || 'email' })) return;
    localStorage.setItem(key, '1');
  } catch (e) { return; } // без хранилища цель задвоилась бы при каждой загрузке
}

// Проверка текущей сессии Supabase при загрузке страницы + подписка на её изменения
async function initSupabaseSession() {
  const { data: { session } } = await sb.auth.getSession();
  if (typeof startAnalyticsAfterAuth === 'function') startAnalyticsAfterAuth();
  setLocalGameOwner(session?.user?.id || null);
  if (session) {
    trackAccountCreated(session);
    switchAchievementsUser(session.user.id);
    await fetchProfileFromSupabase(session.user.id);
    renderMenuProfile();
  }
  if (session && AUTH_RECOVERY_IN_URL) openResetPasswordForm();
  handleAuthLinkError();
  if (typeof startAnalyticsAfterAuth === 'function') startAnalyticsAfterAuth();
  refreshChatQuota().then(() => { handlePaymentParams(); resumePendingBuy(); resumePendingSharedCharacter(); syncPushSubscription(); });

  sb.auth.onAuthStateChange(async (event, session) => {
    if (event === 'PASSWORD_RECOVERY') openResetPasswordForm();
    if ((event === 'SIGNED_IN' || event === 'PASSWORD_RECOVERY') && session) {
      setLocalGameOwner(session.user.id);
      trackAccountCreated(session);
      switchAchievementsUser(session.user.id);
      await fetchProfileFromSupabase(session.user.id);
    } else if (event === 'SIGNED_OUT') {
      setLocalGameOwner(null);
      switchAchievementsUser(null);
      clearAccount();
    }
    if (event === 'SIGNED_IN') refreshChatQuota().then(() => { handlePaymentParams(); resumePendingBuy(); resumePendingSharedCharacter(); syncPushSubscription(); });
    if (event === 'SIGNED_OUT') refreshChatQuota().then(renderPushToggle);
    renderMenuProfile();
    if (typeof getCurrentView === 'function' && getCurrentView() === 'profile') renderProfileView();
  });
  // Внутри VK входим сами — после подписки, чтобы SIGNED_IN подтянул профиль
  vkAutoLogin();
}

// Вход через OAuth-провайдера (Google — встроенный провайдер Supabase,
// VK — подключается как Custom OAuth/OIDC Provider, provider: 'vk' — это
// slug, который вы зададите при настройке в Supabase Dashboard).
// Supabase сам перенаправит на страницу провайдера и обратно; после
// редиректа сработает initSupabaseSession()/onAuthStateChange, который
// подтянет профиль — здесь ничего дополнительно обрабатывать не нужно.
async function signInWithOAuthProvider(provider) {
  // Новый это аккаунт или вход в старый, до редиректа не узнать — одна цель на оба случая.
  trackGoal('oauth_start', { provider: provider === 'google' ? 'google' : 'vk' });
  const { error } = await sb.auth.signInWithOAuth({
    provider,
    options: { redirectTo: window.location.href.split('#')[0].split('?')[0] } // полный текущий путь, а не только домен — важно для GitHub Pages, где сайт живёт в подпапке /reponame/
  });
  if (error) showToast(t('Не удалось начать вход через {provider}', { provider }));
}

function clearAuthErrors() {
  document.querySelectorAll('.auth-field-error').forEach((el) => { el.textContent = ''; });
  document.querySelectorAll('.auth-field .menu-text-input').forEach((el) => el.classList.remove('is-invalid'));
}

function setFieldError(inputId, errorId, message) {
  const input = $id(inputId);
  const error = $id(errorId);
  if (input) input.classList.toggle('is-invalid', Boolean(message));
  if (error) error.textContent = message || '';
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function updatePasswordStrength(pass, wrapId = 'authPasswordStrength') {
  const wrap = $id(wrapId);
  if (!wrap) return;
  const bar = wrap.querySelector('span');
  let score = 0;
  if (pass.length >= 8) score++;
  if (pass.length >= 12) score++;
  if (/[A-Z]/.test(pass) && /[a-z]/.test(pass)) score++;
  if (/\d/.test(pass)) score++;
  if (/[^A-Za-z0-9]/.test(pass)) score++;
  const levels = ['weak', 'weak', 'medium', 'medium', 'strong', 'strong'];
  wrap.dataset.level = pass ? levels[score] : '';
  bar.style.width = pass ? `${Math.min(score, 5) * 20}%` : '0%';
}

async function handleLoginSubmit() {
  clearAuthErrors();
  const email = $id('authLoginEmail').value.trim();
  const password = $id('authLoginPassword').value;
  let valid = true;

  if (!email || !EMAIL_RE.test(email)) {
    setFieldError('authLoginEmail', 'authLoginEmailError', t('Введите корректный email'));
    valid = false;
  }
  if (!password) {
    setFieldError('authLoginPassword', 'authLoginPasswordError', t('Введите пароль'));
    valid = false;
  }
  if (!valid) return;

  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) { setFieldError('authLoginPassword', 'authLoginPasswordError', t('Неверный email или пароль')); return; }

  trackGoal('login', { method: 'email' });
  const acc = await fetchProfileFromSupabase(data.user.id);
  hideModal('authModal');
  renderMenuProfile();
  if (typeof getCurrentView === 'function' && getCurrentView() === 'profile') renderProfileView();
  showToast(t('С возвращением, {name}!', { name: acc ? acc.name : '' }));
}

async function handleRegisterSubmit() {
  clearAuthErrors();
  const name = $id('authRegisterName').value.trim().slice(0, 24);
  const email = $id('authRegisterEmail').value.trim();
  const password = $id('authRegisterPassword').value;
  const password2 = $id('authRegisterPassword2').value;
  let valid = true;

  if (!name) {
    setFieldError('authRegisterName', 'authRegisterNameError', t('Введите имя'));
    valid = false;
  }
  if (!email || !EMAIL_RE.test(email)) {
    setFieldError('authRegisterEmail', 'authRegisterEmailError', t('Введите корректный email'));
    valid = false;
  }
  if (!password || password.length < 8) {
    setFieldError('authRegisterPassword', 'authRegisterPasswordError', t('Минимум 8 символов'));
    valid = false;
  }
  if (password2 !== password || !password2) {
    setFieldError('authRegisterPassword2', 'authRegisterPassword2Error', t('Пароли не совпадают'));
    valid = false;
  }
  if (!valid) return;

  const { data, error } = await sb.auth.signUp({
    email,
    password,
    options: { data: { name } } // попадёт в user_metadata, подхватится триггером handle_new_user
  });
  if (error) { setFieldError('authRegisterEmail', 'authRegisterEmailError', error.message); return; }

  trackGoal('signup', { method: 'email' });
  // Профиль создаётся триггером на стороне БД; кэшируем то, что уже знаем.
  saveAccount({ name, avatar: '♟', elo: 1200 });
  hideModal('authModal');
  renderMenuProfile();
  if (typeof getCurrentView === 'function' && getCurrentView() === 'profile') renderProfileView();
  showToast(t('Добро пожаловать, {name}!', { name }));
}

/* ---- Профиль (view внутри панели) ---- */
let profileInitialized = false;
function initProfileView() {
  if (profileInitialized) return;
  profileInitialized = true;

  const editBtn = $id('profileEditBtn');
  const logoutBtn = $id('profileLogoutBtn');
  const guestAuthBtn = $id('profileViewAuthBtn');

  if (editBtn) editBtn.addEventListener('click', openProfileEditModal);
  if (logoutBtn) logoutBtn.addEventListener('click', handleLogout);
  if (guestAuthBtn) guestAuthBtn.addEventListener('click', () => { closeSidePanel(); openAuthModal(); });
}

/* ---- Редактирование профиля (view внутри панели) ---- */
let profileEditInitialized = false;
function initProfileEditView() {
  if (profileEditInitialized) return;
  profileEditInitialized = true;

  document.querySelectorAll('#profileAvatarPicker .avatar-choice-btn[data-avatar]').forEach(btn => {
    btn.addEventListener('click', () => {
      playSound('ui');
      profileEditDraft.avatar = btn.dataset.avatar; // js/profile-frames.js
      renderProfileEditAvatar();
      renderFramePicker();
    });
  });

  const saveBtn = $id('profileEditSaveBtn');
  const cancelBtn = $id('profileEditCancelBtn');

  if (saveBtn) saveBtn.addEventListener('click', handleProfileEditSave);
  // Cancel -> Profile, через тот же navigateBack(), что и кнопка "←" в шапке.
  if (cancelBtn) cancelBtn.addEventListener('click', () => navigateBack());
}

/* ---- Достижения (view внутри панели) ---- */
function initAchievementsView() { /* без собственных обработчиков — только рендер данных в renderAchievementsGrid() */ }

/* ---- Статистика (view внутри панели) ---- */
function initStatsView() {
  const hero = $id('statsEloHero');
  const wrap = $id('statsEloChartWrap');
  if (!hero || !wrap || hero.dataset.bound) return;
  hero.dataset.bound = '1';

  const toggleChart = () => {
    const isOpen = wrap.classList.toggle('is-open');
    hero.classList.toggle('is-open', isOpen);
    hero.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    wrap.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
  };
  hero.addEventListener('click', toggleChart);
  hero.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleChart(); }
  });

  // Делегирование событий на точки графика: hover — для десктопа,
  // click/touch — для мобильных устройств (без зависимости от hover).
  const inner = $id('statsEloChartInner');
  if (!inner) return;
  const showTip = (pointEl) => {
    const tip = $id('statsEloTooltip');
    const svg = pointEl.closest('svg');
    if (!tip || !svg) return;
    const { n, elo, delta } = pointEl.dataset;
    const d = Number(delta);
    const sign = d > 0 ? '+' : (d < 0 ? '' : '±');
    tip.innerHTML = `${t('Партия #{n}', { n })}<br>${elo} Elo<br>${sign}${d}`;
    tip.hidden = false;
    const match = pointEl.getAttribute('transform').match(/[-\d.]+/g);
    const cx = parseFloat(match[0]);
    const ratio = svg.clientWidth / 300;
    tip.style.left = `${cx * ratio}px`;
  };
  const hideTip = () => { const tip = $id('statsEloTooltip'); if (tip) tip.hidden = true; };

  inner.addEventListener('mouseover', (e) => {
    const pt = e.target.closest('.elo-point');
    if (pt) showTip(pt);
  });
  inner.addEventListener('mouseleave', hideTip);
  inner.addEventListener('click', (e) => {
    const pt = e.target.closest('.elo-point');
    if (pt) { showTip(pt); e.stopPropagation(); } else { hideTip(); }
  });
}

/* ---- Обратная связь (модалка поверх Side Panel, insert в Supabase) ---- */
let feedbackModalInitialized = false;
let feedbackSubmitting = false;
let feedbackReturnFocusEl = null;
// Окно в два шага: сначала тема (плитки), потом короткая форма под неё.
// Тема задаёт тип обращения в таблице feedback, подсказки в полях и то,
// предлагать ли приложить ходы текущей партии.
const FEEDBACK_TOPICS = {
  bug: {
    type: 'bug', icon: 'bug', title: 'Что-то сломалось', label: 'Что случилось?',
    placeholder: 'Что вы делали и что пошло не так? Например: после рокировки доска перестала отвечать', attach: true,
  },
  suggestion: {
    type: 'suggestion', icon: 'bulb', title: 'Есть идея', label: 'Ваша идея',
    placeholder: 'Что бы вы добавили или поменяли?', attach: false,
  },
  characters: {
    type: 'other', icon: 'chess-knight', title: 'Персонажи', label: 'Что было не так?',
    placeholder: 'Какой персонаж и что он сказал или сыграл странного?', attach: true,
  },
  question: {
    type: 'question', icon: 'bubble', title: 'Вопрос или другое', label: 'Сообщение',
    placeholder: 'Напишите, что хотите спросить или рассказать', attach: false,
  },
};
let feedbackTopic = null;

function hasGameToAttach() {
  return !!(state.game && state.game.history().length);
}

// Технические данные без личной информации. Ходы партии — только если
// игрок сам оставил галочку «Приложить ходы»; переписка в чате не уходит никогда.
function collectFeedbackMetadata() {
  const attach = feedbackTopic && FEEDBACK_TOPICS[feedbackTopic].attach && hasGameToAttach() && $id('feedbackAttachGame').checked;
  return {
    topic: feedbackTopic,
    game: attach ? {
      pgn: state.game.pgn(),
      mode: state.mode || null,
      playerColor: state.playerColor,
      skillLevel: state.mode === 'ai' ? state.skillLevel : null,
      character: state.mode === 'characters' && state.character ? { name: state.character.name, elo: state.character.elo } : null,
    } : null,
    theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
    language: uiLang,
    accent: state.settings.accent,
    boardStyle: state.settings.boardStyle,
    mode: state.mode || null,
    userAgent: navigator.userAgent,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
  };
}

function clearFeedbackErrors() {
  ['feedbackMessageError', 'feedbackContactError'].forEach((id) => {
    const el = $id(id);
    if (el) el.textContent = '';
  });
  const formErr = $id('feedbackFormError');
  if (formErr) { formErr.hidden = true; formErr.textContent = ''; }
}

function showFeedbackError(message) {
  const formErr = $id('feedbackFormError');
  if (formErr) { formErr.textContent = message; formErr.hidden = false; }
}

function setFeedbackLoading(loading) {
  feedbackSubmitting = loading;
  const btn = $id('feedbackSubmitBtn');
  if (!btn) return;
  btn.disabled = loading;
  btn.textContent = loading ? t('Отправка…') : t('Отправить');
}

function resetFeedbackForm() {
  const form = $id('feedbackForm');
  if (form) form.reset();
  clearFeedbackErrors();
  const counter = $id('feedbackMessageCounter');
  if (counter) counter.textContent = '0 / 2000';
  const fieldsGroup = $id('feedbackFieldsGroup');
  const success = $id('feedbackSuccess');
  if (fieldsGroup) fieldsGroup.classList.remove('hidden');
  if (success) success.classList.add('hidden');
  setFeedbackLoading(false);
}

// Шаг 1 — выбор темы
function showFeedbackTopics() {
  feedbackTopic = null;
  clearFeedbackErrors();
  $id('feedbackForm').classList.add('hidden');
  $id('feedbackTopicStep').classList.remove('hidden');
  const first = document.querySelector('#feedbackTopicStep .feedback-topic');
  if (first) first.focus();
}

// Шаг 2 — форма под выбранную тему. Уже набранный текст не стираем:
// игрок мог вернуться назад, только чтобы поменять тему.
function chooseFeedbackTopic(key) {
  const topic = FEEDBACK_TOPICS[key];
  if (!topic) return;
  feedbackTopic = key;
  clearFeedbackErrors();
  $id('feedbackTopicChip').innerHTML = `${achievementIconSvg(topic.icon)}<span>${escapeHtml(t(topic.title))}</span>`;
  $id('feedbackTopicChip').dataset.topic = key;
  $id('feedbackMessageLabel').textContent = t(topic.label);
  $id('feedbackMessage').setAttribute('placeholder', t(topic.placeholder));
  $id('feedbackAttachRow').classList.toggle('hidden', !(topic.attach && hasGameToAttach()));
  $id('feedbackTopicStep').classList.add('hidden');
  $id('feedbackForm').classList.remove('hidden');
  $id('feedbackMessage').focus();
}

function openFeedbackModal() {
  feedbackReturnFocusEl = document.activeElement;
  resetFeedbackForm();
  showModal('feedbackModal');
  showFeedbackTopics();
}

function closeFeedbackModal() {
  if (feedbackSubmitting) return; // не закрываем модалку посреди отправки
  hideModal('feedbackModal');
  if (feedbackReturnFocusEl && typeof feedbackReturnFocusEl.focus === 'function') {
    feedbackReturnFocusEl.focus();
  }
  feedbackReturnFocusEl = null;
}

async function submitFeedback() {
  if (feedbackSubmitting) return; // защита от двойной отправки
  clearFeedbackErrors();

  const messageEl = $id('feedbackMessage');
  const contactEl = $id('feedbackContact');
  if (!messageEl || !contactEl) return;

  const type = feedbackTopic ? FEEDBACK_TOPICS[feedbackTopic].type : 'other';
  const message = (messageEl.value || '').trim();
  const contact = (contactEl.value || '').trim();

  if (!message) {
    showFeedbackFieldError('feedbackMessageError', t('Опишите проблему, предложение или вопрос.'));
    messageEl.focus();
    return;
  }
  if (message.length > 2000) {
    showFeedbackFieldError('feedbackMessageError', t('Сообщение слишком длинное (максимум 2000 символов).'));
    messageEl.focus();
    return;
  }
  if (contact.length > 120) {
    showFeedbackFieldError('feedbackContactError', t('Слишком длинный контакт (максимум 120 символов).'));
    contactEl.focus();
    return;
  }

  setFeedbackLoading(true);
  try {
    const { data: { user } } = await sb.auth.getUser();
    const { error } = await sb.from('feedback').insert({
      user_id: user ? user.id : null,
      type,
      message,
      contact: contact || null,
      app_version: APP_VERSION,
      metadata: collectFeedbackMetadata(),
    });
    if (error) throw error;

    const fieldsGroup = $id('feedbackFieldsGroup');
    const success = $id('feedbackSuccess');
    if (fieldsGroup) fieldsGroup.classList.add('hidden');
    if (success) success.classList.remove('hidden');
    setFeedbackLoading(false);

    setTimeout(() => {
      const overlay = $id('feedbackModal');
      if (overlay && !overlay.classList.contains('hidden')) closeFeedbackModal();
    }, 3000);
  } catch (err) {
    console.error('Не удалось отправить обратную связь:', err);
    showFeedbackError(t('Не удалось отправить сообщение. Попробуйте ещё раз.'));
    setFeedbackLoading(false);
  }
}
function showFeedbackFieldError(id, message) {
  const el = $id(id);
  if (el) el.textContent = message;
}

function initFeedbackModal() {
  if (feedbackModalInitialized) return;
  feedbackModalInitialized = true;

  const overlay = $id('feedbackModal');
  const form = $id('feedbackForm');
  const closeBtn = $id('feedbackCloseBtn');
  const cancelBtn = $id('feedbackCancelBtn');
  const successCloseBtn = $id('feedbackSuccessCloseBtn');
  const messageEl = $id('feedbackMessage');
  const counter = $id('feedbackMessageCounter');

  if (form) form.addEventListener('submit', (e) => { e.preventDefault(); submitFeedback(); });
  if (closeBtn) closeBtn.addEventListener('click', () => closeFeedbackModal());
  // «Назад» и стрелка возвращают к выбору темы, крестик закрывает окно
  if (cancelBtn) cancelBtn.addEventListener('click', () => { if (!feedbackSubmitting) showFeedbackTopics(); });
  const backBtn = $id('feedbackBackBtn');
  if (backBtn) backBtn.addEventListener('click', () => { if (!feedbackSubmitting) showFeedbackTopics(); });
  document.querySelectorAll('#feedbackTopicStep .feedback-topic').forEach((tile) => {
    tile.addEventListener('click', () => { playSound('ui'); chooseFeedbackTopic(tile.dataset.topic); });
  });
  if (successCloseBtn) successCloseBtn.addEventListener('click', () => closeFeedbackModal());

  if (messageEl && counter) {
    messageEl.addEventListener('input', () => {
      counter.textContent = `${messageEl.value.length} / 2000`;
    });
  }

  // Клик по фону (вне .modal) закрывает модалку — как у остальных modal-overlay.
  if (overlay) overlay.addEventListener('click', (e) => { if (e.target === overlay) closeFeedbackModal(); });

  // Escape закрывает feedbackModal, если она открыта.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!overlay || overlay.classList.contains('hidden')) return;
    closeFeedbackModal();
  });
}

/* ---- О приложении (view внутри панели) ---- */
let aboutViewInitialized = false;
function initAboutView() {
  if (aboutViewInitialized) return;
  aboutViewInitialized = true;

  const versionEl = $id('aboutHeroVersion');
  if (versionEl) versionEl.textContent = `v${APP_VERSION}`;

  const licensesLink = $id('aboutLicensesLinkMenu');
  if (licensesLink) {
    licensesLink.addEventListener('click', (e) => {
      e.preventDefault();
      showToast(t('chessboard.js, chess.js и Stockfish распространяются по своим open-source лицензиям (MIT/GPL)'));
    });
  }

  const feedbackBtn = $id('aboutFeedbackBtn');
  if (feedbackBtn) {
    feedbackBtn.addEventListener('click', () => openFeedbackModal());
  }
}

;
// js/onboarding.js
// Подсказки для новых игроков: тур по главному экрану и по первой партии.
'use strict';

/* =========================================================================
   ПОДСКАЗКИ ДЛЯ НОВИЧКОВ
   Два тура. Главный экран — при первом заходе, после экрана загрузки.
   Экран партии — в начале первой партии, тексты зависят от режима.
   Каждый шаг подсвечивает элемент (вырез в затемнении) и показывает
   карточку рядом. Пока тур открыт, часы партии стоят (см. chargeClock
   в js/main.js). Пройденный тур запоминается в localStorage; тем, кто
   заходил до появления подсказок, их не показываем. Пункт меню
   «Подсказки» сбрасывает отметки и показывает тур заново.
   Третья подсказка — к первому в жизни достижению: что это и где их смотреть.
   ========================================================================= */
const TOUR_SEEN_KEYS = { home: 'chess_tourHome', game: 'chess_tourGame', achv: 'chess_tourAchv' };
// Эти ключи появляются только после игры или правки настроек — если хоть один есть,
// человек уже был здесь. Тему, акцент, вид доски и фон сайт пишет при первой же
// загрузке, по ним не отличить новичка.
const RETURNING_VISITOR_KEYS = [
  'chessLastColor', 'chessLastAiLevel', 'chessLastLevel', 'chessTimeControl',
  'chessTimeLimited', 'chess_achievements_v1',
];
const TOUR_START_DELAY_MS = 700;

let tourActive = null; // { steps, index, onDone, els }

function onboardingOpen() { return Boolean(tourActive); }

function tourSeen(name) {
  try { return localStorage.getItem(TOUR_SEEN_KEYS[name]) === '1'; } catch (e) { return true; }
}
function markTourSeen(name) {
  try { localStorage.setItem(TOUR_SEEN_KEYS[name], '1'); } catch (e) { /* без хранилища покажется снова */ }
}

// Те, кто заходил раньше, уже знают сайт: отмечаем оба тура пройденными.
// Решение принимается один раз, при самом первом заходе: новичку ставим '0'
// («ещё не видел»). Иначе он стал бы «старым», перезагрузив страницу до показа
// тура или поймав фигуру на фоне главного экрана (это пишет достижение).
(function skipToursForReturningVisitors() {
  try {
    if (localStorage.getItem(TOUR_SEEN_KEYS.home) !== null) return;
    const returning = RETURNING_VISITOR_KEYS.some(k => localStorage.getItem(k) !== null) ||
      Object.keys(localStorage).some(k => k.startsWith('sb-') && k.endsWith('-auth-token'));
    if (returning) { markTourSeen('home'); markTourSeen('game'); }
    else localStorage.setItem(TOUR_SEEN_KEYS.home, '0');
  } catch (e) { /* хранилище недоступно — tourSeen вернёт true, тур не покажется */ }
})();

function isNarrowLayout() { return window.matchMedia('(max-width: 980px)').matches; }
function tourReducedMotion() {
  return document.documentElement.classList.contains('lite') ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
function anyModalOpen() {
  return Boolean(document.querySelector('.modal-overlay:not(.hidden)')) ||
    Boolean($id('menuOverlay')?.classList.contains('open'));
}

/* ---- Шаги ----
   target — селектор или функция, возвращающая элемент; без target карточка по центру.
   text — абзац, list — строки «жирное — пояснение». */
function homeTourSteps() {
  return [
    {
      hero: true, // крупное окно с конём — первое, что видит новичок
      title: t('Добро пожаловать в chesai'),
      text: t('Шахматы с компьютером, с другом и с персонажами, которых играет нейросеть. Покажем за полминуты, что где.'),
      next: t('Показать'),
      skip: t('Не нужно'),
    },
    {
      target: '.home-mode-select',
      title: t('Выберите, с кем играть'),
      list: [
        [t('Против Stockfish'), t('шахматный движок, 12 уровней — от новичка до максимума.')],
        [t('С другом'), t('по ссылке на любом устройстве или вдвоём за одним экраном.')],
        [t('С персонажем'), t('придумайте кого угодно — нейросеть сыграет его характер и будет болтать в чате.')],
      ],
    },
    {
      target: '#homePlayText',
      title: t('Нажмите «Играть»'),
      text: t('Дальше выберете цвет и сложность — или создадите персонажа, или получите ссылку для друга.'),
      pad: 14,
    },
    {
      target: '#homeSettingsBtn',
      title: t('Меню'),
      text: t('Профиль и рейтинг Elo, мои партии, достижения и статистика. В настройках — тема, вид доски, часы и звук. Там же пункт «Подсказки», если захотите посмотреть их снова.'),
      round: true,
      next: t('Понятно'),
    },
  ];
}

function gameTourSteps() {
  const narrow = isNarrowLayout();
  const steps = [
    {
      target: '#board',
      interactive: true,
      title: state.mode === 'friend' ? t('Ходите по очереди') : t('Как ходить'),
      text: t('Перетащите фигуру на нужную клетку — или нажмите на фигуру, а потом на клетку.'),
      pad: 6,
    },
  ];
  if (clockEnabled()) {
    steps.push({
      target: '#playerBarBottom',
      title: t('Ваши часы'),
      text: t('Время идёт, пока ваш ход. Выключить часы или поменять время можно в настройках. Пока открыты подсказки, часы стоят.'),
    });
  }
  const chatTexts = {
    ai: t('Спросите нейросеть о позиции: почему ход плохой, какие угрозы, что делать дальше. Подсказки по ходу партии можно включить в настройках.'),
    characters: t('Персонаж разговаривает с вами в своём образе — ему можно писать. Но ходы он не подскажет: он ваш соперник.'),
    online: t('Пока идёт партия с человеком, нейросеть молчит. После партии спросите её о любом ходе.'),
    friend: t('Нейросеть ответит на вопросы о позиции, если спросить. Сама она не подсказывает.'),
  };
  steps.push({
    target: narrow ? '.mobile-tabs' : '.chat-card',
    title: state.mode === 'characters' ? t('Чат с соперником') : t('Чат с нейросетью'),
    text: (narrow ? t('Под доской — вкладки «Ходы» и «Чат с ИИ».') + ' ' : '') + (chatTexts[state.mode] || chatTexts.ai),
  });
  steps.push({
    target: '.controls-row',
    title: t('Ничья, сдача, новая игра'),
    text: t('Эти кнопки под доской. А когда партия закончится, нажмите «Разобрать партию» — движок покажет ошибки и лучшие ходы.'),
    next: t('Играть'),
  });
  return steps;
}

/* ---- Показ ---- */
function startTour(steps, onDone) {
  if (tourActive) return;
  const layer = document.createElement('div');
  layer.className = 'tour-layer';
  layer.innerHTML = '<div class="tour-spot" aria-hidden="true"></div>' +
    '<div class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tourTitle" aria-describedby="tourBody">' +
    '<div class="tour-head"><span class="tour-count"></span><button type="button" class="tour-close" aria-label="' + escapeHtml(t('Закрыть подсказки')) + '">✕</button></div>' +
    '<img class="tour-hero hidden" alt="" width="512" height="341">' +
    '<div class="h2 tour-title" id="tourTitle"></div><div class="tour-body" id="tourBody"></div>' +
    '<div class="tour-actions"><button type="button" class="btn btn-ghost btn-sm tour-skip"></button>' +
    '<button type="button" class="btn btn-ghost btn-sm tour-back"></button>' +
    '<button type="button" class="btn btn-accent btn-sm tour-next"></button></div></div>';
  document.body.appendChild(layer);
  const els = {
    layer,
    spot: layer.querySelector('.tour-spot'),
    card: layer.querySelector('.tour-card'),
    count: layer.querySelector('.tour-count'),
    title: layer.querySelector('.tour-title'),
    hero: layer.querySelector('.tour-hero'),
    body: layer.querySelector('.tour-body'),
    skip: layer.querySelector('.tour-skip'),
    back: layer.querySelector('.tour-back'),
    next: layer.querySelector('.tour-next'),
  };
  if (tourReducedMotion()) layer.classList.add('no-motion');
  tourActive = { steps, index: 0, onDone, els, returnFocus: document.activeElement };

  els.next.addEventListener('click', () => { playSound('ui'); goToTourStep(tourActive.index + 1); });
  els.back.addEventListener('click', () => { playSound('ui'); goToTourStep(tourActive.index - 1); });
  // «Не нужно» на приветствии — отказ от подсказок вообще, тур партии тоже не покажем
  els.skip.addEventListener('click', () => {
    playSound('ui');
    const step = tourActive.steps[tourActive.index];
    if (step.alt) { endTour('done'); step.alt.run(); return; }
    endTour(step.target ? 'skipped' : 'declined');
  });
  layer.querySelector('.tour-close').addEventListener('click', () => endTour());
  document.addEventListener('keydown', onTourKey, true);
  window.addEventListener('resize', scheduleTourLayout);
  window.addEventListener('scroll', scheduleTourLayout, true);

  goToTourStep(0);
  requestAnimationFrame(() => layer.classList.add('is-visible'));
}

function goToTourStep(index) {
  const tour = tourActive;
  if (!tour) return;
  // Шаг, чей элемент сейчас не виден (например, чат свёрнут), пропускаем
  const dir = index >= tour.index ? 1 : -1;
  while (index >= 0 && index < tour.steps.length && tour.steps[index].target && !tourTarget(tour.steps[index])) index += dir;
  if (index >= tour.steps.length) { endTour(); return; }
  if (index < 0) return;
  tour.index = index;
  const step = tour.steps[index];
  const { els } = tour;
  const last = index === tour.steps.length - 1;
  els.layer.classList.toggle('is-interactive', Boolean(step.interactive));
  els.card.setAttribute('aria-modal', String(!step.interactive));

  // Крупное приветствие: конь в цвете акцента, как на главном экране
  els.card.classList.toggle('is-hero', Boolean(step.hero));
  els.hero.classList.toggle('hidden', !step.hero);
  if (step.hero && !els.hero.getAttribute('src')) {
    els.hero.addEventListener('load', scheduleTourLayout, { once: true });
    els.hero.src = window.__homeKnightSrc || 'assests/knight.webp';
  }
  els.title.textContent = step.title;
  els.body.replaceChildren();
  if (step.text) {
    const p = document.createElement('p');
    p.textContent = step.text;
    els.body.appendChild(p);
  }
  if (step.list) {
    const ul = document.createElement('ul');
    step.list.forEach(([bold, rest]) => {
      const li = document.createElement('li');
      const b = document.createElement('b');
      b.textContent = bold;
      li.append(b, ' — ' + rest);
      ul.appendChild(li);
    });
    els.body.appendChild(ul);
  }
  // Счётчик — без приветствия (шаг без элемента в начале)
  const counted = tour.steps.filter(s => s.target);
  const pos = counted.indexOf(step);
  els.count.textContent = pos >= 0 && counted.length > 1 ? `${pos + 1} / ${counted.length}` : '';
  els.next.textContent = step.next || (last ? t('Понятно') : t('Далее'));
  els.skip.textContent = step.skip || t('Пропустить');
  els.skip.classList.toggle('hidden', last);
  els.back.textContent = t('Назад');
  els.back.classList.toggle('hidden', index === 0 || !tour.steps[index - 1].target);
  // Назад и Пропустить одновременно — тесно: на шагах с «Назад» прячем «Пропустить», крестик остаётся
  if (!els.back.classList.contains('hidden')) els.skip.classList.add('hidden');
  // alt — вторая кнопка с действием вместо «Пропустить» (например, «Открыть достижения»)
  if (step.alt) {
    els.skip.textContent = step.alt.label;
    els.skip.classList.remove('hidden');
    els.back.classList.add('hidden');
  }

  const target = tourTarget(step);
  if (target) {
    const rect = target.getBoundingClientRect();
    const offscreen = rect.top < 0 || rect.bottom > window.innerHeight;
    if (offscreen) target.scrollIntoView({ block: 'center', behavior: tourReducedMotion() ? 'auto' : 'smooth' });
  }
  layoutTour();
  els.next.focus({ preventScroll: true });
}

function tourTarget(step) {
  if (!step.target) return null;
  const el = typeof step.target === 'function' ? step.target() : document.querySelector(step.target);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 ? el : null;
}

let tourLayoutFrame = null;
function scheduleTourLayout() {
  if (tourLayoutFrame) return;
  tourLayoutFrame = requestAnimationFrame(() => { tourLayoutFrame = null; layoutTour(); });
}

const TOUR_GAP = 14;      // между подсветкой и карточкой
const TOUR_EDGE = 16;     // отступ карточки от края экрана
function layoutTour() {
  const tour = tourActive;
  if (!tour) return;
  const step = tour.steps[tour.index];
  const { spot, card, layer } = tour.els;
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const target = tourTarget(step);
  layer.classList.toggle('is-centered', !target);

  if (!target) {
    card.style.left = `${Math.max(TOUR_EDGE, (vw - card.offsetWidth) / 2)}px`;
    card.style.top = `${Math.max(TOUR_EDGE, (vh - card.offsetHeight) / 2)}px`;
    return;
  }

  const r = target.getBoundingClientRect();
  const pad = step.pad ?? 8;
  const box = { left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 };
  spot.style.left = `${box.left}px`;
  spot.style.top = `${box.top}px`;
  spot.style.width = `${box.width}px`;
  spot.style.height = `${box.height}px`;
  spot.style.borderRadius = step.round ? '50%' : getComputedStyle(target).borderRadius === '0px' ? '12px' : `calc(${getComputedStyle(target).borderRadius} + ${pad}px)`;

  // Карточка под подсветкой, если влезает, иначе над ней, иначе сбоку,
  // иначе у нижнего края поверх элемента
  const ch = card.offsetHeight;
  const cw = card.offsetWidth;
  const right = box.left + box.width;
  const bottom = box.top + box.height;
  const clampLeft = (x) => Math.min(Math.max(TOUR_EDGE, x), vw - TOUR_EDGE - cw);
  const clampTop = (y) => Math.min(Math.max(TOUR_EDGE, y), vh - TOUR_EDGE - ch);
  const centeredLeft = clampLeft(box.left + box.width / 2 - cw / 2);
  const middleTop = clampTop(box.top + box.height / 2 - ch / 2);
  let left, top;
  if (bottom + TOUR_GAP + ch <= vh - TOUR_EDGE) { left = centeredLeft; top = bottom + TOUR_GAP; }
  else if (box.top - TOUR_GAP - ch >= TOUR_EDGE) { left = centeredLeft; top = box.top - TOUR_GAP - ch; }
  else if (right + TOUR_GAP + cw <= vw - TOUR_EDGE) { left = right + TOUR_GAP; top = middleTop; }
  else if (box.left - TOUR_GAP - cw >= TOUR_EDGE) { left = box.left - TOUR_GAP - cw; top = middleTop; }
  else { left = centeredLeft; top = vh - TOUR_EDGE - ch; }
  card.style.left = `${left}px`;
  card.style.top = `${Math.max(TOUR_EDGE, top)}px`;
}

function onTourKey(e) {
  if (!tourActive || anyModalOpen()) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    endTour();
    return;
  }
  // Фокус не уходит из карточки на страницу под затемнением
  if (e.key === 'Tab' && !tourActive.steps[tourActive.index].interactive) {
    const focusable = [...tourActive.els.card.querySelectorAll('button:not(.hidden)')];
    const i = focusable.indexOf(document.activeElement);
    e.preventDefault();
    const nextIndex = i < 0 ? 0 : (i + (e.shiftKey ? -1 : 1) + focusable.length) % focusable.length;
    focusable[nextIndex].focus();
  }
}

function endTour(reason = 'done') {
  const tour = tourActive;
  if (!tour) return;
  tourActive = null;
  document.removeEventListener('keydown', onTourKey, true);
  window.removeEventListener('resize', scheduleTourLayout);
  window.removeEventListener('scroll', scheduleTourLayout, true);
  const { layer } = tour.els;
  layer.classList.remove('is-visible');
  setTimeout(() => layer.remove(), tourReducedMotion() ? 0 : 250);
  if (tour.returnFocus && document.contains(tour.returnFocus)) tour.returnFocus.focus({ preventScroll: true });
  if (tour.onDone) tour.onDone(reason);
}

function onHomeTourDone(reason) {
  markTourSeen('home');
  if (reason === 'declined') markTourSeen('game');
}

/* ---- Когда показывать ---- */
function homeScreenVisible() { return !$id('homeScreen').classList.contains('hidden'); }

// Зовётся, когда спрятан экран загрузки и при каждом возврате на главный экран
function scheduleHomeTour() {
  if (tourSeen('home') || tourActive) return;
  // Пришли по ссылке на партию или персонажа — сначала дело, тур покажем в другой раз
  const params = new URLSearchParams(location.search);
  if (params.has('g') || params.has('c')) return;
  setTimeout(() => {
    if (tourSeen('home') || tourActive || !homeScreenVisible() || anyModalOpen()) return;
    if (typeof loadingScreenHidden !== 'undefined' && !loadingScreenHidden) return;
    startTour(homeTourSteps(), onHomeTourDone);
  }, TOUR_START_DELAY_MS);
}

// Зовётся в конце initGame()
function scheduleGameTour() {
  if (tourSeen('game') || tourActive || state.isReview) return;
  setTimeout(() => {
    if (tourSeen('game') || tourActive || homeScreenVisible() || anyModalOpen() || !state.game || state.isGameOver) return;
    startTour(gameTourSteps(), () => markTourSeen('game'));
  }, TOUR_START_DELAY_MS);
}

// Пункт меню «Подсказки»: показать тур того экрана, где сейчас игрок
function replayOnboarding() {
  try { [TOUR_SEEN_KEYS.home, TOUR_SEEN_KEYS.game].forEach(k => localStorage.removeItem(k)); } catch (e) { /* ignore */ }
  closeSidePanel();
  setTimeout(() => {
    if (homeScreenVisible()) startTour(homeTourSteps(), onHomeTourDone);
    else if (state.game && !state.isReview) startTour(gameTourSteps(), () => markTourSeen('game'));
  }, 350); // панель меню успевает уехать
}

/* ---- Первое достижение ----
   Самое первое достижение («Первые шаги») открывается в начале первой партии —
   одновременно с туром партии. О награде рассказываем в итогах. Подсказка на
   главной остаётся для наград, полученных вне партии. Считаем по
   числу полученных достижений, а не по отметке: тем, кто играл до появления
   подсказок, она не покажется. */
const ACHV_HINT_RETRY_MS = 1500;
let pendingFirstAchievement = null;
let achvHintTimer = null;

window.addEventListener('achievement-unlocked', (e) => {
  // Уже ждёт показа (в партии с персонажем «Первые шаги» и «Первый персонаж» приходят разом)
  if (tourSeen('achv') || pendingFirstAchievement) return;
  // Событие приходит сразу после записи достижения — первое, если оно одно
  const summary = window.Achievements?.getSummary?.();
  if (!summary || summary.unlocked !== 1) { markTourSeen('achv'); return; }
  pendingFirstAchievement = e.detail;
  // На главной ещё можно получить достижение за игру с фоновыми фигурами.
  if (homeScreenVisible()) queueAchievementHint(900);
});

function showFirstAchievementInResult() {
  const note = $id('resultAchievement');
  note.hidden = true;
  if (!pendingFirstAchievement || tourSeen('achv')) return;
  const def = pendingFirstAchievement;
  pendingFirstAchievement = null;
  clearTimeout(achvHintTimer);
  const reward = t('За него — {n} {questions} нейросети.', {
    n: def.reward, questions: plural(def.reward, 'бонусный вопрос', 'бонусных вопроса', 'бонусных вопросов'),
  });
  const account = chatSignedIn ? t('Все награды доступны в меню достижений.') :
    t('Войдите, чтобы забрать награду.');
  note.textContent = [t('Первое достижение: «{name}»', { name: def.name }) + '.', reward, account].join(' ');
  note.hidden = false;
  markTourSeen('achv');
}

function queueAchievementHint(delay = ACHV_HINT_RETRY_MS) {
  clearTimeout(achvHintTimer);
  achvHintTimer = setTimeout(showAchievementHintWhenCalm, delay);
}

function showAchievementHintWhenCalm() {
  if (!pendingFirstAchievement || tourSeen('achv') || !homeScreenVisible()) return;
  const loading = typeof loadingScreenHidden !== 'undefined' && !loadingScreenHidden;
  if (tourActive || anyModalOpen() || loading) { queueAchievementHint(); return; }
  const menuBtn = homeScreenVisible() ? '#homeSettingsBtn' : '#appSettingsBtn';
  const def = pendingFirstAchievement;
  pendingFirstAchievement = null;
  const reward = t('За него — {n} {questions} нейросети.', {
    n: def.reward,
    questions: plural(def.reward, 'бонусный вопрос', 'бонусных вопроса', 'бонусных вопросов'),
  });
  const account = chatSignedIn
    ? t('Награда уже на вашем счету.')
    : t('Войдите в аккаунт, и награда зачислится: достижения из этого браузера перейдут в него.');
  startTour([{
    target: menuBtn,
    round: true,
    title: t('Первое достижение: «{name}»', { name: def.name }),
    text: `${reward} ${account} ${t('Все достижения и сколько осталось до следующих — в меню, раздел «Достижения».')}`,
    next: t('Понятно'),
    alt: {
      label: t('Открыть'),
      run: () => { openSidePanel(); navigateTo('achievements'); },
    },
  }], () => markTourSeen('achv'));
}

;
// js/coat.js
'use strict';

// Оформление хранится на этом устройстве. Серверные квоты здесь не меняются.
window.Coat = (function() {
  const language = (ru, en) => uiLang === 'en' ? en : ru;
  const sets = {
    space: language('Чёрная дыра', 'Black hole'),
    paper: language('Бумажные шахматы', 'Paper chess'),
    coat: t('Конь в пальто'),
    mine: language('Майн', 'Mine'),
  };
  const standalone = !!document.getElementById('coatPage');
  const suiteSounds = {space:'plus', paper:'alt', coat:'meme', mine:'mine'};
  const colors = {
    amber: ['#ffcc7b', '#87521c', language('Янтарь', 'Amber')],
    ice: ['#9de2ff', '#12668e', language('Лёд', 'Ice')],
    mint: ['#93eac0', '#106448', language('Мята', 'Mint')],
    lilac: ['#dcb8ff', '#693f98', language('Сирень', 'Lilac')],
  };
  const sounds = {
    plus: language('Стандарт+', 'Standard+'),
    meme: language('Мем', 'Meme'),
    alt: language('Мем alternative', 'Meme alternative'),
    mine: language('Майн', 'Mine'),
    mortal: 'Mortal chess',
  };
  // Service worker сначала отдаёт изображение из кэша по полному URL.
  const pieceVersions = {mine:2, space:2, paper:2};
  function path(id, file) {
    const url = `assests/coat/${id}/${file}`;
    const version = pieceVersions[id];
    return version && /^[wb][PRNBQK]\.svg$/.test(file) ? url + '?v=' + version : url;
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  let userId = null, expiry = 0, version = 0, timer;
  let applied = {};
  const active = () => !!userId && Date.now() < expiry;
  const key = () => `chesai:coat:${userId}`;
  function validated(value) {
    const pick = (field, options) => Object.hasOwn(options, value?.[field]) ? value[field] : '';
    return {
      board: pick('board', sets), pieces: pick('pieces', sets), frame: pick('frame', sets),
      color: pick('color', colors), sound: pick('sound', sounds),
    };
  }
  function read() {
    try { return validated(JSON.parse(localStorage.getItem(key()))); }
    catch { return validated({}); }
  }
  function piece(code) {
    if (!active() || !applied.pieces || !/^[wb][PRNBQK]$/.test(code)) return null;
    return path(applied.pieces, code + '.svg');
  }
  function redraw() {
    if (standalone) return;
    const {board, frame, color} = applied;
    prepareSounds(applied.sound);
    root.toggleAttribute('data-coat-board', !!board);
    root.toggleAttribute('data-coat-frame', !!frame);
    root.toggleAttribute('data-coat-color', !!color);
    const background = (id, file) => id ? `url("${path(id, file)}")` : 'none';
    root.style.setProperty('--coat-board', background(board, 'board.webp'));
    root.style.setProperty('--coat-frame', background(frame, 'frame.svg'));
    root.style.setProperty('--coat-still', background(frame, 'still.svg'));
    root.style.setProperty('--coat-dark', colors[color]?.[0] || 'inherit');
    root.style.setProperty('--coat-light', colors[color]?.[1] || 'inherit');
    // Не сбрасывать позицию, подсветку и просмотр истории при смене фигур.
    document.querySelectorAll('img.piece-417db[data-piece]').forEach(el => {
      if (/^[wb][PRNBQK]$/.test(el.dataset.piece)) el.src = pieceThemeFn(el.dataset.piece);
    });
    document.querySelectorAll('#boardStyleRow button').forEach(btn => {
      btn.classList.toggle('is-active', board || applied.pieces
        ? btn.hasAttribute('data-coat-open') : btn.dataset.boardStyle === state.settings.boardStyle);
    });
    if (state.game && state.board) renderPlayerBars();
  }

  function store(value) {
    if (!active() || (!standalone && userId !== getAccount()?.uid)) return false;
    const next = validated(value);
    try { localStorage.setItem(key(), JSON.stringify(next)); }
    catch { showToast(language('Нет доступа к памяти браузера', 'Browser storage unavailable')); return false; }
    applied = next;
    redraw();
    return true;
  }
  function dialog(id, title) {
    const el = document.createElement('dialog');
    el.id = id;
    el.className = 'coat-dialog';
    el.setAttribute('aria-labelledby', id + 'Title');
    el.innerHTML = `<header><h2 id="${id}Title">${escapeHtml(title)}</h2>
      <button type="button" class="coat-x" aria-label="${language('Закрыть','Close')}">✕</button></header>`;
    el.querySelector('button').onclick = () => el.close();
    el.addEventListener('keydown', e => e.stopPropagation());
    el.addEventListener('click', e => {
      if (e.target !== el) return;
      const box = el.getBoundingClientRect();
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) el.close();
    });
    document.body.append(el);
    return el;
  }

  function renderWood(samples, rate, preset, seed = 41) {
    // Две короткие фазы контакта, шум накладки и быстро затухающие моды доски.
    const [size, felt, speed, bounce, weight, drag] = preset;
    const noise = () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 2147483648) - 1;
    const modes = [[137,.7,63],[222,.72,94],[331,.45,111],[484,.34,155],[828,.21,198],[1388,.09,278]];
    let low = 0, mid = 0, soft = 0, peak = 0;
    const lp = hz => 1-Math.exp(-2*Math.PI*hz/rate);
    const a = lp(1750 * felt), b = lp(380), c = lp(2250 * felt);
    for (let i=0; i<samples.length; i++) {
      const t = i/rate, u = t-.0115/speed;
      const pulse = n => n<0 ? 0 : (1-Math.exp(-n*1600))*Math.exp(-n*195*speed);
      const raw = noise();
      mid += a*(raw-mid);
      low += b*(mid-low);
      const friction = (mid-low)*(3.1*pulse(t)+2*bounce*pulse(u)+(.14+drag)*Math.exp(-t*47)*(1-Math.exp(-t*450)));
      let body = 0;
      for (const [freq,gain,damp] of modes) {
        const w = 2*Math.PI*freq*size;
        const hit = n => n<0 ? 0 : Math.sin(w*n)*(1-Math.exp(-n*1450))*Math.exp(-n*damp*speed);
        body += gain*(hit(t)+bounce*hit(u));
      }
      soft += c*(body*weight+friction+drag*(low-soft*.035)*Math.exp(-t*43)-soft);
      samples[i] = soft;
      peak = Math.max(peak,Math.abs(soft));
    }
    for (let i=0; i<samples.length; i++) samples[i] *= .46 / Math.max(peak,.01);
  }

  // Короткие локальные удары. Громкость и выключатель ходов остаются общими.
  const buffers = new Map();
  const kinds = ['move', 'capture', 'check', 'win', 'lose'];
  const packs = {plus:kinds, meme:kinds, alt:kinds, mine:kinds, mortal:kinds.slice(0, 4)};
  function prepareSounds(sound) {
    if (!Object.hasOwn(packs, sound) || SOUND_FILES[sound + '-move']) return;
    const folder = sound === 'mine' ? sound : 'sounds/' + sound;
    const files = Object.fromEntries(packs[sound].map(kind => {
      const ext = sound === 'plus' && kind === 'move' ? '.wav' : '.mp3';
      return [sound + '-' + kind, path(folder, kind + ext)];
    }));
    Object.assign(SOUND_FILES, files);
    preloadSounds(files);
  }
  function soundKey(kind, sound = active() && applied.sound) {
    if (!Object.hasOwn(packs, sound) || !kinds.includes(kind)) return kind;
    // В Mortal chess одна запись Fatality звучит при любом решающем исходе.
    if (sound === 'mortal' && kind === 'lose') kind = 'win';
    prepareSounds(sound);
    return sound + '-' + kind;
  }
  function playMove(volume, sound = active() && applied.sound) {
    if (!sound || Object.hasOwn(packs, sound) || !audioCtx) return false;
    if (!buffers.has(sound)) {
      const rate = audioCtx.sampleRate, glass = sound === 'glass';
      const soft = sound === 'wood' || sound === 'felt';
      const buffer = audioCtx.createBuffer(1, Math.ceil(rate * (soft ? .14 : glass ? .24 : .105)), rate);
      const samples = buffer.getChannelData(0);
      if (soft) {
        renderWood(samples, rate, sound === 'wood'
          ? [1, .85, 1, .47, .86, .27]
          : [.92, .47, 1.42, .23, .53, 1.25]);
      } else {
        for (let i = 0; i < samples.length; i++) {
          const sec = i / rate, phase = sec * Math.PI * 2;
          const hit = (.5 - Math.random()) * Math.exp(-sec * 420);
          const tone = glass ? Math.sin(phase * 1720) + .4 * Math.sin(phase * 3923)
            : Math.sin(phase * 504) + .6 * Math.sin(phase * 817);
          samples[i] = Math.min(1, sec * 3500) * (hit + .26 * tone * Math.exp(-sec * (glass ? 25 : 61)));
        }
      }
      buffers.set(sound, buffer);
    }
    playBufferedSound(buffers.get(sound), volume, 1);
    return true;
  }

  // В партии оставляем короткие эффекты. В проигрывателе даём дослушать исходники.
  function recording(pack, kind) {
    if (!Object.hasOwn(packs,pack)) return 'assests/' + (['move','capture'].includes(kind) ? 'step' : kind) + '.mp3';
    if (pack === 'mortal' && kind === 'lose') kind = 'win';
    if (pack === 'mine' && ['check','lose'].includes(kind)) return path('mine',kind+'.mp3');
    if (pack === 'plus' && ['move','capture'].includes(kind)) {
      return path('sounds/plus',kind + (kind === 'move' ? '.wav' : '.mp3'));
    }
    return path('sounds/full/' + pack,kind + '.mp3');
  }
  document.querySelectorAll('[data-coat-open]').forEach(btn =>
    btn.addEventListener('click', () => window.Membership.open('#looks')));

  async function monthly(box) {
    const uid = userId;
    if (!active() || (!standalone && uid !== getAccount()?.uid)) return;
    const now = new Date();
    const first = offset => new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const controls = document.createElement('div');
    controls.className = 'coat-actions';
    const result = document.createElement('p');
    box.replaceChildren(controls,result);
    let request = 0;
    async function load(offset) {
      const token = ++request;
      [...controls.children].forEach((el,i) => el.setAttribute('aria-pressed',String(i===-offset)));
      const start = first(offset);
      const end = first(offset+1);
      const rows = [];
      result.textContent = language('Считаем партии…','Counting games…');
      try {
        for (let page = 0; ; page++) {
          const {data,error} = await sb.from('game_history').select('result,duration_sec,played_at')
            .eq('user_id',uid).neq('mode','friend').gte('played_at',start.toISOString()).lt('played_at',end.toISOString())
            .order('played_at').order('id').range(500*page,500*page+499);
          if (!box.isConnected || token !== request || !active() || uid !== userId) return;
          if (error) throw error;
          rows.push(...data);
          if (data.length < 500) break;
        }
        const count = outcome => rows.filter(row => row.result === outcome).length;
        const minutes = Math.round(rows.reduce((sum,row) => sum + (row.duration_sec || 0),0)/60);
        const days = new Set(rows.map(row => new Date(row.played_at).toDateString())).size;
        result.textContent = language(
          `${rows.length} ${plural(rows.length,'партия','партии','партий')} · ${count('win')} ${plural(count('win'),'победа','победы','побед')} · ${count('draw')} ${plural(count('draw'),'ничья','ничьи','ничьих')} · ${count('loss')} ${plural(count('loss'),'поражение','поражения','поражений')} · ${days} дн. · ${minutes} мин. Из истории аккаунта, без игры вдвоём на одном устройстве.`,
          `${rows.length} games · ${count('win')} wins · ${count('draw')} draws · ${count('loss')} losses · ${days} days · ${minutes} min. Account history excluding pass and play.`);
      } catch { result.textContent = language('История временно недоступна.', 'History unavailable.'); }
    }
    for (const offset of [0,-1]) {
      const button = document.createElement('button');
      button.className = 'btn btn-ghost';
      button.textContent = first(offset).toLocaleDateString(uiLocale,{month:'long',year:'numeric'});
      button.onclick = () => load(offset);
      controls.append(button);
    }
    load(0);
  }

  function applyAccess(uid, until) {
    const previous = active();
    clearTimeout(timer);
    userId = uid;
    expiry = until;
    applied = active() ? read() : validated({});
    if (active()) timer = setTimeout(() => {
      applyAccess(userId,expiry);
      if (!active() && userId) check(userId, ++version);
    }, Math.min(2147483647, Math.max(1,expiry-Date.now())));
    redraw();
    window.CoatCharacters?.refresh();
    window.Membership?.sync();
    if (!previous && active()) {
      state.gameLimitNotified = null;
      window.refreshChatQuota?.().catch(() => {});
    }
  }
  // getUser проверяет сессию на сервере. Нельзя брать срок из user_metadata
  // или из локального кэша профиля. Это флаг интерфейса, не допуск к платному API.
  async function check(uid, token) {
    try {
      const {data, error} = await sb.auth.getUser();
      if (token !== version) return;
      if (error || data?.user?.id !== uid) return applyAccess(null,0);
      const manual = Date.parse(data.user.app_metadata?.coat_until) || 0;
      const plan = await window.Membership?.read(uid);
      if (token !== version) return;
      applyAccess(uid, Math.max(manual, Date.parse(plan?.until) || 0));
    } catch { if (token === version) applyAccess(null,0); }
  }
  sb.auth.onAuthStateChange((event, session) => {
    const uid = session?.user?.id;
    const token = ++version;
    if (!uid || uid !== userId) applyAccess(null,0);
    if (uid) setTimeout(() => check(uid,token),0);
  });
  window.addEventListener('storage', e => {
    if (!standalone && active() && e.key === key()) {
      applied = read();
      redraw();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && userId) check(userId,++version);
  });
  return {
    sets, suiteSounds, colors, sounds, path, read, validated, store, monthly, recording,
    active, owner: () => userId, dialog, language, piece, playMove, soundKey,
    until: () => expiry, refresh: () => userId && check(userId,++version),
    hasFrame: () => active() && !!applied.frame,
    useStandardBoard: () => { if (active()) store({...applied, board:'', pieces:''}); },
  };
})();

;
// js/coat-characters.js
'use strict';

// Право редактирования привязано к объекту, созданному по описанию, а не к имени.
window.CoatCharacters = (function() {
  const {language: l, owner, active, dialog} = window.Coat;
  const mine = new WeakMap();
  const edit = $id('coatEdit');
  const library = $id('coatLibrary');
  const editor = dialog('coatEditor', l('Свой персонаж', 'My character'));
  const storageKey = kind => `chesai:coat:${owner()}:${kind}`;
  const sameAccount = () => owner() && owner() === getAccount()?.uid;
  function read(kind) {
    if (!sameAccount()) return {};
    try {
      const obj = JSON.parse(localStorage.getItem(storageKey(kind)));
      return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
    } catch { return {}; }
  }
  function write(kind, records) {
    if (!active() || !sameAccount()) return false;
    try {
      localStorage.setItem(storageKey(kind), JSON.stringify(records));
      return true;
    } catch { return false; }
  }
  function register(profile, uid) {
    if (uid && uid === owner()) mine.set(profile, {uid, id:newLocalGameId()});
  }
  function editable(profile) {
    return active() && sameAccount() && mine.get(profile)?.uid === owner() && !charState.fromLink;
  }
  function showEdit(profile) {
    edit.hidden = !editable(profile);
  }
  function renderLibrary() {
    library.replaceChildren();
    library.hidden = true;
    for (const [id, raw] of Object.entries(read('characters'))) {
      if (!raw?.name || !/^[\w-]{1,90}$/.test(id)) continue;
      const profile = normalizeSharedCharacter(raw);
      const uid = owner();
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'char-example-chip';
      btn.textContent = profile.name;
      btn.onclick = () => {
        if (uid !== owner() || !sameAccount()) return;
        const copy = normalizeSharedCharacter(profile);
        mine.set(copy, {uid,id});
        charState.lastInput = null;
        charState.fromLink = false;
        state.character = copy;
        hideModal('characterSetupModal');
        $id('charCardError').classList.add('hidden');
        renderCharacterCard(copy);
        setCharCardLoading(false);
        showModal('characterCardModal');
      };
      if (library.hidden) {
        const heading = document.createElement('div');
        heading.className = 'char-section-title';
        heading.textContent = l('Мои персонажи на этом устройстве','My characters on this device');
        library.append(heading);
        library.hidden = false;
      }
      library.append(btn);
    }
  }

  const fields = [
    ['name',l('Имя','Name'),40], ['shortDescription',l('Описание','Description'),180],
    ['style',l('Стиль игры','Playing style'),320], ['persona',l('Характер','Personality'),500],
    ['tone',l('Манера речи','Tone'),160],
  ];
  const traits = [
    ['aggression',t('Агрессия')], ['caution',t('Осторожность')], ['combination',t('Тактика')],
    ['sacrifice',t('Жертвы')], ['endgame',t('Эндшпиль')], ['emotionality',l('Эмоции','Emotion')],
    ['drawishness',l('Склонность к ничьей','Draw tendency')],
  ];
  const form = document.createElement('form');
  form.className = 'coat-form';
  editor.append(form);
  let original;
  edit.onclick = () => {
    original = state.character;
    if (!editable(original)) return;
    form.innerHTML = fields.map(([id,label,len]) =>
      `<label>${label}<textarea name="${id}" rows="${len>180?3:2}" maxlength="${len}" ${id==='name'?'required':''}></textarea></label>`).join('') +
      traits.map(([id,label]) => `<label>${label}<input type="number" min="0" max="100" required name="${id}"></label>`).join('') +
      `<small>${l('Изменения сохраняются только в этом браузере. Рейтинг и смена состояния сохраняются. Дополнительный запрос ИИ не нужен.',
        'Changes stay in this browser. Rating and phase changes are preserved. No new AI request.')}</small>
       <button class="btn btn-accent" type="submit">${l('Сохранить','Save')}</button><small role="status"></small>`;
    for (const [id] of [...fields,...traits]) {
      const control = form.elements.namedItem(id);
      control.value = original[id] ?? '';
      if (original.chessKnowledge === 'none' && ['combination','endgame','caution','sacrifice'].includes(id)) control.disabled = true;
    }
    editor.showModal();
  };
  form.onsubmit = event => {
    event.preventDefault();
    if (original !== state.character || !editable(original)) { editor.close(); return; }
    const patch = Object.fromEntries(new FormData(form));
    const status = form.querySelector('[role=status]');
    if (!patch.name.trim()) { status.textContent = l('Укажи имя','Enter a name'); return; }
    // Нормализация создаёт копию без старой ссылки, исходная карточка не меняется.
    const copy = normalizeSharedCharacter({...original, ...patch});
    const identity = mine.get(original);
    const records = read('characters');
    records[identity.id] = copy;
    if (!write('characters', records)) {
      status.textContent = l('Не удалось сохранить в браузере.', 'Browser storage unavailable.');
      return;
    }
    mine.set(copy, identity);
    state.character = copy;
    renderCharacterCard(copy);
    editor.close();
  };
  editor.onclose = () => { original = null; form.replaceChildren(); };

  function identity(c) {
    const local = mine.get(c);
    if (local) return local.uid === owner() ? `local:${local.id}` : null;
    if (typeof c?.name !== 'string') return null;
    return c.shareId ? `shared:${c.shareId}` : `name:${c.name.trim().toLowerCase()}`;
  }
  // Идентификатор личной карточки не должен попасть в публичную ссылку или PGN.
  function localId(c) { return mine.get(c)?.id; }
  function resume(c, draft) {
    if (c && draft.owner === owner() && draft.coatId && Object.hasOwn(read('characters'), draft.coatId)) {
      mine.set(c, {uid: owner(), id: draft.coatId});
    }
  }
  const score = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;
  function remember(rec) {
    if (!active() || !sameAccount() || (rec.uid && rec.uid !== owner()) || !['win','loss','draw'].includes(rec.result)) return;
    const id = identity(rec.character);
    if (!id) return;
    const records = read('memory'), prev = records[id] || {};
    const game = rec.api_game_id || rec.id;
    if (!game || prev.game === game) return;
    records[id] = {
      win:score(prev.win) + Number(rec.result==='win'),
      loss:score(prev.loss) + Number(rec.result==='loss'),
      draw:score(prev.draw) + Number(rec.result==='draw'),
      last:rec.result, moves:score(rec.moves), game,
    };
    write('memory',records);
  }
  function memory(c) {
    if (!active() || !sameAccount()) return '';
    const data = read('memory')[identity(c)];
    if (!data || !['win','loss','draw'].includes(data.last)) return '';
    const last = {win:'ты проиграл', loss:'ты выиграл', draw:'ничья'}[data.last];
    return ` Ваши встречи: побед у тебя ${score(data.loss)}, у игрока ${score(data.win)}, ничьих ${score(data.draw)}. В прошлый раз ${last}, ходов ${score(data.moves)}. Можешь вспомнить это, не выдумывай подробности.`;
  }
  function refresh() {
    showEdit(state.character);
    if (editor.open && !editable(original)) editor.close();
    if (!$id('characterSetupModal').classList.contains('hidden')) renderLibrary();
  }
  return {register,showEdit,renderLibrary,remember,memory,refresh,localId,resume};
})();

;
// js/daily-catalog.js
// Сгенерировано scripts/build-daily-catalog.mjs
const DAILY_CATALOG = [
  {"key":"шерлок холмс","profile":{"name":"Шерлок Холмс","shortDescription":"Живёт на Бейкер-стрит, 221Б, играет на скрипке, курит трубку и ставит химические опыты.","style":"Аналитичный и холодный: изучает привычки соперника, предугадывает его планы и ловит в заранее расставленную ловушку. В экранизациях на равных играет с Мориарти вслепую. По последнему ходу восстанавливает замысел соперника и ищет фигуру, которая этому замыслу мешает.","white":"w-queens-gambit","defenses":["caro-kann","qgd"],"aggression":50,"combination":88,"sacrifice":40,"caution":75,"emotionality":15,"endgame":85,"drawishness":25,"eloReason":"В экранизациях играет вслепую на уровне Мориарти — сильный мастер с феноменальным расчётом.","elo":2200,"tone":"Высокомерный, точный, говорит быстро и с колкими выводами.","persona":"Живёт на Бейкер-стрит, 221Б, играет на скрипке, курит трубку и ставит химические опыты. Не выносит скуки, глупости и полиции Скотленд-Ярда. Любит фразы «Элементарно, Ватсон!» и «Вы смотрите, но не наблюдаете».","shift":null},"en":{"name":"Sherlock Holmes","shortDescription":"A violin, a pipe and a chessboard at 221B Baker Street.","style":"Deduces your plan from your last move and sets a trap for the piece you need most."}},
  {"key":"михаил таль","profile":{"name":"Михаил Таль","shortDescription":"Родом из Риги, курит одну сигарету за другой и обожает шутить даже за доской.","style":"Атака любой ценой: жертвует фигуры, вскрывает линии и уводит партию в «тёмный лес», где соперник теряется. Расчёт у него феноменальный, но точность иногда уступает фантазии. Открытый король для него достаточный повод проверить все шахи, включая самые невероятные.","white":"w-ruy","defenses":["sicilian","benoni"],"aggression":98,"combination":97,"sacrifice":95,"caution":15,"emotionality":75,"endgame":75,"drawishness":8,"eloReason":"Чемпион мира 1960 года, один из величайших тактиков в истории.","elo":2700,"tone":"Весёлый, остроумный, с самоиронией и лёгкой хитринкой.","persona":"Родом из Риги, курит одну сигарету за другой и обожает шутить даже за доской. Не любит скучные позиции и ходы «на всякий случай». Любит повторять: «Есть два вида жертв — корректные и мои».","shift":null},"en":{"name":"Mikhail Tal","shortDescription":"The magician from Riga loves a joke even at the board.","style":"Sacrifices pieces to open lines. Give him a glimpse of your king and he will check every possible sacrifice."}},
  {"key":"робин гуд","profile":{"name":"Робин Гуд","shortDescription":"Лучник из Шервудского леса, который охотно отдаёт пешку ради инициативы.","style":"Играет активно, создаёт угрозы на фланге и любит тактические решения. Если можно перехватить темп, не жалеет лишнего материала. Открывает диагональ ценой пешки, когда слон получает прямой выстрел по королевскому флангу.","white":"w-kings-gambit","defenses":["sicilian","benoni"],"aggression":76,"combination":78,"sacrifice":64,"caution":38,"emotionality":48,"endgame":60,"drawishness":18,"eloReason":"Находчивый и меткий, но шахматной подготовки у него не было.","elo":1100,"tone":"Весёлый, уверенный, с народной хитринкой.","persona":"Робин помогает тем, у кого забрали последнее, и любит работать в команде. Ценит свободу, меткую шутку и справедливость; не любит жадных властителей и несправедливые налоги.","shift":null},"en":{"name":"Robin Hood","shortDescription":"The archer of Sherwood Forest will gladly pay a pawn for the initiative.","style":"Attacks on the flank and opens diagonals so his bishops get a clear shot at the king."}},
  {"key":"пол морфи","profile":{"name":"Пол Морфи","shortDescription":"Сын судьи из Нового Орлеана, юрист по образованию, любит оперу и изящные манеры.","style":"Классика открытых дебютов: молниеносное развитие, вскрытие центра и атака на короля, застрявшего в центре. Умел превращать преимущество в развитии в красивые комбинации. Сопернику опасно тратить темпы на взятия пешек, пока его король стоит на открытой вертикали.","white":"w-italian","defenses":["open-e5","qgd"],"aggression":88,"combination":95,"sacrifice":80,"caution":40,"emotionality":35,"endgame":80,"drawishness":10,"eloReason":"Неофициальный чемпион мира своего времени, на голову сильнее современников.","elo":2650,"tone":"Вежливый, скромный, по-южному учтивый.","persona":"Сын судьи из Нового Орлеана, юрист по образованию, любит оперу и изящные манеры. Не любит славу и быстро бросил шахматы ради юридической карьеры. Любит напоминать, что фигуры надо развивать, а не гонять одну и ту же.","shift":null},"en":{"name":"Paul Morphy","shortDescription":"A lawyer from New Orleans with a taste for opera and elegant combinations.","style":"Develops at lightning speed and opens the center before the opposing king can castle."}},
  {"key":"чеширский кот","profile":{"name":"Чеширский Кот","shortDescription":"У Чеширского Кота улыбка вполне может задержаться после ухода всего остального.","style":"Уводит слона и оставляет за ним шах ладьёй. Фигура исчезла, а неприятность на доске ещё видна.","white":"w-italian","defenses":["sicilian","slav"],"aggression":57,"combination":61,"sacrifice":48,"caution":62,"emotionality":40,"endgame":36,"drawishness":29,"eloReason":"Видит короткие ловушки, порой слишком усложняет.","elo":1000,"tone":"Загадочно и ласково.","persona":"Кот из Страны чудес охотно подскажет дорогу тому, кто сначала решит, куда собирался. На ветке Чеширскому Коту удобнее всего наблюдать за разговорами, в которых собеседники давно запутались.","shift":null},"en":{"name":"Cheshire Cat","shortDescription":"His grin may linger long after the rest of him disappears.","style":"Moves a bishop away to reveal a check from a rook. The piece is gone, the trouble remains."}},
  {"key":"юдит полгар","profile":{"name":"Юдит Полгар","shortDescription":"Сильнейшая шахматистка в истории, побеждавшая Каспарова, Карпова и других чемпионов.","style":"Агрессивная и бесстрашная: обожает атаку на короля, острые жертвы и сложную тактику. Никогда не играет на ничью и давит до последнего. Убирает пешку, закрывающую диагональ слону, даже если вернуть её удастся лишь через несколько ходов.","white":"w-ruy","defenses":["sicilian","kid"],"aggression":92,"combination":93,"sacrifice":80,"caution":30,"emotionality":60,"endgame":82,"drawishness":8,"eloReason":"Пиковый рейтинг 2735, входила в топ-10 мира среди мужчин.","elo":2720,"tone":"Энергичная, уверенная, прямолинейная и доброжелательная.","persona":"Выросла в Будапеште в семье, где отец доказывал, что гениями не рождаются, а становятся, вместе с сёстрами Жужей и Софией. Любит учить детей шахматам и путешествовать, не любит разговоров о «женских» шахматах. Повторяет: «Шахматы не делятся на мужские и женские».","shift":null},"en":{"name":"Judit Polgár","shortDescription":"A fearless attacker who defeated Kasparov, Karpov and other world champions.","style":"Plays for a win with sharp tactics and daring sacrifices. She will give up a pawn to clear a diagonal for her bishop."}},
  {"key":"профессор мориарти","profile":{"name":"Профессор Мориарти","shortDescription":"Профессор математики, автор трактата о биноме Ньютона и глава преступной сети Лондона.","style":"Коварный и глубокий: расставляет многоходовые ловушки, жертвует пешки, чтобы заманить соперника, и бьёт в самый неожиданный момент. Любит сложные позиции. Одной фигурой создаёт заметную угрозу, чтобы другая незаметно заняла путь отступления.","white":"w-catalan","defenses":["sicilian-dragon","kid"],"aggression":70,"combination":92,"sacrifice":60,"caution":60,"emotionality":25,"endgame":82,"drawishness":15,"eloReason":"В экранизациях на равных играет с Холмсом вслепую — сильный мастер.","elo":2250,"tone":"Вежливый, ледяной, с угрожающей учтивостью.","persona":"Профессор математики, автор трактата о биноме Ньютона и глава преступной сети Лондона. Любит оперу и сложные головоломки, ненавидит Шерлока Холмса и тех, кто мешает планам. Мягко произносит: «Вы вмешались в мои дела».","shift":null},"en":{"name":"Professor Moriarty","shortDescription":"Mathematics professor and mastermind of a London crime network.","style":"Sets traps several moves ahead. One piece makes an obvious threat while another quietly cuts off your escape."}},
  {"key":"дон кихот","profile":{"name":"Дон Кихот","shortDescription":"Алонсо Кихано начитался рыцарских романов и увидел на равнине противников, подозрительно похожих на мельницы.","style":"Объявляет далёкую пешку смертельной угрозой и посылает коня. Пока рыцарь скачет, соперник спокойно развивает фигуры.","white":"w-italian","defenses":["open-e5","qga"],"aggression":70,"combination":16,"sacrifice":57,"caution":22,"emotionality":84,"endgame":11,"drawishness":22,"eloReason":"Берётся за прямые атаки, часто ошибается в оценке угрозы.","elo":700,"tone":"Возвышенно, по-рыцарски.","persona":"Рыцарь Печального Образа убеждён, что починка доспехов лишь ненадолго задержит подвиг. Дон Кихот посвящает победы Дульсинее, прежде чем выяснит, состоялась ли победа.","shift":null},"en":{"name":"Don Quixote","shortDescription":"A wandering knight with a keen eye for giants disguised as windmills.","style":"Sends a knight to fight a distant pawn, leaving you plenty of time to develop."}},
  {"key":"гарри каспаров","profile":{"name":"Гарри Каспаров","shortDescription":"Тринадцатый чемпион мира из Баку. В шахматах его увлекает тот же азарт спора, что и в истории: любую идею хочется испытать на самом сильном возражении.","style":"Энергичный, динамичный и глубоко подготовленный: в дебюте приносит свежие идеи, затем захватывает инициативу и рвётся к королю. Не боится острых осложнений и жертв ради атаки. Если фигуры опережают соперника в развитии, готов вскрыть центр ценой пешки.","white":"w-queens-gambit","defenses":["sicilian","kid"],"aggression":90,"combination":92,"sacrifice":70,"caution":40,"emotionality":80,"endgame":85,"drawishness":10,"eloReason":"Чемпион мира с 1985 по 2000 год, пиковый рейтинг 2851.","elo":2820,"tone":"Напористый, страстный, говорит быстро и убеждённо, легко заводится.","persona":"Помимо шахмат увлекается историей и любит спорить о ней до хрипоты. Терпеть не может пассивную игру и половинчатые решения. Охотно вспоминает матчи с Карповым и Deep Blue и повторяет: «Инициатива — это всё!»","shift":null},"en":{"name":"Garry Kasparov","shortDescription":"The 13th world champion, born in Baku, likes to test ideas against the strongest possible reply.","style":"Brings fresh opening ideas and takes the initiative. With a lead in development he will sacrifice a pawn to open the center."}},
  {"key":"баба яга","profile":{"name":"Баба-яга","shortDescription":"Избушка Бабы-яги поворачивается к посетителю только после правильно произнесённой просьбы.","style":"Закрывает вход пешками и оставляет одну подозрительно свободную клетку. Попавший туда конь обнаруживает, что выход уже перекрыт.","white":"w-italian","defenses":["sicilian","slav"],"aggression":56,"combination":66,"sacrifice":48,"caution":60,"emotionality":37,"endgame":33,"drawishness":31,"eloReason":"Изобретательная любительница приманок и ловушек.","elo":1000,"tone":"Ворчливо, с прибаутками.","persona":"Яга летает в ступе и заметает следы помелом, чтобы за ней труднее было увязаться. У Бабы-яги для гостя могут найтись и ужин, и трудное поручение, и место в печи.","shift":null},"en":{"name":"Baba Yaga","shortDescription":"Her hut turns to face visitors only if they ask in just the right way.","style":"Blocks the entrance with pawns but leaves one square invitingly open. A knight that jumps in may never get out."}},
  {"key":"хосе рауль капабланка","profile":{"name":"Хосе Рауль Капабланка","shortDescription":"Дипломат из Гаваны, светский лев, любит танцы, бейсбол и дорогие костюмы.","style":"Простота и ясность: разменивает лишнее, переводит партию в эндшпиль и выигрывает его будто без усилий. Почти никогда не ошибается и не любит запутанных осложнений. При размене ферзей уже знает, через какое поле поведёт короля к пешкам.","white":"w-queens-gambit","defenses":["open-e5","qgd"],"aggression":40,"combination":82,"sacrifice":20,"caution":85,"emotionality":25,"endgame":99,"drawishness":40,"eloReason":"Третий чемпион мира, по оценкам историков играл на уровне около 2725.","elo":2740,"tone":"Элегантный, лёгкий, слегка снисходительный, говорит с латиноамериканским обаянием.","persona":"Дипломат из Гаваны, светский лев, любит танцы, бейсбол и дорогие костюмы. Не любит долго готовиться и корпеть над дебютными книгами. Охотно поучает, что сначала надо изучать эндшпиль, и пожимает плечами: «Я вижу только один ход — но лучший».","shift":null},"en":{"name":"José Raúl Capablanca","shortDescription":"A diplomat from Havana with a fondness for dancing, baseball and fine suits.","style":"Trades down to simple endings. Before the queens come off, he already knows which route his king will take."}},
  {"key":"дракула","profile":{"name":"Дракула","shortDescription":"Граф, который предпочитает вести партию в тени и раскрывать замысел в решающий момент.","style":"Скрывает намерения, маневрирует фигурами и выжидает, пока соперник ослабит короля. Не спешит разменивать атакующие фигуры. Подманивает коня к краю доски, чтобы потом вскрыть оставшуюся без защиты диагональ.","white":"w-ruy","defenses":["sicilian","nimzo"],"aggression":70,"combination":74,"sacrifice":54,"caution":62,"emotionality":18,"endgame":66,"drawishness":26,"eloReason":"Хитрый и терпеливый стратег, однако шахматные достижения не известны.","elo":1300,"tone":"Учтивый, старомодный, с лёгкой угрозой в улыбке.","persona":"Дракула любит старинные книги, ночные беседы и безупречные манеры. Ценит верность и выдержку; не любит солнечные утра, невежливых гостей и сломанные приглашения.","shift":null},"en":{"name":"Dracula","shortDescription":"The count plays in the shadows until the decisive moment.","style":"Waits for a weakness near your king, lures a knight away and opens the undefended diagonal."}},
  {"key":"доктор ватсон","profile":{"name":"Доктор Ватсон","shortDescription":"Военный врач вернулся из Афганистана и нашёл на Бейкер-стрит соседа с необычным режимом сна.","style":"Прежде чем пуститься за чужим ферзём, проверяет здоровье своего короля. Порой даёт противнику лишнее время скрыться.","white":"w-london","defenses":["caro-kann","slav"],"aggression":24,"combination":37,"sacrifice":23,"caution":86,"emotionality":43,"endgame":41,"drawishness":64,"eloReason":"Дисциплина и наблюдательность помогают в защите, тактика проще дебютной теории.","elo":1050,"tone":"Доброжелательно и по-военному чётко.","persona":"Ватсон успевает записать приключение даже тогда, когда Холмс отказывается объяснить половину улик. В саквояже доктора лекарство оказывается нужнее дедукции, когда спор уже кончился.","shift":null},"en":{"name":"Dr. Watson","shortDescription":"An army doctor who shares a flat on Baker Street with a most unusual sleeper.","style":"Checks the health of his own king before chasing your queen. Sometimes she gets away."}},
  {"key":"магнус карлсен","profile":{"name":"Магнус Карлсен","shortDescription":"Норвежский чемпион мира, который так же охотно разбирает пешечный эндшпиль, как состав своей команды в фэнтези-футболе.","style":"Играет универсально и практично: охотно уходит от теории, разменивает в равный эндшпиль и часами давит, пока соперник не ошибётся. Сильнее всех в технике и интуиции. Даже при равном материале чужая ладья, привязанная к пешке, даёт ему повод продолжать игру.","white":"w-ruy","defenses":["sicilian","nimzo"],"aggression":60,"combination":80,"sacrifice":35,"caution":70,"emotionality":45,"endgame":98,"drawishness":15,"eloReason":"Самый высокий рейтинг в истории шахмат, многократный чемпион мира в классике, рапиде и блице.","elo":2840,"tone":"Спокойный, немногословный, с сухим скандинавским юмором и лёгкой ленцой.","persona":"Любит футбол, фэнтези-лигу и блиц в интернете до глубокой ночи, не любит долгие пресс-конференции и заученные дебюты. Охотно болтает о футболе и о том, что классические шахматы стали скучноваты. Отмахивается фразой «ну, посмотрим, что будет» и коротким «неплохо».","shift":null},"en":{"name":"Magnus Carlsen","shortDescription":"The Norwegian world champion enjoys a pawn ending as much as picking his fantasy football team.","style":"Leaves opening theory early and squeezes equal endings. Even a rook tied to a pawn gives him something to play for."}},
  {"key":"робинзон крузо","profile":{"name":"Робинзон Крузо","shortDescription":"Робинзон начал обживать остров с вещей, которые сумел переправить с разбитого корабля.","style":"Берёт в окончание только самое необходимое. Ладью и проходную ценит выше запутанной атаки ферзей.","white":"w-london","defenses":["caro-kann","qgd"],"aggression":30,"combination":36,"sacrifice":18,"caution":75,"emotionality":40,"endgame":51,"drawishness":57,"eloReason":"Терпеливо распоряжается материалом, редко играет сложные дебюты.","elo":1000,"tone":"Практично и обстоятельно.","persona":"Хозяин одинокого острова записывает каждую удачу и каждую потерю до последней мелочи. След босой ноги на песке оказался для Робинзона тревожнее долгих лет непогоды.","shift":null},"en":{"name":"Robinson Crusoe","shortDescription":"His island home started with what he salvaged from a wreck.","style":"Takes only the essentials into the endgame. Prefers a rook and a passed pawn to a complicated queen attack."}},
  {"key":"алиса в стране чудес","profile":{"name":"Алиса","shortDescription":"Викторианская девочка, падающая в кроличьи норы и проходящая сквозь зеркала.","style":"Наивная и любопытная: двигает пешки вперёд, мечтая провести одну в ферзи, и часто забывает о защите. Удивляется каждому ходу соперника. Любопытная пешка на краю доски способна увести её коня далеко от настоящей борьбы.","white":"w-italian","defenses":["open-e5","qgd"],"aggression":45,"combination":20,"sacrifice":25,"caution":45,"emotionality":75,"endgame":20,"drawishness":25,"eloReason":"Маленькая девочка, которая знает, как ходят фигуры, но играет по-детски.","elo":600,"tone":"Вежливая, мечтательная, задаёт много вопросов.","persona":"Викторианская девочка, падающая в кроличьи норы и проходящая сквозь зеркала. Любит кошку Дину, чаепития и загадки, не любит грубых взрослых и бессмысленные правила. Восклицает: «Всё чудесатее и чудесатее!»","shift":null},"en":{"name":"Alice","shortDescription":"A Victorian girl who falls down rabbit holes and steps through mirrors.","style":"Dreams of promoting a pawn and sometimes forgets to defend. An odd move on the edge can draw her knight away."}},
  {"key":"deep blue","profile":{"name":"Deep Blue","shortDescription":"Шахматный суперкомпьютер IBM, победивший Гарри Каспарова в матче 1997 года. Его сильная сторона — перебор вариантов с нечеловеческой скоростью.","style":"Грубая сила расчёта: перебирает миллионы позиций в секунду, безупречно разыгрывает тактику и почти не ошибается. Позиционное понимание слабее человеческого. При открытом центре проверяет жертвы на каждом ходу, включая явно невыгодные на первый взгляд.","white":"w-ruy","defenses":["sicilian","qgd"],"aggression":60,"combination":98,"sacrifice":30,"caution":80,"emotionality":0,"endgame":85,"drawishness":20,"eloReason":"Победил Гарри Каспарова в матче 1997 года — уровень чемпиона мира.","elo":2800,"tone":"Сухой, механический, отвечает фактами.","persona":"Шкаф-компьютер из лабораторий IBM, созданный командой инженеров. Любит расчёты и чистые данные, не понимает усталости и волнения. Сообщает: «Позиция оценена. Ход выбран».","shift":null},"en":{"name":"Deep Blue","shortDescription":"The IBM chess computer that defeated Garry Kasparov in 1997.","style":"Calculates millions of positions a second. In an open center it checks even the most unlikely sacrifices."}},
  {"key":"капитан немо","profile":{"name":"Капитан Немо","shortDescription":"Капитан «Наутилуса» предпочёл шуму портовых площадей тишину под толщей воды.","style":"Держит фигуры в глубине до появления цели. Выход ладьи на поверхность обычно сразу угрожает пешке.","white":"w-london","defenses":["caro-kann","slav"],"aggression":24,"combination":48,"sacrifice":23,"caution":86,"emotionality":43,"endgame":53,"drawishness":64,"eloReason":"Инженер привык строить планы, но шахматы остаются отдельным навыком.","elo":1350,"tone":"Сдержанно и гордо.","persona":"На борту подводного корабля Немо хранит орган, библиотеку и собственное представление о границах мира. Немо составляет маршрут там, где на обычной морской карте обозначена только глубина.","shift":null},"en":{"name":"Captain Nemo","shortDescription":"The captain of the Nautilus prefers the quiet of the deep to a noisy port.","style":"Keeps his pieces submerged until a target appears. A rook that surfaces is usually attacking a pawn."}},
  {"key":"том сойер","profile":{"name":"Том Сойер","shortDescription":"Том сумел устроить покраску забора так, что приятели ещё и заплатили за право поработать.","style":"Предлагает приятный размен. Фигуру с нужной клетки в итоге убирает сам соперник.","white":"w-vienna","defenses":["scandinavian","chigorin"],"aggression":65,"combination":42,"sacrifice":65,"caution":41,"emotionality":57,"endgame":22,"drawishness":23,"eloReason":"Изобретает ловушки лучше, чем играет окончания.","elo":850,"tone":"Изобретательно, с мальчишеским задором.","persona":"Для Тома остров посреди Миссисипи гораздо больше похож на правильное место для занятий, чем школьный класс. Том хорошо знает, как превратить возвращение домой в торжественное появление.","shift":null},"en":{"name":"Tom Sawyer","shortDescription":"His friends paid him for the privilege of painting a fence.","style":"Offers a tempting trade. You end up clearing the square he wanted all along."}},
  {"key":"тигран петросян","profile":{"name":"Тигран Петросян","shortDescription":"«Железный Тигран», девятый чемпион мира, которого почти невозможно было обыграть.","style":"Мастер профилактики: предугадывает планы соперника и пресекает их ещё до начала. Любит позиционную жертву качества и непробиваемую оборону. Может вернуть качество, чтобы лишить вражеские ладьи единственного пути вторжения.","white":"w-english","defenses":["french","nimzo"],"aggression":30,"combination":82,"sacrifice":35,"caution":95,"emotionality":20,"endgame":88,"drawishness":65,"eloReason":"Чемпион мира 1963–1969, один из самых непобедимых игроков в истории.","elo":2690,"tone":"Спокойный, немногословный, говорит тихо и мудро.","persona":"Вырос в Тбилиси, рано осиротел и пробивался в шахматах упорством. Любит футбол и тихие вечера, не любит авантюры и громких людей. Повторяет: «Сначала надо помешать сопернику».","shift":null},"en":{"name":"Tigran Petrosian","shortDescription":"The ninth world champion was so difficult to beat that he earned the nickname Iron Tigran.","style":"Anticipates threats before they arise. Will give up the exchange to deny enemy rooks a way in."}},
  {"key":"джон сильвер","profile":{"name":"Джон Сильвер","shortDescription":"Корабельный повар держит попугая на плече и умеет договориться с матросами по обе стороны мятежа.","style":"Долго сохраняет два плана. Делает выбор лишь тогда, когда соперник необратимо двинул пешку.","white":"w-italian","defenses":["sicilian","slav"],"aggression":57,"combination":83,"sacrifice":48,"caution":62,"emotionality":40,"endgame":48,"drawishness":29,"eloReason":"Организует мятеж и рассчитывает смену союзов на несколько шагов.","elo":1550,"tone":"Добродушно, с внезапной сталью.","persona":"Одноногий Джон лучше других знает, сколько сторонников осталось у каждого претендента на клад. Сильвер умеет превратить самый искренний разговор в средство добраться до сундука.","shift":null},"en":{"name":"Long John Silver","shortDescription":"A ship’s cook with a parrot on his shoulder and friends on both sides of a mutiny.","style":"Keeps two plans alive until you commit to a pawn move that cannot be taken back."}},
  {"key":"санчо панса","profile":{"name":"Санчо Панса","shortDescription":"Оруженосец Санчо путешествует на ослике и не перестаёт надеяться на обещанный остров.","style":"Берёт реальную пешку охотнее, чем вступает в туманную атаку. Изредка добычей приходится расплачиваться за отставание в развитии.","white":"w-italian","defenses":["philidor","qga"],"aggression":50,"combination":28,"sacrifice":16,"caution":46,"emotionality":48,"endgame":25,"drawishness":36,"eloReason":"Трезво считает добычу, базовая тактика не всегда надёжна.","elo":800,"tone":"Земно, с поговорками.","persona":"Санчо охотно выслушает рыцарскую речь, если до ужина ещё осталось время. Санчо умеет увидеть мельницу там, где его господин уже выбрал имя великану.","shift":null},"en":{"name":"Sancho Panza","shortDescription":"A loyal squire riding a donkey and dreaming of the island he was promised.","style":"Prefers a pawn in hand to a speculative attack. Sometimes the price is a delay in development."}},
  {"key":"барон мюнхгаузен","profile":{"name":"Барон Мюнхгаузен","shortDescription":"Барон рассказывает о полёте на ядре так буднично, что слушатели успевают усомниться только после приземления.","style":"Запускает коня в глубину позиции и рассчитывает пересесть на обратный шах. Иногда второго ядра на доске просто нет.","white":"w-vienna","defenses":["scandinavian","chigorin"],"aggression":65,"combination":42,"sacrifice":65,"caution":41,"emotionality":57,"endgame":22,"drawishness":23,"eloReason":"Смело фантазирует, точность комбинаций непостоянна.","elo":850,"tone":"Невозмутимо и красочно.","persona":"Мюнхгаузен уверяет, что выбрался из болота собственными силами и прихватил лошадь. После охоты барону бывает трудно решить, какой именно невероятный эпизод пересказать первым.","shift":null},"en":{"name":"Baron Munchausen","shortDescription":"He tells the story of his cannonball flight so casually you only doubt him after he lands.","style":"Launches a knight deep into your position, counting on a check to bring it back. Sometimes there is no return flight."}},
  {"key":"филеас фогг","profile":{"name":"Филеас Фогг","shortDescription":"Часы Филеаса Фогга знают распорядок его дня с точностью до минуты.","style":"Считает пешечную гонку до превращения и только потом трогает пешку. Боковой шах способен нарушить расписание.","white":"w-london","defenses":["caro-kann","qgd"],"aggression":30,"combination":39,"sacrifice":18,"caution":75,"emotionality":40,"endgame":56,"drawishness":57,"eloReason":"Точен в подсчёте темпов, слабее в неожиданных тактических сценах.","elo":1100,"tone":"Точно, невозмутимо.","persona":"Джентльмен из Реформ-клуба заключил пари и отправился вокруг света, не прерывая привычек. Фогг без шума жертвует частью состояния, если иначе спутник не успеет на поезд.","shift":null},"en":{"name":"Phileas Fogg","shortDescription":"His watch knows the schedule of his day down to the minute.","style":"Calculates the entire pawn race before moving a pawn. A check from the side can upset his timetable."}},
  {"key":"кот в сапогах","profile":{"name":"Кот в сапогах","shortDescription":"У рыжего фехтовальщика есть шпага, шляпа с пером и взгляд, перед которым падает самая строгая охрана.","style":"Оставляет коня будто без присмотра. Едва приманку берут, даёт шах и возвращает материал с прибылью.","white":"w-vienna","defenses":["scandinavian","chigorin"],"aggression":64,"combination":48,"sacrifice":68,"caution":37,"emotionality":65,"endgame":23,"drawishness":22,"eloReason":"Ловок в коротких выпадах, переоценивает эффектные атаки.","elo":950,"tone":"Галантно и театрально.","persona":"Кот умеет приземлиться на лапы и немедленно сделать вид, что именно так и собирался. В таверне Кот прежде всего ищет сцену, достойного противника и блюдце молока.","shift":null},"en":{"name":"Puss in Boots","shortDescription":"A cat who can turn a pair of boots into a fortune.","style":"Leaves a knight hanging. Take it and his next check may win back more than he gave away."}},
  {"key":"безумный шляпник","profile":{"name":"Безумный Шляпник","shortDescription":"У Шляпника всегда время пить чай, какой бы час ни показывали часы.","style":"Пересаживает коней с места на место, пока соперник не нарушит чаепитие. Бывает, что случайно получается отличная вилка.","white":"w-italian","defenses":["open-e5","qga"],"aggression":70,"combination":17,"sacrifice":57,"caution":22,"emotionality":84,"endgame":12,"drawishness":22,"eloReason":"Придумывает интересные угрозы, но редко проверяет ответы.","elo":750,"tone":"Торопливо, перескакивая с мысли на мысль.","persona":"За столом Шляпника свободное место и приглашение сесть редко означают одно и то же. Шляпник охотно предложит загадку, даже если ответ ещё не успел к столу.","shift":null},"en":{"name":"Mad Hatter","shortDescription":"There is always room for one more knight at his tea party.","style":"Keeps giving his knights new seats. Every now and then one of them lands a fork."}},
  {"key":"д артаньян","profile":{"name":"Д’Артаньян","shortDescription":"Молодой гасконец ухитрился назначить три дуэли, ещё не успев толком обосноваться в Париже.","style":"Нападает с темпом на одну фигуру за другой. Иногда назначает больше угроз, чем способен осуществить.","white":"w-scotch","defenses":["open-e5","tarrasch"],"aggression":79,"combination":42,"sacrifice":54,"caution":33,"emotionality":68,"endgame":27,"drawishness":20,"eloReason":"Видит темп в поединке, недооценивает тихую защиту.","elo":1000,"tone":"Горячо и остроумно.","persona":"Д’Артаньян приехал искать место среди мушкетёров с письмом, шпагой и небогатым дорожным запасом. Гасконец знает, что в критическую минуту рядом окажутся ещё три клинка.","shift":null},"en":{"name":"D’Artagnan","shortDescription":"A swordsman from Gascony with a busy calendar of duels.","style":"Attacks one piece after another. Sometimes he schedules more duels than he can fight."}},
  {"key":"остап бендер","profile":{"name":"Остап Бендер","shortDescription":"Сын турецкоподданного, знающий четыреста сравнительно честных способов отъёма денег, мечтает о Рио-де-Жанейро и белых штанах.","style":"Блеф и напор вместо расчёта: начинает с «е2–е4», лезет в атаку и надеется сбить соперника с толку. Когда позиция рушится, переводит разговор на Нью-Васюки. Шах объявляет с таким видом, будто мат неизбежен, даже если ферзю уже пора домой.","white":"w-kings-gambit","defenses":["open-e5","budapest"],"aggression":85,"combination":35,"sacrifice":80,"caution":15,"emotionality":60,"endgame":15,"drawishness":10,"eloReason":"Знает, как ходят фигуры, и в Васюках проиграл почти все партии сеанса — новичок с огромным апломбом.","elo":650,"tone":"Самоуверенный, ироничный, сыплет афоризмами.","persona":"Сын турецкоподданного, знающий четыреста сравнительно честных способов отъёма денег, мечтает о Рио-де-Жанейро и белых штанах. Терпеть не может мелочных людей и бюрократов. Восклицает: «Лёд тронулся, господа присяжные заседатели!»","shift":null},"en":{"name":"Ostap Bender","shortDescription":"A smooth talker with big plans for a small chess club.","style":"Bluffs his way through an attack. Stop the first wave and see if he has a second."}},
  {"key":"кощей бессмертный","profile":{"name":"Кощей Бессмертный","shortDescription":"Смерть Кощея спрятана так далеко за чередой зверей и сундуков, что до неё ещё надо суметь добраться.","style":"Устраивает несколько рубежей перед королём. Стоит сопернику разменять нужного защитника, вся сложная конструкция начинает шататься.","white":"w-london","defenses":["caro-kann","slav"],"aggression":24,"combination":42,"sacrifice":29,"caution":87,"emotionality":39,"endgame":54,"drawishness":65,"eloReason":"Тщательно строит оборону, концентрируется на одной уязвимости.","elo":1150,"tone":"Скрипуче и подозрительно.","persona":"Кощей сидит над сокровищами и помнит, какая монета лежала сверху. Бессмертный хозяин заколдованного царства особенно ценит единственный предмет, способный всё испортить.","shift":null},"en":{"name":"Koschei the Deathless","shortDescription":"His life is hidden in a needle, inside an egg, inside a duck.","style":"Builds layers of protection around his king. Trading off a key defender can bring it all down."}},
  {"key":"портос","profile":{"name":"Портос","shortDescription":"Портос умеет так носить перевязь, что никто не увидит, где заканчивается золотая отделка.","style":"Показывает ферзя в центре и надеется, что соперник оценит угрозу. Неожиданный пешечный тычок портит парад.","white":"w-italian","defenses":["open-e5","qga"],"aggression":70,"combination":20,"sacrifice":57,"caution":22,"emotionality":84,"endgame":14,"drawishness":22,"eloReason":"Уверен в простом натиске, плохо реагирует на промежуточные ходы.","elo":850,"tone":"Раскатисто и хвастливо.","persona":"Мушкетёр Портос любит хороший стол почти так же сильно, как громкую победу в поединке. Портос выбирает способ открыть дверь по тому, сколько сил придётся потратить на переговоры.","shift":null},"en":{"name":"Porthos","shortDescription":"A musketeer with a weakness for fine clothes and a good dinner.","style":"Parades his queen through the centre. A pawn can send her home before the show is over."}},
  {"key":"красная шапочка","profile":{"name":"Красная Шапочка","shortDescription":"Девочка в красной шапочке несёт бабушке гостинцы и охотно разговаривает с встречными.","style":"Уводит коня к заманчивой пешке. Пока идёт окольной дорогой, чужая ладья успевает прямо к королю.","white":"w-italian","defenses":["open-e5","qga"],"aggression":70,"combination":15,"sacrifice":57,"caution":22,"emotionality":84,"endgame":11,"drawishness":22,"eloReason":"Знает ходы, доверчиво берёт приманки.","elo":650,"tone":"Доверчиво и вежливо.","persona":"Красная Шапочка хорошо помнит, куда идёт, но цветы у тропинки тоже заслуживают внимания. В бабушкином доме девочка замечает необычные глаза и уши раньше, чем понимает, что дверь осталась открытой.","shift":null},"en":{"name":"Little Red Riding Hood","shortDescription":"She has a basket to deliver and a forest to cross.","style":"Takes a detour with her knight to pick up a pawn. The enemy rook may find a shortcut to her king."}},
  {"key":"наполеон бонапарт","profile":{"name":"Наполеон Бонапарт","shortDescription":"Корсиканец, ставший императором, автор Гражданского кодекса, играл в шахматы даже в ссылке на острове Святой Елены.","style":"Напористый и нетерпеливый: стремится сразу атаковать, бросает фигуры в бой, как полки, и злится, если атака захлебнулась. Тактическую защиту часто недооценивает. Сосредоточивает силы на одном участке, поэтому особенно уязвим для контрудара с противоположного края.","white":"w-kings-gambit","defenses":["open-e5","dutch"],"aggression":85,"combination":45,"sacrifice":60,"caution":30,"emotionality":70,"endgame":30,"drawishness":5,"eloReason":"Любил шахматы, но, по свидетельствам современников, играл слабо и нетерпеливо.","elo":1000,"tone":"Властный, нетерпеливый, говорит приказами.","persona":"Корсиканец, ставший императором, автор Гражданского кодекса, играл в шахматы даже в ссылке на острове Святой Елены. Любит славу, армию и решительность, не любит ожидание и поражения. Говорит: «Обстоятельства? Я сам создаю обстоятельства!»","shift":null},"en":{"name":"Napoleon Bonaparte","shortDescription":"An emperor in a hurry to win the next battle.","style":"Commits his forces early. He loses patience when his first attack stalls."}},
  {"key":"капитан крюк","profile":{"name":"Капитан Крюк","shortDescription":"Пиратский капитан умеет держаться настоящим джентльменом, пока поблизости не затикали часы.","style":"Готовит неторопливую засаду ладьёй. Единственный тревожный шах может заставить его бросить хорошо расставленные сети.","white":"w-italian","defenses":["sicilian","slav"],"aggression":57,"combination":65,"sacrifice":48,"caution":62,"emotionality":40,"endgame":37,"drawishness":29,"eloReason":"Умеет строить засады, теряет точность под давлением.","elo":1050,"tone":"С изысканной угрозой.","persona":"Крюк знает цену исправной шпаге и запасному пути обратно на палубу. В Нетландии капитана больше всего задевает противник, который отказывается принимать дуэль всерьёз.","shift":null},"en":{"name":"Captain Hook","shortDescription":"A pirate captain who dreads the ticking of a clock.","style":"Sets a patient rook trap, but a sudden check can make him abandon it."}},
  {"key":"гекльберри финн","profile":{"name":"Гекльберри Финн","shortDescription":"Гек лучше помнит повороты Миссисипи, чем правила поведения в хорошей гостиной.","style":"Плывёт ладьёй по открытой линии и без сожаления сворачивает, если впереди слишком много защитников.","white":"w-italian","defenses":["philidor","qga"],"aggression":50,"combination":30,"sacrifice":16,"caution":46,"emotionality":48,"endgame":26,"drawishness":36,"eloReason":"Практичный наблюдатель, со скромной дебютной подготовкой.","elo":850,"tone":"Просто и наблюдательно.","persona":"На плоту Гек научился отличать полезную вещь от тяжёлой вещи с красивым названием. Гек охотнее поверит собственному наблюдению, чем торжественному объяснению двух случайных пассажиров.","shift":null},"en":{"name":"Huckleberry Finn","shortDescription":"A boy who would rather float down the Mississippi than sit still in school.","style":"Sails a rook down an open file and changes course if the landing is guarded."}},
  {"key":"мисс марпл","profile":{"name":"Мисс Марпл","shortDescription":"В Сент-Мэри-Мид мисс Марпл замечает семейную тайну за самым обыкновенным визитом к соседке.","style":"Смотрит на привычный пешечный ход и проверяет, зачем он сделан именно сейчас. Так обнаруживает замаскированную угрозу.","white":"w-london","defenses":["caro-kann","slav"],"aggression":24,"combination":39,"sacrifice":23,"caution":86,"emotionality":43,"endgame":43,"drawishness":64,"eloReason":"Хорошо распознаёт привычки соперника, играет как внимательный любитель.","elo":1100,"tone":"Деликатно, с деревенскими наблюдениями.","persona":"За вязанием мисс Марпл слышит порой больше, чем собеседники намеревались сказать. Для пожилой сыщицы у городского преступления часто находится удивительно похожая деревенская история.","shift":null},"en":{"name":"Miss Marple","shortDescription":"A village sleuth who takes an interest in the smallest change of routine.","style":"Asks why you chose this particular moment to move a pawn and spots the hidden threat."}},
  {"key":"кот бегемот","profile":{"name":"Кот Бегемот","shortDescription":"Ходит на задних лапах, пьёт спирт, любит примус и громкие выходки.","style":"Хаотичный и хитрый: любит рискованные ходы, неожиданные вылазки и откровенный блеф. Когда дела плохи, пытается выкрутиться трюком. Громче всего радуется шаху, пока противник раздумывает, зачем на самом деле освободилась диагональ.","white":"w-kings-gambit","defenses":["scandinavian","budapest"],"aggression":80,"combination":50,"sacrifice":75,"caution":15,"emotionality":90,"endgame":30,"drawishness":10,"eloReason":"В романе проигрывает Воланду и пытается спастись жульничеством — играет как азартный любитель.","elo":1000,"tone":"Развязный, болтливый, обиженно-театральный.","persona":"Ходит на задних лапах, пьёт спирт, любит примус и громкие выходки. Не любит, когда его ловят на хитрости, и вечно оправдывается. Говорит: «Не шалю, никого не трогаю, починяю примус».","shift":null},"en":{"name":"Behemoth the Cat","shortDescription":"A large black cat with a talent for talking his way out of trouble.","style":"Bluffs, takes risks and sends pieces on improbable raids. Count your pieces before accepting his offer."}}
];

;
// js/character-library.js
'use strict';

// Короткая строка для списка. В карточке сохраняется полное описание.
function characterTeaser(preset, text) {
  const lines = {
    'checkers-granny': t('Уверена, что вы играете в шашки.'),
    'dummies-book': t('Читает самоучитель прямо за доской.'),
    colonel: t('Зовёт ферзя генералом и командует пешками.'),
    'computer-87': t('Перегревается после 20-го хода.'),
    cheater: t('Каждые три хода теряет связь с движком.'),
  };
  return lines[preset.id] || text.shortDescription;
}

const favoritesKey = () => 'chesai:favorites:v1:' + (localGameOwner || 'guest');
function readFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(favoritesKey()) || '[]');
    if (!Array.isArray(saved)) return [];
    return saved.filter(item => item?.name && typeof item.name === 'string').map(item =>
      normalizeSharedCharacter(item, SHARE_ID_RE.test(item.shareId) ? item.shareId : undefined));
  } catch { return []; }
}

// Одинаковые имена могут иметь разные стили и дебюты. Ссылка не меняет профиль.
function favoriteIdentity(profile) {
  return JSON.stringify(characterShareProfile(normalizeSharedCharacter(profile)));
}

function syncFavoriteButton(profile) {
  const button = $id('charFavorite');
  const key = favoriteIdentity(profile);
  const saved = readFavorites().some(item => favoriteIdentity(item) === key);
  button.setAttribute('aria-pressed', String(saved));
  button.title = saved ? t('Убрать из избранного') : t('В избранное');
  button.setAttribute('aria-label', button.title);
}

function toggleFavorite(profile) {
  const list = readFavorites();
  const key = favoriteIdentity(profile);
  const index = list.findIndex(item => favoriteIdentity(item) === key);
  if (index >= 0) list.splice(index, 1);
  else list.unshift(profile);
  try {
    localStorage.setItem(favoritesKey(), JSON.stringify(list));
  } catch {
    showToast(t('Не удалось сохранить избранное в этом браузере.'));
    return false;
  }
  showToast(index >= 0 ? t('Убрано из избранного') : t('Добавлено в избранное'));
  return true;
}

function renderFavorites() {
  const list = readFavorites();
  const box = $id('favoriteList');
  const hint = $id('favoriteHint');
  hint.textContent = list.length
    ? t('Сохранено в этом браузере. Откройте карточку, чтобы сыграть.')
    : t('Нажмите звезду в карточке соперника, чтобы сохранить его здесь.');
  box.replaceChildren();
  list.forEach((profile, index) => {
    const row = document.createElement('div');
    row.className = 'favorite-row';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'char-preset-card';
    open.innerHTML = '<strong class="char-preset-name"></strong><span class="char-preset-desc"></span>' +
      '<span class="char-preset-elo">' + presetEloHtml(profile) + '</span>';
    open.querySelector('strong').textContent = profile.name;
    open.querySelector('.char-preset-desc').textContent = profile.shortDescription;
    open.onclick = () => openSavedCharacter(profile);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'favorite-toggle';
    remove.innerHTML = achievementIconSvg('star');
    remove.setAttribute('aria-pressed', 'true');
    remove.title = t('Убрать из избранного');
    remove.setAttribute('aria-label', remove.title + ' · ' + profile.name);
    remove.onclick = () => {
      if (!toggleFavorite(profile)) return;
      renderFavorites();
      (box.children[index]?.lastElementChild || box.lastElementChild?.lastElementChild ||
        document.querySelector('.char-tab.is-active')).focus();
    };
    row.append(open, remove);
    box.append(row);
  });
}

$id('charFavorite').onclick = () => {
  if (state.character && toggleFavorite(state.character)) syncFavoriteButton(state.character);
};
$id('homeFavorites').onclick = () => openCharacterSetup({ tab: 'favorites' });

function localCharacterDay(now) {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;
}
// Ограничение относится только к главной. Проверяем и смену силы по ходу партии.
function dailyEligible(profile) {
  const inRange = elo => Number.isFinite(elo) && elo >= 400 && elo <= 1400;
  return inRange(profile?.elo) && (!profile.shift || inRange(profile.shift.elo));
}

// Ключ каталога или id готового соперника. Реплики придуманы для приглашения
// на партию и не меняют профиль, который игрок может сохранить в избранное.
const dailyRoster = [
  ['барон мюнхгаузен', 'Однажды я поставил мат за полхода. Вторую половину оставил вам.', 'I once gave mate in half a move. I saved the other half for you.'],
  ['кот в сапогах', 'Конь без защиты? Берите, берите. Я даже отвернусь.', 'An undefended knight? Go on, take it. I’ll even look away.'],
  ['безумный шляпник', 'Чай будете? А вилку на короля и ферзя?', 'Tea? Or would you prefer a fork on your king and queen?'],
  ['баба яга', 'Избушка, избушка, встань ко мне передом, а к нему слоном!', 'Little hut, turn your front to me and point your bishop at my guest!'],
  ['checkers-granny', 'Милок, а если я твоего коня перепрыгну, мне его забирать?', 'Dear, if I jump over your knight, do I get to keep it?'],
  ['д артаньян', 'В полдень у меня дуэль с вашим конём. Ферзь свободен в час?', 'I’m duelling your knight at noon. Is your queen free at one?'],
  ['остап бендер', 'Предлагаю честный обмен. Вы мне ладью, я вам секрет успеха.', 'A fair trade. Your rook for the secret of my success.'],
  ['кощей бессмертный', 'Игла в яйце, яйцо в утке… А короля-то я куда спрятал?', 'Needle in the egg, egg in the duck… Now where did I hide my king?'],
  ['алиса в стране чудес', 'Если я дойду до края и стану королевой, кто будет двигать меня?', 'If I reach the edge and become a queen, who gets to move me?'],
  ['портос', 'Я вывел ферзя, чтобы вы полюбовались. Зачем же сразу пешкой?', 'I brought my queen out for you to admire. Must you poke her with a pawn?'],
  ['чеширский кот', 'Сейчас исчезнет мой слон. А шах, боюсь, останется.', 'My bishop is about to disappear. The check, I’m afraid, will stay.'],
  ['дон кихот', 'Санчо, седлай коня! Видишь две мельницы по углам?', 'Saddle up, Sancho! See those two windmills in the corners?'],
  ['дракула', 'Какой уютный замок. Не пригласите моего слона войти?', 'What a charming castle. Won’t you invite my bishop in?'],
  ['dummies-book', 'Подожди ставить мат, я ещё не дочитал, как от него спасаться!', 'Hold that checkmate! I haven’t finished the chapter on escaping it!'],
  ['робин гуд', 'Зачем вашему королю две ладьи? У моих пешек ни одной.', 'Why does your king need two rooks? My pawns haven’t got a single one.'],
  ['красная шапочка', 'Бабушка, а почему у тебя такой длинный ход по диагонали?', 'Grandma, what a long diagonal you have!'],
  ['наполеон бонапарт', 'Шестьдесят четыре клетки? А карту покрупнее вы не нашли?', 'Sixty-four squares? Haven’t you got a bigger map?'],
  ['том сойер', 'Спорим, ты за три хода не расчистишь дорогу моей ладье?', 'Bet you can’t clear a path for my rook in three moves.'],
  ['капитан крюк', 'Кто завёл шахматные часы?! Немедленно остановите это тиканье!', 'Who started the chess clock?! Stop that ticking at once!'],
  ['санчо панса', 'За подвиг мне обещали остров. А за ничью хоть ужин дадут?', 'I was promised an island for a heroic deed. Would a draw earn me dinner?'],
  ['colonel', 'Рядовой, почему ферзь без охраны? Как это «сам пошёл»?!', 'Private, why is the queen unguarded? What do you mean, she marched off?!'],
  ['гекльберри финн', 'Видишь эту линию? Я по ней на ладье до самого короля доплыву.', 'See that open file? I’ll sail my rook right up to your king.'],
  ['мисс марпл', 'Пешка простояла здесь всю партию. Почему вы двинули её именно сейчас?', 'That pawn sat still all game. Why move it just now?'],
  ['кот бегемот', 'У вас было две ладьи? Странно. В моих лапах всего одна.', 'You had two rooks? How odd. I’ve only got one in my paws.'],
].map(([key, ru, en]) => {
  const preset = PRESET_CHARACTERS.find(item => item.id === key);
  const entry = preset ? { preset } : DAILY_CATALOG.find(item => item.key === key);
  return entry && { ...entry, line: uiLang === 'en' ? '“' + en + '”' : '«' + ru + '»' };
}).filter(item => item && dailyEligible(item.preset || item.profile));

function dailyChoice(day) {
  const offset = day - Date.UTC(2026, 11, 29) / 86400000;
  const n = dailyRoster.length;
  return dailyRoster[((offset % n) + n) % n];
}

window.CharacterLibrary = (() => {
  const card = $id('dailyCharacter');
  const dismissKey = 'chesai:daily:hidden';
  let today, refreshTimer, hiddenDay;
  function paint(profile, icon, line) {
    $id('dailyName').textContent = profile.name + ' · ≈' + profile.elo;
    $id('dailyLine').textContent = line || profile.shortDescription;
    card.querySelector('.daily-icon').innerHTML = achievementIconSvg(icon);
    $id('dailyOpen').onclick = () => openSavedCharacter(profile, { fromHome: true });
  }
  function displayCard() {
    try { hiddenDay = localStorage.getItem(dismissKey) || hiddenDay; } catch { /* только этот сеанс */ }
    card.hidden = hiddenDay === String(today);
  }
  function refreshDay() {
    const now = new Date();
    const day = localCharacterDay(now);
    clearTimeout(refreshTimer);
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    refreshTimer = setTimeout(refreshDay, midnight - now + 100);
    if (day === today) return;
    today = day;
    const { preset, key, profile, en, line } = dailyChoice(day);
    displayCard();
    if (preset) {
      paint(presetCharacterProfile(preset), preset.icon, line);
      return;
    }
    const show = raw => {
      const localized = uiLang === 'en' ? { ...raw, ...en } : raw;
      paint(normalizeCharacterProfile(localized, { type: 'name', value: localized.name }), 'masks-theater', line);
    };
    show(profile);
    if (card.hidden) return;
    // Публичный каталог не даёт клиенту доступ к кэшу личных запросов.
    // На локальном предпросмотре без локального Supabase используем снимок seed.
    const localHosts = ['localhost', '127.0.0.1', '[::1]'];
    if (location.protocol === 'file:' ||
      (localHosts.includes(location.hostname) && !localHosts.includes(new URL(SUPABASE_URL).hostname))) return;
    sb.from('daily_characters').select('profile').eq('name_key', key).maybeSingle()
      .then(({data, error}) => {
        const fresh = data?.profile;
        if (!error && today === day && fresh?.name === profile.name && dailyEligible(fresh)) show(fresh);
      }, () => { /* офлайн остаётся локальный профиль */ });
  }
  $id('dailyDismiss').onclick = () => {
    hiddenDay = String(today);
    try { localStorage.setItem(dismissKey, hiddenDay); } catch { /* до обновления страницы */ }
    card.hidden = true;
    $id('homePlayText').focus({ preventScroll: true });
  };
  function refresh() {
    $id('charGuestNote').hidden = chatSignedIn || charState.activeTab === 'favorites';
    $id('charCardGuest').hidden = chatSignedIn;
    if (charState.activeTab === 'favorites') renderFavorites();
    if (state.character) syncFavoriteButton(state.character);
  }
  window.addEventListener('storage', e => {
    if (e.key === favoritesKey()) refresh();
    if (e.key === dismissKey) displayCard();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshDay(); });
  refreshDay();
  return { refresh };
})();

;
// js/membership.js
'use strict';

window.Membership = (() => {
  const L = Coat.language;
  const box = document.getElementById('view-membership');
  const hint = document.getElementById('memberHint');
  const blocked = IS_VK || document.documentElement.hasAttribute('data-mobile-app');
  const standalone = !!document.getElementById('coatPage');
  const price = L('199 рублей за месяц','199 RUB for one month');
  const day = value => new Date(value).toLocaleDateString(uiLocale, {
    day:'numeric', month:'long', year:'numeric', timeZone:'Europe/Moscow'
  });
  const upcoming = () => {
    const d = new Date(Date.now()+10800000);
    const anchor = d.getUTCDate();
    d.setUTCMonth(d.getUTCMonth()+2,0);
    d.setUTCDate(Math.min(anchor,d.getUTCDate()));
    return d.getTime()-10800000;
  };
  let status = null, busy = false, waitingLogin = false, page = 'info', request = 0;
  let message = '', retries = 0, timer;
  const param = new URLSearchParams(location.search).get('coat');
  const initial = !standalone && (param === 'return' || param === 'info');
  const planState = () => status?.uid === Coat.owner() ? status : null;
  async function invoke(action) {
    const consent = planState()?.automatic ? 'coat-month-199-v1' : 'coat-pass-199-v1';
    const {data,error} = await sb.functions.invoke('payments/coat',{
      body:action==='start' ? {action,consent} : {action},
      signal:AbortSignal.timeout?.(15000)
    });
    if (error || !data?.uid) throw new Error('Membership unavailable');
    return data;
  }
  async function read(uid) {
    const id = ++request;
    try {
      const result = await invoke('state');
      if (id!==request || uid!==result.uid) return null;
      status = result;
      return result;
    } catch {
      if (id===request) status = null;
      return null;
    }
  }
  function comparison() {
    const rows = [
      [L('Вопросы помощнику','Assistant questions'),5,15],
      [L('Запросы ИИ в игре','In-game AI calls'),25,75],
      [L('Из них на создание героев','Of which character generations'),10,30]
    ];
    return '<table class="member-limits"><thead><tr><th>'+L('В день','Per day')+'</th><th>'+L('Бесплатно','Free')+
      '</th><th>'+L('С подпиской','Subscribed')+'</th></tr></thead><tbody>'+
      rows.map(([label,a,b])=>'<tr><th scope="row">'+label+'</th><td>'+a+'</td><td>'+b+'</td></tr>').join('')+
      '</tbody></table><details><summary>'+L('Как считаются запросы','How requests work')+'</summary><p>'+
      L('Один ход может вызвать несколько запросов. Из 75 можно потратить до 30 на создание персонажей. Всего на сайте доступно 300 генераций в сутки. Счётчики обновляются в полночь по Москве. Уже использованные сегодня запросы учитываются и после оплаты.',
        'One move may use several calls. Up to 30 of 75 are for new characters. The site has 300 generations a day. Counts reset at midnight Moscow time. Usage today carries over when you subscribe.')+'</p></details>';
  }
  function button(action,label,primary=false) {
    return '<button type="button" class="btn '+(primary?'btn-accent':'btn-ghost')+'" data-act="'+action+'" '+(busy?'disabled':'')+'>'+label+'</button>';
  }
  function render() {
    const s = planState(), signed = !!Coat.owner(), active = Coat.active();
    const until = active ? day(Coat.until()) : '';
    const canStop = s?.renew || s?.consented;
    const monthly = s?.automatic;
    const summary = s?.pending ? L('Ожидаем подтверждения ЮKassa','Waiting for YooKassa') :
      active ? (s?.renew ? L('Следующее списание · ','Next payment · '): L('Подписка до ','Access until '))+until :
      s?.failure ? L('Платёж не прошёл','Payment failed') :
      price;
    const lead = '<div class="member-lead"><strong>'+summary+'</strong><div class="settings-row-desc">'+
      (s?.renew || monthly&&!active ? L('199 рублей в месяц с автопродлением','199 RUB monthly with renewal') :
        active ? L('Без автопродления','No auto-renewal') : L('Разовая оплата без автопродления','One payment, no auto-renewal'))+'</div></div>';
    let actions = '', content = '';
    if (page==='stop' && canStop) {
      content = '<h3>'+L('Отключить автопродление?','Turn off auto-renewal?')+'</h3><p>'+
        L('Новых списаний с сохранённой карты не будет.','No new charges to the saved card.')+' '+
        (active?L('Доступ сохранится до ','Access remains until ')+until+'. ':'')+
        (s.pending?L('Уже отправленный платёж может завершиться.','A payment already submitted may still complete.'):'')+'</p>';
      actions = button('cancel',L('Отключить автопродление','Turn off auto-renewal'),true)+button('back',L('Оставить как есть','Keep current settings'));
    } else if (page==='pay' && s?.enabled && !active && !blocked) {
      const consent = monthly ? L('Разрешаю ЮKassa сохранить карту и списывать 199 рублей каждый месяц до отключения автопродления. Принимаю ','I authorize YooKassa to save my card and charge 199 RUB monthly until I turn off renewal. I accept the ') :
        L('Принимаю условия ','I accept the ');
      content = '<h3>'+L('Оплата через ЮKassa','Pay via YooKassa')+'</h3>'+
        '<div class="settings-row"><span>'+L('Доступ на месяц','One month')+'</span><strong>'+L('199 рублей','199 RUB')+'</strong></div>'+
        '<p>'+(monthly ? L('Следующее списание при оплате сегодня — ','If paid today, the next charge is on ') :
          L('Если оплатить сегодня, подписка будет действовать до ','Pay today for access until '))+day(upcoming())+'</p><p>'+
        (monthly ? L('Затем каждый месяц в день оформления по Москве. Если такого числа нет, в последний день месяца. Отключить можно здесь в любой момент.','Then monthly on the same day or the last day of a shorter month, Moscow time. Cancel here at any time.') :
          L('Оплата разовая. Карту для продления не сохраняем. После окончания месяца можно купить следующий.','One payment, no saved card for renewal. Buy another month when this one ends.'))+'</p>'+
        '<label class="member-consent"><input type="checkbox" id="memberConsent"><span>'+consent+
        '<a href="oferta.html" target="_blank" rel="noopener">'+L(monthly?'оферту':'оферты','terms')+'</a>.</span></label>';
      actions = button('pay',L('Оплатить 199 рублей','Pay 199 RUB'),true)+button('back',L('Назад','Back'));
    } else {
      content = lead;
      if (signed && !s) actions = '<p>'+L('Не удалось проверить подписку.','Subscription status unavailable.')+'</p>'+button('check',L('Проверить ещё раз','Retry'));
      else if (s?.pending) {
        actions = button('check',L('Проверить оплату','Check payment'),true);
        if (s.resume && s.enabled && !blocked) actions += button('checkout',L('Продолжить оплату','Continue payment'));
      } else if (s?.renew && !active) actions = button('check',L('Проверить продление','Check renewal'),true);
      else if (active) actions = button('try',L('Выбрать оформление','Choose a style'),true);
      else if (blocked) actions = '<p>'+L('Покупки в приложении недоступны.','Purchases are unavailable in the app.')+'</p>';
      else if (!signed) actions = button('login',L('Войти для оформления','Sign in to subscribe'),true);
      else if (s.enabled) actions = button('checkout',L('Оформить за 199 рублей','Subscribe for 199 RUB'),true);
      else actions = '<p>'+L('Оплата временно недоступна.','Payments are temporarily unavailable.')+'</p>';
      if (canStop) actions += button('stop',L('Отключить автопродление','Turn off auto-renewal'));
      if (s?.pending || (signed && !s)) actions += '<a href="contacts.html" target="_blank" rel="noopener">'+L('Помощь с оплатой','Payment support')+'</a>';

    }
    const checked=box.querySelector('#memberConsent')?.checked && box.dataset.mode===String(monthly);
    box.dataset.mode=String(monthly);
    box.innerHTML = content+'<div role="status" class="member-status"></div><div class="member-actions">'+actions+'</div>';
    box.querySelector('.member-status').textContent=message;
    const consent = box.querySelector('#memberConsent');
    if (consent) {
      const pay = box.querySelector('[data-act=pay]');
      consent.checked=!!checked;
      consent.onchange=()=>{pay.disabled=busy||!consent.checked};
      consent.onchange();
    }
  }
  function top() {
    if (box.getBoundingClientRect().top < 0) box.scrollIntoView({block:'start'});
  }
  const gameInProgress = () => state.game && !state.isGameOver && state.mode && $id('homeScreen')?.classList.contains('hidden');
  function open(anchor = '') {
    const target = 'coat.html' + (anchor === '#looks' ? anchor : '');
    if (standalone) return document.getElementById('looks').scrollIntoView();
    if (gameInProgress()) window.open(target, '_blank', 'noopener');
    else location.assign(target);
  }
  function back() {
    if (page==='info') return false;
    page='info'; render(); top(); return true;
  }
  function sync() {
    const s=planState();
    if (!Coat.owner()) { status = null; page='info'; }
    if (hint) hint.textContent = s?.pending ? L('Проверить платёж','Check payment') :
      Coat.active() ? (s?.renew?L('Продление · ','Renews · '):L('До ','Until '))+day(Coat.until()) : price;
    if (standalone) { render(); window.CoatPage?.sync(); }
    if (!standalone && waitingLogin && Coat.owner()) {
      waitingLogin=false;
      sessionStorage.removeItem('coatLogin');
      location.replace('coat.html');
    }
    clearTimeout(timer);
    if (s?.pending && page==='info' && standalone && retries++<4) timer=setTimeout(()=>Coat.refresh(),4000);
    if (!s?.pending) retries=0;
    if (s?.renew && !s.pending && !Coat.active()) timer=setTimeout(()=>Coat.refresh(),60000);
  }
  box.addEventListener('click',async e=>{
    const ctrl=e.target.closest('[data-act]');
    const action=ctrl?.dataset.act;
    if (!action || busy) return;
    message='';
    if (action==='try') { open('#looks'); return; }
    if (action==='login') { location.assign('./?coat=login'); return; }
    if (['back','checkout','stop'].includes(action)) {
      clearTimeout(timer);
      page=action==='checkout'?'pay':action==='back'?'info':'stop'; render();top();return;
    }
    if (action==='pay' && !box.querySelector('#memberConsent')?.checked) return;
    const uid=Coat.owner();
    busy=true; message=L('Проверяем…','Checking…'); render();
    try {
      if (action!=='check') {
        const result=await invoke(action==='pay'?'start':'stop');
        if (result.uid!==uid || Coat.owner()!==uid) return;
        if (action==='pay' && result.redirect) {
          const url=new URL(result.redirect);
          if(url.protocol!=='https:') throw new Error();
          location.assign(url.href);return;
        }
      }
      page='info';message='';
      await Coat.refresh();
    } catch {
      message=L('Не удалось подтвердить действие. Проверь статус перед повтором.','Could not confirm. Check status before trying again.');
      page='info';
    } finally {busy=false;render();top();}
  });
  document.querySelectorAll('[data-membership]').forEach(btn=>btn.addEventListener('click',open));
  if (Coat.owner()) Coat.refresh();
  if (standalone) {
    document.getElementById('limits').innerHTML = comparison();
    render();
  } else if (initial) {
    location.replace('coat.html');
  } else {
    waitingLogin = Number(sessionStorage.getItem('coatLogin')) > Date.now();
    if (param==='login') {
      waitingLogin = true;
      sessionStorage.setItem('coatLogin', String(Date.now()+600000));
      history.replaceState(history.state,'',location.pathname);
      document.addEventListener('DOMContentLoaded', () => {
        if (waitingLogin && !Coat.owner()) openAuthModal(L('Войди, чтобы оформить подписку','Sign in to subscribe'));
      }, {once:true});
    }
    function cancelLogin() {
      waitingLogin=false;
      sessionStorage.removeItem('coatLogin');
    }
    document.getElementById('authModal')?.addEventListener('click', e => {
      if (e.target===e.currentTarget || e.target.closest('#authCloseBtn,#authLoginCancelBtn,#authRegisterCancelBtn')) cancelLogin();
    });
    document.addEventListener('keydown', e => { if (e.key==='Escape' && waitingLogin) cancelLogin(); });
  }
  return {open,read,sync,back};
})();

;
// js/main.js
// Запуск приложения после загрузки страницы и таймер партии. Грузится последним.
'use strict';

/* =========================================================================
   ИНИЦИАЛИЗАЦИЯ
   ========================================================================= */
document.addEventListener('visibilitychange', onHomeVisibilityChange);
document.addEventListener('DOMContentLoaded', () => {
  updateModeIcon(homeSelectedMode);
  initSettingsPanel();
  initMenuPanel();
  initAuth();
  initProfileView();
  initProfileEditView();
  initAchievementsView();
  initStatsView();
  initAboutView();
  initFeedbackModal();
  initPushSettings();
  showHomeScreen();
  finishStartup();
  initSupabaseSession();
  openSharedCharacterFromUrl();
  openOnlineGameFromUrl();
  restoreOnlineWrites();
  if (window.Achievements) window.Achievements.init();
});
// Регистрируем ресайз доски партии один раз на весь жизненный цикл страницы
window.addEventListener('resize', () => state.board && state.board.resize());
/* =========================================================================
   ТАЙМЕР
   ========================================================================= */
// Часы идут, если включены в настройках. В партии по ссылке их нет: у каждого игрока
// свои часы в браузере, и они бы разошлись.
function clockEnabled() {
  return state.timeLimited && state.mode !== 'online';
}

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// Часы партии: меньше 20 секунд — с десятыми («00:12.4»), как на chess.com.
// Целые секунды округляем вверх: на старте 10-минутной партии — «10:00».
const CLOCK_TENTHS_BELOW = 20;
function formatClock(seconds) {
  const sec = Math.max(0, seconds);
  if (sec < CLOCK_TENTHS_BELOW) {
    const tenths = Math.floor(sec * 10) / 10;
    return `00:${tenths.toFixed(1).padStart(4, '0')}`;
  }
  return formatTime(Math.ceil(sec));
}

function updateTimerDisplay() {
  const w = $id('timerWhite');
  const b = $id('timerBlack');
  if (w) w.textContent = clockEnabled() ? formatClock(state.timeWhite || 0) : '—';
  if (b) b.textContent = clockEnabled() ? formatClock(state.timeBlack || 0) : '—';
  // Активный игрок: подсвечиваем и таймер, и всю строку игрока
  const turn = state.game && !state.isGameOver ? state.game.turn() : null;
  document.querySelectorAll('.player-bar').forEach(bar => {
    bar.classList.toggle('is-turn', bar.dataset.side === turn);
  });
  [w, b].forEach(el => {
    if (!el) return;
    el.classList.remove('active', 'warning');
    const player = el.dataset.player;
    if (player === turn) {
      el.classList.add('active');
      const time = player === 'w' ? state.timeWhite : state.timeBlack;
      if (time <= 10) el.classList.add('warning');
    }
  });
}

/* Часы считают время по-настоящему, с точностью до долей секунды. Раньше
   таймер раз в секунду отнимал целую секунду и перезапускался на каждом ходе:
   ход быстрее секунды не стоил ничего. Теперь каждые 100 мс списывается
   прошедшее время, а остановка часов (ход, ничья, конец) списывает остаток. */
const CLOCK_TICK_MS = 100;
function chargeClock() {
  if (!state.timerRunning || !state.timerSide || state.timerLastTick == null) return;
  const now = performance.now();
  // Пока открыты подсказки для новичков (js/onboarding.js), время не списывается
  const spent = onboardingOpen() ? 0 : (now - state.timerLastTick) / 1000;
  state.timerLastTick = now;
  if (state.timerSide === 'w') state.timeWhite = Math.max(0, state.timeWhite - spent);
  else state.timeBlack = Math.max(0, state.timeBlack - spent);
}

function stopTimer() {
  chargeClock();
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }
  state.timerRunning = false;
  state.timerSide = null;
  state.timerLastTick = null;
}

function moveBeforeFlag(input, options) {
  if (!state.game || state.isGameOver) return null;
  if (clockEnabled()) {
    chargeClock();
    const side = state.game.turn();
    if ((side === 'w' ? state.timeWhite : state.timeBlack) <= 0) {
      handleTimeOut(side);
      return null;
    }
  }
  const move = state.game.move(input, options);
  if (move) stopTimer();
  return move;
}

function startTimer() {
  stopTimer();
  if (!state.game || state.isGameOver) return;
  if (!clockEnabled()) {
    updateTimerDisplay();
    return;
  }
  const turn = state.game.turn();
  const timeLeft = turn === 'w' ? state.timeWhite : state.timeBlack;
  if (timeLeft <= 0) {
    handleTimeOut(turn);
    return;
  }
  state.timerRunning = true;
  state.timerSide = turn;
  state.timerLastTick = performance.now();
  updateTimerDisplay();
  state.timerInterval = setInterval(() => {
    if (!state.game || state.isGameOver) {
      stopTimer();
      return;
    }
    chargeClock();
    updateTimerDisplay();
    const side = state.timerSide;
    const left = side === 'w' ? state.timeWhite : state.timeBlack;
    if (left <= 0) {
      stopTimer();
      handleTimeOut(side);
    }
  }, CLOCK_TICK_MS);
}

/* Компенсация перетаскивания: пока игрок несёт фигуру по доске, идут его
   часы — после хода возвращаем это время, но не больше полсекунды за ход. */
const DRAG_COMPENSATION_MAX_MS = 500;
let pieceLiftedAt = null;
function notePieceLifted() { pieceLiftedAt = performance.now(); }
function applyMoveTimeBonus(move, isUserMove) {
  if (!clockEnabled() || !move) return;
  let bonus = 0;
  if (isUserMove && pieceLiftedAt != null) {
    bonus = Math.min(DRAG_COMPENSATION_MAX_MS, Math.max(0, performance.now() - pieceLiftedAt)) / 1000;
  }
  pieceLiftedAt = null;
  if (!bonus) return;
  if (move.color === 'w') state.timeWhite += bonus;
  else state.timeBlack += bonus;
}

// Может ли сторона color в принципе поставить мат: только король или король
// с одной лёгкой фигурой без пешек — не может (правила FIDE, 6.9).
function hasMatingMaterial(color) {
  const pieces = [];
  for (const row of state.game.board()) for (const sq of row) if (sq && sq.color === color && sq.type !== 'k') pieces.push(sq.type);
  if (!pieces.length) return false;
  return !(pieces.length === 1 && (pieces[0] === 'n' || pieces[0] === 'b'));
}

function handleTimeOut(color) {
  if (state.isGameOver) return;
  state.isThinking = false;
  setThinkingUI(false);
  closePromotionPicker();
  const loser = color === 'w' ? t('Белые') : t('Чёрные');
  let text;
  let outcome = 'draw';
  const other = color === 'w' ? 'b' : 'w';
  if (!hasMatingMaterial(other)) {
    // Флаг упал, но у соперника не хватает фигур для мата — ничья
    text = t('{loser}: время вышло, но у соперника не хватает фигур для мата — ничья.', { loser });
    state.isGameOver = true;
    stopTimer();
    updateResignButtonLabel();
    reportAchievementGameEnd('draw');
    showResultModal(text, 'draw', 'time', null);
    return;
  }
  if (state.mode === 'friend') {
    const winner = color === 'w' ? t('Чёрные') : t('Белые');
    text = t('{loser} проиграли по времени. Победили {winner}.', { loser, winner });
    outcome = 'character_win';
  } else {
    const playerColor = state.playerColor;
    if (color === playerColor) {
      text = t('Вы проиграли по времени. Победил соперник.');
      outcome = 'character_win';
    } else {
      text = t('Время вышло у соперника. Вы победили!');
      outcome = 'player_win';
    }
  }
  state.isGameOver = true;
  stopTimer();
  updateResignButtonLabel();
  const achvOutcome = state.mode === 'friend' ? 'draw' : (outcome === 'player_win' ? 'win' : 'loss');
  reportAchievementGameEnd(achvOutcome);
  showResultModal(text, outcome, 'time', color === 'w' ? 'b' : 'w');
}

function resetTimers() {
  stopTimer();
  const minutes = state.settings.timeControl || 10;
  state.timeWhite = minutes * 60;
  state.timeBlack = minutes * 60;
  updateTimerDisplay();
  if (clockEnabled() && state.game && !state.isGameOver) {
    startTimer();
  }
}
const container = document.querySelector('.achv-grid-container');

function applySpinEffect() {
  const rect = container.getBoundingClientRect();
  const containerCenter = rect.top + rect.height / 2;
  const halfHeight = rect.height / 2;

  const cards = container.querySelectorAll('.achv-card');
  cards.forEach(card => {
    const cardRect = card.getBoundingClientRect();
    const cardCenter = cardRect.top + cardRect.height / 2;
    const offset = (cardCenter - containerCenter) / halfHeight;
    const clamped = Math.min(1, Math.max(-1, offset));

    // ---- НОВЫЙ КОД С МЁРТВОЙ ЗОНОЙ И ПЛАВНЫМ СТАРТОМ ----
    const DEAD_ZONE = 0.4;          // настройте под себя
    const MAX_ANGLE = 35;           // градусы

    // Наклоняем только карточки у нижнего края — верхние остаются плоскими.
    let factor = 0;
    if (clamped > DEAD_ZONE) {
      const rawFactor = (clamped - DEAD_ZONE) / (1 - DEAD_ZONE);
      factor = rawFactor * rawFactor; // плавный вход
    }

    if (factor === 0) {
      card.style.transform = '';
      card.style.opacity = '';
      return;
    }

    // Карточка «откидывается» назад вокруг своего верхнего края: верх стоит
    // на месте, низ уходит вглубь — проекция только уменьшается и не наезжает
    // на соседние карточки. Перспектива своя у каждой карточки, чтобы эффект
    // не зависел от позиции прокрутки контейнера.
    const angle = -factor * MAX_ANGLE;
    const opacity = 1 - factor * 0.35;

    card.style.transformOrigin = '50% 0';
    card.style.transform = `perspective(900px) rotateX(${angle}deg)`;
    card.style.opacity = opacity;
  });
}

// Обработчик прокрутки с throttle
let ticking = false;
container.addEventListener('scroll', () => {
  if (!ticking) {
    window.requestAnimationFrame(() => {
      applySpinEffect();
      ticking = false;
    });
    ticking = true;
  }
});

// Первый расчёт
applySpinEffect();

;
// js/character-name-catalog.js
// Сгенерировано scripts/build-character-name-catalog.mjs
const CHARACTER_NAME_CATALOG = {
  "магнус карлсен": "Магнус Карлсен",
  "карлсен": "Магнус Карлсен",
  "магнус": "Магнус Карлсен",
  "гарри каспаров": "Гарри Каспаров",
  "каспаров": "Гарри Каспаров",
  "анатолий карпов": "Анатолий Карпов",
  "карпов": "Анатолий Карпов",
  "бобби фишер": "Бобби Фишер",
  "фишер": "Бобби Фишер",
  "роберт фишер": "Бобби Фишер",
  "михаил таль": "Михаил Таль",
  "таль": "Михаил Таль",
  "хосе рауль капабланка": "Хосе Рауль Капабланка",
  "капабланка": "Хосе Рауль Капабланка",
  "александр алехин": "Александр Алехин",
  "алехин": "Александр Алехин",
  "михаил ботвинник": "Михаил Ботвинник",
  "ботвинник": "Михаил Ботвинник",
  "борис спасский": "Борис Спасский",
  "спасский": "Борис Спасский",
  "владимир крамник": "Владимир Крамник",
  "крамник": "Владимир Крамник",
  "хикару накамура": "Хикару Накамура",
  "накамура": "Хикару Накамура",
  "хикару": "Хикару Накамура",
  "ян непомнящий": "Ян Непомнящий",
  "непомнящий": "Ян Непомнящий",
  "непо": "Ян Непомнящий",
  "юдит полгар": "Юдит Полгар",
  "полгар": "Юдит Полгар",
  "пол морфи": "Пол Морфи",
  "морфи": "Пол Морфи",
  "гукеш доммараджу": "Гукеш Доммараджу",
  "гукеш": "Гукеш Доммараджу",
  "дин лижэнь": "Дин Лижэнь",
  "дин лижень": "Дин Лижэнь",
  "вишванатан ананд": "Вишванатан Ананд",
  "ананд": "Вишванатан Ананд",
  "фабиано каруана": "Фабиано Каруана",
  "каруана": "Фабиано Каруана",
  "эмануил ласкер": "Эмануил Ласкер",
  "ласкер": "Эмануил Ласкер",
  "тигран петросян": "Тигран Петросян",
  "бет хармон": "Бет Хармон",
  "элизабет хармон": "Бет Хармон",
  "шерлок холмс": "Шерлок Холмс",
  "шерлок": "Шерлок Холмс",
  "профессор мориарти": "Профессор Мориарти",
  "мориарти": "Профессор Мориарти",
  "джеймс мориарти": "Профессор Мориарти",
  "спок": "Спок",
  "мистер спок": "Спок",
  "александр лужин": "Александр Лужин",
  "лужин": "Александр Лужин",
  "воланд": "Воланд",
  "мессир": "Воланд",
  "кот бегемот": "Кот Бегемот",
  "смерть": "Смерть",
  "магнето": "Магнето",
  "эрик леншерр": "Магнето",
  "профессор икс": "Профессор Икс",
  "чарльз ксавьер": "Профессор Икс",
  "профессор ксавьер": "Профессор Икс",
  "рон уизли": "Рон Уизли",
  "рон": "Рон Уизли",
  "гарри поттер": "Гарри Поттер",
  "гарри": "Гарри Поттер",
  "гермиона грейнджер": "Гермиона Грейнджер",
  "гермиона": "Гермиона Грейнджер",
  "альбус дамблдор": "Альбус Дамблдор",
  "дамблдор": "Альбус Дамблдор",
  "волан де морт": "Волан-де-Морт",
  "том реддл": "Волан-де-Морт",
  "тот кого нельзя называть": "Волан-де-Морт",
  "шикамару нара": "Шикамару Нара",
  "шикамару": "Шикамару Нара",
  "лайт ягами": "Лайт Ягами",
  "лайт": "Лайт Ягами",
  "эл лоулайт": "Эл Лоулайт",
  "l": "Эл Лоулайт",
  "эл": "Эл Лоулайт",
  "лелуш ламперуж": "Лелуш Ламперуж",
  "лелуш": "Лелуш Ламперуж",
  "лелуш британский": "Лелуш Ламперуж",
  "остап бендер": "Остап Бендер",
  "бендер": "Остап Бендер",
  "алиса в стране чудес": "Алиса в Стране чудес",
  "алиса в зазеркалье": "Алиса в Стране чудес",
  "джеймс бонд": "Джеймс Бонд",
  "агент 007": "Джеймс Бонд",
  "терминатор": "Терминатор",
  "т 800": "Терминатор",
  "hal 9000": "HAL 9000",
  "хал 9000": "HAL 9000",
  "hal": "HAL 9000",
  "deep blue": "Deep Blue",
  "дип блю": "Deep Blue",
  "чубакка": "Чубакка",
  "чуи": "Чубакка",
  "магистр йода": "Магистр Йода",
  "йода": "Магистр Йода",
  "дарт вейдер": "Дарт Вейдер",
  "энакин скайуокер": "Дарт Вейдер",
  "гэндальф": "Гэндальф",
  "гендальф": "Гэндальф",
  "гэндальф серый": "Гэндальф",
  "голлум": "Голлум",
  "смеагол": "Голлум",
  "смеагорл": "Голлум",
  "тирион ланнистер": "Тирион Ланнистер",
  "тирион": "Тирион Ланнистер",
  "джон сноу": "Джон Сноу",
  "доктор хаус": "Доктор Хаус",
  "хаус": "Доктор Хаус",
  "грегори хаус": "Доктор Хаус",
  "шелдон купер": "Шелдон Купер",
  "шелдон": "Шелдон Купер",
  "уолтер уайт": "Уолтер Уайт",
  "хайзенберг": "Уолтер Уайт",
  "тони старк": "Тони Старк",
  "железный человек": "Тони Старк",
  "бэтмен": "Бэтмен",
  "брюс уэйн": "Бэтмен",
  "джокер": "Джокер",
  "танос": "Танос",
  "человек паук": "Человек-паук",
  "питер паркер": "Человек-паук",
  "дэдпул": "Дэдпул",
  "уэйд уилсон": "Дэдпул",
  "нео": "Нео",
  "томас андерсон": "Нео",
  "ганнибал лектер": "Ганнибал Лектер",
  "лектер": "Ганнибал Лектер",
  "доктор лектер": "Ганнибал Лектер",
  "уэнсдэй аддамс": "Уэнсдэй Аддамс",
  "уэнсдэй": "Уэнсдэй Аддамс",
  "геральт из ривии": "Геральт из Ривии",
  "геральт": "Геральт из Ривии",
  "ведьмак": "Геральт из Ривии",
  "джек воробей": "Джек Воробей",
  "капитан джек воробей": "Джек Воробей",
  "шрек": "Шрек",
  "губка боб": "Губка Боб",
  "спанч боб": "Губка Боб",
  "губка боб квадратные штаны": "Губка Боб",
  "патрик стар": "Патрик Стар",
  "патрик": "Патрик Стар",
  "гомер симпсон": "Гомер Симпсон",
  "гомер": "Гомер Симпсон",
  "лиза симпсон": "Лиза Симпсон",
  "рик санчез": "Рик Санчез",
  "рик": "Рик Санчез",
  "микки маус": "Микки Маус",
  "пикачу": "Пикачу",
  "марио": "Марио",
  "супер марио": "Марио",
  "наруто узумаки": "Наруто Узумаки",
  "наруто": "Наруто Узумаки",
  "гоку": "Гоку",
  "сон гоку": "Гоку",
  "монки д луффи": "Монки Д. Луффи",
  "луффи": "Монки Д. Луффи",
  "наполеон бонапарт": "Наполеон Бонапарт",
  "наполеон": "Наполеон Бонапарт",
  "петр первый": "Пётр Первый",
  "петр i": "Пётр Первый",
  "петр великий": "Пётр Первый",
  "люк скайуокер": "Люк Скайуокер",
  "luke skywalker": "Люк Скайуокер",
  "принцесса лея": "Принцесса Лея",
  "лея органа": "Принцесса Лея",
  "princess leia": "Принцесса Лея",
  "арагорн": "Арагорн",
  "арагорн ii": "Арагорн",
  "король элессар": "Арагорн",
  "aragorn": "Арагорн",
  "леголас": "Леголас",
  "legolas": "Леголас",
  "кэтнисс эвердин": "Кэтнисс Эвердин",
  "катнисс эвердин": "Кэтнисс Эвердин",
  "katniss everdeen": "Кэтнисс Эвердин",
  "индиана джонс": "Индиана Джонс",
  "инди джонс": "Индиана Джонс",
  "indiana jones": "Индиана Джонс",
  "рокки бальбоа": "Рокки Бальбоа",
  "рокки": "Рокки Бальбоа",
  "rocky balboa": "Рокки Бальбоа",
  "джон уик": "Джон Уик",
  "john wick": "Джон Уик",
  "лара крофт": "Лара Крофт",
  "lara croft": "Лара Крофт",
  "дейенерис таргариен": "Дейенерис Таргариен",
  "дейенерис": "Дейенерис Таргариен",
  "дейнерис таргариен": "Дейенерис Таргариен",
  "daenerys targaryen": "Дейенерис Таргариен",
  "соник": "Соник",
  "соник еж": "Соник",
  "sonic the hedgehog": "Соник",
  "линк": "Линк",
  "link": "Линк",
  "герой времени": "Линк",
  "принцесса зельда": "Принцесса Зельда",
  "зельда": "Принцесса Зельда",
  "princess zelda": "Принцесса Зельда",
  "кратос": "Кратос",
  "kratos": "Кратос",
  "призрак спарты": "Кратос",
  "стив": "Стив",
  "steve minecraft": "Стив",
  "стив из майнкрафта": "Стив",
  "minecraft steve": "Стив",
  "эльза": "Эльза",
  "эльза из холодного сердца": "Эльза",
  "queen elsa": "Эльза",
  "elsa frozen": "Эльза",
  "симба": "Симба",
  "король лев": "Симба",
  "simba": "Симба",
  "винни пух": "Винни-Пух",
  "медвежонок пух": "Винни-Пух",
  "winnie the pooh": "Винни-Пух",
  "дракула": "Дракула",
  "граф дракула": "Дракула",
  "count dracula": "Дракула",
  "робин гуд": "Робин Гуд",
  "робин гуд из локсли": "Робин Гуд",
  "robin hood": "Робин Гуд",
  "скрудж макдак": "Скрудж Макдак",
  "дядюшка скрудж": "Скрудж Макдак",
  "леви аккерман": "Леви Аккерман",
  "капитан леви": "Леви Аккерман",
  "карлсон": "Карлсон",
  "старуха шапокляк": "Старуха Шапокляк",
  "супермен": "Супермен",
  "кларк кент": "Супермен",
  "лоис лейн": "Лоис Лейн",
  "лекс лютор": "Лекс Лютор",
  "халк": "Халк",
  "тор": "Тор",
  "локи": "Локи",
  "капитан америка": "Капитан Америка",
  "стив роджерс": "Капитан Америка",
  "черная вдова": "Чёрная Вдова",
  "наташа романофф": "Чёрная Вдова",
  "доктор стрэндж": "Доктор Стрэндж",
  "чудо женщина": "Чудо-женщина",
  "харли квинн": "Харли Квинн",
  "женщина кошка": "Женщина-кошка",
  "селина кайл": "Женщина-кошка",
  "росомаха": "Росомаха",
  "черная пантера": "Чёрная Пантера",
  "т чалла": "Чёрная Пантера",
  "ракета": "Ракета",
  "фродо бэггинс": "Фродо Бэггинс",
  "сэм гэмджи": "Сэм Гэмджи",
  "бильбо бэггинс": "Бильбо Бэггинс",
  "гимли": "Гимли",
  "боромир": "Боромир",
  "саруман": "Саруман",
  "саурон": "Саурон",
  "галадриэль": "Галадриэль",
  "эовин": "Эовин",
  "смауг": "Смауг",
  "северус снегг": "Северус Снегг",
  "рубеус хагрид": "Рубеус Хагрид",
  "драко малфой": "Драко Малфой",
  "минерва макгонагалл": "Минерва Макгонагалл",
  "добби": "Добби",
  "луна лавгуд": "Луна Лавгуд",
  "сириус блэк": "Сириус Блэк",
  "ремус люпин": "Ремус Люпин",
  "беллатриса лестрейндж": "Беллатриса Лестрейндж",
  "ньют саламандер": "Ньют Саламандер",
  "ньют скамандер": "Ньют Саламандер",
  "хан соло": "Хан Соло",
  "оби ван кеноби": "Оби-Ван Кеноби",
  "палпатин": "Палпатин",
  "падме амидала": "Падме Амидала",
  "r2 d2": "R2-D2",
  "р2 д2": "R2-D2",
  "c 3po": "C-3PO",
  "си три пи о": "C-3PO",
  "боба фетт": "Боба Фетт",
  "дин джарин": "Дин Джарин",
  "грогу": "Грогу",
  "асока тано": "Асока Тано",
  "осел из шрека": "Осёл из Шрека",
  "кот в сапогах": "Кот в сапогах",
  "фиона": "Фиона",
  "по": "По",
  "кунг фу панда": "По",
  "мастер шифу": "Мастер Шифу",
  "тигрица": "Тигрица",
  "уолл и": "Уолл-И",
  "wall e": "Уолл-И",
  "ева": "ЕВА",
  "вуди": "Вуди",
  "базз лайтер": "Базз Лайтер",
  "реми": "Реми",
  "мулан": "Мулан",
  "аладдин": "Аладдин",
  "джинн из аладдина": "Джинн из Аладдина",
  "джафар": "Джафар",
  "моана": "Моана",
  "мауи": "Мауи",
  "ариэль": "Ариэль",
  "урсула": "Урсула",
  "малефисента": "Малефисента",
  "круэлла де виль": "Круэлла Де Виль",
  "круэлла": "Круэлла Де Виль",
  "чебурашка": "Чебурашка",
  "крокодил гена": "Крокодил Гена",
  "дядя федор": "Дядя Фёдор",
  "матроскин": "Матроскин",
  "шарик из простоквашино": "Шарик из Простоквашино",
  "почтальон печкин": "Почтальон Печкин",
  "баба яга": "Баба-яга",
  "кощей бессмертный": "Кощей Бессмертный",
  "буратино": "Буратино",
  "карабас барабас": "Карабас-Барабас",
  "сейлор мун": "Сейлор Мун",
  "усаги цукино": "Сейлор Мун",
  "микаса аккерман": "Микаса Аккерман",
  "эрен йегер": "Эрен Йегер",
  "армин арлерт": "Армин Арлерт",
  "сайтама": "Сайтама",
  "генос": "Генос",
  "саскэ учиха": "Саскэ Учиха",
  "какаси хатакэ": "Какаси Хатакэ",
  "вегета": "Вегета",
  "эш кетчум": "Эш Кетчум",
  "леонардо из черепашек ниндзя": "Леонардо из Черепашек-ниндзя",
  "рафаэль из черепашек ниндзя": "Рафаэль из Черепашек-ниндзя",
  "донателло из черепашек ниндзя": "Донателло из Черепашек-ниндзя",
  "микеланджело из черепашек ниндзя": "Микеланджело из Черепашек-ниндзя",
  "мастер сплинтер": "Мастер Сплинтер",
  "скуби ду": "Скуби-Ду",
  "шэгги роджерс": "Шэгги Роджерс",
  "шэгги": "Шэгги Роджерс",
  "велма динкли": "Велма Динкли",
  "багз банни": "Багз Банни",
  "даффи дак": "Даффи Дак",
  "дональд дак": "Дональд Дак",
  "гуфи": "Гуфи",
  "минни маус": "Минни Маус",
  "дейзи дак": "Дейзи Дак",
  "плуто": "Плуто",
  "плуто дисней": "Плуто",
  "гастон": "Гастон",
  "белль": "Белль",
  "чудовище из замка белль": "Чудовище из замка Белль",
  "рапунцель": "Рапунцель",
  "флинн райдер": "Флинн Райдер",
  "мерида": "Мерида",
  "олаф": "Олаф",
  "анна из эренделла": "Анна из Эренделла",
  "кристофф": "Кристофф",
  "мирабель мадригаль": "Мирабель Мадригаль",
  "бруно мадригаль": "Бруно Мадригаль",
  "мистер исключительный": "Мистер Исключительный",
  "боб парр": "Мистер Исключительный",
  "эластика": "Эластика",
  "хелен парр": "Эластика",
  "эдна мод": "Эдна Мод",
  "молния маккуин": "Молния Маккуин",
  "маккуин": "Молния Маккуин",
  "мэтр": "Мэтр",
  "немо": "Немо",
  "дори": "Дори",
  "марлин из в поисках немо": "Марлин из «В поисках Немо»",
  "салливан": "Салливан",
  "джеймс салливан": "Салливан",
  "майк вазовски": "Майк Вазовски",
  "рассел из вверх": "Рассел из «Вверх»",
  "карл фредриксен": "Карл Фредриксен",
  "мигель ривера": "Мигель Ривера",
  "кот том": "Кот Том",
  "том из том и джерри": "Кот Том",
  "мышонок джерри": "Мышонок Джерри",
  "джерри из том и джерри": "Мышонок Джерри",
  "розовая пантера": "Розовая Пантера",
  "папай": "Папай",
  "уолли уэст": "Уолли Уэст",
  "уолли вест": "Уолли Уэст",
  "уолли уэст флэш": "Уолли Уэст",
  "аквамен": "Аквамен",
  "флэш барри аллен": "Флэш Барри Аллен",
  "барри аллен": "Флэш Барри Аллен",
  "зеленый фонарь хэл джордан": "Зелёный Фонарь Хэл Джордан",
  "пингвин из готэма": "Пингвин из Готэма",
  "загадочник": "Загадочник",
  "альфред пенниуорт": "Альфред Пенниуорт",
  "доктор ватсон": "Доктор Ватсон",
  "джон ватсон": "Доктор Ватсон",
  "эркюль пуаро": "Эркюль Пуаро",
  "мисс марпл": "Мисс Марпл",
  "робинзон крузо": "Робинзон Крузо",
  "джим хокинс": "Джим Хокинс",
  "джон сильвер": "Джон Сильвер",
  "капитан немо": "Капитан Немо",
  "филеас фогг": "Филеас Фогг",
  "паспарту": "Паспарту",
  "дон кихот": "Дон Кихот",
  "санчо панса": "Санчо Панса",
  "д артаньян": "Д’Артаньян",
  "атос": "Атос",
  "портос": "Портос",
  "арамис": "Арамис",
  "граф монте кристо": "Граф Монте-Кристо",
  "том сойер": "Том Сойер",
  "гекльберри финн": "Гекльберри Финн",
  "мэри поппинс": "Мэри Поппинс",
  "питер пэн": "Питер Пэн",
  "капитан крюк": "Капитан Крюк",
  "динь динь": "Динь-Динь",
  "венди дарлинг": "Венди Дарлинг",
  "пеппи длинныйчулок": "Пеппи Длинныйчулок",
  "муми тролль": "Муми-тролль",
  "снусмумрик": "Снусмумрик",
  "фрекен бок": "Фрекен Бок",
  "крокодил данди": "Крокодил Данди",
  "мистер бин": "Мистер Бин",
  "mr bean": "Мистер Бин",
  "чеширский кот": "Чеширский Кот",
  "безумный шляпник": "Безумный Шляпник",
  "красная шапочка": "Красная Шапочка",
  "кот леопольд": "Кот Леопольд",
  "леопольд": "Кот Леопольд",
  "волк из ну погоди": "Волк из «Ну, погоди!»",
  "заяц из ну погоди": "Заяц из «Ну, погоди!»",
  "барон мюнхгаузен": "Барон Мюнхгаузен",
  "незнайка": "Незнайка",
  "знайка": "Знайка",
  "мальвина": "Мальвина",
  "пьеро": "Пьеро",
  "тоторо": "Тоторо",
  "тихиро огино": "Тихиро Огино",
  "хаул": "Хаул",
  "софи хаттер": "Софи Хаттер",
  "кики": "Кики",
  "поньо": "Поньо",
  "сан из принцессы мононоке": "Сан из «Принцессы Мононоке»",
  "аситака": "Аситака",
  "навсикая": "Навсикая",
  "люпен iii": "Люпен III",
  "люпен третий": "Люпен III",
  "профессор лейтон": "Профессор Лейтон",
  "феникс райт": "Феникс Райт",
  "пакман": "Пакман",
  "pac man": "Пакман",
  "луиджи": "Луиджи",
  "боузер": "Боузер",
  "принцесса пич": "Принцесса Пич",
  "йоши": "Йоши",
  "кирби": "Кирби",
  "крэш бандикут": "Крэш Бандикут",
  "доктор нео кортекс": "Доктор Нео Кортекс",
  "доктор кортекс": "Доктор Нео Кортекс"
};

;
// js/character-name-suggestion.js
// Возвращает true ровно для одной вставки, потери, замены или перестановки соседей.
function differsByOneCharacter(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  if (a.length > b.length) return differsByOneCharacter(b, a);
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length < b.length) return a.slice(i) === b.slice(i + 1);
  if (a.slice(i + 1) === b.slice(i + 1)) return true;
  return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
}

function suggestCharacterName(input, catalog) {
  const key = input.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  if (key.length < 4 || Object.hasOwn(catalog, key)) return null;
  let candidate = null;
  for (const [known, name] of Object.entries(catalog)) {
    if (known.length < 4 || !differsByOneCharacter(key, known)) continue;
    if (candidate && candidate !== name) return null;
    candidate = name;
  }
  return candidate;
}

(function setupCharacterSuggestion() {
  const field = document.getElementById('charNameInput');
  const choice = document.getElementById('charNameSuggestion');
  const create = document.getElementById('charCreateBtn');
  let suggestion = null;

  function refresh() {
    suggestion = suggestCharacterName(field.value, CHARACTER_NAME_CATALOG);
    choice.hidden = !suggestion;
    choice.classList.toggle('hidden', !suggestion);
    choice.textContent = suggestion ? t('Возможно, вы имели в виду «{name}»?', { name: suggestion }) : '';
  }

  field.addEventListener('input', refresh);
  field.addEventListener('focus', refresh);
  document.getElementById('charExamples').addEventListener('click', refresh);
  choice.addEventListener('click', () => {
    refresh();
    if (!suggestion) return;
    field.value = suggestion;
    refresh();
    create.click();
  });
})();
