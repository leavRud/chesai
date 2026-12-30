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
