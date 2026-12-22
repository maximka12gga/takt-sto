/* =====================================================================
   about3d.js — прогулка по сервису: мастерская в разрезе и камера,
   которую ведёт прокрутка. Экран закреплён, пока камера не дойдёт до места.
   Машина и простые детали берутся из car3d.js.
   ===================================================================== */
(function () {
  'use strict';

  const tour = document.getElementById('tour');
  if (!tour) return;
  const { reduced, scrollTo } = window.STO;
  const pin = tour.querySelector('.tour__pin'), canvas = document.getElementById('tour-scene');
  const texts = Array.from(tour.querySelectorAll('.tour__stop'));
  const buttons = Array.from(tour.querySelectorAll('.rail button')), railFill = tour.querySelector('.rail__fill');
  const last = texts.length - 1;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };

  /* ------------------------------------------------------------------
     1. ПРОКРУТКА → МЕСТО. 2.4 = камера прошла 40 % пути от 2-го к 3-му
     Каждое место: дорога (MOVE), потом стоянка (HOLD), чтобы прочитать текст
     ------------------------------------------------------------------ */
  const MOVE = 0.95, HOLD = 0.7, FIRST = 0.3; // в высотах экрана
  let vh = 1;
  const startOf = (i) => (i ? FIRST + (i - 1) * (MOVE + HOLD) + MOVE : 0) * vh; // здесь камера уже на месте
  function place(y) {
    const q = y / vh - FIRST;
    if (q <= 0) return 0;
    const n = Math.floor(q / (MOVE + HOLD)), rest = q - n * (MOVE + HOLD);
    return Math.min(last, n + clamp(rest / MOVE));
  }
  function layout() {
    vh = pin.offsetHeight || 1;
    const h = Math.round((FIRST + last * (MOVE + HOLD) + 1) * vh) + 'px';
    if (tour.style.height !== h) tour.style.height = h;
  }
  function flat(noCanvas) {
    tour.classList.add('is-flat'); tour.classList.toggle('no-canvas', noCanvas);
    tour.style.height = ''; texts.forEach((t) => { t.style.cssText = ''; });
  }
  function showText(p) {
    texts.forEach((t, i) => {
      const d = p - i, k = 1 - smooth((Math.abs(d) - 0.1) / 0.22); // уходит в начале дороги, следующий приходит в конце
      t.style.visibility = k > 0.01 ? 'visible' : 'hidden';
      t.style.opacity = k;
      t.style.transform = `translateY(${((1 - k) * (d > 0 ? -34 : 34)).toFixed(1)}px)`;
    });
    const now = Math.round(p);
    buttons.forEach((b, i) => b.classList.toggle('is-active', i === now));
    railFill.style.transform = `scaleY(${p / last})`;
  }
  const scrolled = () => -tour.getBoundingClientRect().top;

  if (reduced) flat(false); else {
    layout(); showText(place(scrolled()));
    buttons.forEach((b, i) => b.addEventListener('click', () => scrollTo(window.scrollY - scrolled() + startOf(i) + (i ? HOLD * vh * 0.35 : 0), { duration: 1.5 })));
  }
  // Высота страницы меняется уже после загрузки: ссылка about.html#masters должна попасть точно
  if (location.hash === '#masters') window.STO.holdAnchor(() => document.getElementById('masters'));

  const early = () => { if (!reduced) showText(place(scrolled())); }; // тексты сменяются, даже пока 3D грузится
  window.addEventListener('scroll', early, { passive: true });
  scene().catch((err) => {
    console.warn('3D недоступно, показаны тексты:', err);
    window.removeEventListener('scroll', early);
    flat(true);
  });

  async function scene() {
    const T = await import('three');
    const small = window.matchMedia('(max-width: 820px), (pointer: coarse)').matches;
    const narrow = window.matchMedia('(max-width: 900px)');
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.5 : 1.75));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    await document.fonts.load('700 100px Unbounded', 'ПРИЙМАННЯ').catch(() => {});

    const world = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, 0.5, 220);
    world.background = new T.Color(0x0b0d10);
    const real = window.STO_REAL3D(T, small);
    real.film(renderer, 1.08);
    const kit = window.STO_CAR3D(T, small, real.treadBump(), await window.STO_CAR.load(T));
    const { mesh, box, cyl, tube, canvasTexture, std, M, wheelGeo, makeWheel, makeCar, merge, lerp } = kit;
    const TAU = Math.PI * 2;
    let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

    /* ------------------------------------------------------------------
       2. СВЕТ
       ------------------------------------------------------------------ */
    {
      const env = new T.Scene(); env.background = new T.Color(0x12161b);
      const panel = (c, k, w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
      [-3, 0, 3].forEach((x) => panel(0xffe6c8, 8, 0.8, 5, x, 6, 0)); panel(0x9cc8ff, 2, 2, 7, -9, 2, 2); panel(0xffffff, 1.6, 2, 7, 9, 2, 2); panel(0xffffff, 0.8, 9, 3, 0, 2, 9);
      const pm = new T.PMREMGenerator(renderer); world.environment = pm.fromScene(env, 0.03).texture; pm.dispose();
    }
    world.add(new T.HemisphereLight(0xdfe9f5, 0x55504a, 0.7));
    // Главная лампа идёт вместе с камерой: место, где мы стоим, светлее остальных
    const lamp = new T.SpotLight(0xfff0de, 420, 0, 0.72, 0.75, 1.8);
    lamp.castShadow = true; lamp.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); lamp.shadow.bias = -0.0006; lamp.shadow.normalBias = 0.03; lamp.shadow.radius = 4;
    lamp.shadow.camera.near = 2; lamp.shadow.camera.far = 24;
    world.add(lamp, lamp.target);
    const wash = new T.DirectionalLight(0xfff0de, 0.9); wash.position.set(-4, 9, 8); world.add(wash); // чтобы общий вид читался целиком

    /* ------------------------------------------------------------------
       3. ПОМЕЩЕНИЕ. X — вдоль мастерской, задняя стена при z = −4.5,
          передней стены и крыши нет
       ------------------------------------------------------------------ */
    const HALF = 9, DEEP = 4.5, TALL = 4.1;
    const ZONES = [[-6.75, STO.say('ПРИЙМАННЯ')], [-2.3, STO.say('ДІАГНОСТИКА')], [2.3, STO.say('ПІДЙОМНИК')], [6.75, STO.say('ШИНИ')]];
    const room = new T.Group(); world.add(room);
    {
      // Бетонный пол с разметкой, в приёмке плитка
      const floor = real.floor({
        w: 18, h: 9, ppm: small ? 60 : 114, joints: 3, tone: 0.96,
        stains: [[7, 5.4, 0.32], [11.2, 4.7, 0.45], [10.7, 5.6, 0.22], [15.3, 5.1, 0.3], [6.2, 7.9, 0.2], [12.2, 7.2, 0.26], [13.6, 3.2, 0.2]],
        tracks: [[5.92, 1.6, 9], [7.48, 1.6, 9], [10.52, 1.6, 9], [12.08, 1.6, 9]],
        marks: (g, px) => { g.strokeStyle = '#c9930f'; g.lineWidth = 0.085 * px; [6.7, 11.3].forEach((x) => g.strokeRect((x - 1.75) * px, 1.5 * px, 3.5 * px, 7.1 * px)); }
      });
      const top = mesh(new T.PlaneGeometry(HALF * 2, DEEP * 2), floor, world, 0, 0, 0, false); top.rotation.x = -Math.PI / 2;
      const tileMap = canvasTexture(512, 512, (g, w, h) => { g.fillStyle = '#23272c'; g.fillRect(0, 0, w, h); for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const k = 36 + rnd() * 9; g.fillStyle = `rgb(${k},${k + 3},${k + 7})`; g.fillRect(a * 256 + 3, b * 256 + 3, 250, 250); } g.globalAlpha = 0.35; g.globalCompositeOperation = 'overlay'; g.drawImage(real.concrete, 0, 0, w, h); }, [4.45 / 1.2, 9 / 1.2]);
      const tiles = mesh(new T.PlaneGeometry(4.45, 9), std(0xffffff, 0.34, 0.05, { map: tileMap }), world, -HALF + 2.225, 0.006, 0, false); tiles.rotation.x = -Math.PI / 2;
      box(HALF * 2 + 0.36, 0.34, DEEP * 2 + 0.18, M.black, room, 0, -0.175, -0.09, false);
      // Стены из блоков: тёмный низ, оранжевая линия, светлый верх, крупные названия
      const back = real.blockWall({ w: HALF * 2, h: TALL, ppm: small ? 60 : 114, low: 1.35, draw: (g, P) => {
        g.fillStyle = '#1b2026'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${0.44 * P}px Unbounded, sans-serif`;
        ZONES.forEach(([x, t]) => g.fillText(t, (x + HALF) * P, (TALL - 3.02) * P));
      } })(HALF * 2);
      mesh(new T.PlaneGeometry(HALF * 2, TALL), back, world, 0, TALL / 2, -DEEP, false);
      const side = real.blockWall({ w: DEEP * 2, h: TALL, ppm: small ? 60 : 114, low: 1.35 })(DEEP * 2);
      [-1, 1].forEach((s) => { const m = mesh(new T.PlaneGeometry(DEEP * 2, TALL), side, world, s * HALF, TALL / 2, 0, false); m.rotation.y = -s * Math.PI / 2; });
      box(HALF * 2 + 0.36, TALL, 0.16, M.black, room, 0, TALL / 2, -DEEP - 0.1, false);
      [-1, 1].forEach((s) => box(0.16, TALL, DEEP * 2, M.black, room, s * (HALF + 0.1), TALL / 2, 0, false));
      box(HALF * 2 + 0.36, 0.08, 0.2, M.orange, room, 0, TALL + 0.04, -DEEP - 0.1, false);
      [-1, 1].forEach((s) => box(0.2, 0.08, DEEP * 2, M.orange, room, s * (HALF + 0.1), TALL + 0.04, 0, false));
      // Стеклянная перегородка приёмки
      const glass = std(0x9fc4dd, 0.05, 0, { transparent: true, opacity: 0.13, depthWrite: false });
      [-4.5, -2.9, -1.3, 0.3].forEach((z) => box(0.07, 2.7, 0.07, M.black, room, -4.5, 1.35, z));
      [0.04, 2.7].forEach((y) => box(0.07, 0.07, 4.9, M.black, room, -4.5, y, -2.1));
      box(0.02, 2.6, 4.8, glass, room, -4.5, 1.36, -2.1, false);
      // Светильники висят над каждым местом
      const tubeLight = new T.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff0dc, emissiveIntensity: 3.4 });
      // Вентиляция, кабель-канал, щиток, огнетушитель
      const zinc = std(0x9aa1a8, 0.42, 0.85), red = std(0xb3160c, 0.35, 0.1);
      cyl(0.17, 13.3, zinc, room, 2.3, 3.92, -4.27, 'x', 28); for (let x = -4; x <= 8.8; x += 1.6) cyl(0.183, 0.05, zinc, room, x, 3.92, -4.27, 'x', 28);
      box(0.4, 0.6, 0.12, zinc, room, 4.55, 1.85, -4.43); box(0.33, 0.52, 0.02, std(0x8a9198, 0.5, 0.6), room, 4.55, 1.85, -4.36); [-0.1, 0, 0.1].forEach((k) => cyl(0.016, 1.5, zinc, room, 4.55 + k, 2.9, -4.45, 'y', 8));
      [[0.15, -4.36], [8.86, 3.4]].forEach(([x, z]) => { cyl(0.075, 0.42, red, room, x, 1.0, z, 'y', 24); mesh(new T.SphereGeometry(0.075, 20, 12), red, room, x, 1.21, z); cyl(0.026, 0.08, M.steel, room, x, 1.31, z); box(0.13, 0.03, 0.03, M.black, room, x, 1.36, z); });
      [-2.3, 2.3, 6.75].forEach((x) => [-0.95, 0.95].forEach((k) => { box(0.2, 0.07, 2.6, M.black, room, x + k, 3.82, -2.2, false); box(0.13, 0.03, 2.5, tubeLight, room, x + k, 3.775, -2.2, false); }));
    }

    /* 3.1 Приёмка: стойка, щит с ключами, кресла, кофе */
    {
      const g = new T.Group(); g.position.set(-6.75, 0, -1.9); room.add(g);
      const lightTop = std(0xb4b8bc, 0.38, 0.05), body = std(0x2c333b, 0.6, 0.1);
      box(2.7, 1.02, 0.62, body, g, 0, 0.51, 0); box(2.84, 0.06, 0.78, lightTop, g, 0, 1.05, 0.02); box(2.7, 0.07, 0.02, M.orange, g, 0, 0.2, 0.32);
      box(0.62, 1.02, 1.3, body, g, 1.04, 0.51, -0.8); box(0.74, 0.06, 1.4, lightTop, g, 1.04, 1.05, -0.8);
      // Монитор и бумаги
      box(0.05, 0.22, 0.05, M.black, g, -0.6, 1.19, -0.08); box(0.3, 0.02, 0.2, M.black, g, -0.6, 1.09, -0.08);
      const mon = box(0.72, 0.44, 0.035, M.black, g, -0.6, 1.48, -0.08); mon.rotation.x = -0.08;
      box(0.3, 0.012, 0.42, std(0xf2f2ee, 0.9), g, 0.25, 1.087, 0.08).rotation.y = 0.18; box(0.27, 0.02, 0.38, std(0xf2f2ee, 0.9), g, 0.7, 1.09, 0.06).rotation.y = -0.1;
      cyl(0.05, 0.12, M.orange, g, 1.1, 1.14, 0.1);
      { // стул мастера
        cyl(0.24, 0.07, M.seat, g, -0.35, 0.6, -0.95); cyl(0.03, 0.55, M.steel, g, -0.35, 0.3, -0.95); cyl(0.24, 0.03, M.black, g, -0.35, 0.03, -0.95); box(0.42, 0.42, 0.06, M.seat, g, -0.35, 0.98, -1.2);
      }
      // Щит с ключами: на части крючков висят ключи с бирками
      const b = new T.Group(); b.position.set(-0.55, 2.0, -2.53); g.add(b);
      box(2.3, 1.15, 0.05, std(0x20262d, 0.7, 0.2), b, 0, 0, 0);
      for (let r = 0; r < 2; r++) for (let i = 0; i < 7; i++) {
        const x = -0.96 + i * 0.32, y = 0.4 - r * 0.56; cyl(0.014, 0.08, M.steel, b, x, y, 0.06, 'z', 8);
        if (rnd() > 0.34) { box(0.075, 0.13, 0.03, M.black, b, x - 0.045, y - 0.12, 0.05).rotation.z = 0.12; const t = box(0.13, 0.2, 0.012, std(0xf0ede6, 0.9), b, x + 0.05, y - 0.17, 0.075); t.rotation.z = -0.1; box(0.13, 0.03, 0.014, M.orange, b, x + 0.041, y - 0.258, 0.076).rotation.z = -0.1; }
      }
      // Кресла для ожидания и столик у левой стены
      [-0.1, 1.05].forEach((z) => {
        const c = new T.Group(); c.position.set(-1.6, 0, 0.95 + z); c.rotation.y = Math.PI / 2 - 0.08; g.add(c);
        box(0.78, 0.2, 0.7, M.orange, c, 0, 0.4, 0); box(0.78, 0.56, 0.16, M.orange, c, 0, 0.72, -0.31).rotation.x = -0.14;
        [-1, 1].forEach((s) => box(0.09, 0.3, 0.66, body, c, s * 0.42, 0.5, 0)); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([s, k]) => cyl(0.022, 0.3, M.black, c, s * 0.33, 0.15, k * 0.27, 'y', 10));
      });
      cyl(0.3, 0.035, lightTop, g, -0.72, 0.46, 1.5, 'y', 36); cyl(0.03, 0.44, M.black, g, -0.72, 0.23, 1.5); cyl(0.2, 0.02, M.black, g, -0.72, 0.01, 1.5, 'y', 30); cyl(0.045, 0.09, lightTop, g, -0.67, 0.52, 1.45, 'y', 18);
      // Кулер с водой и растение
      box(0.36, 1.0, 0.36, lightTop, g, 1.85, 0.5, -2.3); cyl(0.14, 0.38, std(0x7fb9e6, 0.1, 0, { transparent: true, opacity: 0.6 }), g, 1.85, 1.2, -2.3, 'y', 26); box(0.2, 0.2, 0.02, M.black, g, 1.85, 0.72, -2.11);
      cyl(0.2, 0.4, body, g, -1.85, 0.2, -2.1, 'y', 26, 0.25);
      const leaf = std(0x3f6b45, 0.75, 0, { side: T.DoubleSide }), lg = new T.SphereGeometry(1, 10, 8);
      for (let i = 0; i < 16; i++) { const a = i * 2.4, k = 0.25 + (i % 5) * 0.14, m = mesh(lg, leaf, g, -1.85 + Math.cos(a) * 0.2, 0.55 + k * 1.05, -2.1 + Math.sin(a) * 0.2); m.scale.set(0.045, 0.32, 0.012); m.rotation.set(Math.sin(a) * 0.5, -a, -Math.cos(a) * 0.55); }
      box(2.3, 0.015, 1.3, std(0x15181c, 0.95), g, 0, 0.01, 1.05, false);
      // Подвесные лампы над стойкой
      [-0.8, 0.1, 1.0].forEach((x) => { cyl(0.008, 0.9, M.black, g, x, 3.6, 0.05, 'y', 6); cyl(0.17, 0.2, M.orange, g, x, 3.06, 0.05, 'y', 30, 0.06); cyl(0.11, 0.02, new T.MeshStandardMaterial({ color: 0x222222, emissive: 0xffdca8, emissiveIntensity: 3 }), g, x, 2.96, 0.05, 'y', 24); });
    }

    /* 3.2 Диагностика: машина, стойка со сканером, кабель */
    const pulse = document.createElement('canvas'); pulse.width = 512; pulse.height = 320;
    const pulseTex = new T.CanvasTexture(pulse); pulseTex.colorSpace = T.SRGBColorSpace;
    function drawPulse(t) {
      const g = pulse.getContext('2d'); g.fillStyle = '#06131f'; g.fillRect(0, 0, 512, 320);
      g.strokeStyle = 'rgba(63,169,245,.22)'; g.lineWidth = 1; for (let i = 32; i < 512; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 320); g.stroke(); } for (let i = 32; i < 320; i += 32) { g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
      g.strokeStyle = '#5ec0ff'; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath();
      for (let x = 0; x <= 512; x += 4) { const q = ((x / 512 * 2.4 + t * 0.35) % 1 + 1) % 1, y = 175 - (Math.exp(-(((q - 0.4) / 0.03) ** 2)) * 118 - Math.exp(-(((q - 0.46) / 0.03) ** 2)) * 62 + Math.exp(-(((q - 0.68) / 0.06) ** 2)) * 24); x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke(); pulseTex.needsUpdate = true;
    }
    drawPulse(0);
    const screenMat = new T.MeshBasicMaterial({ map: pulseTex, toneMapped: false });
    const carA = makeCar(0xb53200); carA.position.set(-2.3, 0, 0.3); carA.rotation.y = Math.PI; world.add(carA);
    {
      const g = new T.Group(); g.position.set(-3.72, 0, 1.75); g.rotation.y = 0.42; room.add(g);
      box(0.62, 0.5, 0.5, M.black, g, 0, 0.42, 0); box(0.64, 0.05, 0.54, M.orange, g, 0, 0.7, 0); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([s, k]) => cyl(0.06, 0.04, M.rubber, g, s * 0.25, 0.06, k * 0.19, 'x', 14));
      cyl(0.03, 0.72, M.steel, g, 0, 1.08, -0.1); const s = new T.Group(); s.position.set(0, 1.52, -0.04); s.rotation.x = -0.12; g.add(s);
      box(0.84, 0.56, 0.05, M.black, s, 0, 0, 0); const scr = mesh(new T.PlaneGeometry(0.76, 0.475), screenMat, s, 0, 0, 0.028, false); scr.userData.live = true;
      box(0.34, 0.04, 0.2, M.steel, g, 0, 0.75, 0.08);
      tube([[-3.6, 0.6, 1.6], [-3.45, 0.12, 1.5], [-3.2, 0.03, 1.1], [-2.98, 0.2, 0.8], [-2.95, 0.62, 0.6]], 0.02, M.black, room);
      box(1.7, 0.9, 0.55, std(0x2c333b, 0.6, 0.2), room, -1.6, 0.45, -4.18); box(1.76, 0.05, 0.6, M.steel, room, -1.6, 0.92, -4.18); // тумба у стены
      [[-2.1, 0.3], [-1.6, 0.22], [-1.2, 0.36]].forEach(([x, h], i) => box(0.3, h, 0.3, i === 1 ? M.orange : M.black, room, x, 0.95 + h / 2, -4.2));
    }
    // Голубая плоскость сканера идёт вдоль машины
    const scan = mesh(new T.PlaneGeometry(2.5, 1.75), new T.MeshBasicMaterial({ color: 0x3fa9f5, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }), world, -2.3, 0.9, 0, false);
    scan.receiveShadow = false;

    /* 3.3 Подъёмник с машиной, верстак, тележка */
    const LX = 2.3, carB = makeCar(0x9aa3ab); carB.position.x = LX; carB.rotation.y = Math.PI; world.add(carB);
    const lifts = [];
    {
      const post = std(0x434c56, 0.45, 0.5);
      [-1, 1].forEach((s) => {
        const x = LX + s * 1.72;
        box(0.5, 0.04, 0.62, M.black, room, x, 0.02, 0); box(0.24, 3.3, 0.34, post, room, x + s * 0.06, 1.65, 0);
        [0.42, 2.95].forEach((y) => box(0.25, 0.1, 0.35, M.orange, room, x + s * 0.06, y, 0, false)); box(0.05, 3.2, 0.14, M.steel, room, x - s * 0.075, 1.65, 0);
        const c = new T.Group(); c.position.set(x - s * 0.12, 0, 0); world.add(c); lifts.push(c);
        box(0.12, 0.62, 0.42, M.black, c, 0, 0.36, 0);
        [-1, 1].forEach((k) => { const a = new T.Group(); a.position.set(0, 0.045, k * 0.16); a.rotation.y = -s * k * 0.86; c.add(a); box(0.1, 0.07, 0.62, M.orange, a, 0, 0, k * 0.31); box(0.075, 0.05, 0.55, M.steel, a, 0, 0, k * 0.75); cyl(0.06, 0.06, M.rubber, a, 0, 0.045, k * 0.98); });
        merge(c);
      });
      box(3.7, 0.12, 0.16, M.black, room, LX, 3.38, 0);
      // Верстак и щит с ключами
      const g = new T.Group(); g.position.set(LX, 0, -4.05); room.add(g);
      box(2.9, 0.07, 0.75, M.steel, g, 0, 0.93, 0); [-1.35, 0, 1.35].forEach((x) => box(0.08, 0.9, 0.66, M.black, g, x, 0.45, 0)); box(1.25, 0.6, 0.6, M.orange, g, 0.68, 0.56, 0); for (let i = 0; i < 3; i++) box(0.9, 0.025, 0.03, M.steel, g, 0.68, 0.4 + i * 0.17, 0.31);
      box(2.9, 1.0, 0.04, std(0x20262d, 0.7, 0.3), g, 0, 1.72, -0.4);
      for (let i = 0; i < 9; i++) { const len = 0.26 + i * 0.045; box(0.045, len, 0.02, M.steel, g, -1.25 + i * 0.2, 2.08 - len / 2, -0.36); cyl(0.05, 0.02, M.steel, g, -1.25 + i * 0.2, 2.08, -0.36, 'z', 6); }
      [0, 1, 2].forEach((i) => { box(0.05, 0.34, 0.05, M.orange, g, 0.72 + i * 0.22, 1.72, -0.35); box(0.02, 0.24, 0.02, M.steel, g, 0.72 + i * 0.22, 2.0, -0.35); });
      box(0.32, 0.22, 0.3, M.black, g, -1.0, 1.07, 0.05); cyl(0.09, 0.26, std(0x23415e, 0.4, 0.4), g, -0.3, 1.09, 0, 'y', 20); cyl(0.07, 0.2, M.orange, g, -0.05, 1.06, 0.08, 'y', 20);
      const t = new T.Group(); t.position.set(LX - 0.95, 0, -2.75); t.rotation.y = 0.25; room.add(t);
      box(0.72, 0.78, 0.5, M.orange, t, 0, 0.54, 0); for (let i = 0; i < 5; i++) { box(0.64, 0.125, 0.02, M.black, t, 0, 0.24 + i * 0.148, 0.25); box(0.44, 0.02, 0.03, M.steel, t, 0, 0.28 + i * 0.148, 0.27); } box(0.78, 0.04, 0.55, M.black, t, 0, 0.95, 0); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([s, k]) => cyl(0.07, 0.05, M.rubber, t, s * 0.28, 0.07, k * 0.18, 'x', 14));
      cyl(0.03, 0.3, M.steel, t, -0.15, 0.99, 0.05, 'x', 12); cyl(0.045, 0.16, M.black, t, 0.17, 1.01, 0, 'z', 14);
      { const m = std(0x23415e, 0.45, 0.4); cyl(0.3, 0.88, m, room, 4.15, 0.44, -3.75, 'y', 28); [0.05, 0.3, 0.58, 0.85].forEach((y) => cyl(0.312, 0.025, m, room, 4.15, y, -3.75, 'y', 28)); }
    }

    /* 3.4 Шиномонтаж: стеллаж, балансировочный станок, стопка колёс */
    const spin = makeWheel();
    {
      const flatTire = wheelGeo.tire.clone(); flatTire.rotateZ(Math.PI / 2); // ось вверх, для стопок
      const rack = new T.Group(); rack.position.set(6.95, 0, -4.02); room.add(rack);
      [-1.75, 0, 1.75].forEach((x) => [-0.3, 0.3].forEach((z) => box(0.06, 2.75, 0.06, M.orange, rack, x, 1.375, z)));
      const slots = [];
      [0.3, 1.15, 2.0].forEach((y) => { [-0.2, 0.2].forEach((z) => box(3.56, 0.06, 0.05, M.steel, rack, 0, y, z)); for (let i = 0; i < 13; i++) if (rnd() > 0.12) slots.push([-1.54 + i * 0.257, y + 0.36, rnd()]); });
      const inst = new T.InstancedMesh(wheelGeo.tire, std(0x1b1d20, 0.9), slots.length), o = new T.Object3D();
      slots.forEach(([x, y, r], i) => { o.position.set(x, y, 0); o.rotation.set(r * 6, 0, 0); o.updateMatrix(); inst.setMatrixAt(i, o.matrix); }); inst.castShadow = inst.receiveShadow = true; rack.add(inst);
      // Балансировочный станок: колесо на валу крутится
      const b = new T.Group(); b.position.set(6.1, 0, -1.2); b.rotation.y = -0.25; world.add(b);
      box(0.95, 0.85, 0.6, std(0x333b44, 0.5, 0.2), b, 0, 0.43, 0); box(1.0, 0.08, 0.66, M.orange, b, 0, 0.89, 0); box(0.06, 0.5, 0.06, M.black, b, 0.2, 1.15, -0.22); box(0.6, 0.38, 0.05, M.black, b, 0.2, 1.52, -0.2);
      const scr = mesh(new T.PlaneGeometry(0.52, 0.3), screenMat, b, 0.2, 1.52, -0.172, false); scr.userData.live = true;
      cyl(0.035, 0.5, M.steel, b, -0.7, 0.7, 0.02, 'x', 18);
      const hood = mesh(new T.CylinderGeometry(0.44, 0.44, 0.3, 32, 1, true, 0, Math.PI), std(0xff6a00, 0.5, 0.15, { side: T.DoubleSide }), b, -0.86, 0.7, 0.02); hood.rotation.set(0, 0, Math.PI / 2); hood.rotation.x = -0.7;
      merge(b); spin.position.set(-0.88, 0.7, 0.02); spin.rotation.y = Math.PI; b.add(spin);
      // Станок для снятия шин
      const c = new T.Group(); c.position.set(7.9, 0, -0.9); c.rotation.y = -0.35; room.add(c);
      box(0.8, 0.62, 0.75, M.orange, c, 0, 0.31, 0); cyl(0.36, 0.07, M.steel, c, 0, 0.69, 0, 'y', 36); box(0.16, 1.75, 0.18, std(0x434c56, 0.45, 0.4), c, 0, 0.95, -0.44); box(0.12, 0.12, 0.6, M.steel, c, 0, 1.76, -0.2); cyl(0.035, 0.7, M.steel, c, 0, 1.42, 0.1);
      const on = mesh(flatTire, M.rubber, c, 0, 0.85, 0); on.scale.setScalar(1.02); cyl(0.21, 0.13, M.rim, c, 0, 0.85, 0, 'y', 36);
      // Стопки шин и четыре колеса с дисками
      [[5.35, 2.15, 4], [6.15, 2.55, 3]].forEach(([x, z, n]) => { for (let i = 0; i < n; i++) mesh(flatTire, M.rubber, room, x + (rnd() - 0.5) * 0.05, 0.115 + i * 0.226, z + (rnd() - 0.5) * 0.05).rotation.y = rnd() * 6; });
      [0, 1, 2].forEach((i) => { const w = makeWheel(); w.position.set(8.72, 0.336, 1.1 + i * 0.75); w.rotation.set(0, Math.PI, 0); w.rotation.z = 0.12; room.add(w); });
    }
    merge(room);

    /* ------------------------------------------------------------------
       4. КАМЕРА: куда смотрим, поворот, наклон, расстояние
       ------------------------------------------------------------------ */
    const VIEWS = [
      { at: [0.3, 0.6, 0], yaw: -0.36, pitch: 0.5, wide: 23.5 },
      { at: [-6.75, 1.35, -1.6], yaw: 0.36, pitch: 0.2, wide: 5.6 },
      { at: [-2.5, 0.95, 0.3], yaw: -0.5, pitch: 0.24, wide: 5.6 },
      { at: [2.3, 1.55, 0], yaw: 0.52, pitch: 0.05, wide: 5.6 },
      { at: [6.75, 1.15, -1.3], yaw: -0.3, pitch: 0.24, wide: 5.4 }
    ];
    let out = { render: () => renderer.render(world, camera), setSize() {} }; // обработка кадра, подключается ниже
    let W = 1, H = 1, pos = 0, time = 0, warm = null;
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    if (!small && !reduced) window.addEventListener('pointermove', (e) => { mouse.tx = e.clientX / window.innerWidth - 0.5; mouse.ty = e.clientY / window.innerHeight - 0.5; }, { passive: true });

    const far = (v) => { // расстояние, на котором нужная ширина помещается в свободную часть экрана
      const free = reduced ? 0.94 : narrow.matches ? 1 : 0.68;
      return Math.max(v.wide / (2 * Math.tan(Math.PI / 12) * camera.aspect * free), v.wide * (v.wide > 10 ? 0.95 : 1.4));
    };
    function paint(dt) {
      time += dt;
      if (!reduced) {
        const goal = scrolled();
        pos = !dt || Math.abs(goal - pos) > vh * 1.6 ? goal : pos + (goal - pos) * (1 - Math.exp(-dt * 9));
        mouse.x += (mouse.tx - mouse.x) * Math.min(1, dt * 4); mouse.y += (mouse.ty - mouse.y) * Math.min(1, dt * 4);
      }
      const p = warm !== null ? warm : reduced ? 0 : place(pos), i = Math.min(last - 1, Math.floor(p)), k = smooth(p - i), a = VIEWS[i], b = VIEWS[i + 1];
      const [x, y, z] = a.at.map((v, n) => lerp(v, b.at[n], k));
      const away = Math.sin(Math.PI * k) * (i ? 2.2 : 0); // между местами камера чуть отъезжает
      const yaw = lerp(a.yaw, b.yaw, k) + mouse.x * 0.12, pitch = lerp(a.pitch, b.pitch, k) + mouse.y * 0.05, dist = lerp(far(a), far(b), k) + away;
      camera.position.set(x + Math.sin(yaw) * Math.cos(pitch) * dist, Math.max(0.35, y + Math.sin(pitch) * dist), z + Math.cos(yaw) * Math.cos(pitch) * dist);
      camera.lookAt(x, y, z);

      const near = smooth(p); // 0 — общий вид, 1 — внутри
      lamp.position.set(x + 1.6, lerp(13, 8.2, near), z + lerp(8, 5.2, near)); lamp.target.position.set(x, 0.4, z - 0.4);
      lamp.intensity = lerp(900, 350, near); lamp.angle = lerp(0.8, 0.62, near); wash.intensity = lerp(1.5, 0.55, near);

      // Машина уже поднята, когда камера подошла к подъёмнику
      const up = reduced ? 1 : smooth((p - 2.15) / 0.7), h = 0.02 + up * 1.62;
      lifts.forEach((c) => { c.position.y = h; }); carB.position.y = Math.max(0, h - 0.02);
      const s = reduced ? 0 : 1 - smooth((Math.abs(p - 2) - 0.25) / 0.4);
      scan.material.opacity = s * 0.03; scan.position.z = 0.3 + Math.sin(time * 0.9) * 2.35; scan.visible = s > 0.01;
      spin.rotation.x = -time * 7;
      if (s > 0 || p > 3.3) drawPulse(time);
      if (!reduced && warm === null) showText(p);
      out.render();
    }
    function resize() {
      if (!reduced) layout();
      W = canvas.clientWidth || 1; H = canvas.clientHeight || 1;
      renderer.setSize(W, H, false); out.setSize(W, H);
      camera.aspect = W / H;
      // Текст слева (на телефоне снизу), мастерская в свободной части
      if (reduced) camera.clearViewOffset(); else if (narrow.matches) camera.setViewOffset(W, H, 0, H * 0.17, W, H); else camera.setViewOffset(W, H, -W * 0.15, 0, W, H);
      camera.updateProjectionMatrix();
      paint(0);
    }
    // Отражения: снимок самой мастерской из середины зала, обе машины в него не попадают
    await real.warm(renderer, world, camera);
    { lamp.position.set(1.6, 13, 8); lamp.intensity = 900; wash.intensity = 1.5; const env = real.capture(renderer, world, [0, 1.3, 0.6], [carA, carB, scan]); world.environment = env; }
    out = await real.pipeline(renderer, world, camera, { bloom: [0.22, 0.5, 1.15] });
    window.removeEventListener('scroll', early);
    new ResizeObserver(resize).observe(canvas);
    resize();
    // Каждое место рисуем один раз заранее, чтобы при первом подъезде не было рывка
    if (!reduced) { [1, 2, 3, 4].forEach((v) => { warm = v; paint(0); }); warm = null; paint(0); }
    tour.classList.add('is-ready');
    if (reduced) return;

    let visible = true, before = performance.now();
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(pin);
    (function loop(now) {
      const dt = clamp((now - before) / 1000, 0, 0.05); before = now;
      if (visible && dt) paint(dt);
      requestAnimationFrame(loop);
    })(before);
  }
})();
