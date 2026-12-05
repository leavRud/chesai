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
