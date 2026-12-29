'use strict';

const IS_VK = sessionStorage.getItem('chessIsVk') === '1' ||
  new URLSearchParams(location.search).get('vk_app_id') === '54890301';

window.CoatPage = (() => {
  const {language: L, sets, sounds, colors, suiteSounds, path, validated} = Coat;
  if (uiLang === 'en') {
    document.title = 'Knight in a coat — Chesai';
    document.querySelectorAll('[data-en]').forEach(el => {el.textContent = el.dataset.en;});
    $id('soundPack').setAttribute('aria-label','Game sounds');
  }
  const still = state.settings.liteMode || localStorage.getItem('chess_liteMode') === '1' ||
    matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fields = {
    board: [L('Доска','Board'),sets], pieces: [L('Фигуры','Pieces'),sets],
    frame: [L('Рамка','Frame'),sets], color: [L('Цвет ника','Name color'),colors],
  };
  const draftFor = id => validated({board:id, pieces:id, frame:id, sound:suiteSounds[id]});
  let draft = draftFor('coat'), account = null, member = false;
  const standard = L('Стандарт','Standard');
  const controls = $id('choices');
  const info = $id('saveInfo');
  const save = document.querySelector('[data-save]');
  const month = document.querySelector('.coat-month');
  const theater = $id('theater');
  const listen = $id('listen');
  const sides = [...theater.querySelectorAll('[data-result]')];
  const pack = $id('soundPack');
  function options(select, choices) {
    for (const [id,label] of Object.entries(choices)) {
      select.add(new Option(Array.isArray(label) ? label[2] : label, id));
    }
    select.add(new Option(standard, ''));
  }
  options(pack,sounds);
  for (const [key,[name,choices]] of Object.entries(fields)) {
    const label = document.createElement('label');
    const select = document.createElement('select');
    select.dataset.option = key;
    options(select,choices);
    label.append(name,select);
    controls.append(label);
  }
  const suites = document.querySelector('.coat-sets');
  for (const id of ['coat','space','paper','mine']) {
    const button = document.createElement('button');
    button.dataset.suite = id;
    button.title = sets[id];
    button.setAttribute('aria-label',sets[id]);
    button.style.backgroundImage = 'url("'+path(id,'board.webp')+'")';
    const img = new Image();
    img.src = path(id,'wN.svg');
    img.alt = '';
    button.append(img);
    suites.append(button);
  }

  // Обе позиции показаны со стороны белых. Не затрагиваем историю или состояние игры.
  const demos = {
    win: ['e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5', 'Bxd1 Bxf7+ Ke7 Nd5#'],
    lose: ['e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7', 'Qxg2 Rf1 Qxe4+ Be2 Nf3#'],
  };
  function position(line) {
    const chess = new Chess();
    for (const san of line.split(' ')) chess.move(san);
    return chess;
  }
  const sample = position('e4 e5 Nf3 Nc6 Bc4 Bc5 Nc3 Nf6');
  const index = sq => (8-Number(sq[1]))*8 + sq.charCodeAt(0)-97;
  function paint(board, chess, move) {
    const pieces = chess.board().flat();
    if (draft.board) board.style.backgroundImage = 'url("'+path(draft.board,'board.webp')+'")';
    else board.removeAttribute('style');
    const from = move && index(move.from), to = move && index(move.to);
    // Сохраняем элементы при смене темы, чтобы не прервать ходы коней.
    if (chess === sample && board.children.length) {
      pieces.forEach((piece,i) => {
        if (!piece) return;
        const code = piece.color + piece.type.toUpperCase();
        board.children[i].firstChild.src = draft.pieces ? path(draft.pieces,code+'.svg') : buildPieceSvg(code);
      });
      return;
    }
    board.replaceChildren(...pieces.map((piece,i) => {
      const cell = document.createElement('span');
      if (i===from || i===to) cell.className = 'last';
      if (piece) {
        const code = piece.color + piece.type.toUpperCase();
        const img = new Image();
        img.alt = '';
        img.src = draft.pieces ? path(draft.pieces,code+'.svg') : buildPieceSvg(code);
        cell.append(img);
      }
      return cell;
    }));
    if (move && !still) {
      const moving = board.children[to].firstChild;
      const x = (from%8 - to%8)*100, y = (Math.floor(from/8)-Math.floor(to/8))*100;
      moving.animate([{transform:'translate('+x+'%, '+y+'%)'}, {transform:'none'}], {duration:255,easing:'ease-out'});
    }
  }
  function appearance() {
    paint($id('sampleBoard'),sample);
    const suite = [...suites.children].find(btn => ['board','pieces','frame'].every(k => draft[k]===btn.dataset.suite));
    for (const button of suites.children) button.setAttribute('aria-pressed',String(button===suite));
    $id('lookName').textContent = suite?.title || (draft.board || draft.pieces || draft.frame ? L('Свой набор','Custom') : standard);
    document.querySelectorAll('[data-option]').forEach(el => {el.value=draft[el.dataset.option];});
    const user = getAccount();
    const profile = account && account===user?.uid ? user : null;
    const face = document.querySelector('.coat-face');
    paintAvatar(face,{avatar:profile?.avatar || '♞'});
    face.style.setProperty('--preview-frame',draft.frame ?
      'url("'+path(draft.frame,still ? 'still.svg' : 'frame.svg')+'")' : 'none');
    $id('nickname').textContent = profile?.name || L('Игрок','Player');
    $id('nickname').style.color = colors[draft.color]?.[0] || '';
    save.hidden = !member;
    info.textContent = member ? L('Настройки сохраняются в этом браузере.','Settings are local to this browser.') :
      L('Примеряй бесплатно. Для игры с этим оформлением нужна подписка.','Try for free. Subscribe to use in games.');
  }
  function sync() {
    if (account===Coat.owner() && member===Coat.active()) return;
    const changed = account && account!==Coat.owner();
    if (changed) draft = draftFor('coat');
    account=Coat.owner();
    member=Coat.active();
    if (member && localStorage.getItem('chesai:coat:'+account)) draft=Coat.read();
    month.open=false;
    month.hidden=!member;
    month.querySelector('div').replaceChildren();
    if (changed || member) closePlayer();
    appearance();
  }
  month.ontoggle = () => {if (month.open) Coat.monthly(month.querySelector('div'));};
  $id('mix').onclick = () => {
    controls.hidden=!controls.hidden;
    $id('mix').setAttribute('aria-expanded',String(!controls.hidden));
    $id('mix').textContent=controls.hidden ? L('Настроить','Customize') : L('Свернуть','Collapse');
  };
  function change(next, field) {
    const restart = !theater.hidden && field==='sound' && draft.sound!==next.sound;
    if (!theater.hidden && (!field || field==='board')) {
      stop();
      status.textContent='';
      control.textContent=L('Прослушать','Play');
      for (const id of Object.keys(demos)) scenes[id]={chess:position(demos[id][0])};
    }
    draft=next;
    appearance();
    if (restart) play(selected);
    else if (!theater.hidden) drawScenes();
  }
  suites.onclick = e => {
    const id=e.target.closest('button')?.dataset.suite;
    if (id) change({...draftFor(id),color:draft.color});
  };
  document.querySelectorAll('[data-option]').forEach(el => {
    el.onchange=() => change({...draft,[el.dataset.option]:el.value},el.dataset.option);
  });
  document.querySelector('[data-reset]').onclick=()=>change(validated({}));
  save.onclick=()=>{
    info.textContent = Coat.store(draft) ? L('Сохранено. Можно вернуться к игре.','Saved. Return to your game.') :
      L('Не удалось сохранить. Проверь подписку и доступ к памяти браузера.','Could not save. Check subscription and browser storage.');
  };

  let audio, source, gain, run=0, selected='win', playing=false;
  const cache = new Map(), scenes = {};
  const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
  const status = $id('playStatus');
  const control = $id('replay');
  const titles = {move:L('Ход','Move'),capture:L('Взятие','Capture'),check:L('Шах','Check'),win:L('Победа','Victory'),lose:L('Поражение','Defeat')};
  const volume=$id('volume');
  volume.value=state.settings.volume || 65;
  volume.oninput=()=>{ if (gain) gain.gain.value=volume.valueAsNumber/100; };
  function drawScenes() {
    for (const side of sides) {
      const result = side.dataset.result;
      const {chess,move} = scenes[result];
      side.setAttribute('aria-pressed',String(result===selected));
      paint(side.querySelector('.coat-preview'),chess,move);
      side.querySelector('small').textContent=move?.san || (result==='win' ? L('Мат Легаля','Légal’s mate') : L('Ловушка Блэкберна','Blackburne trap'));
    }
  }
  function stop() {
    run++;
    if (source) source.stop();
    source=null;
    playing=false;
    control.textContent=L('Повторить','Replay');
  }
  function closePlayer() {
    stop();
    theater.hidden=true;
    listen.setAttribute('aria-expanded','false');
    listen.textContent=L('Прослушать звуки','Listen to sounds');
  }
  function recording(kind) {
    const url = Coat.recording(draft.sound,kind);
    if (!cache.has(url)) {
      const download = fetch(url).then(response => {
        if (!response.ok) throw new Error('Audio unavailable');
        return response.arrayBuffer();
      }).then(data => audio.decodeAudioData(data));
      cache.set(url,download);
      download.catch(()=>cache.delete(url));
    }
    return cache.get(url);
  }
  async function play(result) {
    stop();
    const token=run;
    selected=result;
    playing=true;
    theater.hidden=false;
    listen.setAttribute('aria-expanded','true');
    listen.textContent=L('Скрыть доски','Hide boards');
    control.textContent=L('Остановить','Stop');
    status.textContent=L('Загрузка…','Loading…');
    for (const id of Object.keys(demos)) scenes[id]={chess:position(demos[id][0])};
    drawScenes();
    const scene=scenes[result];
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      const clips={};
      const events=['move','capture','check',result];
      await Promise.all([audio.resume(),wait(400),...events.map(async kind=>{clips[kind]=await recording(kind);})]);
      for (const san of demos[result][1].split(' ')) {
        if (token!==run) return;
        scene.move=scene.chess.move(san);
        drawScenes();
        const kind=scene.chess.in_checkmate() ? result : scene.chess.in_check() ? 'check' :
          scene.move.captured ? 'capture' : 'move';
        status.textContent=titles[kind]+' · '+scene.move.san;
        source=audio.createBufferSource();
        source.buffer=clips[kind];
        gain=audio.createGain();
        gain.gain.value=volume.valueAsNumber/100;
        source.connect(gain).connect(audio.destination);
        const ended=new Promise(resolve=>{source.onended=resolve;});
        // У длинного эха в Стандарт+ первая секунда почти беззвучна.
        const offset = draft.sound==='plus' && kind==='lose' ? 1.32 : 0;
        const duration = Math.min(3.2,source.buffer.duration-offset);
        if (source.buffer.duration-offset > duration) {
          const fade=audio.createGain();
          source.disconnect();
          source.connect(fade).connect(gain);
          const end=audio.currentTime+duration;
          fade.gain.setValueAtTime(1,end-.4);
          fade.gain.linearRampToValueAtTime(0,end);
        }
        source.start(0,offset,duration);
        await Promise.all([ended,wait(460)]);
        if (token!==run) return;
        source=null;
        await wait(140);
      }
      if (token===run) stop();
    } catch {
      if (token!==run) return;
      stop();
      status.textContent=L('Не удалось проиграть звук. Повтори попытку.','Playback failed. Please retry.');
    }
  }
  listen.onclick=()=>{
    if (!theater.hidden) return closePlayer();
    play('win');
    $id('sounds').scrollIntoView({block:'start'});
  };
  for (const side of sides) side.onclick=()=>play(side.dataset.result);
  control.onclick=()=>{
    if (!playing) return play(selected);
    stop();
    status.textContent=L('Остановлено','Stopped');
  };
  window.addEventListener('pagehide',closePlayer);
  function setupMotion() {
    if (still || !window.IntersectionObserver || !Element.prototype.animate) return;
    const mode = new URLSearchParams(location.search).get('motion');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const board = $id('sampleBoard');
    const animated = new Set();
    function animate(el, frames, duration, delay=0, easing='cubic-bezier(.22,.72,.24,1)') {
      const effect = el.animate(frames, {duration, delay, fill:'backwards', easing});
      animated.add(effect);
      effect.oncancel = effect.onfinish = () => animated.delete(effect);
    }
    function finish() {
      observer.disconnect();
      window.removeEventListener('scroll', trackDirection);
      board.classList.remove('knight-ready');
      animated.forEach(effect => effect.cancel());
    }
    const visibleLines = new Set();
    let turningPoint = scrollY, direction = 0;
    function glint(line) {
      line.getAnimations().forEach(effect => effect.cancel());
      line.style.transformOrigin = direction < 0 ? 'right' : 'left';
      animate(line, [
        {transform:'scaleX(0)',opacity:0},
        {transform:'scaleX(.55)',opacity:.85,offset:.46},
        {transform:'scaleX(1)',opacity:0}
      ], 1050);
    }
    function trackDirection() {
      const delta = scrollY-turningPoint;
      if (direction*delta>0) turningPoint = scrollY;
      else if (Math.abs(delta)>50) {
        const previous=direction;
        direction=Math.sign(delta);
        turningPoint=scrollY;
        if (previous) visibleLines.forEach(glint);
      }
    }
    const observer = new IntersectionObserver(entries => {
      for (const {target, isIntersecting, intersectionRatio} of entries) {
        if (target.classList.contains('section-glint')) {
          if (!isIntersecting) visibleLines.delete(target);
          else if (!visibleLines.has(target)) {
            visibleLines.add(target);
            glint(target);
          }
          continue;
        }
        if (!isIntersecting || intersectionRatio < .35) continue;
        observer.unobserve(target);
        if (reduced.matches) return finish();
        if (target === board) {
          board.classList.remove('knight-ready');
          for (const [square, start, delay] of [
            ['c3','translate(-100%, 200%)',1350],
            ['f6','translate(100%, -200%)',2800],
          ]) {
            const knight = board.children[index(square)]?.firstChild;
            if (knight) animate(knight, [{transform:start},{transform:'none'}], 1000, delay, 'cubic-bezier(.4,0,.2,1)');
          }
        } else if (mode === 'focus') {
          animate(target, [{opacity:.62,transform:'translateY(9px)'},{opacity:1,transform:'none'}], 480);
        }
      }
    }, {threshold:[0,.35], rootMargin:'-60px 0px'});
    if (mode !== 'focus') {
      // До начала анимации кони стоят на b1 и g8.
      board.classList.add('knight-ready');
      observer.observe(board);
    }
    const sections = mode === 'focus' ? '.sound-head, #features article' : '.sound-head, #features h2';
    document.querySelectorAll(sections).forEach(el => {
      if (mode === 'focus') return observer.observe(el);
      const line = document.createElement('span');
      line.className='section-glint';
      line.setAttribute('aria-hidden','true');
      el.prepend(line);
      observer.observe(line);
    });
    window.addEventListener('scroll',trackDirection,{passive:true});
    reduced.addEventListener('change', e => { if (e.matches) finish(); });
  }
  appearance();
  sync();
  setupMotion();
  return {sync};
})();
