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
