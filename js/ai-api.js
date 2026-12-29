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
