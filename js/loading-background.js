// Фон экрана загрузки продолжает выбранный фон главного экрана: кони собираются
// в кольцо вокруг логотипа, а снегопад передаётся главному экрану без рывка.
'use strict';

/* =========================================================================
   ОБЩЕЕ С ФОНОМ ГЛАВНОГО ЭКРАНА
   Файл подключён сразу за разметкой загрузки, раньше тяжёлых скриптов, чтобы
   анимация шла с первых кадров. Поэтому он ни на что не опирается, а
   js/home-background.js берёт отсюда сетку и фигуры снегопада.
   ========================================================================= */

// Телефоны и планшеты: мыши нет, поэтому кони ходят на автопилоте, а палец
// их направляет. На ПК поведение прежнее — кони всегда идут за мышью.
const HOME_TOUCH_MEDIA = window.matchMedia('(hover: none) and (pointer: coarse)');

// Лёгкий режим (настройки → Производительность): фон рисуется один раз и стоит
function isLiteMode() {
  return document.documentElement.classList.contains('lite');
}

function computeHomeGrid(layer, bgSelector) {
  const rect = layer.getBoundingClientRect();
  const containerWidth = rect.width;
  const containerHeight = rect.height;
  const rows = 24;
  const cellH = containerHeight / rows;
  // Клетки фона рисует CSS. Размер берём отсюда же: на телефонах 100vh в CSS
  // больше видимой высоты (адресная строка), и фигуры уезжали бы с клеток.
  const bg = document.querySelector(bgSelector);
  if (bg) bg.style.setProperty('--cell', `${cellH}px`);
  // Клетки фона в CSS квадратные (--cell), поэтому и фигуры ставим по
  // квадратным клеткам. Если растянуть ширину клетки на весь экран, ошибка
  // копится слева направо и у правого края фигуры съезжают с центра клеток.
  // Неполная клетка у правого края остаётся пустой.
  const cols = Math.max(6, Math.floor(containerWidth / cellH));
  return { rect, rows, cols, cellW: cellH, cellH };
}

const HOME_SNOW_GLYPHS = '♚♛♜♝♞♟♞♟♟';

// Масштаб фигур и их число зависят только от размера экрана
function homeSnowMetrics(rect) {
  return {
    scale: Math.max(1, Math.min(1.6, Math.min(rect.width, rect.height) / 420)),
    count: Math.max(26, Math.min(90, Math.round(rect.width * rect.height / 12000))),
  };
}

// Спокойная скорость падения: ближние фигуры падают быстрее дальних
function homeSnowFallSpeed(z, scale) {
  return (12 + z * 38) * scale;
}

function makeHomeSnowFlake(snow) {
  const z = 0.25 + Math.random() * 0.75; // глубина: дальние мелкие и тусклые
  return {
    x: Math.random() * snow.w,
    y: -40,
    z,
    glyph: HOME_SNOW_GLYPHS[Math.floor(Math.random() * HOME_SNOW_GLYPHS.length)],
    tone: Math.random() < 0.45 ? 0 : 1, // индекс в snow.colors
    phase: Math.random() * Math.PI * 2,
    rot: (Math.random() - 0.5) * 0.6,
    spin: (Math.random() - 0.5) * 0.4,
    vx: 0,
    vy: homeSnowFallSpeed(z, snow.scale),
  };
}

function readHomeSnowColors() {
  const css = getComputedStyle(document.documentElement);
  return [css.getPropertyValue('--gold').trim() || '#d4a547', css.getPropertyValue('--text-muted').trim() || '#888'];
}

function drawHomeSnowGlyph(ctx, f, snow, size, alpha) {
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.rotate(f.rot);
  ctx.scale(size, size);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = snow.colors[f.tone];
  ctx.font = `${Math.round((12 + f.z * 26) * snow.scale)}px "Segoe UI Symbol", "DejaVu Sans", serif`;
  ctx.fillText(f.glyph, 0, 0);
  ctx.restore();
}

/* =========================================================================
   «СБОР РОЯ». Время отсчитывается с появления заставки, а не с готовности
   страницы. Кони садятся по часовой стрелке, начиная с верхнего.
   ========================================================================= */
