/* =====================================================================
   services3d.js — 3D-витрина страницы «Услуги».
   Шесть узлов, по одному на услугу. Прокрутка меняет их местами, разбирает
   и собирает. Мышью узел можно повернуть.
   Обычный скрипт, Three.js через import('three'): работает и с file://.
   ===================================================================== */
(async function () {
  'use strict';

  const show = document.getElementById('svc-show');
  if (!show) return;

  const { reduced, scrollTo } = window.STO;
  const canvas = document.getElementById('parts');
  const stage = canvas.parentElement;
  const sections = Array.from(show.querySelectorAll('.svc'));
  const narrow = window.matchMedia('(max-width: 900px)');
  const small = window.matchMedia('(max-width: 820px), (pointer: coarse)').matches;

  /* ------------------------------------------------------------------
     0. РАСКЛАДКА ПРОКРУТКИ
     Экран закреплён, прокрутка идёт по отрезкам каждой услуги:
       play — узел приезжает и разбирается, текст стоит на месте
       read — анимация закончена, можно читать. На телефоне два списка лежат
              на одном месте вкладками: прокрутка меняет вкладку, текст не едет
       out  — узел собирается и уезжает, текст меняется на следующий
     При «меньше движения» и без WebGL страница остаётся обычной.
     ------------------------------------------------------------------ */
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
  const pin = show.querySelector('.svc-pin'), list = show.querySelector('.svc-list');
  const ids = sections.map((s) => s.id), last = sections.length - 1;
  let pinned = !reduced, marks = [], track = [];
  const phone = window.matchMedia('(max-width: 700px)'); // здесь списки становятся вкладками
  const tabs = sections.map((s) => ({ heads: Array.from(s.querySelectorAll('.svc__lists h3')), lists: Array.from(s.querySelectorAll('.svc__lists ul')) }));

  function layout() {
    if (!pinned) return;
    const vh = pin.offsetHeight, tabbed = phone.matches, edge = tabbed ? 18 : narrow.matches ? 28 : 84;
    // Телефон: витрина уступает тексту столько места, чтобы услуга поместилась целиком
    show.classList.remove('is-tight'); show.style.removeProperty('--stage-h');
    if (tabbed) {
      const need = () => Math.max(...sections.map((s) => s.offsetHeight)) + edge * 2;
      if (vh - need() < vh * 0.27) show.classList.add('is-tight'); // совсем низкий экран: без вводной строки
      show.style.setProperty('--stage-h', Math.round(clamp(vh - need(), vh * 0.24, vh * 0.44)) + 'px');
    }
    const room = list.clientHeight;
    let y = 0;
    track = sections.map((s, i) => {
      const height = s.offsetHeight, over = Math.max(0, height + edge * 2 - room);
      const t = { start: y, play: vh * (tabbed ? 0.65 : 0.75), over, read: over + vh * (tabbed ? 0.8 : 0.25), out: i < last ? vh * 0.5 : 0, top: over ? edge : (room - height) / 2, tabbed };
      y += t.play + t.read + t.out;
      // Якорь услуги стоит там, где узел уже разобран, а текст виден с начала
      marks[i].style.top = t.start + t.play + 'px';
      return t;
    });
    const total = Math.round(y + vh) + 'px';
    if (show.style.height !== total) show.style.height = total;
  }

  if (pinned) {
    show.classList.add('is-pinned');
    marks = sections.map((s, i) => { // id переходит к якорю: сама услуга больше не двигается вместе со страницей
      const m = document.createElement('div');
      m.className = 'svc-mark'; m.tabIndex = -1;
      s.removeAttribute('id'); m.id = ids[i];
      show.append(m);
      return m;
    });
    layout();
  }
  function unpin() {
    if (!pinned) return;
    pinned = false;
    show.classList.remove('is-pinned'); show.style.height = '';
    marks.forEach((m) => m.remove());
    sections.forEach((s, i) => { s.id = ids[i]; s.style.cssText = ''; s.inert = false; showTab(i, null); });
  }
  // Какой список открыт: 0 или 1, null — вкладок нет, видны оба. Смена идёт сама за 0,2 с (CSS), а не от прокрутки
  function showTab(i, k) {
    const { heads, lists } = tabs[i];
    if (tabs[i].now === k) return;
    tabs[i].now = k;
    lists.forEach((l, n) => l.classList.toggle('is-off', k !== null && n !== k));
    heads.forEach((h, n) => h.classList.toggle('is-on', n === k));
  }

  // Вкладку можно и нажать: страница сама доедет до нужного места
  tabs.forEach(({ heads }, i) => heads.forEach((h, n) => h.addEventListener('click', () => {
    const t = track[i];
    if (pinned && t && t.tabbed) scrollTo(show.getBoundingClientRect().top + window.scrollY + t.start + t.play + t.read * (n ? 0.75 : 0.15), { duration: 0.6 });
  })));

  // Пришли по ссылке services.html#brakes: встать на якорь, когда высоты уже известны
  const hash = location.hash.slice(1);
  if (ids.includes(hash)) window.STO.holdAnchor(() => document.getElementById(hash));
  document.fonts.ready.then(layout);

  /* Состояние услуги i при прокрутке y (px от начала закрепления) */
  function phase(i, y) {
    const t = track[i], prevOut = i ? track[i - 1].out : 0;
    const a = y - t.start, o = t.out ? (a - t.play - t.read) / t.out : 0;
    return {
      enter: i ? smooth((a + prevOut * 0.3) / (prevOut * 0.3 + t.play * 0.35)) : 1,
      open: smooth((a / t.play - 0.25) / 0.7) * (1 - smooth(o / 0.5)),
      exit: smooth((o - 0.4) / 0.6),
      turn: 0.55 * smooth(a / t.play) + 0.45 * smooth(o), // пока читают, деталь не крутится
      tab: t.tabbed ? (a > t.play + t.read * 0.5 ? 1 : 0) : null,
      text: (i ? smooth((a + prevOut * 0.2) / (prevOut * 0.2 + t.play * 0.15)) : 1) * (1 - smooth((o - 0.3) / 0.45)),
      leaving: o > 0,
      shift: clamp(a - t.play - (t.read - t.over) / 2, 0, t.over)
    };
  }
  function updateText(phases) {
    sections.forEach((s, i) => {
      const { text, leaving, shift } = phases[i], on = text > 0.01;
      s.style.visibility = on ? 'visible' : 'hidden';
      if (s.inert === on) s.inert = !on;
      if (!on) return;
      s.style.opacity = text;
      showTab(i, phases[i].tab);
      s.style.transform = `translateY(${(track[i].top - shift + (1 - text) * (leaving ? -40 : 40)).toFixed(1)}px)`;
    });
  }

  /* ------------------------------------------------------------------
     1. ЗАГРУЗКА THREE.JS
     ------------------------------------------------------------------ */
  let T, renderer;
  const early = () => { if (pinned) updateText(sections.map((s, i) => phase(i, -show.getBoundingClientRect().top))); };
  early();
  window.addEventListener('scroll', early, { passive: true });
  try {
    T = await import('three');
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch (err) {
    console.warn('3D недоступно, показан текстовый вариант:', err);
    unpin();
    show.classList.add('is-flat');
    return;
  }
  renderer.setPixelRatio(small ? Math.min(window.devicePixelRatio, 1.5) : Math.min(window.devicePixelRatio, 1.75));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = !small;
  renderer.shadowMap.type = T.PCFSoftShadowMap;

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(32, 1, 0.1, 40);

  /* ------------------------------------------------------------------
     2. ПОМОЩНИКИ
     ------------------------------------------------------------------ */
  const TAU = Math.PI * 2;

  function mesh(geo, mat, parent, x = 0, y = 0, z = 0) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const box = (w, h, d, mat, p, x, y, z) => mesh(new T.BoxGeometry(w, h, d), mat, p, x, y, z);
  function cyl(r, len, mat, p, x, y, z, axis = 'y', seg = 48, r2 = r) {
    const g = new T.CylinderGeometry(r2, r, len, seg);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    return mesh(g, mat, p, x, y, z);
  }
  // Тело вращения по профилю [[радиус, высота], …]; axis 'x' — ось вбок
  function lathe(pts, mat, p, axis = 'y', seg = 72) {
    // Профиль обходим против часовой стрелки, иначе тело вывернется наизнанку
    const area = pts.reduce((s, [r, y], i) => { const [r2, y2] = pts[(i + 1) % pts.length]; return s + r * y2 - r2 * y; }, 0);
    const g = new T.LatheGeometry((area < 0 ? pts.slice().reverse() : pts).map((q) => new T.Vector2(...q)), seg);
    if (axis === 'x') g.rotateZ(-Math.PI / 2);
    return mesh(g, mat, p);
  }
  function tube(points, r, mat, p, seg = 80, closed = false) {
    const c = new T.CatmullRomCurve3(points.map((q) => new T.Vector3(...q)), closed);
    return mesh(new T.TubeGeometry(c, seg, r, 12, closed), mat, p);
  }
  // Плоский контур с толщиной и фаской, лежит в плоскости XY
  function plate(shape, depth, bevel, mat, p) {
    const g = new T.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 40 });
    g.translate(0, 0, -depth / 2 + bevel);
    return mesh(g, mat, p);
  }
  function roundRect(w, h, r) {
    const s = new T.Shape(), x = w / 2, y = h / 2;
    s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
    s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
    return s;
  }

  /* ------------------------------------------------------------------
     3. СВЕТ И ОТРАЖЕНИЯ
     ------------------------------------------------------------------ */
  {
    const env = new T.Scene(); env.background = new T.Color(0x11151a);
    const panel = (c, k, w, h, x, y, z) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
    };
    panel(0xffe6c8, 8, 5, 1.2, 0, 6, 2);
    panel(0xffffff, 4, 1.4, 6, 6, 1, 4);
    panel(0x9cc8ff, 3, 1.6, 6, -7, 1, 1);
    panel(0xff8a3c, 2, 4, 1, 3, -4, 5);
    const pm = new T.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(env, 0.02).texture;
    pm.dispose();
  }
  const key = new T.SpotLight(0xffdfbd, 190, 0, 0.6, 0.8, 1.7);
  key.position.set(3.5, 5.5, 5.5); key.castShadow = !small;
  key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.03; key.shadow.radius = 4;
  scene.add(key, key.target);
  const rim = new T.DirectionalLight(0x7fb8ff, 1.6); rim.position.set(-5, 2, -4); scene.add(rim);
  scene.add(new T.HemisphereLight(0xb9cce2, 0x1a1512, 0.7));

  const std = (color, rough, metal, extra) => new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
  const M = {
    steel: std(0xc3cad1, 0.27, 0.95),
    alu: std(0xa7b0b8, 0.42, 0.85),
    cast: std(0x6b737b, 0.6, 0.7),
    dark: std(0x2e343b, 0.45, 0.45),
    rubber: std(0x2a2e33, 0.72, 0.05),
    orange: std(0xff6200, 0.42, 0.15),
    paper: std(0xd9b277, 0.9, 0, { side: T.DoubleSide }),
    pad: std(0x3d3a38, 0.95, 0),
    copper: std(0xd08a4e, 0.35, 0.9)
  };

  /* ------------------------------------------------------------------
     4. УЗЛЫ. part(смещение) — группа, которая отъезжает при разборе
     ------------------------------------------------------------------ */
  const models = [];
  function model(pose, build) {
    const root = new T.Group(), body = new T.Group();
    body.rotation.set(...pose.rot); body.scale.setScalar(pose.scale || 1); body.position.x = pose.x || 0;
    root.add(body); scene.add(root);
    const m = { root, body, parts: [], anchors: {}, pose, tick: null };
    const part = (off) => { const g = new T.Group(); body.add(g); m.parts.push({ g, off: new T.Vector3(...off) }); return g; };
    const anchor = (name, parent, x, y, z) => { const o = new T.Object3D(); o.position.set(x, y, z); parent.add(o); m.anchors[name] = o; };
    build(part, anchor, m);
    models.push(m);
  }

  /* 4.1 Диагностика: сканер с кабелем и разъёмом OBD-II */
  model({ rot: [-0.12, -0.45, 0.06], scale: 1.05, x: -0.15 }, (part, anchor, m) => {
    const body = part([-0.12, 0.1, 0]);
    plate(roundRect(1.6, 2.1, 0.2), 0.3, 0.05, M.dark, body);
    [-1, 1].forEach((s) => plate(roundRect(0.18, 1.5, 0.08), 0.38, 0.05, M.orange, body).position.x = s * 0.8);
    [-0.42, 0, 0.42].forEach((x, i) => cyl(0.11, 0.08, i === 1 ? M.orange : M.alu, body, x, -0.72, 0.17, 'z', 32));

    const screen = part([-0.12, 0.1, 0.55]);
    plate(roundRect(1.3, 1.16, 0.06), 0.06, 0.015, M.rubber, screen).position.set(0, 0.32, 0.17);
    const c = document.createElement('canvas'); c.width = 512; c.height = 448;
    const g = c.getContext('2d'), tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    const glass = new T.Mesh(new T.PlaneGeometry(1.2, 1.05), new T.MeshBasicMaterial({ map: tex, toneMapped: false }));
    glass.position.set(0, 0.32, 0.205); screen.add(glass);
    let last = -1;
    m.tick = (time) => { // осциллограмма бежит примерно 20 раз в секунду
      const step = Math.floor(time * 20); if (step === last) return; last = step;
      g.fillStyle = '#071522'; g.fillRect(0, 0, 512, 448);
      g.strokeStyle = 'rgba(63,169,245,.2)'; g.lineWidth = 1; g.beginPath();
      for (let i = 0; i <= 512; i += 64) { g.moveTo(i, 0); g.lineTo(i, 448); g.moveTo(0, i); g.lineTo(512, i); }
      g.stroke();
      g.strokeStyle = '#3FA9F5'; g.lineWidth = 6; g.lineJoin = 'round'; g.beginPath();
      for (let x = 0; x <= 512; x += 4) {
        const p = ((x + step * 9) % 170) / 170;
        const y = p < 0.1 ? Math.sin(p / 0.1 * Math.PI) * 24 : p > 0.2 && p < 0.26 ? -24 : p >= 0.26 && p < 0.32 ? 130 : p >= 0.32 && p < 0.38 ? -44 : 0;
        x ? g.lineTo(x, 250 - y) : g.moveTo(x, 250 - y);
      }
      g.stroke();
      g.fillStyle = '#FF6A00'; g.fillRect(28, 380, 18, 18);
      g.fillStyle = '#EEF0F2'; g.font = '600 34px Inter, sans-serif'; g.fillText(STO.say('Знайдено помилку'), 62, 401);
      tex.needsUpdate = true;
    };

    const plug = part([0.5, -0.32, 0.35]);
    const s = new T.Shape(); s.moveTo(-0.36, -0.13); s.lineTo(0.36, -0.13); s.lineTo(0.3, 0.15); s.lineTo(-0.3, 0.15); s.closePath();
    const head = new T.Group(); head.position.set(1.0, -1.05, 0.25); head.rotation.set(0.25, 0.35, 0.1); plug.add(head);
    plate(s, 0.42, 0.03, M.dark, head);
    plate(s, 0.12, 0.035, M.orange, head).position.z = -0.24;
    for (let i = 0; i < 16; i++) box(0.022, 0.05, 0.14, M.copper, head, -0.23 + (i % 8) * 0.066, i < 8 ? 0.06 : -0.04, 0.2);
    // Кабель перестраивается под расстояние до разъёма
    const cable = new T.Mesh(new T.BufferGeometry(), M.rubber); cable.castShadow = true; m.body.add(cable);
    const from = m.parts[0].g, to = plug;
    let was = -1;
    m.after = (k) => {
      if (Math.abs(k - was) < 0.002) return; was = k;
      const a = new T.Vector3(0, 1.02, -0.02).add(from.position), b = new T.Vector3(0.93, -1.02, 0.03).add(to.position);
      const curve = new T.CatmullRomCurve3([a, a.clone().add(new T.Vector3(0.12, 0.3, -0.1)), new T.Vector3(0.95, 1.05, -0.35), new T.Vector3(1.28, 0.1, -0.5), b.clone().add(new T.Vector3(-0.05, 0.15, -0.45)), b]);
      cable.geometry.dispose(); cable.geometry = new T.TubeGeometry(curve, 70, 0.045, 12);
    };
    anchor('screen', screen, -0.5, 0.7, 0.2); anchor('cable', m.body, 1.27, 0.2, -0.46); anchor('plug', head, 0.3, 0, 0.1);
  });

  /* 4.2 Масляный фильтр, разобранный по оси */
  model({ rot: [0.3, 0.3, -0.22], scale: 0.98 }, (part, anchor) => {
    const can = part([0, 0.95, 0]);
    lathe([[0, 0.92], [0.3, 0.92], [0.52, 0.88], [0.62, 0.78], [0.64, 0.6], [0.64, -0.62], [0.67, -0.64], [0.67, -0.72], [0.62, -0.72], [0.6, -0.6], [0.6, 0.58], [0, 0.85]], M.orange, can);
    for (let i = 0; i < 15; i++) { const a = i / 15 * TAU; cyl(0.04, 0.3, M.orange, can, Math.cos(a) * 0.625, 0.4, Math.sin(a) * 0.625, 'y', 12); }
    lathe([[0.645, 0.12], [0.648, 0.12], [0.648, -0.4], [0.645, -0.4]], M.dark, can);

    // Гофрированная бумага: звезда, вытянутая вверх
    const core = part([0, -0.28, 0]);
    const N = 44, star = new T.Shape();
    for (let i = 0; i <= N * 2; i++) { const a = i / (N * 2) * TAU, r = i % 2 ? 0.53 : 0.33; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    const hole = new T.Path(); hole.absarc(0, 0, 0.27, 0, TAU, true); star.holes.push(hole);
    const g = new T.ExtrudeGeometry(star, { depth: 1.05, bevelEnabled: false }); g.rotateX(Math.PI / 2); g.translate(0, 0.52, 0);
    mesh(g, M.paper, core);
    [0.55, -0.55].forEach((y) => lathe([[0.2, y - 0.03], [0.56, y - 0.03], [0.56, y + 0.03], [0.2, y + 0.03], [0.2, y - 0.03]], M.steel, core));

    const base = part([0, -0.72, 0]);
    lathe([[0.16, -0.72], [0.62, -0.72], [0.62, -0.64], [0.16, -0.64], [0.16, -0.72]], M.steel, base);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; cyl(0.05, 0.09, M.dark, base, Math.cos(a) * 0.33, -0.68, Math.sin(a) * 0.33, 'y', 18); }
    const seal = part([0, -1.0, 0]);
    const ring = mesh(new T.TorusGeometry(0.5, 0.045, 14, 72), M.rubber, seal, 0, -0.76, 0); ring.rotation.x = Math.PI / 2;
    anchor('can', can, -0.64, 0.1, 0.1); anchor('pleat', core, 0.53, 0.1, 0.1); anchor('seal', seal, -0.5, -0.76, 0.1);
  });

  /* 4.3 Тормоза: вентилируемый диск, колодки, суппорт. Ось X */
  model({ rot: [0.1, -0.85, 0], scale: 0.98, x: 0.42 }, (part, anchor) => {
    const rotor = part([-0.2, 0, 0]);
    [-0.07, 0.07].forEach((x) => lathe([[0.55, x - 0.03], [1.2, x - 0.03], [1.2, x + 0.03], [0.55, x + 0.03], [0.55, x - 0.03]], M.steel, rotor, 'x', 96));
    for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, b = box(0.08, 0.55, 0.025, M.cast, rotor, 0, Math.cos(a) * 0.89, Math.sin(a) * 0.89); b.rotation.x = a; }
    for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, r = 0.72 + (i % 4) * 0.125; cyl(0.024, 0.205, M.dark, rotor, 0, Math.cos(a) * r, Math.sin(a) * r, 'x', 12); }
    lathe([[0.2, 0.32], [0.52, 0.32], [0.56, 0.28], [0.57, 0.02], [0.5, 0.02], [0.5, 0.25], [0.2, 0.25], [0.2, 0.32]], M.cast, rotor, 'x');
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; cyl(0.04, 0.32, M.steel, rotor, 0.42, Math.cos(a) * 0.36, Math.sin(a) * 0.36, 'x', 18); }

    // Дуга колодки и суппорта в плоскости YZ, со стороны +Z
    const arc = (r0, r1, a) => { const s = new T.Shape(); s.absarc(0, 0, r1, -a, a, false); s.absarc(0, 0, r0, a, -a, true); s.closePath(); return s; };
    const turned = (parent) => { const g = new T.Group(); g.rotation.y = -Math.PI / 2; g.rotation.x = -0.35; parent.add(g); return g; };
    const pads = [part([0.42, 0, 0.3]), part([-0.62, 0, 0.3])].map((p, i) => {
      const g = turned(p), s = i ? 1 : -1; // локальная Z здесь смотрит вдоль −X мира
      plate(arc(0.7, 1.16, 0.42), 0.1, 0.015, M.pad, g).position.z = s * 0.16;
      plate(arc(0.68, 1.2, 0.46), 0.05, 0.012, M.copper, g).position.z = s * 0.235;
      return g;
    });
    const caliper = turned(part([0.55, 0.34, 0.6]));
    plate(arc(0.82, 1.42, 0.44), 0.18, 0.05, M.orange, caliper).position.z = -0.38;
    plate(arc(0.86, 1.42, 0.42), 0.17, 0.04, M.orange, caliper).position.z = 0.37;
    plate(arc(1.27, 1.42, 0.42), 0.66, 0.04, M.orange, caliper);
    [-0.24, 0.24].forEach((a) => cyl(0.1, 0.05, M.steel, caliper, Math.cos(a) * 1.1, Math.sin(a) * 1.1, -0.49, 'z', 36));
    anchor('rotor', rotor, 0.1, -1.05, 0.3); anchor('pads', pads[0], 0.75, -0.3, -0.2); anchor('caliper', caliper, 1.2, 0.35, -0.45);
  });

  /* 4.4 Стойка: пружина сжимается, пока узел собран */
  model({ rot: [0.1, 0.4, -0.16], scale: 0.92 }, (part, anchor, m) => {
    const mount = part([0, 0.62, 0]);
    lathe([[0.1, 1.42], [0.62, 1.42], [0.68, 1.36], [0.66, 1.28], [0.42, 1.24], [0.1, 1.24], [0.1, 1.42]], M.cast, mount);
    lathe([[0.1, 1.5], [0.27, 1.5], [0.32, 1.44], [0.32, 1.4], [0.1, 1.4]], M.rubber, mount);
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; cyl(0.045, 0.3, M.steel, mount, Math.cos(a) * 0.5, 1.52, Math.sin(a) * 0.5, 'y', 18); }

    const spring = part([0, 0.1, 0]);
    const H = 1.55, TURNS = 6.2, pts = [];
    for (let i = 0; i <= 190; i++) { const t = i / 190, a = t * TAU * TURNS; pts.push([Math.cos(a) * 0.5, t * H, Math.sin(a) * 0.5]); }
    const coil = tube(pts, 0.062, M.orange, spring, 420);
    coil.position.y = -0.36;
    m.after = (k, time) => { coil.scale.y = 1 + (reduced ? 0 : Math.sin(time * 1.6) * 0.035 * (1 - k)); };

    const shock = part([0, -0.62, 0]);
    cyl(0.075, 1.5, M.steel, shock, 0, 0.62, 0);
    cyl(0.12, 0.42, M.rubber, shock, 0, 0.98, 0, 'y', 28, 0.09);
    cyl(0.27, 1.15, M.dark, shock, 0, -0.68, 0);
    lathe([[0.27, -0.42], [0.66, -0.44], [0.69, -0.38], [0.66, -0.36], [0.27, -0.36]], M.cast, shock);
    [-0.14, 0.14].forEach((x) => box(0.06, 0.5, 0.42, M.cast, shock, x, -1.36, 0.06));
    [-1.24, -1.48].forEach((y) => cyl(0.055, 0.46, M.steel, shock, 0, y, 0.1, 'x', 6));
    anchor('mount', mount, 0.66, 1.33, 0.1); anchor('spring', spring, -0.5, 0.45, 0.15); anchor('shock', shock, 0.27, -0.75, 0.05);
  });

  /* 4.5 Поршень с кольцами, пальцем и шатуном */
  model({ rot: [0.16, -0.55, 0.1], scale: 0.9 }, (part, anchor) => {
    const piston = part([0, 0.42, 0]);
    lathe([[0, 1.36], [0.4, 1.33], [0.68, 1.36], [0.72, 1.32], [0.72, 1.24], [0.66, 1.24], [0.66, 1.17], [0.72, 1.17], [0.72, 1.08], [0.66, 1.08], [0.66, 1.01], [0.72, 1.01], [0.72, 0.92], [0.66, 0.92], [0.66, 0.83], [0.72, 0.83], [0.72, 0.3], [0.62, 0.3], [0.6, 0.8], [0, 0.85]], M.alu, piston);
    [-1, 1].forEach((s) => { cyl(0.2, 0.03, M.dark, piston, s * 0.715, 0.55, 0, 'x', 32); });
    const rings = part([0, 0.92, 0]);
    const ring = (y, h, mat) => lathe([[0.665, y], [0.755, y], [0.755, y + h], [0.665, y + h], [0.665, y]], mat, rings, 'y', 96);
    // На собранном поршне кольца лежат в канавках, при разборе поднимаются над ним
    ring(1.175, 0.055, M.steel); ring(1.015, 0.055, M.copper); ring(0.835, 0.075, M.steel);
    const pin = part([-0.95, 0.3, 0.1]);
    lathe([[0.1, -0.6], [0.16, -0.6], [0.16, 0.6], [0.1, 0.6], [0.1, -0.6]], M.steel, pin, 'x', 40).position.y = 0.55;

    const rod = part([0, -0.18, 0]);
    lathe([[0.17, -0.14], [0.29, -0.14], [0.29, 0.14], [0.17, 0.14], [0.17, -0.14]], M.steel, rod, 'x', 48).position.y = 0.55;
    const beam = new T.Shape(); beam.moveTo(-0.14, 0.34); beam.lineTo(0.14, 0.34); beam.lineTo(0.24, -0.62); beam.lineTo(-0.24, -0.62); beam.closePath();
    const b = plate(beam, 0.17, 0.02, M.cast, rod); b.rotation.y = Math.PI / 2;
    [-1, 1].forEach((s) => { const e = plate(roundRect(0.05, 0.86, 0.02), 0.24, 0.01, M.cast, rod); e.position.set(0, -0.15, s * 0.17); e.rotation.set(-s * 0.1, Math.PI / 2, 0); });
    const half = (dir) => { const s = new T.Shape(); s.absarc(0, 0, 0.5, 0, Math.PI, false); s.absarc(0, 0, 0.36, Math.PI, 0, true); s.closePath(); return [s, dir]; };
    const big = (p, dir) => { const e = plate(half()[0], 0.3, 0.02, M.cast, p); e.position.y = -0.98; e.rotation.set(0, Math.PI / 2, 0); if (dir < 0) e.rotation.x = Math.PI; return e; };
    big(rod, 1);
    const cap = part([0, -0.62, 0]);
    big(cap, -1);
    [-1, 1].forEach((s) => { box(0.26, 0.26, 0.14, M.cast, rod, 0, -0.86, s * 0.47); box(0.26, 0.2, 0.14, M.cast, cap, 0, -1.09, s * 0.47); cyl(0.045, 0.5, M.steel, cap, 0, -1.02, s * 0.47, 'y', 18); cyl(0.075, 0.08, M.steel, cap, 0, -1.23, s * 0.47, 'y', 6); });
    anchor('rings', rings, 0.75, 1.05, 0.05); anchor('piston', piston, -0.5, 0.42, 0.52); anchor('rod', rod, 0.1, -0.3, 0.15);
  });

  /* 4.6 Колесо: шина, диск, болты. Ось X */
  model({ rot: [0.08, -0.8, 0], scale: 0.96, x: 0.1 }, (part, anchor) => {
    const tire = part([-0.75, 0, 0]);
    lathe([[0.86, -0.4], [1.02, -0.45], [1.2, -0.44], [1.33, -0.35], [1.36, -0.24], [1.36, -0.15], [1.31, -0.145], [1.31, -0.1], [1.36, -0.095], [1.36, 0.095], [1.31, 0.1], [1.31, 0.145], [1.36, 0.15], [1.36, 0.24], [1.33, 0.35], [1.2, 0.44], [1.02, 0.45], [0.86, 0.4], [0.9, 0.36], [1.25, 0.3], [1.25, -0.3], [0.9, -0.36], [0.86, -0.4]], M.rubber, tire, 'x', 110);
    [-1, 1].forEach((s) => { for (let i = 0; i < 64; i++) { const a = i / 64 * TAU, b = box(0.15, 0.05, 0.035, M.rubber, tire, s * 0.29, Math.cos(a) * 1.35, Math.sin(a) * 1.35); b.rotation.x = a; b.rotation.y = s * 0.35; } });

    const rimPart = part([0.32, 0, 0]);
    lathe([[0.8, -0.4], [0.9, -0.4], [0.88, -0.32], [0.76, -0.2], [0.76, 0.2], [0.88, 0.32], [0.92, 0.42], [0.86, 0.43], [0.8, 0.33], [0.7, 0.22], [0.7, -0.2], [0.8, -0.4]], M.steel, rimPart, 'x', 110);
    for (let i = 0; i < 5; i++) {
      const sp = new T.Group(); sp.rotation.x = i / 5 * TAU; rimPart.add(sp);
      [-1, 1].forEach((s) => { const b = box(0.11, 0.62, 0.15, M.steel, sp, 0.27, 0.5, s * 0.12); b.rotation.x = s * 0.1; b.rotation.z = -0.12; });
    }
    lathe([[0.1, 0.32], [0.24, 0.32], [0.3, 0.26], [0.3, 0.08], [0.1, 0.08]], M.steel, rimPart, 'x', 48);
    cyl(0.11, 0.05, M.orange, rimPart, 0.32, 0, 0, 'x', 32);
    const bolts = part([1.15, 0, 0]);
    for (let i = 0; i < 5; i++) { const a = (i + 0.5) / 5 * TAU, y = Math.cos(a) * 0.2, z = Math.sin(a) * 0.2; cyl(0.032, 0.26, M.steel, bolts, 0.24, y, z, 'x', 16); cyl(0.052, 0.09, M.orange, bolts, 0.38, y, z, 'x', 6); }
    anchor('tire', tire, 0.2, 1.3, 0.3); anchor('rim', rimPart, 0.4, -0.85, 0.2); anchor('bolts', bolts, 0.42, 0.2, 0.05);
  });

  /* ------------------------------------------------------------------
     5. ПОВОРОТНЫЙ КРУГ: тонкая шкала под узлом
     ------------------------------------------------------------------ */
  const dial = new T.Group(); dial.position.y = -1.86; scene.add(dial);
  {
    const pos = [];
    const R = 1.6;
    for (let i = 0; i < 160; i++) { const a = i / 160 * TAU, b = (i + 1) / 160 * TAU; pos.push(Math.cos(a) * R, 0, Math.sin(a) * R, Math.cos(b) * R, 0, Math.sin(b) * R); }
    for (let i = 0; i < 72; i++) { const a = i / 72 * TAU, r = i % 6 ? R - 0.07 : R - 0.18; pos.push(Math.cos(a) * R, 0, Math.sin(a) * R, Math.cos(a) * r, 0, Math.sin(a) * r); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    dial.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: 0x3fa9f5, transparent: true, opacity: 0.45 })));
  }

  /* ------------------------------------------------------------------
     6. ВЫНОСКИ
     ------------------------------------------------------------------ */
  const svg = document.getElementById('part-lines'), NS = 'http://www.w3.org/2000/svg';
  const callouts = Array.from(stage.querySelectorAll('.callout')).map((el) => {
    const line = document.createElementNS(NS, 'polyline'), dot = document.createElementNS(NS, 'circle');
    line.setAttribute('stroke', '#C5CDD5'); dot.setAttribute('fill', '#C5CDD5'); dot.setAttribute('r', 3.5);
    svg.append(line, dot);
    return { el, line, dot, dx: +el.dataset.dx, dy: +el.dataset.dy, model: +el.dataset.model, target: models[+el.dataset.model].anchors[el.dataset.anchor] };
  });
  const v = new T.Vector3();
  function updateCallouts(strength) {
    if (narrow.matches) return;
    callouts.forEach((c) => {
      const o = strength[c.model];
      c.el.style.opacity = c.line.style.opacity = c.dot.style.opacity = o;
      if (!o) return;
      c.target.getWorldPosition(v).project(camera);
      const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H, right = c.dx >= 0, w = c.w || (c.w = c.el.offsetWidth);
      let lx = x + c.dx * o; const ly = clamp(y + c.dy * o, 100, H - 40);
      lx = right ? Math.min(lx, railX - w - 26) : Math.max(lx, w + 12); // справа не заходит на шкалу
      c.el.style.transform = `translate(${(right ? lx : lx - w).toFixed(1)}px, ${(ly - 17).toFixed(1)}px)`;
      c.line.setAttribute('points', `${x},${y} ${x + (lx - x) * 0.6},${ly} ${lx},${ly}`);
      c.dot.setAttribute('cx', x); c.dot.setAttribute('cy', y);
    });
  }

  /* ------------------------------------------------------------------
     7. РАЗМЕРЫ, ШКАЛА, ПОВОРОТ МЫШЬЮ
     ------------------------------------------------------------------ */
  let W = 1, H = 1, railX = 1, bounds = [];
  function measure() {
    W = stage.clientWidth; H = stage.clientHeight;
    renderer.setSize(W, H, false);
    railX = stage.querySelector('.rail').offsetLeft + stage.querySelector('.rail').offsetWidth;
    camera.aspect = W / H;
    // На широком экране узел чуть левее центра: справа шкала этапов
    camera.setViewOffset(W, H, narrow.matches ? 0 : W * 0.05, narrow.matches ? -H * 0.055 : 0, W, H);
    layout();
    bounds = sections.map((s) => { const r = s.getBoundingClientRect(); return [r.top + window.scrollY, r.height]; });
    callouts.forEach((c) => { c.w = 0; });
  }
  // Обычный режим («меньше движения»): номер услуги, на которой стоит экран
  function flowIndex() {
    const line = window.scrollY + (narrow.matches ? H + 80 : window.innerHeight / 2);
    let i = 0;
    while (i < last && line >= bounds[i][0] + bounds[i][1]) i++;
    return i;
  }

  const buttons = Array.from(stage.querySelectorAll('.rail button')), railFill = stage.querySelector('.rail__fill');
  buttons.forEach((b) => b.addEventListener('click', () => scrollTo(document.getElementById(b.dataset.goto), { duration: 1.4 })));

  /* Поворот мышью: по инерции возвращается к исходному ракурсу */
  let drag = null, yaw = 0, pitch = 0;
  if (!small && !reduced) {
    canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      yaw += (e.clientX - drag.x) * 0.009; pitch = clamp(pitch + (e.clientY - drag.y) * 0.006, -0.9, 0.9);
      drag = { x: e.clientX, y: e.clientY };
    });
    const drop = () => { drag = null; canvas.style.cursor = 'grab'; };
    canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
  }

  /* ------------------------------------------------------------------
     8. КАДР
     ------------------------------------------------------------------ */
  let pos = 0, time = 0;
  const STILL = { enter: 1, open: 1, exit: 0, turn: 0.45, text: 1 };
  const GONE = { enter: 1, open: 0, exit: 1, turn: 0, text: 0 };

  function frame(dt) {
    time += dt;
    let phases;
    if (pinned) {
      const goal = window.scrollY - (show.getBoundingClientRect().top + window.scrollY);
      pos = !dt || Math.abs(goal - pos) > window.innerHeight * 1.5 ? goal : pos + (goal - pos) * (1 - Math.exp(-dt * 11));
      phases = models.map((m, i) => phase(i, pos));
      updateText(phases);
    } else {
      const n = flowIndex();
      phases = models.map((m, i) => (i === n ? STILL : GONE));
    }
    if (!drag) { const k = Math.exp(-dt * 1.4); yaw *= k; pitch *= k; }

    let current = 0, spin = 0;
    const strength = models.map((m, i) => {
      const { enter, exit, open, turn } = phases[i], seen = enter * (1 - exit);
      if (!i || phases[i].text > 0.3 && enter > 0.02) { current = i; spin = i + turn; }
      m.root.visible = seen > 0.002;
      if (!m.root.visible) return 0;
      m.root.position.y = (enter - 1) * 3.4 + exit * 3.4;
      m.root.scale.setScalar(0.72 + 0.28 * seen);
      m.root.rotation.set(pitch, yaw + (turn - 0.45) * 0.9 + (reduced ? 0 : Math.sin(time * 0.5) * 0.05), 0);
      m.parts.forEach((q) => q.g.position.copy(q.off).multiplyScalar(open));
      if (m.tick) m.tick(time);
      if (m.after) m.after(open, time);
      return clamp(open * 1.6 - 0.6) * seen;
    });

    dial.rotation.y = -spin * 0.9 - yaw;
    // На узком экране камера дальше, чтобы узел не заходил под шапку
    camera.position.set(0, 0.55, narrow.matches ? 10.2 : 8.6);
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    updateCallouts(strength);

    buttons.forEach((b, i) => b.classList.toggle('is-active', i === current));
    railFill.style.transform = `scaleY(${(current + (current < last ? phases[current].exit : 0)) / last})`;
  }

  window.removeEventListener('scroll', early);
  measure();
  frame(0);
  const sizes = new ResizeObserver(() => { measure(); frame(0); }); // шрифты и ширина меняют высоту текста
  sizes.observe(stage);
  sections.forEach((s) => sizes.observe(s));
  if (reduced) {
    let shown = -1;
    window.addEventListener('scroll', () => { const n = flowIndex(); if (n !== shown) { shown = n; frame(0); } }, { passive: true });
  } else {
    let visible = false;
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(stage);
    let before = performance.now();
    (function loop(now) {
      const dt = clamp((now - before) / 1000, 0, 0.05); before = now;
      if (visible) frame(dt);
      requestAnimationFrame(loop);
    })(before);
  }
  show.classList.add('is-ready');
})();
