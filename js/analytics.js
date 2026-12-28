// Яндекс Метрика: посещаемость, вебвизор и цели — ключевые действия игрока.
// Самостоятельный файл без зависимостей: подключается также на статических страницах.
'use strict';

const METRIKA_ID = 114173607;
const ANALYTICS_ENABLED = METRIKA_ID > 0 && /(^|\.)chesai\.ru$/.test(location.hostname);

// Счётчик сам читает адрес и referrer. Не загружаем его вообще, пока в
// адресе есть неизвестные параметры или фрагмент (OAuth, recovery, VK и т.д.).
// Разрешены только обычные рекламные метки и публичный выбор режима / FAQ.
function isAnalyticsSafeUrl(value) {
  try {
    const url = new URL(value);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return false;
    if (url.hash && url.hash !== '#faq') return false;
    for (const [key, val] of url.searchParams) {
      if (key === 'mode' && /^(ai|friend|characters)$/.test(val)) continue;
      if (/^(utm_source|utm_medium|utm_campaign|utm_content|utm_term|utm_id|yclid|gclid)$/.test(key)
        && /^[\p{L}\p{N} ._~+-]{1,120}$/u.test(val)) continue;
      return false;
    }
    return true;
  } catch { return false; }
}

const analyticsStartedOnSafeUrl = isAnalyticsSafeUrl(location.href);
let analyticsAuthReady = analyticsStartedOnSafeUrl;
let metrikaStarted = false;

function startMetrika() {
  if (metrikaStarted) return true;
  if (!ANALYTICS_ENABLED || !analyticsAuthReady || !isAnalyticsSafeUrl(location.href)) return false;
  // Даже если передать очищенный referrer, Вебвизор может прочесть исходный.
  // При небезопасном referrer лучше полностью пропустить этот визит.
  if (document.referrer && !isAnalyticsSafeUrl(document.referrer)) return false;
  const url = new URL(location.href).href;
  const referrer = document.referrer || '';
  window.ym = window.ym || function () { (window.ym.a = window.ym.a || []).push(arguments); };
  window.ym.l = Date.now();
  const script = document.createElement('script');
  script.async = true;
  script.referrerPolicy = 'no-referrer';
  script.src = `https://mc.yandex.ru/metrika/tag.js?id=${METRIKA_ID}`;
  document.head.appendChild(script);
  metrikaStarted = true;
  window.ym(METRIKA_ID, 'init', {
    defer: true,
    ssr: true,
    referrer,
    url,
    clickmap: true,
    trackLinks: true,
    accurateTrackBounce: true,
    // Не записываем страницы, открытые по ссылке авторизации/восстановления.
    webvisor: analyticsStartedOnSafeUrl,
  });
  window.ym(METRIKA_ID, 'hit', url, { referer: referrer });
  return true;
}

// Вызывается только после getSession(), когда Supabase обработал ссылку.
// Если адрес ещё не очищен, счётчик останется выключенным.
function startAnalyticsAfterAuth() {
  analyticsAuthReady = true;
  try { startMetrika(); } catch { /* приложение должно работать без аналитики */ }
}

try { startMetrika(); } catch { /* приложение должно работать без аналитики */ }

// Имя цели должно совпадать с идентификатором в настройках Метрики.
function trackGoal(name, params) {
  try {
    if (ANALYTICS_ENABLED && startMetrika()) {
      window.ym(METRIKA_ID, 'reachGoal', name, params);
      return true;
    }
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) console.debug('[goal]', name, params || '');
  } catch { /* приложение должно работать без аналитики */ }
  return false;
}
