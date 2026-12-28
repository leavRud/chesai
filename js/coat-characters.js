'use strict';

// Право редактирования привязано к объекту, созданному по описанию, а не к имени.
window.CoatCharacters = (function() {
  const {language: l, owner, active, dialog} = window.Coat;
  const mine = new WeakMap();
  const edit = $id('coatEdit');
  const library = $id('coatLibrary');
  const editor = dialog('coatEditor', l('Свой персонаж', 'My character'));
  const storageKey = kind => `chesai:coat:${owner()}:${kind}`;
  const sameAccount = () => owner() && owner() === getAccount()?.uid;
  function read(kind) {
    if (!sameAccount()) return {};
    try {
      const obj = JSON.parse(localStorage.getItem(storageKey(kind)));
      return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
    } catch { return {}; }
  }
  function write(kind, records) {
    if (!active() || !sameAccount()) return false;
    try {
      localStorage.setItem(storageKey(kind), JSON.stringify(records));
      return true;
    } catch { return false; }
  }
  function register(profile, uid) {
    if (uid && uid === owner()) mine.set(profile, {uid, id:newLocalGameId()});
  }
  function editable(profile) {
    return active() && sameAccount() && mine.get(profile)?.uid === owner() && !charState.fromLink;
  }
  function showEdit(profile) {
    edit.hidden = !editable(profile);
  }
  function renderLibrary() {
    library.replaceChildren();
    library.hidden = true;
    for (const [id, raw] of Object.entries(read('characters'))) {
      if (!raw?.name || !/^[\w-]{1,90}$/.test(id)) continue;
      const profile = normalizeSharedCharacter(raw);
      const uid = owner();
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'char-example-chip';
      btn.textContent = profile.name;
      btn.onclick = () => {
        if (uid !== owner() || !sameAccount()) return;
        const copy = normalizeSharedCharacter(profile);
        mine.set(copy, {uid,id});
        charState.lastInput = null;
        charState.fromLink = false;
        state.character = copy;
        hideModal('characterSetupModal');
        $id('charCardError').classList.add('hidden');
        renderCharacterCard(copy);
        setCharCardLoading(false);
        showModal('characterCardModal');
      };
      if (library.hidden) {
        const heading = document.createElement('div');
        heading.className = 'char-section-title';
        heading.textContent = l('Мои персонажи на этом устройстве','My characters on this device');
        library.append(heading);
        library.hidden = false;
      }
      library.append(btn);
    }
  }

  const fields = [
    ['name',l('Имя','Name'),40], ['shortDescription',l('Описание','Description'),180],
    ['style',l('Стиль игры','Playing style'),320], ['persona',l('Характер','Personality'),500],
    ['tone',l('Манера речи','Tone'),160],
  ];
  const traits = [
    ['aggression',t('Агрессия')], ['caution',t('Осторожность')], ['combination',t('Тактика')],
    ['sacrifice',t('Жертвы')], ['endgame',t('Эндшпиль')], ['emotionality',l('Эмоции','Emotion')],
    ['drawishness',l('Склонность к ничьей','Draw tendency')],
  ];
  const form = document.createElement('form');
  form.className = 'coat-form';
  editor.append(form);
  let original;
  edit.onclick = () => {
    original = state.character;
    if (!editable(original)) return;
    form.innerHTML = fields.map(([id,label,len]) =>
      `<label>${label}<textarea name="${id}" rows="${len>180?3:2}" maxlength="${len}" ${id==='name'?'required':''}></textarea></label>`).join('') +
      traits.map(([id,label]) => `<label>${label}<input type="number" min="0" max="100" required name="${id}"></label>`).join('') +
      `<small>${l('Изменения сохраняются только в этом браузере. Рейтинг и смена состояния сохраняются. Дополнительный запрос ИИ не нужен.',
        'Changes stay in this browser. Rating and phase changes are preserved. No new AI request.')}</small>
       <button class="btn btn-accent" type="submit">${l('Сохранить','Save')}</button><small role="status"></small>`;
    for (const [id] of [...fields,...traits]) {
      const control = form.elements.namedItem(id);
      control.value = original[id] ?? '';
      if (original.chessKnowledge === 'none' && ['combination','endgame','caution','sacrifice'].includes(id)) control.disabled = true;
    }
    editor.showModal();
  };
  form.onsubmit = event => {
    event.preventDefault();
    if (original !== state.character || !editable(original)) { editor.close(); return; }
    const patch = Object.fromEntries(new FormData(form));
    const status = form.querySelector('[role=status]');
    if (!patch.name.trim()) { status.textContent = l('Укажи имя','Enter a name'); return; }
    // Нормализация создаёт копию без старой ссылки, исходная карточка не меняется.
    const copy = normalizeSharedCharacter({...original, ...patch});
    const identity = mine.get(original);
    const records = read('characters');
    records[identity.id] = copy;
    if (!write('characters', records)) {
      status.textContent = l('Не удалось сохранить в браузере.', 'Browser storage unavailable.');
      return;
    }
    mine.set(copy, identity);
    state.character = copy;
    renderCharacterCard(copy);
    editor.close();
  };
  editor.onclose = () => { original = null; form.replaceChildren(); };

  function identity(c) {
    const local = mine.get(c);
    if (local) return local.uid === owner() ? `local:${local.id}` : null;
    if (typeof c?.name !== 'string') return null;
    return c.shareId ? `shared:${c.shareId}` : `name:${c.name.trim().toLowerCase()}`;
  }
  // Идентификатор личной карточки не должен попасть в публичную ссылку или PGN.
  function localId(c) { return mine.get(c)?.id; }
  function resume(c, draft) {
    if (c && draft.owner === owner() && draft.coatId && Object.hasOwn(read('characters'), draft.coatId)) {
      mine.set(c, {uid: owner(), id: draft.coatId});
    }
  }
  const score = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;
  function remember(rec) {
    if (!active() || !sameAccount() || (rec.uid && rec.uid !== owner()) || !['win','loss','draw'].includes(rec.result)) return;
    const id = identity(rec.character);
    if (!id) return;
    const records = read('memory'), prev = records[id] || {};
    const game = rec.api_game_id || rec.id;
    if (!game || prev.game === game) return;
    records[id] = {
      win:score(prev.win) + Number(rec.result==='win'),
      loss:score(prev.loss) + Number(rec.result==='loss'),
      draw:score(prev.draw) + Number(rec.result==='draw'),
      last:rec.result, moves:score(rec.moves), game,
    };
    write('memory',records);
  }
  function memory(c) {
    if (!active() || !sameAccount()) return '';
    const data = read('memory')[identity(c)];
    if (!data || !['win','loss','draw'].includes(data.last)) return '';
    const last = {win:'ты проиграл', loss:'ты выиграл', draw:'ничья'}[data.last];
    return ` Ваши встречи: побед у тебя ${score(data.loss)}, у игрока ${score(data.win)}, ничьих ${score(data.draw)}. В прошлый раз ${last}, ходов ${score(data.moves)}. Можешь вспомнить это, не выдумывай подробности.`;
  }
  function refresh() {
    showEdit(state.character);
    if (editor.open && !editable(original)) editor.close();
    if (!$id('characterSetupModal').classList.contains('hidden')) renderLibrary();
  }
  return {register,showEdit,renderLibrary,remember,memory,refresh,localId,resume};
})();
