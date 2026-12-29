// Правая боковая панель: стек навигации и меню.
'use strict';

/* =========================================================================
   ПРАВАЯ БОКОВАЯ ПАНЕЛЬ (SIDE PANEL) — ЕДИНАЯ СИСТЕМА НАВИГАЦИИ
   -------------------------------------------------------------------------
   Вся навигация приложения (Профиль / Настройки / Достижения / Статистика /
   О приложении) проходит через один navigation stack, а не через набор
   независимых пар open.../close... и showModal()/hideModal() для каждого
   раздела. Кнопка "Назад" ничего не угадывает — она просто снимает верхний
   элемент стека. Экран, соответствующий текущему верхнему элементу стека,
   получает класс .is-active; все остальные .side-view скрыты (display:none).
   ========================================================================= */
const SIDE_VIEWS = ['menu', 'profile', 'profile-edit', 'settings', 'membership', 'games', 'achievements', 'stats', 'about', 'faq'];
const SIDE_VIEW_TITLES = {
  menu: '',
  games: t('Мои партии'),
  profile: t('Профиль'),
  'profile-edit': t('Редактирование'),
  settings: t('Настройки'),
  membership: t('Конь в пальто'),
  achievements: t('Достижения'),
  stats: t('Статистика'),
  about: t('О приложении'),
  faq: t('Частые вопросы'),
};

const navigationState = { stack: ['menu'] };

// Иконки рисуем линией одной толщины: текстовые «✕» и «←» в разных шрифтах
// выходят разного размера и съезжают с центра кружка.
const MENU_CLOSE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const MENU_BACK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';

function getCurrentView() {
  return navigationState.stack[navigationState.stack.length - 1];
}

