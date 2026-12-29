'use strict';

// Короткая строка для списка. В карточке сохраняется полное описание.
function characterTeaser(preset, text) {
  const lines = {
    'checkers-granny': t('Уверена, что вы играете в шашки.'),
    'dummies-book': t('Читает самоучитель прямо за доской.'),
    colonel: t('Зовёт ферзя генералом и командует пешками.'),
    'computer-87': t('Перегревается после 20-го хода.'),
    cheater: t('Каждые три хода теряет связь с движком.'),
  };
  return lines[preset.id] || text.shortDescription;
}

const favoritesKey = () => 'chesai:favorites:v1:' + (localGameOwner || 'guest');
function readFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(favoritesKey()) || '[]');
    if (!Array.isArray(saved)) return [];
    return saved.filter(item => item?.name && typeof item.name === 'string').map(item =>
      normalizeSharedCharacter(item, SHARE_ID_RE.test(item.shareId) ? item.shareId : undefined));
  } catch { return []; }
}

// Одинаковые имена могут иметь разные стили и дебюты. Ссылка не меняет профиль.
function favoriteIdentity(profile) {
  return JSON.stringify(characterShareProfile(normalizeSharedCharacter(profile)));
}

function syncFavoriteButton(profile) {
  const button = $id('charFavorite');
  const key = favoriteIdentity(profile);
  const saved = readFavorites().some(item => favoriteIdentity(item) === key);
  button.setAttribute('aria-pressed', String(saved));
  button.title = saved ? t('Убрать из избранного') : t('В избранное');
  button.setAttribute('aria-label', button.title);
}

function toggleFavorite(profile) {
  const list = readFavorites();
  const key = favoriteIdentity(profile);
  const index = list.findIndex(item => favoriteIdentity(item) === key);
  if (index >= 0) list.splice(index, 1);
  else list.unshift(profile);
  try {
    localStorage.setItem(favoritesKey(), JSON.stringify(list));
  } catch {
    showToast(t('Не удалось сохранить избранное в этом браузере.'));
    return false;
  }
  showToast(index >= 0 ? t('Убрано из избранного') : t('Добавлено в избранное'));
  return true;
}

function renderFavorites() {
  const list = readFavorites();
  const box = $id('favoriteList');
  const hint = $id('favoriteHint');
  hint.textContent = list.length
    ? t('Сохранено в этом браузере. Откройте карточку, чтобы сыграть.')
    : t('Нажмите звезду в карточке соперника, чтобы сохранить его здесь.');
  box.replaceChildren();
  list.forEach((profile, index) => {
    const row = document.createElement('div');
    row.className = 'favorite-row';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'char-preset-card';
    open.innerHTML = '<strong class="char-preset-name"></strong><span class="char-preset-desc"></span>' +
      '<span class="char-preset-elo">' + presetEloHtml(profile) + '</span>';
    open.querySelector('strong').textContent = profile.name;
    open.querySelector('.char-preset-desc').textContent = profile.shortDescription;
    open.onclick = () => openSavedCharacter(profile);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'favorite-toggle';
    remove.innerHTML = achievementIconSvg('star');
    remove.setAttribute('aria-pressed', 'true');
    remove.title = t('Убрать из избранного');
    remove.setAttribute('aria-label', remove.title + ' · ' + profile.name);
    remove.onclick = () => {
      if (!toggleFavorite(profile)) return;
      renderFavorites();
      (box.children[index]?.lastElementChild || box.lastElementChild?.lastElementChild ||
        document.querySelector('.char-tab.is-active')).focus();
    };
    row.append(open, remove);
    box.append(row);
  });
}

$id('charFavorite').onclick = () => {
  if (state.character && toggleFavorite(state.character)) syncFavoriteButton(state.character);
};
$id('homeFavorites').onclick = () => openCharacterSetup({ tab: 'favorites' });

