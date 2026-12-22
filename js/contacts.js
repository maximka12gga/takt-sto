/* =====================================================================
   contacts.js — форма записи и карта.
   Данные сервиса, часы приёма и способ отправки берутся из common.js (SITE),
   названия работ и цены из prices-data.js.
   ===================================================================== */
(function () {
  'use strict';

  const form = document.getElementById('booking');
  if (!form) return;

  const { SITE, reduced, scrollTo } = window.STO;
  const DATA = window.STO_PRICES;
  const byId = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };

  /* ------------------------------------------------------------------
     1. ЧТО УЖЕ ВЫБРАНО НА ДРУГИХ СТРАНИЦАХ
     contacts.html?service=brakes           — со страницы «Услуги»
     contacts.html?car=suv&works=pads,discs — со страницы «Цены»
     Без параметров берём смету, сохранённую в этой вкладке.
     ------------------------------------------------------------------ */
  const catalog = new Map();
  DATA.groups.forEach((g) => g.works.forEach(([id, title, price]) => catalog.set(id, { id, title, price })));
  const query = new URLSearchParams(location.search);
  let saved = {};
  try { saved = JSON.parse(sessionStorage.getItem('estimate') || '{}') || {}; } catch (e) { /* хранилище закрыто */ }

  const fromUrl = (query.get('works') || '').split(',').filter((id) => catalog.has(id));
  const fromTab = query.has('service') || !Array.isArray(saved.works) ? [] : saved.works.filter((id) => catalog.has(id));
  const isCar = (id) => DATA.cars.some(([c]) => c === id);

  const state = {
    works: fromUrl.length ? fromUrl : fromTab,
    services: new Set(DATA.groups.some((g) => g.id === query.get('service')) ? [query.get('service')] : []),
    car: [query.get('car'), saved.car].find(isCar) || DATA.cars[0][0],
    day: null, time: ''
  };

  /* ------------------------------------------------------------------
     2. РАБОТЫ, УСЛУГИ, ТИП МАШИНЫ
     ------------------------------------------------------------------ */
  function option(type, name, value, text, checked, onPick) {
    const l = el('label'), i = el('input');
    i.type = type; i.name = name; i.value = value; i.checked = checked;
    i.addEventListener('change', () => { onPick(i.checked); refresh(); });
    l.append(i, text);
    return l;
  }
  DATA.groups.forEach((g) => byId('book-services').append(
    option('checkbox', 'service', g.id, g.title, state.services.has(g.id), (on) => { on ? state.services.add(g.id) : state.services.delete(g.id); })));
  DATA.cars.forEach(([id, title]) => byId('book-cars').append(
    option('radio', 'car', id, title, id === state.car, () => { state.car = id; })));

  const carTitle = () => DATA.cars.find(([id]) => id === state.car)[1];
  const priceOf = (w) => (w.price === null ? STO.say('після огляду') : STO.say('від ') + DATA.money(DATA.cost(w.price, state.car)));
  const total = () => state.works.reduce((s, id) => { const p = catalog.get(id).price; return s + (p === null ? 0 : DATA.cost(p, state.car)); }, 0);

  function drawEstimate() {
    const on = state.works.length > 0;
    byId('book-estimate').hidden = !on;
    byId('book-services').hidden = byId('book-services-hint').hidden = on;
    byId('book-works').replaceChildren(...state.works.map((id) => {
      const w = catalog.get(id), li = el('li'); li.append(el('span', '', w.title), el('b', '', priceOf(w))); return li;
    }));
    byId('book-total').textContent = total() ? STO.say('від ') + DATA.money(total()) : STO.say('після огляду');
  }
  byId('book-drop').addEventListener('click', () => { // сама смета на странице «Цены» остаётся
    state.works = []; refresh();
    byId('book-services').querySelector('input').focus({ preventScroll: true });
  });

  /* ------------------------------------------------------------------
     3. КАЛЕНДАРЬ: три недели с понедельника текущей
     ------------------------------------------------------------------ */
  const now = new Date();
  const sameDay = (a, b) => a.toDateString() === b.toDateString();
  const hhmm = (h) => String(h).padStart(2, '0') + ':00';
  // Часы, на которые ещё можно записаться: сегодня минимум за час
  function slots(date) {
    const work = SITE.schedule[date.getDay()];
    if (!work) return [];
    const list = [];
    for (let h = work[0]; h < work[1]; h++) if (!sameDay(date, now) || h > now.getHours() + 1) list.push(h);
    return list;
  }
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  for (let i = 0; i < 21; i++) {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const l = el('label'), input = el('input'), free = d >= today && slots(d).length > 0;
    input.type = 'radio'; input.name = 'day'; input.disabled = !free; input.value = i;
    input.setAttribute('aria-label', d.toLocaleDateString(STO.locale, { weekday: 'long', day: 'numeric', month: 'long' }) + (free ? '' : STO.say(', запису немає')));
    input.addEventListener('change', () => { state.day = d; drawTimes(); error('day', ''); refresh(); });
    l.append(input, el('span', '', String(d.getDate())));
    if (i === 0 || d.getDate() === 1) l.append(el('small', '', d.toLocaleDateString(STO.locale, { month: 'short' }).replace('.', '')));
    byId('book-days').append(l);
  }
  function drawTimes() {
    const list = slots(state.day);
    if (!list.includes(Number(state.time))) state.time = '';
    byId('book-times').hidden = false;
    byId('book-times').replaceChildren(
      option('radio', 'time', '', STO.say('Будь-який час'), state.time === '', () => { state.time = ''; }),
      ...list.map((h) => option('radio', 'time', h, hhmm(h), state.time === h, () => { state.time = h; })));
  }

  const whenText = (long) => (state.day
    ? state.day.toLocaleDateString(STO.locale, long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'long' })
      + (state.time === '' ? STO.say(', будь-який час') : ', ' + hhmm(state.time))
    : '');

  /* ------------------------------------------------------------------
     4. БИРКА НА КЛЮЧЕ повторяет то, что введено в форму
     ------------------------------------------------------------------ */
  const field = (name) => form.elements[name].value.trim();
  const jobs = () => (state.works.length ? state.works.map((id) => catalog.get(id).title)
    : state.services.size ? DATA.groups.filter((g) => state.services.has(g.id)).map((g) => g.title) : [STO.say('Огляд')]);
  function refresh() {
    drawEstimate();
    if (window.STO.tag) window.STO.tag.set({
      title: SITE.name, client: field('name'), car: field('model') || carTitle(), when: whenText(false),
      jobs: jobs(), total: state.works.length && total() ? STO.say('від ') + DATA.money(total()) : ''
    });
  }
  form.addEventListener('input', (e) => {
    if (e.target.matches('#f-name, #f-model')) refresh();
    if (e.target.getAttribute('aria-invalid')) error(e.target.name, ''); // ошибка уходит, как только поле правят
  });

  /* ------------------------------------------------------------------
     5. ПРОВЕРКА
     ------------------------------------------------------------------ */
  function error(name, text) {
    const box = byId('e-' + name), input = byId('f-' + name);
    box.textContent = text; box.hidden = !text;
    if (input) text ? input.setAttribute('aria-invalid', 'true') : input.removeAttribute('aria-invalid');
  }
  function check() {
    const digits = field('phone').replace(/\D/g, '').length;
    error('day', state.day ? '' : STO.say('Виберіть день, коли зручно приїхати.'));
    error('name', field('name') ? '' : STO.say('Напишіть, як до вас звертатися.'));
    error('phone', !digits ? STO.say('Укажіть телефон, щоб майстер міг підтвердити запис.') : digits < 9 || digits > 15 ? STO.say('Перевірте номер: у ньому має бути від 9 до 15 цифр.') : '');
    return !state.day ? byId('book-days').querySelector('input:not(:disabled)') : !field('name') ? byId('f-name') : digits < 9 || digits > 15 ? byId('f-phone') : null;
  }

  /* ------------------------------------------------------------------
     6. ОТПРАВКА
     ------------------------------------------------------------------ */
  function message() {
    const model = field('model');
    return [
      STO.say('Запис із сайту'),
      STO.say('Ім’я: ') + field('name'),
      'Телефон: ' + field('phone'),
      'Машина: ' + carTitle() + (model ? ', ' + model : ''),
      STO.say('Коли: ') + whenText(true),
      STO.say('Роботи: ') + (state.works.length ? '' : jobs().join(', ')),
      ...state.works.map((id) => '— ' + catalog.get(id).title + ' (' + priceOf(catalog.get(id)) + ')'),
      state.works.length && total() ? STO.say('Попередньо за роботу: від ') + DATA.money(total()) : '',
      field('note') ? STO.say('Коментар: ') + field('note') : ''
    ].filter(Boolean).join('\n');
  }
  function showResult(title, text, { telegram = '', actions = true } = {}) {
    byId('result-title').textContent = title;
    byId('result-text').textContent = text;
    byId('result-message').textContent = message();
    byId('result-telegram').hidden = !telegram; if (telegram) byId('result-telegram').href = telegram;
    byId('result-copy').hidden = !actions;
    byId('result-copy').textContent = STO.say('Скопіювати текст');
    const box = byId('book-result');
    box.hidden = false;
    box.focus({ preventScroll: true });
    const top = box.getBoundingClientRect().top + window.scrollY - Math.max(90, (window.innerHeight - box.offsetHeight) / 2);
    scrollTo(top, reduced ? {} : { duration: 0.9 });
  }

  // Заранее говорим, что произойдёт после нажатия
  const { endpoint: hasEndpoint, telegram: account } = SITE.booking;
  byId('book-how').hidden = Boolean(hasEndpoint) || !account;
  if (byId('book-demo')) byId('book-demo').textContent = STO.say('Демо-режим: ') + (hasEndpoint ? STO.say('заявки надходять на адресу з js/common.js, розділ booking.')
    : account ? STO.say('заявки йдуть у Telegram @') + account.replace(/^@/, '') + STO.say('. Акаунт змінюється в js/common.js, розділ booking.')
      : STO.say('заявки поки нікуди не йдуть. Підключення в js/common.js, розділ booking.'));

  let sending = false;
  const ready = () => { byId('book-send').disabled = false; byId('book-send').textContent = STO.say('Записатися'); };
  form.addEventListener('input', () => { if (!sending) ready(); }); // после правки заявку можно отправить снова
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;
    const wrong = check();
    if (wrong) {
      byId('book-result').hidden = true;
      wrong.focus({ preventScroll: true });
      scrollTo(wrong.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.35, reduced ? {} : { duration: 0.8 });
      return;
    }
    const { endpoint, telegram } = SITE.booking, button = byId('book-send');

    if (endpoint) {
      sending = true; button.disabled = true; button.textContent = STO.say('Надсилаємо…');
      let sent = false;
      try {
        const res = await fetch(endpoint, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: field('name'), phone: field('phone'), car: state.car, model: field('model'), day: state.day.toLocaleDateString('sv-SE'), time: state.time === '' ? null : hhmm(state.time), works: state.works, services: [...state.services], note: field('note'), text: message() })
        });
        if (!res.ok) throw new Error('Ответ сервера: ' + res.status);
        sent = true;
        if (window.STO.tag) window.STO.tag.stamp();
        showResult(STO.say('Заявку надіслано'), STO.say('Майстер передзвонить і підтвердить час.'), { actions: false });
      } catch (err) {
        console.warn('Заявка не отправлена:', err);
        showResult(STO.say('Заявка не надіслалася'), STO.say('Перевірте інтернет і спробуйте ще раз. Або зателефонуйте нам: текст заявки зберігся нижче.'));
      }
      sending = false;
      if (sent) button.textContent = STO.say('Заявку надіслано'); else ready(); // отправленную заявку не дублируем
    } else if (telegram) {
      const link = 'https://t.me/' + telegram.replace(/^@/, '') + '?text=' + encodeURIComponent(message());
      window.open(link, '_blank', 'noopener');
      showResult(STO.say('Залишилося надіслати повідомлення'), STO.say('У Telegram уже готовий текст заявки. Натисніть там «Надіслати», і майстер його отримає.'), { telegram: link });
    } else {
      showResult(STO.say('Заявку зібрано, але не надіслано'), STO.say('Надсилання із сайту ще не підключено. Скопіюйте текст або зателефонуйте нам.'));
    }
  });

  byId('result-copy').addEventListener('click', async (e) => {
    const text = byId('result-message').textContent;
    try { await navigator.clipboard.writeText(text); } catch (err) { // запасной способ: выделить текст и скопировать
      const range = document.createRange(); range.selectNodeContents(byId('result-message'));
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
      if (!document.execCommand('copy')) { e.target.textContent = STO.say('Текст виділено, скопіюйте його'); return; }
    }
    e.target.textContent = STO.say('Скопійовано');
  });

  /* ------------------------------------------------------------------
     7. КАРТА: только когда указан настоящий адрес
     ------------------------------------------------------------------ */
  if (!/[[\]]/.test(SITE.city + SITE.address)) {
    const place = encodeURIComponent(SITE.city + ', ' + SITE.address);
    const frame = el('iframe');
    frame.title = STO.say('Мапа: ') + SITE.city + ', ' + SITE.address; frame.loading = 'lazy'; frame.referrerPolicy = 'no-referrer-when-downgrade';
    frame.src = 'https://www.google.com/maps?q=' + place + '&output=embed';
    byId('map-frame').replaceChildren(frame);
    byId('map-route').href = 'https://www.google.com/maps/dir/?api=1&destination=' + place;
    byId('map-route').hidden = false;
  }

  refresh();
  // Пришли с выбранной услугой или сметой: сразу к форме
  if (query.has('service') || query.has('works')) window.STO.holdAnchor(() => form);
})();
