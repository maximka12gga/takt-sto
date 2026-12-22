/* =====================================================================
   prices.js — страница «Цены»: список работ, смета, 3D-чертёж машины.
   Прайс берётся из prices-data.js. Чертёж дополняет страницу: без WebGL
   список и смета работают так же.
   ===================================================================== */
(function () {
  'use strict';

  const show = document.getElementById('price-show');
  const DATA = window.STO_PRICES;
  if (!show || !DATA) return;

  const { reduced, scrollTo } = window.STO;
  const byId = (id) => document.getElementById(id);

  /* ------------------------------------------------------------------
     1. СОСТОЯНИЕ: тип машины и отмеченные работы
     Хранится до закрытия вкладки, чтобы смета не пропала при переходах.
     ------------------------------------------------------------------ */
  const works = new Map(); // код → { id, group, title, price }
  DATA.groups.forEach((g) => g.works.forEach(([id, title, price]) => works.set(id, { id, group: g.id, title, price })));

  let car = DATA.cars[0][0];
  const picked = new Set();
  try {
    const saved = JSON.parse(sessionStorage.getItem('estimate') || '{}');
    if (DATA.cars.some(([id]) => id === saved.car)) car = saved.car;
    (saved.works || []).forEach((id) => works.has(id) && picked.add(id));
  } catch (e) { /* хранилище закрыто: начинаем с пустой сметы */ }
  const save = () => { try { sessionStorage.setItem('estimate', JSON.stringify({ car, works: [...picked] })); } catch (e) { /* не критично */ } };

  const cost = (w) => DATA.cost(w.price, car);
  const money = (n) => DATA.money(n);
  const label = (w) => (w.price === null ? STO.say('після огляду') : STO.say('від ') + money(cost(w)));

  /* ------------------------------------------------------------------
     2. РАЗМЕТКА ИЗ ДАННЫХ
     ------------------------------------------------------------------ */
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };

  DATA.cars.forEach(([id, title]) => {
    const l = el('label'), i = el('input');
    i.type = 'radio'; i.name = 'car'; i.value = id; i.checked = id === car;
    i.addEventListener('change', () => { car = id; update(); });
    l.append(i, title);
    byId('cars').append(l);
  });

  const rows = new Map(); // код → { input, price }
  const sections = DATA.groups.map((g) => {
    const s = el('section', 'price-group'), h = el('h2', '', g.title), ul = el('ul');
    s.id = g.id; s.tabIndex = -1; h.id = g.id + '-title'; s.setAttribute('aria-labelledby', h.id);
    g.works.forEach(([id, title]) => {
      const li = el('li'), l = el('label', 'price-row'), i = el('input'), b = el('b');
      i.type = 'checkbox'; i.checked = picked.has(id);
      i.addEventListener('change', () => { i.checked ? picked.add(id) : picked.delete(id); update(i.checked ? g.id : null); });
      l.append(i, el('span', '', title), b);
      li.append(l); ul.append(li);
      rows.set(id, { input: i, price: b });
    });
    s.append(h, ul);
    byId('price-list').append(s);
    return s;
  });

  /* ------------------------------------------------------------------
     3. СМЕТА
     ------------------------------------------------------------------ */
  const list = byId('sheet-rows'), total = byId('sheet-total'), bar = byId('price-bar');
  const lines = new Map(); // код → <li>
  let shownTotal = 0, counting = 0;

  // Итог «докручивается» до нового значения
  function countTo(value) {
    cancelAnimationFrame(counting);
    const from = shownTotal, start = performance.now();
    const put = (n) => { shownTotal = n; total.textContent = byId('bar-total').textContent = (value ? STO.say('від ') : '') + money(n); };
    if (reduced || from === value) { put(value); return; }
    (function tick(now) {
      const t = Math.min(1, Math.max(0, now - start) / 450);
      put(t === 1 ? value : Math.round((from + (value - from) * (1 - Math.pow(1 - t, 3))) / 10) * 10);
      if (t < 1) counting = requestAnimationFrame(tick);
    })(start);
  }
  const plural = (n) => (n % 10 === 1 && n % 100 !== 11 ? STO.say('робота') : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? STO.say('роботи') : STO.say('робіт'));

  function addLine(w) {
    const li = el('li'), b = el('b'), x = el('button');
    x.type = 'button'; x.setAttribute('aria-label', STO.say('Прибрати: ') + w.title);
    x.innerHTML = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12"/></svg>';
    x.addEventListener('click', () => {
      const next = li.nextElementSibling || li.previousElementSibling; // фокус не теряется
      rows.get(w.id).input.checked = false; picked.delete(w.id); update();
      (next ? next.querySelector('button') : byId('sheet')).focus({ preventScroll: true });
    });
    li.append(el('span', '', w.title), b, x);
    lines.set(w.id, li); list.append(li);
    list.scrollTop = list.scrollHeight;
  }

  let onChange = () => {}; // сюда подключится чертёж
  function update(group) {
    rows.forEach((r, id) => { const w = works.get(id); r.price.textContent = label(w); r.price.classList.toggle('is-ask', w.price === null); });
    lines.forEach((li, id) => { if (!picked.has(id)) { li.remove(); lines.delete(id); } });
    picked.forEach((id) => { if (!lines.has(id)) addLine(works.get(id)); lines.get(id).querySelector('b').textContent = label(works.get(id)); });

    const chosen = [...picked].map((id) => works.get(id)), ask = chosen.some((w) => w.price === null);
    const sum = chosen.reduce((s, w) => s + (w.price === null ? 0 : cost(w)), 0);
    byId('sheet-empty').hidden = chosen.length > 0;
    byId('sheet-clear').hidden = !chosen.length;
    byId('sheet-note').hidden = !ask;
    countTo(sum);

    byId('bar-count').textContent = chosen.length + ' ' + plural(chosen.length);
    const href = 'contacts.html' + (chosen.length ? '?car=' + car + '&works=' + [...picked].join(',') : '');
    byId('sheet-book').href = byId('bar-book').href = href;
    toggleBar();
    save();
    onChange(group);
  }
  byId('sheet-clear').addEventListener('click', () => {
    picked.clear(); rows.forEach((r) => { r.input.checked = false; });
    update(); byId('sheet').focus({ preventScroll: true });
  });

  /* Полоса с итогом на телефоне: есть выбор, а смета ещё не на экране */
  let sheetSeen = false, listSeen = false;
  function toggleBar() {
    const on = picked.size > 0 && listSeen && !sheetSeen;
    bar.classList.toggle('is-on', on); bar.inert = !on;
  }
  new IntersectionObserver(([e]) => { sheetSeen = e.isIntersecting; toggleBar(); }, { rootMargin: '0px 0px -90px 0px' }).observe(byId('sheet'));
  new IntersectionObserver(([e]) => { listSeen = e.isIntersecting; toggleBar(); }).observe(byId('price-list'));

  update();

  // Ссылка prices.html#brakes: список появился только сейчас, поэтому прыгаем сами
  const target = location.hash && sections.find((s) => '#' + s.id === location.hash);
  if (target) window.STO.holdAnchor(() => target);

  blueprint().catch((err) => {
    console.warn('3D-чертёж недоступен, прайс работает без него:', err);
    show.classList.add('is-flat');
  });

  /* ------------------------------------------------------------------
     4. 3D-ЧЕРТЁЖ: кузов линиями, узлы загораются вместе с галочками
     ------------------------------------------------------------------ */
  async function blueprint() {
    const T = await import('three');
    const canvas = byId('blueprint'), stage = byId('price-stage');
    const narrow = window.matchMedia('(max-width: 900px)');
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // тонким линиям нужна чёткость

    const scene = new T.Scene(), camera = new T.PerspectiveCamera(26, 1, 0.1, 60);
    scene.fog = new T.Fog(0x0b0d10, 9.6, 14.5); // дальние линии бледнее ближних
    const auto = new T.Group(); scene.add(auto);
    const TAU = Math.PI * 2;
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };

    /* 4.1 Кузова: по одному на каждый тип машины из прайса.
           u — вдоль кузова (вперёд +), на сцене это ось X; размеры в метрах */
    function curve(p) {
      const n = p.length, m = p.map((_, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); });
      return (x) => {
        if (x <= p[0][0]) return p[0][1];
        if (x >= p[n - 1][0]) return p[n - 1][1];
        let i = 0; while (x > p[i + 1][0]) i++;
        const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, t2 = t * t, t3 = t2 * t;
        return (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * p[i + 1][1] + (t3 - t2) * h * m[i + 1];
      };
    }
    // ends — где кончаются борта; axle — оси зад/перед; r — колесо; sill — порог; hw — полуширина
    // belt — линия капота и окон; roof — крыша; lean — завал стёкол внутрь; bulge — вынос бамперов
    const SHAPES = {
      sedan: { ends: [-2, 2], axle: [-1.4, 1.4], r: 0.336, arch: 0.405, sill: 0.2, hw: 0.905, lean: 0.17, bulge: [1, 1], tall: 1.43,
        belt: [[-2, 0.93], [-1.65, 0.965], [-0.4, 0.93], [0.85, 0.905], [1.5, 0.85], [2, 0.755]],
        roof: [[-1.72, 0.985], [-1.2, 1.27], [-0.8, 1.405], [-0.3, 1.43], [0.15, 1.375], [0.55, 1.165], [0.9, 0.925]] },
      suv: { ends: [-1.95, 1.95], axle: [-1.33, 1.36], r: 0.375, arch: 0.455, sill: 0.29, hw: 0.925, lean: 0.17, bulge: [0.8, 0.85], tall: 1.7,
        belt: [[-1.95, 1.09], [-1, 1.08], [0.9, 1.04], [1.5, 1], [1.95, 0.89]],
        roof: [[-1.94, 1.1], [-1.8, 1.42], [-1.6, 1.6], [-1, 1.68], [-0.2, 1.7], [0.3, 1.62], [0.7, 1.35], [1.05, 1.04]] },
      offroad: { ends: [-1.95, 1.95], axle: [-1.3, 1.42], r: 0.415, arch: 0.505, sill: 0.4, hw: 0.93, lean: 0.07, bulge: [0.35, 0.6], tall: 1.92,
        belt: [[-1.95, 1.2], [0.7, 1.19], [1.4, 1.17], [1.95, 1.11]],
        roof: [[-1.95, 1.21], [-1.93, 1.75], [-1.8, 1.88], [-1.4, 1.91], [0, 1.92], [0.42, 1.88], [0.6, 1.66], [0.82, 1.2]] },
      van: { ends: [-2.35, 2.05], axle: [-1.5, 1.45], r: 0.35, arch: 0.425, sill: 0.26, hw: 0.95, lean: 0.12, bulge: [0.4, 0.85], tall: 1.98,
        belt: [[-2.35, 1.14], [1, 1.12], [1.5, 1.06], [2.05, 0.9]],
        roof: [[-2.35, 1.15], [-2.33, 1.8], [-2.2, 1.93], [-1.8, 1.97], [0.5, 1.98], [0.95, 1.9], [1.3, 1.6], [1.8, 1.02]] }
    };
    const shapeOf = (id) => SHAPES[id] || SHAPES.sedan;
    const section = curve([[0, -0.045], [0.18, -0.012], [0.5, -0.004], [0.64, 0.014], [0.76, 0.002], [1, -0.075]]);
    const nose = curve([[0, 0.22], [0.18, 0.285], [0.54, 0.3], [0.76, 0.275], [1, 0.17]]);
    const tail = curve([[0, 0.17], [0.19, 0.26], [0.48, 0.27], [0.71, 0.225], [1, 0.215]]);
    const pow = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.62);

    // Все кузова строятся одинаковым числом точек, поэтому один перетекает в другой
    function bodyLines(q) {
      const out = [], line = (pts) => { for (let i = 1; i < pts.length; i++) out.push(...pts[i - 1], ...pts[i]); };
      const mirror = (pts) => pts.map(([x, y, z]) => [x, y, -z]);
      const [uR, uF] = q.ends, topY = curve(q.belt), roofY = curve(q.roof), roofR = q.roof[0][0], roofF = q.roof[q.roof.length - 1][0];
      const halfW = curve([[uR, q.hw - 0.07], [uR + 0.5, q.hw - 0.01], [0, q.hw], [uF - 0.6, q.hw - 0.007], [uF, q.hw - 0.065]]);
      const sideZ = (u, y) => halfW(u) + section(clamp((y - q.sill) / (topY(u) - q.sill)));
      const low = (u) => { const d = Math.min(Math.abs(u - q.axle[0]), Math.abs(u - q.axle[1])); return d < q.arch ? q.r + Math.sqrt(q.arch * q.arch - d * d) : q.sill; };
      const cabinH = (u) => (u >= roofR && u <= roofF ? Math.max(0, roofY(u) - topY(u)) : 0);
      // Точка борта: s 0…1 — снизу до окон, 1…2 — стекло, 2…3 — крыша до середины
      const skin = (u, s) => {
        const top = topY(u), h = cabinH(u), k = Math.min(1, h / 0.48);
        if (s <= 1) { const y = low(u) + (top - low(u)) * s; return [u, y, sideZ(u, y)]; }
        const zTop = sideZ(u, top) - 0.03 * k;
        if (s <= 2) return [u, top + h * 0.92 * (s - 1), zTop - q.lean * k * (s - 1)];
        return [u, top + h * 0.92 + (h * 0.08 + 0.05) * Math.sin((s - 2) * Math.PI / 2), (zTop - q.lean * k) * (3 - s)];
      };
      for (let i = 0; i <= 40; i++) { // поперечные сечения
        const pts = []; for (let k = 0; k <= 42; k++) pts.push(skin(uR + (uF - uR) * i / 40, k / 14));
        line(pts); line(mirror(pts));
      }
      [0, 0.33, 0.64, 1, 1.5, 2, 2.4, 2.7, 3].forEach((s) => { // продольные линии
        const pts = []; for (let i = 0; i <= 160; i++) pts.push(skin(uR + (uF - uR) * i / 160, s));
        line(pts); if (s < 3) line(mirror(pts));
      });
      [[1, uF, nose, q.bulge[1], [0, 0.18, 0.4, 0.63, 0.83, 1]], [-1, uR, tail, q.bulge[0], [0, 0.16, 0.36, 0.55, 0.74, 0.88, 1]]].forEach(([dir, end, form, k, levels]) => {
        const at = (t, v) => { const y = q.sill + (topY(end) - q.sill) * v; return [end + dir * form(v) * k * pow(Math.cos(t)), y, sideZ(end, y) * pow(Math.sin(t))]; };
        levels.forEach((v) => { const pts = []; for (let i = 0; i <= 48; i++) pts.push(at((i / 48 - 0.5) * Math.PI, v)); line(pts); });
        for (let i = 1; i < 12; i++) { const pts = []; for (let v = 0; v <= 10; v++) pts.push(at((i / 12 - 0.5) * Math.PI, v / 10)); line(pts); }
      });
      return new Float32Array(out);
    }
    const built = {}; // готовые кузова, строятся при первом выборе
    const linesOf = (id) => { const q = shapeOf(id); return built[id] || (built[id] = bodyLines(q)); };

    const bodyGeo = new T.BufferGeometry();
    bodyGeo.setAttribute('position', new T.BufferAttribute(linesOf(car).slice(), 3));
    // Линии кузова; волна сканера бежит вдоль машины, когда отмечена диагностика
    const wave = { uX: { value: -9 }, uOn: { value: 0 } };
    const bodyMat = new T.LineBasicMaterial({ color: 0x5fb4f2, transparent: true, opacity: 0.34, depthWrite: false });
    bodyMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, wave);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAlong;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlong = position.x;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlong; uniform float uX, uOn;')
        .replace('#include <opaque_fragment>', `float w = uOn * smoothstep(.45, 0., abs(vAlong - uX));
          outgoingLight = mix(outgoingLight, vec3(1., .3, 0.), w); diffuseColor.a = mix(diffuseColor.a, 1., w);
          #include <opaque_fragment>`);
    };
    const body = new T.LineSegments(bodyGeo, bodyMat); body.frustumCulled = false; auto.add(body);

    /* 4.2 Узлы: полупрозрачные объёмы с рёбрами, у каждой группы своё свечение */
    const COLD = new T.Color(0x3fa9f5), HOT = new T.Color(0xff6a00);
    const zones = {};
    DATA.groups.forEach((g) => {
      zones[g.id] = {
        glow: 0, hint: 0,
        fill: new T.MeshBasicMaterial({ color: COLD, transparent: true, opacity: 0, depthWrite: false }),
        edge: new T.LineBasicMaterial({ color: COLD, transparent: true, opacity: 0.4, depthWrite: false })
      };
    });
    // Узлы стоят по размерам седана; place() сдвигает их под выбранный кузов.
    // kind: 'F'/'R' — у передней/задней оси, 'E' — моторный отсек
    const movable = [];
    const keep = (o, kind, x, y, z, wheel) => { movable.push({ o, kind, x, y, z, wheel }); auto.add(o); };
    function solid(zone, geo, kind, x, y, z, wheel = false, angle = 28) {
      const q = zones[zone]; if (!q) return;
      const m = new T.Mesh(geo, q.fill), e = new T.LineSegments(new T.EdgesGeometry(geo, angle), q.edge);
      [m, e].forEach((o) => keep(o, kind, x, y, z, wheel));
    }
    function place(p) { // p — текущие размеры: они плавно меняются вместе с кузовом
      movable.forEach(({ o, kind, x, y, z, wheel }) => {
        const dx = kind === 'R' ? p.rear + 1.4 : p.front - 1.4, dy = kind === 'E' ? p.sill - 0.2 : p.r - 0.336;
        o.position.set(x + dx, y + dy, z + (kind === 'E' ? 0 : Math.sign(z) * (p.hw - 0.905)));
        if (wheel) o.scale.setScalar(p.r / 0.336);
      });
      spare.forEach((o) => { o.position.set(p.end - 0.2, 1.02, 0); o.scale.setScalar(Math.max(0.001, p.spare)); o.visible = p.spare > 0.01; });
    }
    const box = (w, h, d) => new T.BoxGeometry(w, h, d);
    const disc = (r, len, seg = 28) => new T.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2);

    const R = 0.336;
    [[1.4, 1], [1.4, -1], [-1.4, 1], [-1.4, -1]].forEach(([u, s]) => {
      const z = s * 0.77, k = u > 0 ? 'F' : 'R';
      // Шиномонтаж: шина и диск со спицами
      solid('tires', new T.LatheGeometry([[0.22, -0.1], [0.31, -0.11], [R, -0.08], [R, 0.08], [0.31, 0.11], [0.22, 0.1]].map((p) => new T.Vector2(...p)), 40).rotateX(Math.PI / 2), k, u, R, z, true, 20);
      for (let i = 0; i < 5; i++) { const g = box(0.035, 0.18, 0.03); g.translate(0, 0.125, 0); g.rotateZ(i * TAU / 5); solid('tires', g, k, u, R, z + s * 0.08, true); }
      // Тормоза: диск и суппорт
      solid('brakes', disc(0.17, 0.03, 36), k, u, R, z - s * 0.06);
      solid('brakes', box(0.09, 0.17, 0.1), k, u - 0.15, R + 0.02, z - s * 0.06);
      // Подвеска: стойка, пружина, рычаг
      solid('suspension', new T.CylinderGeometry(0.03, 0.03, 0.5, 12), k, u, R + 0.28, z - s * 0.2);
      solid('suspension', box(0.09, 0.035, 0.42), k, u, R - 0.1, z - s * 0.34);
      const pts = []; for (let i = 0; i <= 110; i++) { const a = i / 110 * TAU * 6; pts.push(new T.Vector3(Math.cos(a) * 0.075, i / 110 * 0.32, Math.sin(a) * 0.075)); }
      if (zones.suspension) keep(new T.Line(new T.BufferGeometry().setFromPoints(pts), zones.suspension.edge), k, u, R + 0.16, z - s * 0.2);
    });
    // Двигатель: блок, головка, крышка, шкивы, радиатор
    solid('engine', box(0.52, 0.26, 0.34), 'E', 1.38, 0.5, 0);
    solid('engine', box(0.52, 0.09, 0.32), 'E', 1.38, 0.69, 0);
    solid('engine', box(0.46, 0.05, 0.24), 'E', 1.38, 0.77, 0);
    [[0.4, 0, 0.07], [0.6, -0.12, 0.045], [0.6, 0.12, 0.045]].forEach(([y, z, r]) => solid('engine', new T.CylinderGeometry(r, r, 0.04, 24).rotateZ(Math.PI / 2), 'E', 1.68, y, z));
    solid('engine', box(0.05, 0.32, 0.8), 'E', 1.92, 0.5, 0);
    // Масло и фильтры: поддон, фильтр, коробка, воздушный фильтр
    solid('maintenance', box(0.44, 0.1, 0.28), 'E', 1.38, 0.31, 0);
    solid('maintenance', new T.CylinderGeometry(0.05, 0.05, 0.14, 20), 'E', 1.3, 0.34, 0.24);
    solid('maintenance', box(0.5, 0.24, 0.3), 'E', 0.8, 0.36, 0);
    solid('maintenance', box(0.26, 0.14, 0.24), 'E', 1.22, 0.68, -0.36);
    // Диагностика: блок управления, аккумулятор, разъём под рулём
    solid('diagnostics', box(0.2, 0.05, 0.16), 'E', 1.05, 0.72, 0.42);
    solid('diagnostics', box(0.26, 0.19, 0.17), 'E', 1.66, 0.62, 0.45);
    solid('diagnostics', box(0.05, 0.06, 0.12), 'E', 0.62, 0.6, 0.4);

    // Запаска на задней двери есть только у внедорожника
    const spare = [];
    if (zones.tires) {
      const g = new T.LatheGeometry([[0.1, -0.09], [0.31, -0.11], [0.38, -0.08], [0.38, 0.08], [0.31, 0.11], [0.1, 0.09]].map((p) => new T.Vector2(...p)), 40).rotateZ(Math.PI / 2);
      spare.push(new T.Mesh(g, zones.tires.fill), new T.LineSegments(new T.EdgesGeometry(g, 20), zones.tires.edge));
      spare.forEach((o) => auto.add(o));
    }

    /* Превращение кузова: линии и узлы идут к новым размерам за 0,8 с */
    const sizes = (id) => { const q = shapeOf(id); return { rear: q.axle[0], front: q.axle[1], r: q.r, sill: q.sill, hw: q.hw, end: q.ends[0], tall: q.tall, long: q.ends[1] - q.ends[0], spare: q === SHAPES.offroad ? 1 : 0 }; };
    let shape = car, size = sizes(car), morph = null;
    place(size);
    function reshape(id) {
      shape = id;
      morph = { t: 0, from: bodyGeo.attributes.position.array.slice(), to: linesOf(id), a: { ...size }, b: sizes(id) };
      if (reduced) step(1);
    }
    function step(dt) {
      if (!morph) return;
      morph.t = Math.min(1, morph.t + dt / 0.8);
      const k = smooth(morph.t), arr = bodyGeo.attributes.position.array;
      for (let i = 0; i < arr.length; i++) arr[i] = morph.from[i] + (morph.to[i] - morph.from[i]) * k;
      bodyGeo.attributes.position.needsUpdate = true;
      Object.keys(size).forEach((n) => { size[n] = morph.a[n] + (morph.b[n] - morph.a[n]) * k; });
      place(size);
      if (morph.t === 1) morph = null;
    }

    /* Пол: тонкая сетка размеров */
    {
      const p = [];
      for (let i = -6; i <= 6; i++) { p.push(i * 0.5, 0, -1.5, i * 0.5, 0, 1.5); }
      for (let i = -3; i <= 3; i++) { p.push(-3, 0, i * 0.5, 3, 0, i * 0.5); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
      auto.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: 0x3a4753, transparent: true, opacity: 0.5 })));
    }

    /* 4.3 Ракурс: чертёж поворачивается к узлу, который отметили */
    const VIEW = { diagnostics: [0.75, 0.42], maintenance: [0.62, 0.2], brakes: [0.35, 0.16], suspension: [0.5, 0.22], engine: [0.85, 0.5], tires: [0.22, 0.12] };
    let yaw = 0.62, pitch = 0.3, goal = [0.62, 0.3], drag = null, hot = null;
    onChange = (group) => {
      if (group && VIEW[group]) goal = VIEW[group].slice();
      if (car !== shape) { reshape(car); goal = [0.5, 0.24]; } // новый кузов показываем сбоку
      if (reduced) paint(0);
    };
    sections.forEach((s) => { // наведение на группу подсвечивает её узлы
      s.addEventListener('pointerenter', () => { hot = s.id; });
      s.addEventListener('pointerleave', () => { if (hot === s.id) hot = null; });
    });
    if (!reduced && window.matchMedia('(pointer: fine)').matches) {
      canvas.style.cursor = 'grab';
      canvas.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; });
      canvas.addEventListener('pointermove', (e) => {
        if (!drag) return;
        goal[0] += (e.clientX - drag[0]) * 0.008; goal[1] = clamp(goal[1] + (e.clientY - drag[1]) * 0.005, -0.15, 1.3);
        drag = [e.clientX, e.clientY];
      });
      const drop = () => { drag = null; canvas.style.cursor = 'grab'; };
      canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
    }

    /* 4.4 Кадр */
    let time = 0;
    function paint(dt) {
      time += dt;
      step(dt);
      const k = dt ? 1 - Math.exp(-dt * 5) : 1;
      yaw += (goal[0] - yaw) * k; pitch += (goal[1] - pitch) * k;
      const active = new Set([...picked].map((id) => works.get(id).group));
      Object.entries(zones).forEach(([id, z]) => {
        z.glow += ((active.has(id) ? 1 : 0) - z.glow) * k;
        z.hint += ((hot === id ? 1 : 0) - z.hint) * k;
        z.fill.color.copy(COLD).lerp(HOT, z.glow); z.edge.color.copy(z.fill.color);
        z.fill.opacity = 0.03 + z.hint * 0.2 * (1 - z.glow) + z.glow * 0.5;
        z.edge.opacity = 0.28 + z.hint * 0.5 + z.glow * 0.6;
      });
      const d = zones.diagnostics ? zones.diagnostics.glow : 0;
      wave.uOn.value = d; wave.uX.value = reduced ? 0 : -2.6 + (time * 1.1 % 5.2);

      auto.rotation.y = -yaw + (reduced ? 0 : Math.sin(time * 0.35) * 0.09);
      // Машина целиком в кадре при любых пропорциях
      const aspect = W / H, grow = Math.max(size.long / 4, 1 + (size.tall - 1.43) * 0.32);
      const dist = Math.max(9.2, 13.4 / aspect * 0.86) * grow, mid = size.tall * 0.435;
      camera.position.set(0, mid + Math.sin(pitch) * dist, Math.cos(pitch) * dist);
      camera.lookAt(0, mid, 0);
      scene.fog.near = dist - 1.2; scene.fog.far = dist + 4.6;
      renderer.render(scene, camera);
    }
    let W = 1, H = 1;
    function resize() {
      W = stage.clientWidth || 1; H = stage.clientHeight || 1;
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      // На телефоне сверху может стоять шапка: опускаем машину
      camera.setViewOffset(W, H, 0, narrow.matches ? -H * 0.08 : 0, W, H);
      paint(0.0001);
    }
    new ResizeObserver(resize).observe(stage);
    resize();
    show.classList.add('is-ready');
    if (reduced) { sections.forEach((s) => ['pointerenter', 'pointerleave'].forEach((e) => s.addEventListener(e, () => paint(0)))); return; }

    let visible = true, before = performance.now();
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(stage);
    (function loop(now) {
      const dt = clamp((now - before) / 1000, 0, 0.05); before = now;
      if (visible && dt) paint(dt);
      requestAnimationFrame(loop);
    })(before);
  }
})();
