'use strict';

window.Membership = (() => {
  const L = Coat.language;
  const box = document.getElementById('view-membership');
  const hint = document.getElementById('memberHint');
  const blocked = IS_VK || document.documentElement.hasAttribute('data-mobile-app');
  const visible = () => getCurrentView()==='membership' && $id('menuOverlay').classList.contains('open');
  const price = L('199 ₽ за месяц','₽199 for one month');
  const day = value => new Date(value).toLocaleDateString(uiLocale, {
    day:'numeric', month:'long', year:'numeric', timeZone:'Europe/Moscow'
  });
  const upcoming = () => {
    const d = new Date(Date.now()+10800000);
    const anchor = d.getUTCDate();
    d.setUTCMonth(d.getUTCMonth()+2,0);
    d.setUTCDate(Math.min(anchor,d.getUTCDate()));
    return d.getTime()-10800000;
  };
  let status = null, busy = false, waitingLogin = false, page = 'info', request = 0;
  let message = '', retries = 0, timer;
  const param = new URLSearchParams(location.search).get('coat');
  let initial = param === 'return' || param === 'info';
  const state = () => status?.uid === Coat.owner() ? status : null;
  async function invoke(action) {
    const consent = state()?.automatic ? 'coat-month-199-v1' : 'coat-pass-199-v1';
    const {data,error} = await sb.functions.invoke('payments/coat',{
      body:action==='start' ? {action,consent} : {action},
      signal:AbortSignal.timeout?.(15000)
    });
    if (error || !data?.uid) throw new Error('Membership unavailable');
    return data;
  }
  async function read(uid) {
    const id = ++request;
    try {
      const result = await invoke('state');
      if (id!==request || uid!==result.uid) return null;
      status = result;
      return result;
    } catch {
      if (id===request) status = null;
      return null;
    }
  }
  function comparison() {
    const rows = [
      [L('Вопросы помощнику','Assistant questions'),5,15],
      [L('Запросы ИИ в игре','In-game AI calls'),25,75],
      [L('Из них на создание героев','Of which character generations'),10,30]
    ];
    return '<table class="member-limits"><thead><tr><th>'+L('В день','Per day')+'</th><th>'+L('Бесплатно','Free')+
      '</th><th>'+L('С подпиской','Subscribed')+'</th></tr></thead><tbody>'+
      rows.map(([label,a,b])=>'<tr><th scope="row">'+label+'</th><td>'+a+'</td><td>'+b+'</td></tr>').join('')+
      '</tbody></table><details><summary>'+L('Как считаются запросы','How requests work')+'</summary><p>'+
      L('Один ход может вызвать несколько запросов. Из 75 можно потратить до 30 на создание персонажей. Всего на сайте доступно 300 генераций в сутки. Счётчики обновляются в полночь по Москве. Уже использованные сегодня запросы учитываются и после оплаты.',
        'One move may use several calls. Up to 30 of 75 are for new characters. The site has 300 generations a day. Counts reset at midnight Moscow time. Usage today carries over when you subscribe.')+'</p></details>';
  }
  function benefits() {
    const names=[t('Конь в пальто'),L('Чёрная дыра','Black hole'),L('Бумажные шахматы','Paper chess'),L('Майн','Mine')];
    const art = ['coat','space','paper','mine'].map((id,i)=>
      '<button data-act="try" data-look="'+id+'" title="'+names[i]+'" aria-label="'+names[i]+'" style="background-image:url(assests/coat/'+id+'/board.webp)"><img alt="" src="assests/coat/'+id+'/'+['wN','bQ','wR','bN'][i]+'.svg"></button>').join('');
    return '<div class="settings-group"><div class="settings-group-title">'+L('Оформление','Appearance')+'</div>'+
      '<div class="member-art">'+art+'</div><button data-act="try" class="settings-row member-link"><span>'+
      L('Примерить доски, фигуры и рамки','Try boards, pieces and frames')+'</span><span>›</span></button>'+
      '<p class="settings-row-desc">'+L('Ещё можно выбрать цвет ника и один из пяти наборов звуков.','Pick a name color and one of five sound packs.')+'</p></div>'+
      '<div class="settings-group"><div class="settings-group-title">'+L('Персонажи и статистика','Characters and stats')+'</div>'+
      '<p>'+L('Соперники помнят счёт и последнюю партию. У героев, созданных по своему описанию, можно менять характер.','Opponents remember the score and your last game. Edit characters made from your own descriptions.')+'</p>'+
      '<p>'+L('В итогах месяца увидишь, сколько партий сыграл, сколько выиграл и сколько времени провёл за доской.','Monthly recaps show games played, wins and time at the board.')+'</p>'+
      '<p class="settings-row-desc">'+L('Память персонажей, личные карточки и оформление сохраняются в этом браузере.','Memory, personal cards and styles are saved in this browser.')+'</p></div>';
  }
  function button(action,label,primary=false) {
    return '<button type="button" class="btn '+(primary?'btn-accent':'btn-ghost')+'" data-act="'+action+'" '+(busy?'disabled':'')+'>'+label+'</button>';
  }
  function render() {
    const s = state(), signed = !!Coat.owner(), active = Coat.active();
    const until = active ? day(Coat.until()) : '';
    const canStop = s?.renew || s?.consented;
    const monthly = s?.automatic;
    const summary = s?.pending ? L('Ожидаем подтверждения ЮKassa','Waiting for YooKassa') :
      active ? (s?.renew ? L('Следующее списание · ','Next payment · '): L('Подписка до ','Access until '))+until :
      s?.failure ? L('Платёж не прошёл','Payment failed') :
      L('В три раза больше запросов к ИИ','Three times as many AI requests');
    const lead = '<div class="member-lead"><strong>'+summary+'</strong><div class="settings-row-desc">'+
      (s?.renew || monthly&&!active ? L('199 ₽ в месяц с автопродлением','₽199 monthly with renewal') :
        active ? L('Без автопродления','No auto-renewal') : L('199 ₽ за месяц без автопродления','₽199 for one month. No auto-renewal.'))+'</div></div>';
    let actions = '', content = '', tail = '';
    if (page==='stop' && canStop) {
      content = '<h3>'+L('Отключить автопродление?','Turn off auto-renewal?')+'</h3><p>'+
        L('Новых списаний с сохранённой карты не будет.','No new charges to the saved card.')+' '+
        (active?L('Доступ сохранится до ','Access remains until ')+until+'. ':'')+
        (s.pending?L('Уже отправленный платёж может завершиться.','A payment already submitted may still complete.'):'')+'</p>';
      actions = button('cancel',L('Отключить автопродление','Turn off auto-renewal'),true)+button('back',L('Оставить как есть','Keep current settings'));
    } else if (page==='pay' && s?.enabled && !active && !blocked) {
      const consent = monthly ? L('Разрешаю ЮKassa сохранить карту и списывать 199 ₽ каждый месяц до отключения автопродления. Принимаю ','I authorize YooKassa to save my card and charge ₽199 monthly until I turn off renewal. I accept the ') :
        L('Принимаю условия ','I accept the ');
      content = '<h3>'+L('Оплата через ЮKassa','Pay via YooKassa')+'</h3>'+
        '<div class="settings-row"><span>'+L('Доступ на месяц','One month')+'</span><strong>199 ₽</strong></div>'+
        '<p>'+(monthly ? L('Следующее списание при оплате сегодня — ','If paid today, the next charge is on ') :
          L('Если оплатить сегодня, подписка будет действовать до ','Pay today for access until '))+day(upcoming())+'</p><p>'+
        (monthly ? L('Затем каждый месяц в день оформления по Москве. Если такого числа нет, в последний день месяца. Отключить можно здесь в любой момент.','Then monthly on the same day or the last day of a shorter month, Moscow time. Cancel here at any time.') :
          L('Оплата разовая. Карту для продления не сохраняем. После окончания месяца можно купить следующий.','One payment, no saved card for renewal. Buy another month when this one ends.'))+'</p>'+
        '<label class="member-consent"><input type="checkbox" id="memberConsent"><span>'+consent+
        '<a href="oferta.html" target="_blank" rel="noopener">'+L(monthly?'оферту':'оферты','terms')+'</a>.</span></label>';
      actions = button('pay',L('Оплатить 199 ₽','Pay ₽199'),true)+button('back',L('Назад','Back'));
    } else {
      content = lead + (!active && !s?.pending ? comparison() : '');
      if (signed && !s) actions = '<p>'+L('Не удалось проверить подписку.','Subscription status unavailable.')+'</p>'+button('check',L('Проверить ещё раз','Retry'));
      else if (s?.pending) {
        actions = button('check',L('Проверить оплату','Check payment'),true);
        if (s.resume && s.enabled && !blocked) actions += button('checkout',L('Продолжить оплату','Continue payment'));
      } else if (s?.renew && !active) actions = button('check',L('Проверить продление','Check renewal'),true);
      else if (active) actions = button('try',L('Оформление и итоги месяца','Styles and recap'),true);
      else if (blocked) actions = '<p>'+L('Покупки в приложении недоступны.','Purchases are unavailable in the app.')+'</p>';
      else if (!signed) actions = button('login',L('Войти для оформления','Sign in to subscribe'),true);
      else if (s.enabled) actions = button('checkout',L('Оформить за 199 ₽','Subscribe for ₽199'),true);
      else actions = '<p>'+L('Оплата временно недоступна.','Payments are temporarily unavailable.')+'</p>';
      if (canStop) actions += button('stop',L('Отключить автопродление','Turn off auto-renewal'));
      if (s?.pending || (signed && !s)) actions += '<a href="contacts.html" target="_blank" rel="noopener">'+L('Помощь с оплатой','Payment support')+'</a>';
      tail=(active?comparison():'')+benefits();
    }
    const checked=box.querySelector('#memberConsent')?.checked && box.dataset.mode===String(monthly);
    box.dataset.mode=String(monthly);
    box.innerHTML = content+'<div role="status" class="member-status"></div><div class="member-actions">'+actions+'</div>'+tail;
    box.querySelector('.member-status').textContent=message;
    const consent = box.querySelector('#memberConsent');
    if (consent) {
      const pay = box.querySelector('[data-act=pay]');
      consent.checked=!!checked;
      consent.onchange=()=>{pay.disabled=busy||!consent.checked};
      consent.onchange();
    }
  }
  function top() { box.closest('.settings-body').scrollTop=0; }
  function open() {
    if (!$id('menuOverlay').classList.contains('open')) openSidePanel();
    page='info'; message=''; navigateTo('membership'); render(); top();
  }
  function back() {
    if (page==='info') return false;
    page='info'; render(); top(); return true;
  }
  function sync() {
    const s=state();
    if (!Coat.owner()) { status = null; page='info'; }
    hint.textContent = s?.pending ? L('Проверить платёж','Check payment') :
      Coat.active() ? (s?.renew?L('Продление · ','Renews · '):L('До ','Until '))+day(Coat.until()) : price;
    if (visible()) render();
    if (initial || (waitingLogin && Coat.owner())) {
      initial=false; waitingLogin=false; open();
      const url = new URL(location.href);
      url.searchParams.delete('coat');
      history.replaceState(history.state,'',url);
    }
    clearTimeout(timer);
    if (s?.pending && page==='info' && visible() && retries++<4) timer=setTimeout(()=>Coat.refresh(),4000);
    if (!s?.pending) retries=0;
    if (s?.renew && !Coat.active()) timer=setTimeout(()=>Coat.refresh(),60000);
  }
  box.addEventListener('click',async e=>{
    const ctrl=e.target.closest('[data-act]');
    const action=ctrl?.dataset.act;
    if (!action || busy) return;
    message='';
    if (action==='try') {
      document.querySelector('#boardStyleRow [data-coat-open]').click();
      if(ctrl.dataset.look)document.querySelector('[data-suite="'+ctrl.dataset.look+'"]')?.click();
      return;
    }
    if (action==='login') { waitingLogin=true; closeSidePanel(); openAuthModal(); return; }
    if (['back','checkout','stop'].includes(action)) {
      clearTimeout(timer);
      page=action==='checkout'?'pay':action==='back'?'info':'stop'; render();top();return;
    }
    if (action==='pay' && !box.querySelector('#memberConsent')?.checked) return;
    const uid=Coat.owner();
    busy=true; message=L('Проверяем…','Checking…'); render();
    try {
      if (action!=='check') {
        const result=await invoke(action==='pay'?'start':'stop');
        if (result.uid!==uid || Coat.owner()!==uid) return;
        if (action==='pay' && result.redirect) {
          const url=new URL(result.redirect);
          if(url.protocol!=='https:') throw new Error();
          location.assign(url.href);return;
        }
      }
      page='info';message='';
      await Coat.refresh();
    } catch {
      message=L('Не удалось подтвердить действие. Проверь статус перед повтором.','Could not confirm. Check status before trying again.');
      page='info';
    } finally {busy=false;render();top();}
  });
  document.querySelectorAll('[data-membership]').forEach(btn=>btn.addEventListener('click',open));
  if (initial) setTimeout(sync,0);
  return {open,read,sync,back};
})();