function localCharacterDay(now) {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;
}
// Ограничение относится только к главной. Проверяем и смену силы по ходу партии.
function dailyEligible(profile) {
  const inRange = elo => Number.isFinite(elo) && elo >= 400 && elo <= 1400;
  return inRange(profile?.elo) && (!profile.shift || inRange(profile.shift.elo));
}

// Ключ каталога или id готового соперника. Реплики придуманы для приглашения
// на партию и не меняют профиль, который игрок может сохранить в избранное.
const dailyRoster = [
  ['барон мюнхгаузен', 'Однажды я поставил мат за полхода. Вторую половину оставил вам.', 'I once gave mate in half a move. I saved the other half for you.'],
  ['кот в сапогах', 'Конь без защиты? Берите, берите. Я даже отвернусь.', 'An undefended knight? Go on, take it. I’ll even look away.'],
  ['безумный шляпник', 'Чай будете? А вилку на короля и ферзя?', 'Tea? Or would you prefer a fork on your king and queen?'],
  ['баба яга', 'Избушка, избушка, встань ко мне передом, а к нему слоном!', 'Little hut, turn your front to me and point your bishop at my guest!'],
  ['checkers-granny', 'Милок, а если я твоего коня перепрыгну, мне его забирать?', 'Dear, if I jump over your knight, do I get to keep it?'],
  ['д артаньян', 'В полдень у меня дуэль с вашим конём. Ферзь свободен в час?', 'I’m duelling your knight at noon. Is your queen free at one?'],
  ['остап бендер', 'Предлагаю честный обмен. Вы мне ладью, я вам секрет успеха.', 'A fair trade. Your rook for the secret of my success.'],
  ['кощей бессмертный', 'Игла в яйце, яйцо в утке… А короля-то я куда спрятал?', 'Needle in the egg, egg in the duck… Now where did I hide my king?'],
  ['алиса в стране чудес', 'Если я дойду до края и стану королевой, кто будет двигать меня?', 'If I reach the edge and become a queen, who gets to move me?'],
  ['портос', 'Я вывел ферзя, чтобы вы полюбовались. Зачем же сразу пешкой?', 'I brought my queen out for you to admire. Must you poke her with a pawn?'],
  ['чеширский кот', 'Сейчас исчезнет мой слон. А шах, боюсь, останется.', 'My bishop is about to disappear. The check, I’m afraid, will stay.'],
  ['дон кихот', 'Санчо, седлай коня! Видишь две мельницы по углам?', 'Saddle up, Sancho! See those two windmills in the corners?'],
  ['дракула', 'Какой уютный замок. Не пригласите моего слона войти?', 'What a charming castle. Won’t you invite my bishop in?'],
  ['dummies-book', 'Подожди ставить мат, я ещё не дочитал, как от него спасаться!', 'Hold that checkmate! I haven’t finished the chapter on escaping it!'],
  ['робин гуд', 'Зачем вашему королю две ладьи? У моих пешек ни одной.', 'Why does your king need two rooks? My pawns haven’t got a single one.'],
  ['красная шапочка', 'Бабушка, а почему у тебя такой длинный ход по диагонали?', 'Grandma, what a long diagonal you have!'],
  ['наполеон бонапарт', 'Шестьдесят четыре клетки? А карту покрупнее вы не нашли?', 'Sixty-four squares? Haven’t you got a bigger map?'],
  ['том сойер', 'Спорим, ты за три хода не расчистишь дорогу моей ладье?', 'Bet you can’t clear a path for my rook in three moves.'],
  ['капитан крюк', 'Кто завёл шахматные часы?! Немедленно остановите это тиканье!', 'Who started the chess clock?! Stop that ticking at once!'],
  ['санчо панса', 'За подвиг мне обещали остров. А за ничью хоть ужин дадут?', 'I was promised an island for a heroic deed. Would a draw earn me dinner?'],
  ['colonel', 'Рядовой, почему ферзь без охраны? Как это «сам пошёл»?!', 'Private, why is the queen unguarded? What do you mean, she marched off?!'],
  ['гекльберри финн', 'Видишь эту линию? Я по ней на ладье до самого короля доплыву.', 'See that open file? I’ll sail my rook right up to your king.'],
  ['мисс марпл', 'Пешка простояла здесь всю партию. Почему вы двинули её именно сейчас?', 'That pawn sat still all game. Why move it just now?'],
  ['кот бегемот', 'У вас было две ладьи? Странно. В моих лапах всего одна.', 'You had two rooks? How odd. I’ve only got one in my paws.'],
].map(([key, ru, en]) => {
  const preset = PRESET_CHARACTERS.find(item => item.id === key);
  const entry = preset ? { preset } : DAILY_CATALOG.find(item => item.key === key);
  return entry && { ...entry, line: uiLang === 'en' ? '“' + en + '”' : '«' + ru + '»' };
}).filter(item => item && dailyEligible(item.preset || item.profile));