// Применяет текущий верхний view стека к DOM: показывает нужный .side-view,
// обновляет заголовок и кнопку "Назад/Закрыть", и вызывает hook раздела
// (заполнение реальными данными — профиль/статистика/достижения).
function renderSideView() {
  const view = getCurrentView();
  const panel = document.querySelector('.settings-panel');
  if (panel) {
    panel.classList.toggle('panel-expanded', view === 'achievements');
  }
  document.querySelectorAll('.side-view').forEach(el => {
    el.classList.toggle('is-active', el.id === `view-${view}`);
  });

  const titleEl = $id('sidePanelTitle');
  if (titleEl) titleEl.textContent = SIDE_VIEW_TITLES[view] || '';

  const backBtn = $id('menuBackBtn');
  if (backBtn) {
    if ($id('menuOverlay').classList.contains('open')) backBtn.focus({ preventScroll: true });
    const isRoot = navigationState.stack.length <= 1;
    backBtn.innerHTML = isRoot ? MENU_CLOSE_ICON : MENU_BACK_ICON;
    backBtn.setAttribute('aria-label', isRoot ? t('Закрыть') : t('Назад'));
  }

  if (view === 'menu') renderMenuProfile();
  else if (view === 'profile') renderProfileView();
  else if (view === 'settings') { syncAutoHintAvailability(); syncAnalysisModeLock(); preloadHomeKnights(); }
  else if (view === 'games') renderGamesView();
  else if (view === 'achievements') renderAchievementsGrid();
  else if (view === 'stats') renderStatsView();
}
function renderAchievementsGrid() {
  const container = document.getElementById('achievementsGridContainer');
  const summaryEl = document.getElementById('achievementsViewSummary');
  const barEl = document.getElementById('achievementsViewBar');
  if (!container) return;

  if (!window.Achievements || typeof window.Achievements.getAchievements !== 'function') {
    container.innerHTML = `<p class="modal-sub">${t('Модуль достижений недоступен.')}</p>`;
    const cards = container.querySelectorAll('.achv-card');
    cards.forEach((card, index) => {
      card.style.opacity = '0';
      card.style.transform = 'translateY(20px) scale(0.95)';
      card.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
      setTimeout(() => {
        card.style.opacity = '1';
        card.style.transform = 'translateY(0) scale(1)';
      }, 100 + index * 60);
    });
    return;
  }

  const list = window.Achievements.getAchievements();
  const stats = window.Achievements.getStats();
  const unlockedCount = list.filter(a => window.Achievements.isUnlocked(a.id)).length;
  const total = list.length;

  if (summaryEl) summaryEl.textContent = `${unlockedCount} / ${total}`;
  if (barEl) {
    const pct = total > 0 ? Math.round((unlockedCount / total) * 100) : 0;
    barEl.style.width = pct + '%';
  }

  // Сортируем: открытые сверху
  const sorted = list.slice().sort((a, b) => {
    const ua = window.Achievements.isUnlocked(a.id);
    const ub = window.Achievements.isUnlocked(b.id);
    return (ua === ub) ? 0 : (ua ? -1 : 1);
  });

  container.innerHTML = sorted.map(def => {
    const unlocked = window.Achievements.isUnlocked(def.id);
    const hideInfo = def.secret && !unlocked;
    const name = hideInfo ? '???' : def.name;
    const desc = hideInfo ? t('Секретное достижение') : def.desc;
    const icon = achievementIconSvg(hideInfo ? 'lock' : def.icon);
    const dateStr = unlocked ? new Date(window.Achievements.getUnlockDate(def.id)).toLocaleDateString(uiLocale) : '';
    let progressHtml = '';
    if (def.progress && !hideInfo) {
      const p = { ...def.progress(stats) };
      // Счётчики живут в браузере: на новом устройстве у полученного достижения
      // было «0 / 1». Полученное — значит, цель достигнута.
      if (unlocked) p.current = Math.max(p.current, p.goal);
      const pct = Math.min(100, Math.round((p.current / p.goal) * 100));
      progressHtml = `<div class="achv-progress"><div class="achv-progress-bar" style="width:${pct}%"></div></div>
        <div class="achv-progress-label">${Math.min(p.current, p.goal)} / ${p.goal}</div>`;
    }
    return `<div class="achv-card achv-tier-${hideInfo ? 'hidden' : def.reward} ${unlocked ? 'is-unlocked' : 'is-locked'} ${def.secret ? 'is-secret' : ''}" data-achievement-id="${escapeHtml(def.id)}" tabindex="-1">
      <div class="achv-card-icon">${icon}</div>
      <div class="achv-card-name">${escapeHtml(name)}</div>
      <div class="achv-card-desc">${escapeHtml(desc)}</div>
      ${progressHtml}
      ${unlocked ? `<div class="achv-card-date">${t('Получено: {date}', { date: dateStr })}</div>` : ''}
    </div>`;
  }).join('');

  // Применяем эффект "колеса" сразу же, не дожидаясь первого скролла —
  // ждём кадр отрисовки, чтобы карточки успели встать на свои места.
  if (typeof applySpinEffect === 'function') {
    requestAnimationFrame(() => requestAnimationFrame(applySpinEffect));
  }
}
// Переход вперёд — кладём новый view на вершину стека.
function navigateTo(view) {
  if (!SIDE_VIEWS.includes(view)) { console.warn('Неизвестный view боковой панели:', view); return; }
  if (getCurrentView() !== view) {
    navigationState.stack.push(view);
    playSound('ui');
  }
  renderSideView();
  if (view === 'profile') refreshAccountProfile();
}

// Кнопка "Назад" (и Escape) — ЕДИНСТВЕННЫЙ способ вернуться назад.
// Никаких if(profileOpen)/else if(settingsOpen) — просто pop() стека.
// Если мы уже в корне (menu) — закрываем панель целиком.
// Редактор профиля: изменили имя, аватар или рамку и уходим без «Сохранить» —
// спрашиваем, иначе изменения молча пропадали. После «Сохранить» профиль уже
// совпадает с черновиком, и вопроса нет.
function profileEditDirty() {
  if (typeof getCurrentView !== 'function' || getCurrentView() !== 'profile-edit') return false;
  const acc = getAccount() || {};
  const name = ($id('profileEditNameInput').value || '').trim().slice(0, 24) || t('Игрок');
  return name !== (acc.name || t('Игрок'))
    || (profileEditDraft.avatar || '♟') !== (acc.avatar || '♟')
    || (profileEditDraft.frame || 'none') !== (acc.frame && isFrameUnlocked(acc.frame) ? acc.frame : 'none');
}
function confirmLeaveProfileEdit() {
  return !profileEditDirty() || confirm(t('Изменения профиля не сохранены. Выйти без сохранения?'));
}

