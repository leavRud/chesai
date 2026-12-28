'use strict';

window.Membership = (() => {
  const L = Coat.language;
  const box = document.getElementById('view-membership');
  const hint = document.getElementById('memberHint');
  const blocked = IS_VK || document.documentElement.hasAttribute('data-mobile-app');
  const standalone = !!document.getElementById('coatPage');
  const price = L('199 рублей за месяц','199 RUB for one month');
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
  const initial = !standalone && (param === 'return' || param === 'info');
  const planState = () => status?.uid === Coat.owner() ? status : null;
  async function invoke(action) {
    const consent = planState()?.automatic ? 'coat-month-199-v1' : 'coat-pass-199-v1';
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
  function button(action,label,primary=false) {
    return '<button type="button" class="btn '+(primary?'btn-accent':'btn-ghost')+'" data-act="'+action+'" '+(busy?'disabled':'')+'>'+label+'</button>';
  }
  function render() {
    const s = planState(), signed = !!Coat.owner(), active = Coat.active();
    const until = active ? day(Coat.until()) : '';
    const canStop = s?.renew || s?.consented;
    const monthly = s?.automatic;
    const summary = s?.pending ? L('Ожидаем подтверждения ЮKassa','Waiting for YooKassa') :
      active ? (s?.renew ? L('Следующее списание · ','Next payment · '): L('Подписка до ','Access until '))+until :
      s?.failure ? L('Платёж не прошёл','Payment failed') :
      price;
    const lead = '<div class="member-lead"><strong>'+summary+'</strong><div class="settings-row-desc">'+
      (s?.renew || monthly&&!active ? L('199 рублей в месяц с автопродлением','199 RUB monthly with renewal') :
        active ? L('Без автопродления','No auto-renewal') : L('Разовая оплата без автопродления','One payment, no auto-renewal'))+'</div></div>';
    let actions = '', content = '';
    if (page==='stop' && canStop) {
      content = '<h3>'+L('Отключить автопродление?','Turn off auto-renewal?')+'</h3><p>'+
        L('Новых списаний с сохранённой карты не будет.','No new charges to the saved card.')+' '+
        (active?L('Доступ сохранится до ','Access remains until ')+until+'. ':'')+
        (s.pending?L('Уже отправленный платёж может завершиться.','A payment already submitted may still complete.'):'')+'</p>';
      actions = button('cancel',L('Отключить автопродление','Turn off auto-renewal'),true)+button('back',L('Оставить как есть','Keep current settings'));
    } else if (page==='pay' && s?.enabled && !active && !blocked) {
      const consent = monthly ? L('Разрешаю ЮKassa сохранить карту и списывать 199 рублей каждый месяц до отключения автопродления. Принимаю ','I authorize YooKassa to save my card and charge 199 RUB monthly until I turn off renewal. I accept the ') :
        L('Принимаю условия ','I accept the ');
      content = '<h3>'+L('Оплата через ЮKassa','Pay via YooKassa')+'</h3>'+
        '<div class="settings-row"><span>'+L('Доступ на месяц','One month')+'</span><strong>'+L('199 рублей','199 RUB')+'</strong></div>'+
        '<p>'+(monthly ? L('Следующее списание при оплате сегодня — ','If paid today, the next charge is on ') :
          L('Если оплатить сегодня, подписка будет действовать до ','Pay today for access until '))+day(upcoming())+'</p><p>'+
        (monthly ? L('Затем каждый месяц в день оформления по Москве. Если такого числа нет, в последний день месяца. Отключить можно здесь в любой момент.','Then monthly on the same day or the last day of a shorter month, Moscow time. Cancel here at any time.') :
          L('Оплата разовая. Карту для продления не сохраняем. После окончания месяца можно купить следующий.','One payment, no saved card for renewal. Buy another month when this one ends.'))+'</p>'+
        '<label class="member-consent"><input type="checkbox" id="memberConsent"><span>'+consent+
        '<a href="oferta.html" target="_blank" rel="noopener">'+L(monthly?'оферту':'оферты','terms')+'</a>.</span></label>';
      actions = button('pay',L('Оплатить 199 рублей','Pay 199 RUB'),true)+button('back',L('Назад','Back'));
    } else {
      content = lead;
      if (signed && !s) actions = '<p>'+L('Не удалось проверить подписку.','Subscription status unavailable.')+'</p>'+button('check',L('Проверить ещё раз','Retry'));
      else if (s?.pending) {
        actions = button('check',L('Проверить оплату','Check payment'),true);
        if (s.resume && s.enabled && !blocked) actions += button('checkout',L('Продолжить оплату','Continue payment'));
      } else if (s?.renew && !active) actions = button('check',L('Проверить продление','Check renewal'),true);
      else if (active) actions = button('try',L('Выбрать оформление','Choose a style'),true);
      else if (blocked) actions = '<p>'+L('Покупки в приложении недоступны.','Purchases are unavailable in the app.')+'</p>';
      else if (!signed) actions = button('login',L('Войти для оформления','Sign in to subscribe'),true);
      else if (s.enabled) actions = button('checkout',L('Оформить за 199 рублей','Subscribe for 199 RUB'),true);
      else actions = '<p>'+L('Оплата временно недоступна.','Payments are temporarily unavailable.')+'</p>';
      if (canStop) actions += button('stop',L('Отключить автопродление','Turn off auto-renewal'));
      if (s?.pending || (signed && !s)) actions += '<a href="contacts.html" target="_blank" rel="noopener">'+L('Помощь с оплатой','Payment support')+'</a>';

    }
    const checked=box.querySelector('#memberConsent')?.checked && box.dataset.mode===String(monthly);
    box.dataset.mode=String(monthly);
    box.innerHTML = content+'<div role="status" class="member-status"></div><div class="member-actions">'+actions+'</div>';
    box.querySelector('.member-status').textContent=message;
    const consent = box.querySelector('#memberConsent');
    if (consent) {
      const pay = box.querySelector('[data-act=pay]');
      consent.checked=!!checked;
      consent.onchange=()=>{pay.disabled=busy||!consent.checked};
      consent.onchange();
    }
  }
  function top() {
    if (box.getBoundingClientRect().top < 0) box.scrollIntoView({block:'start'});
  }
  const gameInProgress = () => state.game && !state.isGameOver && state.mode && $id('homeScreen')?.classList.contains('hidden');
  function open(anchor = '') {
    const target = 'coat.html' + (anchor === '#looks' ? anchor : '');
    if (standalone) return document.getElementById('looks').scrollIntoView();
    if (gameInProgress()) window.open(target, '_blank', 'noopener');
    else location.assign(target);
  }
  function back() {
    if (page==='info') return false;
    page='info'; render(); top(); return true;
  }
  function sync() {
    const s=planState();
    if (!Coat.owner()) { status = null; page='info'; }
    if (hint) hint.textContent = s?.pending ? L('Проверить платёж','Check payment') :
      Coat.active() ? (s?.renew?L('Продление · ','Renews · '):L('До ','Until '))+day(Coat.until()) : price;
    if (standalone) { render(); window.CoatPage?.sync(); }
    if (!standalone && waitingLogin && Coat.owner()) {
      waitingLogin=false;
      sessionStorage.removeItem('coatLogin');
      location.replace('coat.html');
    }
    clearTimeout(timer);
    if (s?.pending && page==='info' && standalone && retries++<4) timer=setTimeout(()=>Coat.refresh(),4000);
    if (!s?.pending) retries=0;
    if (s?.renew && !s.pending && !Coat.active()) timer=setTimeout(()=>Coat.refresh(),60000);
  }
  box.addEventListener('click',async e=>{
    const ctrl=e.target.closest('[data-act]');
    const action=ctrl?.dataset.act;
    if (!action || busy) return;
    message='';
    if (action==='try') { open('#looks'); return; }
    if (action==='login') { location.assign('./?coat=login'); return; }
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
  if (Coat.owner()) Coat.refresh();
  if (standalone) {
    document.getElementById('limits').innerHTML = comparison();
    render();
  } else if (initial) {
    location.replace('coat.html');
  } else {
    waitingLogin = Number(sessionStorage.getItem('coatLogin')) > Date.now();
    if (param==='login') {
      waitingLogin = true;
      sessionStorage.setItem('coatLogin', String(Date.now()+600000));
      history.replaceState(history.state,'',location.pathname);
      document.addEventListener('DOMContentLoaded', () => {
        if (waitingLogin && !Coat.owner()) openAuthModal(L('Войди, чтобы оформить подписку','Sign in to subscribe'));
      }, {once:true});
    }
    function cancelLogin() {
      waitingLogin=false;
      sessionStorage.removeItem('coatLogin');
    }
    document.getElementById('authModal')?.addEventListener('click', e => {
      if (e.target===e.currentTarget || e.target.closest('#authCloseBtn,#authLoginCancelBtn,#authRegisterCancelBtn')) cancelLogin();
    });
    document.addEventListener('keydown', e => { if (e.key==='Escape' && waitingLogin) cancelLogin(); });
  }
  return {open,read,sync,back};
})();
