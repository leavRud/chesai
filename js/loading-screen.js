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