function navigateBack() {
  if (getCurrentView()==='membership' && window.Membership?.back()) return;
  if (!confirmLeaveProfileEdit()) return;
  if (navigationState.stack.length > 1) {
    navigationState.stack.pop();
    renderSideView();
  } else {
    closeSidePanel();
  }
}

function resetNavigation() {
  navigationState.stack = ['menu'];
  renderSideView();
}

let menuTrigger = null;
function openSidePanel() {
  if (!$id('menuOverlay')?.classList.contains('open')) menuTrigger = document.activeElement;
  resetNavigation(); // панель всегда открывается с корневого экрана — Menu
  const overlay = $id('menuOverlay');
  if (!overlay) { console.error('menuOverlay не найден'); return; }
  overlay.inert = false;
  overlay.classList.add('open');
  $id('menuBackBtn').focus({ preventScroll: true });
  playSound('ui');
  refreshAccountProfile();
}
function closeSidePanel() {
  if (!confirmLeaveProfileEdit()) return;
  const overlay = $id('menuOverlay');
  if (overlay?.classList.contains('open')) {
    overlay.classList.remove('open');
    overlay.inert = true;
    if (menuTrigger?.getClientRects().length) menuTrigger.focus({ preventScroll: true });
    menuTrigger = null;
  }
  // Стек намеренно не сбрасываем здесь — иначе смена view "мигала" бы прямо
  // во время анимации закрытия. Сброс происходит в openSidePanel() при
  // следующем открытии (см. resetNavigation()).
}

// Обратно совместимые алиасы — те же имена, что были в проекте раньше,
// чтобы не плодить дубликаты функций с другими названиями.
function openMenuPanel() { openSidePanel(); }
function closeMenuPanel() { closeSidePanel(); }

/* ---- Единый обработчик навигации меню ----
   Значения data-menu-action у пунктов меню ('profile', 'settings',
   'achievements', 'stats', 'about') совпадают с именами view — поэтому
   обработчик сводится к одному вызову navigateTo(). */
function handleMenuAction(action) {
  if (action === 'tour') { replayOnboarding(); return; } // js/onboarding.js
  navigateTo(action);
}

/* ---- Профиль ----
   openProfileModal()/openProfileEditModal() — сохранённые имена старых
   функций, теперь просто переключают view внутри панели вместо
   showModal('profileModal')/showModal('profileEditModal'). */
function openProfileModal() {
  navigateTo('profile');
}
function renderProfileView() {
  const acc = getAccount();
  const avatarEl = $id('profileViewAvatar');
  const nameEl = $id('profileViewName');
  const eloEl = $id('profileViewElo');
  const statsEl = $id('profileViewStats');
  const guestEl = $id('profileViewGuest');
  const editBtn = $id('profileEditBtn');
  const logoutBtn = $id('profileLogoutBtn');
  if (!avatarEl || !nameEl || !eloEl) return;

  if (acc) {
    paintAvatar(avatarEl, acc);
    nameEl.textContent = acc.name || t('Игрок');
    eloEl.textContent = `${Number.isFinite(acc.elo) ? acc.elo : 1200} Elo`;
    eloEl.classList.remove('hidden');
    if (guestEl) guestEl.classList.add('hidden');
    if (statsEl) statsEl.classList.remove('hidden');
    if (editBtn) editBtn.classList.remove('hidden');
    if (logoutBtn) logoutBtn.classList.remove('hidden');

    // Реальные данные из существующей системы достижений — без выдуманных значений.
    const stats = window.Achievements?.getStats?.();
    const eloStatEl = $id('profileStatElo');
    const winsEl = $id('profileStatWins');
    const gamesEl = $id('profileStatGames');
    if (eloStatEl) eloStatEl.textContent = Number.isFinite(acc.elo) ? acc.elo : 1200;
    if (winsEl) winsEl.textContent = stats && Number.isFinite(stats.winsTotal) ? stats.winsTotal : '—';
    if (gamesEl) gamesEl.textContent = stats && Number.isFinite(stats.gamesPlayed) ? stats.gamesPlayed : '—';
    renderProfileStreak();
    // Счётчики выше — из этого браузера. Партии аккаунта видны с любого устройства:
    // берём большее (история в базе ведётся с 10.11.2026, раньше считал только браузер).
    fetchAccountGameStats().then((remote) => {
      if (!remote || getCurrentView() !== 'profile') return;
      if (winsEl) winsEl.textContent = Math.max(stats?.winsTotal || 0, remote.wins);
      if (gamesEl) gamesEl.textContent = Math.max(stats?.gamesPlayed || 0, remote.games);
    });
    // Лимиты вопросов: сразу показываем последние известные, затем свежие с сервера
    renderProfileQuota();
    refreshChatQuota();
  } else {
    paintAvatar(avatarEl, {});
    nameEl.textContent = t('Гость');
    eloEl.classList.add('hidden');
    if (statsEl) statsEl.classList.add('hidden');
    if (editBtn) editBtn.classList.add('hidden');
    if (logoutBtn) logoutBtn.classList.add('hidden');
    if (guestEl) guestEl.classList.remove('hidden');
  }
}