const LOADING_SWARM_SIZE = 12;
const LOADING_SWARM_RADIUS = 165;
const LOADING_SWARM_FIRST_MS = 280;
const LOADING_SWARM_STEP_MS = 46;
const LOADING_SWARM_HOLD_MS = 145;
const LOADING_SWARM_WAITING = 2;
const LOADING_SWARM_MOVES = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];

let loadingSwarm = null;
let loadingSnow = null;

function loadingCellTransform(row, col, grid) {
  return `translate(${(col + 0.5) * grid.cellW}px, ${(row + 0.5) * grid.cellH}px) translate(-50%, -50%)`;
}

function layoutLoadingRing() {
  const { grid, knights } = loadingSwarm;
  const { rect, cellW, cellH } = grid;
  const radius = Math.min(LOADING_SWARM_RADIUS, rect.width / 2 - cellW * 1.5, rect.height / 2 - cellH * 1.5);
  knights.forEach((knight, i) => {
    const angle = i / knights.length * Math.PI * 2 - Math.PI / 2;
    knight.col = Math.floor((rect.width / 2 + Math.cos(angle) * radius) / cellW);
    knight.row = Math.floor((rect.height / 2 + Math.sin(angle) * radius) / cellH);
    knight.el.style.transform = loadingCellTransform(knight.row, knight.col, grid);
  });
}

// Строим путь от кольца наружу и проигрываем в обратную сторону. Так даже
// последний прыжок — ход коня, а длина маршрута не зависит от ширины экрана.
function loadingKnightFrames(knight, grid, hops) {
  const route = [{ row: knight.row, col: knight.col }];
  for (let i = 0; i < hops; i++) {
    const from = route.at(-1);
    let best, score = -Infinity;
    for (const [dc, dr] of LOADING_SWARM_MOVES) {
      const row = from.row + dr, col = from.col + dc;
      if (row < 0 || row >= grid.rows || col < 0 || col >= grid.cols) continue;
      // Маршрут не занимает чужое место и не проходит через две свободные клетки.
      if (loadingSwarm.knights.some(k => k.row === row && k.col === col)) continue;
      if (route.some(cell => cell.row === row && cell.col === col)) continue;
      const value = Math.hypot(row - knight.row, col - knight.col) + Math.random() * 1.6;
      if (value > score) { best = { row, col }; score = value; }
    }
    if (!best) break;
    route.push(best);
  }
  return route.reverse().map(({ row, col }, i) => ({
    transform: loadingCellTransform(row, col, grid),
    color: i === route.length - 1 ? 'var(--gold)' : 'var(--text-muted)',
    easing: 'cubic-bezier(.25,.05,.35,1)',
  }));
}

function swarmFrames(knight, grid) {
  knight.frames = loadingKnightFrames(knight, grid, knight.hops);
  // В режиме ожидания последняя клетка вообще не входит в траекторию.
  return knight.waiting ? knight.frames.slice(0, -1) : knight.frames;
}

function resizeLoadingSwarm() {
  if (!loadingSwarm) return;
  const { layer, knights } = loadingSwarm;
  loadingSwarm.grid = computeHomeGrid(layer, '.loading-board-bg');
  layoutLoadingRing();
  // При повороте экрана меняем клетки, но не перезапускаем отсчёт.
  for (const knight of knights) {
    if (knight.flight?.playState === 'running') {
      knight.flight.effect.setKeyframes(swarmFrames(knight, loadingSwarm.grid));
    }
  }
}

