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
  const names = Object.keys(sets);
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
    wood: language('Мягкое дерево', 'Soft wood'),
    felt: language('Фетр', 'Felt'),
    glass: language('Стекло', 'Glass'),
    pop: language('Пузырёк', 'Bubble'),
  };
  const path = (id, file) => `assests/coat/${id}/${file}`;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  let userId = null, expiry = 0, version = 0, timer;
  let applied = {}, draft = {};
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
    if (!active() || userId !== getAccount()?.uid) return false;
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

  const modal = dialog('coatPanel', t('Конь в пальто'));
  const area = document.createElement('div');
  modal.append(area);
  const fields = {
    board: [language('Доска','Board'), sets],
    pieces: [language('Фигуры','Pieces'), sets],
    frame: [language('Рамка','Frame'), sets],
    color: [language('Цвет ника','Name color'), colors],
    sound: [language('Звуки игры','Game sounds'), sounds],
  };
  function render() {
    const acc = getAccount();
    const available = active() && userId === acc?.uid;
    const status = available ? language('Выбор сохранится в этом браузере.', 'Saved in this browser.')
      : language('Примерка бесплатна. Применение в партии откроется с подпиской.', 'Preview for free. Applying styles requires a subscription.');
    let squares = '';
    for (const code of 'r.bqk..rpppp.ppp..n..n....b.p.....B.P.....N..N..PPPP.PPPR.BQK..R') {
      if (code === '.') { squares += '<span></span>'; continue; }
      const piece = (code === code.toUpperCase() ? 'w' : 'b') + code.toUpperCase();
      const src = draft.pieces ? path(draft.pieces, piece + '.svg') : buildPieceSvg(piece);
      squares += `<img src="${src}" alt="">`;
    }
    const board = draft.board ? `style="background-image:url('${path(draft.board, 'board.webp')}')"` : '';
    const options = Object.entries(fields).map(([field,[title,values]]) => {
      const items = Object.entries(values).map(([id,label]) =>
        `<option value="${id}" ${id === draft[field] ? 'selected' : ''}>${Array.isArray(label) ? label[2] : label}</option>`).join('');
      return `<label>${title}<select data-option="${field}"><option value="">${language('Обычный стиль','Standard')}</option>${items}</select></label>`;
    }).join('');
    area.innerHTML = `<div class="coat-layout"><div><div class="coat-preview" ${board}>${squares}</div>
      <div class="coat-person"><span class="coat-face"></span><strong>${escapeHtml(acc?.name || t('Игрок'))}</strong></div></div>
      <div class="coat-form"><div class="coat-sets">${names.map(id => `<button type="button" data-suite="${id}" title="${sets[id]}"
        aria-label="${sets[id]}" aria-pressed="${['board','pieces','frame'].every(k => draft[k] === id)}"
        style="background-image:url('${path(id,'board.webp')}')"><img src="${path(id,'wN.svg')}" alt=""></button>`).join('')}</div>
      ${options}<small>${status}</small>
      <div class="coat-actions"><button type="button" class="btn btn-ghost" data-reset>${language('Стандарт','Reset')}</button>
      <button type="button" class="btn btn-ghost" data-member>${language('Подписка','Subscription')}</button>
      ${available ? `<button type="button" class="btn btn-accent" data-save>${language('Применить','Apply')}</button>` : ''}</div>
      </div></div>
      ${available ? `<details class="coat-month"><summary>${language('Итоги месяца','Monthly recap')}</summary><div></div></details>` : ''}`;
    const face = area.querySelector('.coat-face');
    paintAvatar(face, {avatar:acc?.avatar || '♞'});
    if (draft.frame) {
      const still = reduced.matches || state.settings.liteMode;
      face.style.setProperty('--preview-frame', `url("${path(draft.frame, still ? 'still.svg' : 'frame.svg')}")`);
    }
    area.querySelector('strong').style.color = colors[draft.color]?.[0] || '';
    const details = area.querySelector('details');
    if (details) details.ontoggle = () => { if (details.open) monthly(details.querySelector('div')); };
  }
  area.addEventListener('change', e => {
    const field = e.target.dataset.option;
    if (!Object.hasOwn(fields, field)) return;
    draft[field] = e.target.value;
    if (field === 'sound' && isSoundKindEnabled('move')) {
      if (!playMove(clamp(state.settings.volume/100, 0, 1), draft.sound)) {
        const sample = getSoundTemplate(soundKey('move', draft.sound))?.cloneNode(true);
        if (sample) {
          sample.volume = clamp(state.settings.volume/100, 0, 1);
          sample.play().catch(() => {});
        }
      }
    }
    render();
    area.querySelector(`[data-option="${field}"]`).focus({preventScroll:true});
  });
  area.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const id = btn.dataset.suite;
    if (btn.hasAttribute('data-member')) { modal.close(); window.Membership.open(); return; }
    if (Object.hasOwn(sets, id)) Object.assign(draft, {board:id, pieces:id, frame:id, sound:suiteSounds[id]});
    else if (btn.hasAttribute('data-reset')) draft = validated({});
    else if (btn.hasAttribute('data-save')) {
      if (store(draft)) modal.close();
      return;
    } else return;
    render();
    area.querySelector(id ? `[data-suite="${id}"]` : '[data-reset]').focus({preventScroll:true});
  });
  document.querySelectorAll('[data-coat-open]').forEach(btn => btn.addEventListener('click', () => {
    draft = active() ? {...applied} : validated({board:'space',pieces:'space',frame:'space',sound:suiteSounds.space});
    render();
    modal.showModal();
  }));

  async function monthly(box) {
    const uid = userId;
    if (!active() || uid !== getAccount()?.uid) return;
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
    const changed = uid !== userId;
    userId = uid;
    expiry = until;
    applied = active() ? read() : validated({});
    if (active()) timer = setTimeout(() => {
      applyAccess(userId,expiry);
      if (!active() && userId) check(userId, ++version);
    }, Math.min(2147483647, Math.max(1,expiry-Date.now())));
    redraw();
    if (modal.open) {
      if (changed) modal.close();
      else if (!active()) { draft = validated({}); render(); }
      else if (!area.querySelector('[data-save]')) render();
    }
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
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && userId) check(userId,++version);
  });
  return {
    active, owner: () => userId, dialog, language, piece, playMove, soundKey,
    until: () => expiry, refresh: () => userId && check(userId,++version),
    hasFrame: () => active() && !!applied.frame,
    useStandardBoard: () => { if (active()) store({...applied, board:'', pieces:''}); },
  };
})();