function openProfileEditModal() {
  const acc = getAccount() || { name: '', avatar: '♟', elo: 1200 };
  $id('profileEditNameInput').value = acc.name || '';
  navigateTo('profile-edit');
  startProfileEditDraft(acc); // js/profile-frames.js
}
// Имя, аватар и рамка уходят и в базу: раньше они сохранялись только в этом
// браузере и пропадали при следующей загрузке профиля с сервера.
async function handleProfileEditSave() {
  const acc = getAccount() || { elo: 1200 };
  const name = ($id('profileEditNameInput').value || '').trim().slice(0, 24) || t('Игрок');
  const patch = { name, avatar: profileEditDraft.avatar || '♟', frame: profileEditDraft.frame || 'none' };
  Object.assign(acc, patch);
  if (!Number.isFinite(acc.elo)) acc.elo = 1200;
  saveAccount(acc);
  navigateBack(); // Save -> возвращаемся в Profile (renderProfileView вызовется сам)
  renderMenuProfile();
  if (state.game && !state.isGameOver) renderPlayerBars();
  const { data: { user } } = await sb.auth.getUser();
  const ok = user ? await syncProfileToSupabase(user.id, patch) : true;
  showToast(ok ? t('Профиль обновлён') : t('Профиль сохранён на этом устройстве, но не на сервере'));
}

/* ---- Достижения ----
   Полный список достижений с категориями/прогрессом/секретками рендерится
   через renderAchievementsGrid() (см. renderSideView()) напрямую из
   существующей системы window.Achievements — единственная система
   отображения достижений в приложении. */
function openAchievementsFromMenu() {
  navigateTo('achievements');
}

function openAchievementCard(id) {
  if (!confirmLeaveProfileEdit()) return false;
  if (!$id('menuOverlay')?.classList.contains('open')) openSidePanel();
  openAchievementsFromMenu();
  const card = $id('achievementsGridContainer').querySelector(`[data-achievement-id="${CSS.escape(id)}"]`);
  if (!card) return true;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
    || document.documentElement.classList.contains('lite');
  card.focus({ preventScroll: true });
  card.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'instant' : 'smooth' });
  card.classList.add('is-toast-target');
  return true;
}

/* ---- Статистика ---- */
function openStatsFromMenu() {
  navigateTo('stats');
}
function renderStatsView() {
  const eloEl = $id('statsViewElo');
  const body = $id('statsViewBody');
  const acc = getAccount();
  if (eloEl) eloEl.textContent = acc && Number.isFinite(acc.elo) ? acc.elo : '—';
  renderEloChartCard(acc);
  if (body) {
    const stats = window.Achievements?.getStats?.();
    // getStats() всегда возвращает объект с нулевыми значениями по умолчанию,
    // поэтому "нет данных" определяем по gamesPlayed, а не по наличию stats.
    const hasPlayed = stats && Number.isFinite(stats.gamesPlayed) && stats.gamesPlayed > 0;
    const emptyHtml = `<p class="modal-sub">${t('Пока нет статистики — сыграйте первую партию, чтобы увидеть свой прогресс.')}</p>`;
    body.innerHTML = hasPlayed ? renderStatsAsList(stats) : emptyHtml;
    // Итоги по партиям аккаунта — одинаковые на всех устройствах, поэтому сверху
    fetchAccountGameStats().then((remote) => {
      if (!remote || !remote.games || getCurrentView() !== 'stats') return;
      const row = (label, value) => `<div class="settings-row"><span class="settings-row-label">${escapeHtml(label)}</span><span>${value}</span></div>`;
      const winRate = remote.rated ? `${Math.round((remote.wins / remote.rated) * 100)}%` : '—';
      const summary = `<div class="stats-account-block">
        <div class="settings-group-title">${t('Партии в аккаунте')}</div>
        ${row(t('Сыграно'), remote.games)}${row(t('Побед'), remote.wins)}${row(t('Поражений'), remote.losses)}${row(t('Ничьих'), remote.draws)}${row(t('Процент побед'), winRate)}
      </div>`;
      body.innerHTML = summary + (hasPlayed ? `<div class="settings-group-title">${t('На этом устройстве')}</div>${renderStatsAsList(stats)}` : '');
    });
  }
}