function startLoadingSwarm(layer) {
  const grid = computeHomeGrid(layer, '.loading-board-bg');
  const knights = Array.from({ length: LOADING_SWARM_SIZE }, (_, i) => {
    const el = document.createElement('div');
    el.className = 'loading-swarm-knight';
    el.textContent = '♞';
    layer.appendChild(el);
    return { el, waiting: i >= LOADING_SWARM_SIZE - LOADING_SWARM_WAITING };
  });
  loadingSwarm = { layer, grid, knights };
  layoutLoadingRing();
  window.addEventListener('resize', resizeLoadingSwarm);

  if (isLiteMode() || matchMedia('(prefers-reduced-motion: reduce)').matches ||
      document.hidden || !layer.animate) {
    for (const { el, waiting } of knights) {
      if (waiting) el.hidden = true;
      else el.classList.add('is-lit');
    }
    return;
  }

  // Браузер проигрывает все траектории параллельно, без очереди таймеров.
  let landed = Promise.resolve();
  knights.forEach((knight, i) => {
    knight.fastMs = LOADING_SWARM_FIRST_MS + i * LOADING_SWARM_STEP_MS;
    knight.hops = Math.round(knight.fastMs / 110);
    // Интервалы между первыми десятью посадками растут. Последние два
    // коня прыгают туда и обратно, сколько бы ни грузилось приложение.
    const timing = knight.waiting
      ? { duration: 1250, direction: 'alternate', iterations: Infinity }
      : { duration: LOADING_SWARM_FIRST_MS + 120 * i + 32 * i * i };
    knight.flight = knight.el.animate(swarmFrames(knight, grid), timing);
    // Если браузер отменил переход, базовый transform уже указывает на место в кольце.
    // После занятого кадра браузер может завершить несколько полётов в любом
    // порядке. Упорядочиваем только подсветку, сами прыжки уже идут параллельно.
    const finished = knight.flight.finished.catch(() => {});
    landed = Promise.all([landed, finished]).then(() => knight.el.classList.add('is-lit'));
  });
  loadingSwarm.landed = landed;
}

// Сигнал от finishStartup. Продолжаем полёт из текущей точки, не повторяя
// уже сделанные прыжки, даже если конь двигался в обратном направлении.
function completeLoadingRing(knights) {
  let remaining = 0;
  for (const knight of knights) {
    const { el, flight, waiting } = knight;
    if (!flight) {
      if (waiting) {
        el.hidden = false;
        el.classList.add('is-lit');
      }
      continue;
    }
    if (flight.playState === 'finished') continue;
    const { duration, progress } = flight.effect.getComputedTiming();
    const elapsed = flight.currentTime ?? 0;
    if (waiting) {
      knight.waiting = false;
      const hops = knight.frames.length - 1;
      flight.currentTime = duration * (progress ?? 0) * (hops - 1) / hops;
      flight.effect.setKeyframes(knight.frames);
      flight.effect.updateTiming({ direction: 'normal', iterations: 1 });
    }
    // У ожидающих коней может оставаться всего один прыжок. Растягиваем
    // его до своей очереди, чтобы они не обогнали остальных.
    const finalJump = waiting ? 190 + (knight === knights.at(-1) ? 62 : 0) : 0;
    const timeLeft = Math.max(knight.fastMs - elapsed, 100 + remaining * 36, finalJump);
    const rate = (duration - (flight.currentTime ?? 0)) / timeLeft;
    flight.playbackRate = waiting ? rate : Math.max(1, rate);
    remaining++;
  }
}

// В фоновой вкладке браузер может приостановить анимации. Не держим из-за
// этого готовое меню под заставкой.
async function waitForLoadingSwarm() {
  if (!loadingSwarm) return;
  if (!loadingSwarm.landed || document.hidden) {
    completeLoadingRing(loadingSwarm.knights);
    return;
  }
  const controller = new AbortController();
  // Страховка от остановки анимаций запускается только после готовности меню.
  const timeout = setTimeout(() => controller.abort(), 1100);
  const hidden = new Promise(resolve => {
    controller.signal.addEventListener('abort', resolve, { once: true });
    document.addEventListener('visibilitychange', resolve, { once: true, signal: controller.signal });
  });
  try {
    // Первый кадр после разбора скриптов может всё ещё иметь время начала
    // загрузки скрипта. Даём браузеру обновить шкалу времени анимаций.
    const freshFrame = new Promise(resolve => requestAnimationFrame(time => {
      if (performance.now() - time > 40) requestAnimationFrame(resolve);
      else resolve();
    }));
    await Promise.race([freshFrame, hidden]);
    completeLoadingRing(loadingSwarm.knights);
    const ring = loadingSwarm.landed.then(() =>
      new Promise(resolve => setTimeout(resolve, LOADING_SWARM_HOLD_MS)));
    await Promise.race([ring, hidden]);
  } finally {
    clearTimeout(timeout);
    controller.abort();
  }
}

