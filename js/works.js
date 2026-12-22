/* =====================================================================
   works.js — страница «Работы»: выбор примера, линия «до/после», тексты.
   Примеры берутся из works-data.js, цены из prices-data.js.
   3D-сцена живёт в works3d.js и читает положение линии отсюда.
   ===================================================================== */
(function () {
  'use strict';

  const stage = document.getElementById('cmp-stage');
  const WORKS = window.STO_WORKS, PRICES = window.STO_PRICES;
  if (!stage || !WORKS || !WORKS.length) return;

  const { reduced, worksScene: scene } = window.STO;
  const byId = (id) => document.getElementById(id);
  const range = byId('cmp-range'), was = byId('photo-before'), now = byId('photo-after');

  /* ------------------------------------------------------------------
     1. ЛИНИЯ: 0 — видно только «после», 1 — только «до»
     ------------------------------------------------------------------ */
  let split = 0.5, moving = 0;
  function put(v) {
    split = Math.min(1, Math.max(0, v));
    stage.style.setProperty('--split', split * 100 + '%');
    stage.classList.toggle('no-was', split < 0.14);
    stage.classList.toggle('no-now', split > 0.86);
    range.value = Math.round(split * 100);
    range.setAttribute('aria-valuetext', 'До: ' + range.value + STO.say(' %, після: ') + (100 - range.value) + ' %');
    if (scene) scene.split(split);
  }
  const stop = () => { cancelAnimationFrame(moving); moving = 0; };
  function glide(from, to, time) { // линия сама проходит от «до» к середине
    stop();
    if (reduced) { put(to); return; }
    put(from);
    const start = performance.now();
    (function step(t) {
      const k = Math.min(1, Math.max(0, (t - start - 350) / time)); // сначала деталь видна целиком
      put(from + (to - from) * (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2));
      if (k < 1) moving = requestAnimationFrame(step);
    })(start);
  }

  // Мышь и палец. Вертикальный жест остаётся прокруткой страницы (touch-action в CSS)
  let held = false;
  const at = (e) => { const r = stage.getBoundingClientRect(); put((e.clientX - r.left) / r.width); };
  stage.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    held = true; stop(); stage.setPointerCapture(e.pointerId); stage.classList.add('is-held');
    if (e.pointerType === 'mouse') at(e); // касание не прыгает: вдруг это начало прокрутки
  });
  stage.addEventListener('pointermove', (e) => { if (held) at(e); });
  const drop = (e) => { if (held && e.type === 'pointerup') at(e); held = false; stage.classList.remove('is-held'); };
  stage.addEventListener('pointerup', drop);
  stage.addEventListener('pointercancel', drop);
  range.addEventListener('input', () => { stop(); put(range.value / 100); }); // клавиатура

  /* ------------------------------------------------------------------
     2. ВЫБОР ПРИМЕРА
     ------------------------------------------------------------------ */
  const works = new Map();
  PRICES.groups.forEach((g) => g.works.forEach(([id, title, price]) => works.set(id, { title, price })));

  function show(item) {
    byId('text-was').textContent = item.was;
    byId('text-now').textContent = item.now;
    byId('text-car').textContent = item.car; byId('text-car').hidden = !item.car;

    const jobs = item.works.filter((id) => works.has(id)).map((id) => works.get(id));
    const sum = jobs.reduce((s, w) => s + (w.price === null ? 0 : PRICES.cost(w.price, PRICES.cars[0][0])), 0);
    byId('text-work').textContent = jobs.map((w) => w.title).join(', ');
    byId('text-price').textContent = sum ? STO.say('від ') + PRICES.money(sum) : STO.say('після огляду');
    byId('text-book').href = 'contacts.html' + (jobs.length ? '?works=' + item.works.join(',') : '');

    const photo = Boolean(item.before && item.after);
    byId('cmp-photos').hidden = !photo;
    stage.classList.toggle('has-photo', photo);
    if (photo) { was.src = item.before; now.src = item.after; was.alt = item.title + STO.say(', до ремонту'); now.alt = item.title + STO.say(', після ремонту'); }
    if (scene) scene.show(photo ? null : item.model);
    glide(1, 0.5, 1100);
  }

  // Ссылка works.html#tires открывает нужный пример
  const first = WORKS.find((w) => '#' + w.id === location.hash) || WORKS[0];
  WORKS.forEach((w) => {
    const l = document.createElement('label'), i = document.createElement('input');
    i.type = 'radio'; i.name = 'work'; i.value = w.id; i.checked = w === first;
    i.addEventListener('change', () => { show(w); try { history.replaceState(history.state, '', '#' + w.id); } catch (e) { /* не критично */ } });
    l.append(i, w.title);
    byId('cmp-tabs').append(l);
  });
  show(first);
})();