const STAT_LABELS_RU = {
  gamesPlayed: t('Сыграно партий'),
  winsTotal: t('Побед всего'),
  currentWinStreak: t('Текущая серия побед'),
  bestWinStreak: t('Лучшая серия побед'),
  analysesCount: t('Проведено анализов партий'),
  charactersPlayed: t('Персонажей сыграно'),
  aiWinStreak: t('Побед подряд над Stockfish'),
  modesPlayed: t('Опробовано режимов игры'),
  checkTypesGiven: t('Видов шаха объявлено'),
  homeEnemiesKilled: t('Побеждено на главном экране'),
};
function humanizeStatKey(key) {
  if (STAT_LABELS_RU[key]) return STAT_LABELS_RU[key];
  const spaced = key.replace(/([A-Z])/g, ' $1').toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
function renderStatsAsList(stats) {
  const rows = [];
  Object.keys(stats).forEach(key => {
    const val = stats[key];
    if (Array.isArray(val)) {
      rows.push(`<div class="settings-row"><span class="settings-row-label">${escapeHtml(humanizeStatKey(key))}</span><span>${val.length}</span></div>`);
    } else if (val !== null && typeof val === 'object') {
      // сложные вложенные объекты пропускаем — им нужен отдельный экран
    } else if (val !== undefined) {
      rows.push(`<div class="settings-row"><span class="settings-row-label">${escapeHtml(humanizeStatKey(key))}</span><span>${escapeHtml(String(val))}</span></div>`);
    }
  });
  return rows.length ? rows.join('') : `<p class="modal-sub">${t('Пока нет данных.')}</p>`;
}

/* ---- Мини-график Elo (SVG, раскрывается под ELO-хиро) ---- */
function buildEloChartSvg(history) {
  const W = 300, H = 120, padX = 10, padY = 14;
  const elos = history.map(p => p.elo);
  let min = Math.min(...elos), max = Math.max(...elos);
  if (min === max) { min -= 10; max += 10; }
  const span = max - min;
  const stepX = history.length > 1 ? (W - padX * 2) / (history.length - 1) : 0;

  const points = history.map((p, i) => ({
    ...p,
    x: padX + i * stepX,
    y: padY + (H - padY * 2) * (1 - (p.elo - min) / span),
  }));

  const linePoints = points.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const dots = points.map(p => `
    <g class="elo-point" tabindex="0" data-n="${p.n}" data-elo="${p.elo}" data-delta="${p.delta}"
       transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})">
      <circle class="elo-point-hit" r="9"></circle>
      <circle class="elo-point-dot" r="3"></circle>
    </g>`).join('');

  return `<svg class="stats-elo-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
    <polyline class="elo-line" points="${linePoints}" fill="none"></polyline>
    ${dots}
  </svg>`;
}

function renderEloChartCard(acc) {
  const wrap = $id('statsEloChartInner');
  if (!wrap) return;
  const history = acc ? ensureEloHistory(acc) : null;
  if (!history || history.length < 2) {
    wrap.innerHTML = `<p class="modal-sub stats-elo-chart-empty">${t('График появится после первой рейтинговой партии.')}</p>`;
    return;
  }
  wrap.innerHTML = buildEloChartSvg(history) + '<div class="elo-tooltip" id="statsEloTooltip" hidden></div>';
}

/* ---- О приложении ---- */
function openAboutFromMenu() {
  navigateTo('about');
}