/* =========================================================================
   «ТИХИЙ СНЕГОПАД»: те же фигуры, что потом упадут на главном экране
   ========================================================================= */
function resizeLoadingSnow() {
  const snow = loadingSnow;
  if (!snow) return;
  const rect = snow.canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const { scale, count } = homeSnowMetrics(rect);
  Object.assign(snow, { w: rect.width, h: rect.height, scale });
  snow.canvas.width = Math.round(rect.width * dpr);
  snow.canvas.height = Math.round(rect.height * dpr);
  snow.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  while (snow.flakes.length < count) {
    const flake = makeHomeSnowFlake(snow);
    flake.y = Math.random() * rect.height;
    snow.flakes.push(flake);
  }
  snow.flakes.length = count;
  snow.flakes.sort((a, b) => a.z - b.z);
  // Новый размер холста стирает картинку: в лёгком режиме рисуем её заново
  if (isLiteMode()) snow.raf = requestAnimationFrame(drawLoadingSnow);
}

function drawLoadingSnow(now) {
  const s = loadingSnow;
  if (!s) return;
  const dt = Math.min(0.05, (now - s.lastFrame) / 1000) * (s.slow ? 0.35 : 1);
  s.lastFrame = now;
  const ctx = s.ctx;
  ctx.clearRect(0, 0, s.w, s.h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of s.flakes) {
    f.vx = Math.sin(now / 1400 + f.phase) * 7 * f.z;
    f.vy = homeSnowFallSpeed(f.z, s.scale);
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.rot += (f.spin + f.vx * 0.0015) * dt;
    if (f.x < -40) f.x += s.w + 80;
    if (f.x > s.w + 40) f.x -= s.w + 80;
    if (f.y > s.h + 40) Object.assign(f, makeHomeSnowFlake(s));
    drawHomeSnowGlyph(ctx, f, s, 1, 0.12 + f.z * 0.6);
  }
  ctx.globalAlpha = 1;
  if (!isLiteMode()) s.raf = requestAnimationFrame(drawLoadingSnow);
}

function startLoadingSnow(layer) {
  const canvas = document.createElement('canvas');
  canvas.className = 'home-snow-layer';
  layer.appendChild(canvas);
  loadingSnow = {
    canvas,
    ctx: canvas.getContext('2d'),
    flakes: [],
    colors: readHomeSnowColors(),
    slow: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    lastFrame: performance.now(),
    raf: 0,
  };
  resizeLoadingSnow();
  window.addEventListener('resize', resizeLoadingSnow);
  loadingSnow.raf = requestAnimationFrame(drawLoadingSnow);
}

/* =========================================================================
   СВЯЗЬ С ЭКРАНОМ ЗАГРУЗКИ
   ========================================================================= */

// Вызывается в момент скрытия экрана: главный экран продолжает с того же места
function finishLoadingBackground() {
  if (loadingSwarm) {
    for (const { flight } of loadingSwarm.knights) {
      if (flight && flight.playState !== 'finished') flight.finish();
    }
    window.removeEventListener('resize', resizeLoadingSwarm);
    adoptLoadingSwarm(loadingSwarm.knights);
    loadingSwarm = null;
  }
  if (loadingSnow) {
    cancelAnimationFrame(loadingSnow.raf);
    window.removeEventListener('resize', resizeLoadingSnow);
    if (adoptLoadingSnow(loadingSnow.flakes)) {
      // Тот же снег уже идёт на главном экране: убираем свой фон и проявляем интерфейс
      loadingSnow.canvas.remove();
      document.getElementById('loadingScreen').classList.add('is-seamless');
      document.querySelectorAll('.home-topbar, .home-center, .home-footer').forEach(el => {
        el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease' });
      });
    }
    loadingSnow = null;
  }
}

(function initLoadingBackground() {
  const layer = document.getElementById('loadingBackdrop');
  if (document.documentElement.dataset.homeBg === 'snow') startLoadingSnow(layer);
  else startLoadingSwarm(layer);
})();