function dailyChoice(day) {
  const offset = day - Date.UTC(2026, 11, 29) / 86400000;
  const n = dailyRoster.length;
  return dailyRoster[((offset % n) + n) % n];
}

window.CharacterLibrary = (() => {
  const card = $id('dailyCharacter');
  const dismissKey = 'chesai:daily:hidden';
  let today, refreshTimer, hiddenDay;
  function paint(profile, icon, line) {
    $id('dailyName').textContent = profile.name + ' · ≈' + profile.elo;
    $id('dailyLine').textContent = line || profile.shortDescription;
    card.querySelector('.daily-icon').innerHTML = achievementIconSvg(icon);
    $id('dailyOpen').onclick = () => openSavedCharacter(profile, { fromHome: true });
  }
  function displayCard() {
    try { hiddenDay = localStorage.getItem(dismissKey) || hiddenDay; } catch { /* только этот сеанс */ }
    card.hidden = hiddenDay === String(today);
  }
  function refreshDay() {
    const now = new Date();
    const day = localCharacterDay(now);
    clearTimeout(refreshTimer);
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    refreshTimer = setTimeout(refreshDay, midnight - now + 100);
    if (day === today) return;
    today = day;
    const { preset, key, profile, en, line } = dailyChoice(day);
    displayCard();
    if (preset) {
      paint(presetCharacterProfile(preset), preset.icon, line);
      return;
    }
    const show = raw => {
      const localized = uiLang === 'en' ? { ...raw, ...en } : raw;
      paint(normalizeCharacterProfile(localized, { type: 'name', value: localized.name }), 'masks-theater', line);
    };
    show(profile);
    if (card.hidden) return;
    // Публичный каталог не даёт клиенту доступ к кэшу личных запросов.
    // На локальном предпросмотре без локального Supabase используем снимок seed.
    const localHosts = ['localhost', '127.0.0.1', '[::1]'];
    if (location.protocol === 'file:' ||
      (localHosts.includes(location.hostname) && !localHosts.includes(new URL(SUPABASE_URL).hostname))) return;
    sb.from('daily_characters').select('profile').eq('name_key', key).maybeSingle()
      .then(({data, error}) => {
        const fresh = data?.profile;
        if (!error && today === day && fresh?.name === profile.name && dailyEligible(fresh)) show(fresh);
      }, () => { /* офлайн остаётся локальный профиль */ });
  }
  $id('dailyDismiss').onclick = () => {
    hiddenDay = String(today);
    try { localStorage.setItem(dismissKey, hiddenDay); } catch { /* до обновления страницы */ }
    card.hidden = true;
    $id('homePlayText').focus({ preventScroll: true });
  };
  function refresh() {
    $id('charGuestNote').hidden = chatSignedIn || charState.activeTab === 'favorites';
    $id('charCardGuest').hidden = chatSignedIn;
    if (charState.activeTab === 'favorites') renderFavorites();
    if (state.character) syncFavoriteButton(state.character);
  }
  window.addEventListener('storage', e => {
    if (e.key === favoritesKey()) refresh();
    if (e.key === dismissKey) displayCard();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshDay(); });
  refreshDay();
  return { refresh };
})();
