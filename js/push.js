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
