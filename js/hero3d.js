/* =====================================================================
   hero3d.js — 3D-история ремонта на главной.
   Файл подключён обычным <script>, а Three.js берётся через import('three')
   и importmap: так страница работает и двойным кликом (file://), и с сервера.

   Устройство:
     S  — объект состояния (ворота, подъёмник, разбор, камера…)
     tl — GSAP-таймлайн длиной 100 (= 0–100% прокрутки), меняет только S
     applyState() — каждый кадр переносит S на 3D-объекты
   Мир: метры, машина едет в сторону −Z, пол y = 0.
   ===================================================================== */
(async function () {
  'use strict';

  const story = document.getElementById('story');
  if (!story) return;

  const { SITE, reduced, hasGsap, scrollTo } = window.STO;
  const canvas = document.getElementById('scene');
  const small = window.matchMedia('(max-width: 820px), (pointer: coarse)').matches;

  /* Запасной вид: обычный текст без прокрутки-истории */
  function goFlat(withCanvas) {
    story.classList.add('is-flat');
    if (!withCanvas) story.classList.add('no-canvas');
  }
  if (!hasGsap) { goFlat(false); return; }

  /* ------------------------------------------------------------------
     1. СОСТОЯНИЕ И КЛЮЧЕВЫЕ ТОЧКИ КАМЕРЫ
     ------------------------------------------------------------------ */
  const LIFT_H = 1.65;     // высота подъёма, м
  const CAR_START = 14.5;  // откуда машина заезжает
  const CAR_END = -13.2;   // где останавливается снаружи

  const S = {
    gateIn: 0.13, gateOut: 0, carZ: CAR_START, lamps: 0.5, head: 1,
    arms: 0, lift: 0, hood: 0, explode: 0, wheels: 0,
    scanY: 1.75, scanOn: 0, tagsScan: 0, tagsParts: 0,
    swap: 0, sparks: 0, clean: 0,
    px: 0.5, py: 0.95, pz: -5.6, tx: 0.1, ty: 1.35, tz: 8, fov: 40, shift: 0.1
  };

  // p — процент прокрутки, к которому камера приходит в точку
  const CAMERA = [
    { p: 11,  px: 3.5,  py: 1.45, pz: -5.3, tx: 0.0, ty: 0.75, tz: -0.2, fov: 39, shift: 0.115 },
    { p: 23,  px: 5.0,  py: 1.75, pz: -4.1, tx: 0.0, ty: 0.75, tz: 0.0,  fov: 39, shift: 0.115 },
    { p: 38,  px: 4.3,  py: 0.5,  pz: -4.9, tx: 0.0, ty: 2.0,  tz: -0.3, fov: 42, shift: 0.16 },
    { p: 50,  px: 4.0,  py: 3.1,  pz: -6.1, tx: 0.2, ty: 2.65, tz: -1.2, fov: 46, shift: 0.15 },
    { p: 58,  px: 3.7,  py: 2.7,  pz: -4.9, tx: 0.4, ty: 2.55, tz: -1.4, fov: 42, shift: 0.15 },
    { p: 69,  px: 4.1,  py: 2.3,  pz: -4.3, tx: 0.4, ty: 2.45, tz: -1.4, fov: 42, shift: 0.15 },
    { p: 84,  px: 4.3,  py: 1.35, pz: -5.2, tx: 0.0, ty: 0.75, tz: -0.2, fov: 39, shift: 0.115 },
    { p: 90,  px: 1.7,  py: 1.1,  pz: -9.4, tx: 0.0, ty: 0.9,  tz: -2.0, fov: 42, shift: 0.05 },
    { p: 98,  px: 4.4,  py: 1.0,  pz: -21.2, tx: -0.15, ty: 0.72, tz: -12.6, fov: 44, shift: 0.05 }
  ];

  /* ------------------------------------------------------------------
     2. ТАЙМЛАЙН: 7 этапов
     ------------------------------------------------------------------ */
  function buildTimeline() {
    const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } });
    const at = (from, to, vars, ease) => tl.to(S, { ...vars, duration: to - from, ease: ease || 'power2.inOut' }, from);

    // Камера: отрезок за отрезком, с мягким разгоном и торможением
    let prev = 0;
    CAMERA.forEach(({ p, ...pose }) => { at(prev, p, pose, 'sine.inOut'); prev = p; });

    // 1. Заезжайте (0–12)
    at(0.3, 5, { gateIn: 1 });
    at(2.5, 11, { carZ: 0 }, 'power2.out');
    at(5, 11, { lamps: 1 }, 'none');
    at(11, 13, { head: 0.35 }, 'none');

    // 2. Диагностика (12–25)
    at(12.5, 13.5, { scanOn: 1 }, 'none');
    at(13, 21, { scanY: 0.02 }, 'sine.inOut');
    at(21, 22, { scanOn: 0 }, 'none');
    at(15, 20.5, { tagsScan: 1 }, 'none');
    at(24, 25.5, { tagsScan: 0 }, 'none');

    // 3. Подъём (25–40)
    at(24.5, 27.5, { arms: 1 });
    at(28, 37.5, { lift: 1 });
    at(27, 30, { head: 0 }, 'none');

    // 4. Разбор (40–55)
    at(39.5, 44, { hood: 1 });
    at(40, 46, { wheels: 1 });
    at(42.5, 50, { explode: 1 });
    at(47.5, 51.5, { tagsParts: 1 }, 'none');
    at(54.5, 56, { tagsParts: 0 }, 'none');

    // 5. Ремонт (55–70)
    at(57, 68, { swap: 1 }, 'none');
    at(56, 57, { sparks: 1 }, 'none');
    at(68.5, 69.5, { sparks: 0 }, 'none');

    // 6. Сборка (70–85)
    at(70, 76, { explode: 0 });
    at(72, 77, { wheels: 0 });
    at(75.5, 78.5, { hood: 0 });
    at(77.5, 83.5, { lift: 0 });
    at(83, 85, { arms: 0 });

    // 7. Готово (85–100)
    at(80, 86, { clean: 1 }, 'none');
    at(83.5, 85.5, { head: 1 }, 'none');
    at(84, 89, { gateOut: 1 });
    at(88.5, 99, { carZ: CAR_END }, 'power2.inOut');

    // Тексты поверх сцены
    const stages = gsap.utils.toArray('.stage');
    const windows = [[0, 11], [12.5, 24], [26, 39], [41, 54], [56, 69], [71, 84], [91, 100]];
    stages.forEach((el, i) => {
      const [a, b] = windows[i];
      if (i) tl.fromTo(el, { autoAlpha: 0, y: 46 }, { autoAlpha: 1, y: 0, duration: 1.8, ease: 'power2.out', immediateRender: false }, a);
      if (i < stages.length - 1) tl.to(el, { autoAlpha: 0, y: -46, duration: 1.4, ease: 'power2.in' }, b - 1.4);
    });
    tl.to('.story__skip, .rail', { autoAlpha: 0, duration: 2 }, 88);
    tl.set({}, {}, 100); // ровно 100 единиц
    return tl;
  }

  const tl = buildTimeline();
  let trigger = null;

  /* ------------------------------------------------------------------
     3. ПРИВЯЗКА К ПРОКРУТКЕ: сцена закреплена на ~1000vh
     ------------------------------------------------------------------ */
  if (reduced) {
    goFlat(true);
    tl.progress(0.845);                // машина собрана, стоит чистая в боксе
    S.clean = 1; S.shift = small ? 0.1 : 0.14;
  } else {
    const marks = [0, 0.12, 0.25, 0.4, 0.55, 0.7, 0.85];
    const buttons = gsap.utils.toArray('.rail button');
    const railFill = story.querySelector('.rail__fill');
    trigger = ScrollTrigger.create({
      trigger: story,
      start: 'top top',
      end: () => '+=' + window.innerHeight * 9, // 9 экранов хода + сам экран = 1000vh
      pin: true,
      scrub: 1,
      animation: tl,
      invalidateOnRefresh: false,
      onUpdate: (self) => {
        const current = marks.filter((m) => self.progress >= m).length - 1;
        buttons.forEach((b, i) => b.classList.toggle('is-active', i === current));
        // Шкала делит 7 этапов поровну, поэтому прогресс пересчитывается по отрезкам
        const from = marks[current], to = marks[current + 1] || 1;
        const k = current >= 6 ? 6 : current + (self.progress - from) / (to - from);
        railFill.style.transform = `scaleY(${k / 6})`;
      }
    });
    buttons[0].classList.add('is-active');
    buttons.forEach((b) => b.addEventListener('click', () =>
      scrollTo(trigger.start + (trigger.end - trigger.start) * Number(b.dataset.goto), { duration: 1.6 })));
  }

  /* ------------------------------------------------------------------
     4. ЗАГРУЗКА THREE.JS И РЕНДЕРЕР
     ------------------------------------------------------------------ */
  let T, renderer, carGeo;
  try {
    T = await import('three');
    carGeo = await window.STO_CAR.load(T); // не распакуется в старом браузере — покажем тексты
    renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (err) {
    console.warn('3D недоступно, показан текстовый вариант:', err);
    if (trigger) trigger.kill(true);
    tl.kill();
    gsap.set('.stage, .rail, .story__skip', { clearProps: 'all' });
    goFlat(false);
    ScrollTrigger.refresh();
    return;
  }

  renderer.setPixelRatio(small ? 1 : Math.min(window.devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true; // на телефоне одна карта теней поменьше: без неё машина висит в воздухе
  renderer.shadowMap.type = T.PCFShadowMap;

  const BG = 0x0b0d10;
  const scene = new T.Scene();
  scene.background = new T.Color(BG);
  scene.fog = new T.FogExp2(BG, 0.022);
  const camera = new T.PerspectiveCamera(40, 1, 0.1, 80);
  const rest = () => new Promise((r) => setTimeout(r)); // передышка: сцена готовится короткими шагами, страницу в это время можно листать
  await rest();
  const real = window.STO_REAL3D(T, small); // поверхности, отражения, обработка кадра
  real.film(renderer, 1.12);

  /* ------------------------------------------------------------------
     5. ПОМОЩНИКИ
     ------------------------------------------------------------------ */
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
  const part01 = (v, from, to) => clamp((v - from) / (to - from)); // доля отрезка

  // Гладкая кривая через точки [[x, y], …], x по возрастанию
  function curve(pts) {
    const n = pts.length;
    const m = pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      return (b[1] - a[1]) / (b[0] - a[0]);
    });
    return (x) => {
      if (x <= pts[0][0]) return pts[0][1];
      if (x >= pts[n - 1][0]) return pts[n - 1][1];
      let i = 0;
      while (x > pts[i + 1][0]) i++;
      const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m[i]
        + (-2 * t3 + 3 * t2) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1];
    };
  }

  // Поверхность по функции fn(a, b) → [x, y, z], a и b — номера точек сетки
  function patch(nu, nv, fn) {
    const pos = [], idx = [];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) pos.push(...fn(i / nu, j / nv, i, j));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j, b = a + nv + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function mesh(geo, mat, parent, x = 0, y = 0, z = 0, shadow = true) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow; m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const box = (w, h, d, mat, parent, x, y, z, shadow) => mesh(new T.BoxGeometry(w, h, d), mat, parent, x, y, z, shadow);
  function cyl(r, len, mat, parent, x, y, z, axis = 'y', seg = 24, r2 = r) {
    const g = new T.CylinderGeometry(r2, r, len, seg);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    return mesh(g, mat, parent, x, y, z);
  }
  function tube(points, r, mat, parent, closed = false, seg = 48) {
    const c = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), closed);
    return mesh(new T.TubeGeometry(c, seg, r, 10, closed), mat, parent);
  }
  function canvasTexture(w, h, draw, repeat) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); }
    return t;
  }
  // Повторяемый «случай»: сцена одинаковая при каждой загрузке
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  await rest();
  /* ------------------------------------------------------------------
     6. ОТРАЖЕНИЯ: маленькая студия из светящихся панелей
     ------------------------------------------------------------------ */
  {
    const env = new T.Scene();
    env.background = new T.Color(0x0c0f13);
    const panel = (color, k, w, h, x, y, z) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(k), side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
    };
    [-3.2, 0, 3.2].forEach((z) => { panel(0xffe2c0, 9, 0.7, 2.4, -2.4, 5, z); panel(0xffe2c0, 9, 0.7, 2.4, 2.4, 5, z); });
    panel(0x8fc2ff, 2.2, 7, 1.6, -9, 2.2, 0);
    panel(0xffffff, 1.5, 7, 0.8, 9, 2.6, 0);
    panel(0xffb27a, 1.4, 5, 1.2, 0, 2, -9);
    panel(0x8fc2ff, 1.2, 5, 1.6, 0, 2, 9);
    panel(0x22262c, 1, 30, 30, 0, -4, 0.01);
    const pm = new T.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(env, 0.02).texture;
    pm.dispose();
  }

  await rest();
  /* ------------------------------------------------------------------
     7. МАТЕРИАЛЫ
     ------------------------------------------------------------------ */
  const std = (color, rough = 0.6, metal = 0, extra) =>
    new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });

  // Общие переменные шейдера: линия сканера и «чистота» кузова
  const uni = { uScanY: { value: 9 }, uScanOn: { value: 0 }, uClean: { value: 0 } };

  // Добавляет материалу голубую полосу сканера и, по желанию, дорожную пыль
  function scannable(mat, dusty) {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uni);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vLPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(position, 1.0)).xyz; vLPos = position;');
      const dirt = `float n1 = ns(vLPos * 4.) * .6 + ns(vLPos * 19.) * .4;
          float mud = smoothstep(.62, .2, vLPos.y + (n1 - .5) * .42) * .85; // брызги снизу
          float film = (.10 + .16 * n1) * smoothstep(.2, .9, ns(vec3(vLPos.x * 9., vLPos.y * 2., vLPos.z * 9.)) + .25); // пыль с потёками
          float dirt = clamp(mud + film, 0., 1.) * (1. - uClean);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.085, .07, .055), dirt);
          metalnessFactor *= 1. - dirt; roughnessFactor = mix(roughnessFactor, .93, dirt); coatLeft = 1. - dirt;`;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vWPos; varying vec3 vLPos;
          uniform float uScanY, uScanOn, uClean; float coatLeft = 1.;
          float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
          float ns(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
            return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
                       mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
          ${dusty ? dirt : ''}`)
        // Крошка «металлика»: мелкие зёрна чуть поворачивают нормаль под лаком, вдали гаснут
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          ${dusty ? `vec3 fp = vLPos * 260.; float far = clamp(1.4 - length(fwidth(fp)) * .55, 0., 1.);
          normal = normalize(normal + (vec3(h31(floor(fp)), h31(floor(fp) + 7.3), h31(floor(fp) + 19.1)) - .5) * .2 * far * coatLeft);` : ''}`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
          #ifdef USE_CLEARCOAT
            material.clearcoat *= coatLeft;
          #endif`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float band = 1. - smoothstep(0., .03, abs(vWPos.y - uScanY));
          float trail = smoothstep(.4, 0., vWPos.y - uScanY) * step(uScanY, vWPos.y);
          totalEmissiveRadiance += vec3(.05, .42, 1.) * uScanOn * (band * 2.6 + trail * .12);`);
    };
    return mat;
  }

  const M = {
    paint: scannable(new T.MeshPhysicalMaterial({ color: 0xad2f00, roughness: 0.38, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.2, side: T.DoubleSide }), true),
    trim: scannable(std(0x0b0d0f, 0.32, 0.1, { side: T.DoubleSide })),
    chrome: std(0xdfe4e8, 0.12, 1),
    second: scannable(std(0x14171a, 0.3, 0.45, { side: T.DoubleSide })), // нижняя часть кузова
    cabin: std(0x15181b, 0.75), signal: std(0x3a1c00, 0.3, 0, { emissive: 0xff8a10, emissiveIntensity: 0.25 }), rimDark: scannable(std(0x17191c, 0.32, 0.7)),
    dark: std(0x0a0c0e, 0.85, 0.1, { side: T.DoubleSide }),
    under: std(0x2a2f35, 0.75, 0.45),
    glass: new T.MeshStandardMaterial({ color: 0x05080b, roughness: 0.03, metalness: 0.35, transparent: true, opacity: 0.8, side: T.DoubleSide, depthWrite: false, envMapIntensity: 1.6 }),
    rubber: scannable(std(0x17191b, 0.86, 0, { bumpMap: real.treadBump(), bumpScale: 3 })),
    rim: scannable(std(0xc4cad0, 0.24, 0.95)),
    steel: std(0xa9b1b9, 0.36, 0.9),
    cast: std(0x6d757d, 0.55, 0.75),
    alu: std(0x99a2ab, 0.42, 0.85),
    black: std(0x15181c, 0.55, 0.3),
    seat: std(0x1b1f25, 0.8),
    old: std(0x8f2f1d, 0.85, 0.25, { emissive: 0x2a0500 }),
    fresh: std(0xf2f6fa, 0.26, 0.9, { envMapIntensity: 2.4 }),
    freshBelt: std(0x1c2024, 0.4, 0.1),
    orange: std(0xd94e00, 0.42, 0.1),
    shade: std(0xe8e6e0, 0.55, 0.1, { emissive: 0xffeeda, emissiveIntensity: 0.4 }),
    lamp: new T.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff0dc, emissiveIntensity: 3 }),
    head: new T.MeshStandardMaterial({ color: 0xcfd8e0, roughness: 0.1, emissive: 0xfff0d6, emissiveIntensity: 4, side: T.DoubleSide }),
    tail: new T.MeshStandardMaterial({ color: 0x4a0606, roughness: 0.25, emissive: 0xff1a0a, emissiveIntensity: 1.6, side: T.DoubleSide })
  };

  await rest();
  /* ------------------------------------------------------------------
     8. БОКС: пол, стены, потолок, ворота, подъёмник, стеллаж
     ------------------------------------------------------------------ */
  const HALF_W = 7, HALF_L = 8, WALL_H = 5.4, GATE_W = 4.6, GATE_H = 3.5;
  await document.fonts.load('700 100px Unbounded', 'БОКС СТО').catch(() => {});

  /* Пол с жёлтой разметкой, стёртой колёсами. 14 × 16 м */
  const floorMat = real.floor({
    w: 14, h: 16, ppm: small ? 72 : 128, tone: 0.9,
    stains: [[6.6, 6.1, 0.5], [7.5, 6.9, 0.28], [6.2, 9.4, 0.36], [9.9, 4.2, 0.42], [3.1, 11.2, 0.5], [11.6, 9.8, 0.3], [8.1, 2.3, 0.24]],
    tracks: [[6.22, 0, 16], [7.78, 0, 16]],
    marks: (g, px) => {
      const cx = 7 * px, cy = 8 * px, h = 16 * px;
      g.fillStyle = '#c9930f';
      [-1, 1].forEach((s) => g.fillRect(cx + s * 2.45 * px - 0.055 * px, 0, 0.11 * px, h)); // полосы проезда
      [-1, 1].forEach((s) => { // штриховка у стоек подъёмника
        const x = s < 0 ? cx - 3.2 * px : cx + 2.45 * px;
        g.save(); g.beginPath(); g.rect(x, cy - 1.2 * px, 0.75 * px, 2.4 * px); g.clip();
        g.lineWidth = 0.12 * px; g.strokeStyle = '#c9930f';
        for (let k = -20; k < 30; k++) { g.beginPath(); g.moveTo(cx + s * 3.2 * px - 1.6 * px, cy + (-2.3 + k * 0.34) * px); g.lineTo(cx + s * 3.2 * px + 1.6 * px, cy + (-5.5 + k * 0.34) * px); g.stroke(); }
        g.lineWidth = 0.2 * px; g.strokeRect(x, cy - 1.2 * px, 0.75 * px, 2.4 * px); g.restore();
      });
      // Надпись читается с той стороны, где стоит камера
      g.save(); g.translate(cx, cy - 5.3 * px); g.rotate(Math.PI);
      g.font = `700 ${1.17 * px}px Unbounded, sans-serif`; g.textAlign = 'center'; g.fillStyle = '#c9930f'; g.fillText('БОКС 1', 0, 0); g.restore();
    }
  });
  floorMat.envMapIntensity = 0.7;
  const floor = mesh(new T.PlaneGeometry(14, 16), floorMat, scene, 0, 0, 0, false);
  floor.rotation.x = -Math.PI / 2;
  // Двор: тёмный мокрый асфальт
  await rest();
  const asphalt = real.floor({ w: 24, h: 24, ppm: small ? 20 : 42, tone: 0.42, joints: 99, stains: [[8, 7, 1.3], [15, 11, 1.8], [11, 17, 1.1], [5, 15, 1.4], [18, 5, 1.6]] });
  ['map', 'roughnessMap'].forEach((k) => asphalt[k].repeat.set(3.75, 3.75)); asphalt.bumpMap.repeat.set(90, 90); asphalt.bumpScale = 2; asphalt.envMapIntensity = 0.5;
  const yard = mesh(new T.PlaneGeometry(90, 90), asphalt, scene, 0, -0.015, 0, false);
  yard.rotation.x = -Math.PI / 2;

  /* Стены из блоков: снизу тёмная краска, оранжевая линия, выше светлая */
  await rest();
  const wallMat = real.blockWall({ w: 8, h: WALL_H, ppm: small ? 90 : 200 });
  const outer = std(0x23282e, 0.62, 0.35, { envMapIntensity: 0.6 });

  [-1, 1].forEach((s) => {
    const w = mesh(new T.PlaneGeometry(16, WALL_H), wallMat(16), scene, s * HALF_W, WALL_H / 2, 0, false);
    w.rotation.y = -s * Math.PI / 2;
  });
  const ceiling = mesh(new T.PlaneGeometry(14, 16), std(0x2b2f34, 0.9), scene, 0, WALL_H, 0, false);
  ceiling.rotation.x = Math.PI / 2;
  for (let z = -6; z <= 6; z += 3) { // двутавровые балки
    [-0.02, -0.28].forEach((y) => box(14, 0.03, 0.2, M.black, scene, 0, WALL_H + y, z, false)); box(14, 0.26, 0.03, M.black, scene, 0, WALL_H - 0.15, z, false);
  }

  /* Торцевые стены с проёмом. dir — куда смотрит внутренняя сторона */
  function endWall(z, dir) {
    const side = HALF_W - GATE_W / 2;
    [-1, 1].forEach((s) => {
      const x = s * (GATE_W / 2 + side / 2);
      const inner = mesh(new T.PlaneGeometry(side, WALL_H), wallMat(side), scene, x, WALL_H / 2, z, false);
      if (dir < 0) inner.rotation.y = Math.PI;
      box(side, WALL_H + 0.5, 0.3, outer, scene, x, WALL_H / 2 + 0.25, z - dir * 0.16);
      box(0.14, GATE_H, 0.36, M.black, scene, s * (GATE_W / 2 + 0.02), GATE_H / 2, z - dir * 0.12);
      box(0.05, GATE_H + 0.1, 0.05, ledMat, scene, s * (GATE_W / 2 + 0.2), GATE_H / 2, z - dir * 0.34, false); // свет снаружи
    });
    box(GATE_W, WALL_H - GATE_H + 0.5, 0.3, outer, scene, 0, (WALL_H + GATE_H) / 2 + 0.25, z - dir * 0.16);
    box(GATE_W, WALL_H - GATE_H, 0.05, std(0x33393f, 0.85), scene, 0, (WALL_H + GATE_H) / 2, z + dir * 0.02, false);
    box(GATE_W + 0.45, 0.05, 0.05, ledMat, scene, 0, GATE_H + 0.08, z - dir * 0.34, false);
  }
  const ledMat = new T.MeshBasicMaterial({ color: new T.Color(0xff6a00).multiplyScalar(1.6) });
  endWall(HALF_L, -1);
  endWall(-HALF_L, 1);

  /* Вывеска снаружи */
  {
    const tex = canvasTexture(1024, 256, (g, w, h) => {
      g.font = '700 190px Unbounded, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#fff'; g.fillText('СТО', w / 2, h / 2 + 10);
    });
    const sign = new T.Mesh(new T.PlaneGeometry(4.4, 1.1), new T.MeshBasicMaterial({ map: tex, transparent: true }));
    sign.position.set(0, 4.72, -HALF_L - 0.34); sign.rotation.y = Math.PI;
    scene.add(sign);
  }

  /* Секционные ворота: панели едут вверх и ложатся под потолок */
  function makeGate(z, dir) {
    const N = 7, ph = GATE_H / N, panels = [];
    const mat = std(0x3a4149, 0.5, 0.55), pane = std(0x0d141b, 0.1, 0.4, { emissive: 0x20374d, emissiveIntensity: 0.5 });
    for (let i = 0; i < N; i++) {
      const g = new T.Group();
      box(GATE_W, ph - 0.02, 0.06, mat, g);
      box(GATE_W, 0.03, 0.075, M.black, g, 0, -ph / 2 + 0.05, 0);
      if (i === 3) for (let k = -2; k <= 2; k++) box(0.62, ph * 0.56, 0.075, pane, g, k * 0.86, 0, 0, false);
      if (i === 0) box(GATE_W, 0.07, 0.09, M.orange, g, 0, -ph / 2 + 0.035, 0);
      scene.add(g); panels.push(g);
    }
    return (open) => panels.forEach((g, i) => {
      const s = (i + 0.5) * ph + open * GATE_H, k = smooth((s - GATE_H + 0.2) / 0.5);
      g.position.set(0, Math.min(s, GATE_H + 0.12), z + dir * (0.1 + Math.max(0, s - GATE_H)));
      g.rotation.x = dir * k * Math.PI / 2;
    });
  }
  const setGateIn = makeGate(HALF_L, -1);
  const setGateOut = makeGate(-HALF_L, 1);

  /* Лампы под потолком: корпус, отражатель, две трубки */
  [-2.6, 2.6].forEach((x) => [-4.5, 0, 4.5].forEach((z) => {
    box(0.42, 0.05, 2.4, M.black, scene, x, 4.98, z, false);
    [-1, 1].forEach((s) => { const w = box(0.16, 0.012, 2.4, M.shade, scene, x + s * 0.2, 4.935, z, false); w.rotation.z = -s * 0.6; });
    [-0.06, 0.06].forEach((k) => cyl(0.02, 2.3, M.lamp, scene, x + k, 4.93, z, 'z', 12));
    [-0.9, 0.9].forEach((k) => cyl(0.006, 0.4, M.black, scene, x, 5.2, z + k, 'y', 6));
  }));

  /* Инженерия и мелочи: труба вентиляции, кабель-каналы, окна, щиток, огнетушитель, шланг */
  {
    const zinc = std(0x9aa1a8, 0.42, 0.85), white = std(0xd5d8da, 0.5, 0.05), red = std(0xb3160c, 0.35, 0.1);
    cyl(0.26, 15.6, zinc, scene, -5.2, 4.72, 0, 'z', 30);
    for (let z = -7; z <= 7; z += 1.4) { cyl(0.275, 0.05, zinc, scene, -5.2, 4.72, z, 'z', 30); box(0.02, 0.45, 0.04, M.black, scene, -5.2, 5.15, z + 0.3, false); }
    [-5.6, -1.4, 2.8].forEach((z) => { box(0.36, 0.12, 0.7, M.black, scene, -5.2, 4.42, z, false); for (let i = 0; i < 5; i++) box(0.32, 0.015, 0.03, zinc, scene, -5.2, 4.355, z - 0.26 + i * 0.13, false); });
    box(0.3, 0.02, 15.6, zinc, scene, 4.6, 4.7, 0, false); [-0.15, 0.15].forEach((x) => box(0.012, 0.08, 15.6, zinc, scene, 4.6 + x, 4.73, 0, false));
    for (let i = 0; i < 5; i++) cyl(0.018, 15.6, i % 2 ? M.black : M.seat, scene, 4.5 + i * 0.05, 4.735, 0, 'z', 8);
    // Высокие окна: за матовым стеклом вечер
    const pane = new T.MeshStandardMaterial({ color: 0x1d2a36, roughness: 0.35, emissive: 0x5d86ad, emissiveIntensity: 0.34 });
    [-5.4, -1.8, 1.8, 5.4].forEach((z) => {
      box(0.06, 1.1, 2.5, pane, scene, -HALF_W + 0.02, 4.2, z, false);
      [-1.25, -0.42, 0.42, 1.25].forEach((k) => box(0.1, 1.14, 0.045, M.black, scene, -HALF_W + 0.04, 4.2, z + k, false)); [3.64, 4.2, 4.76].forEach((y) => box(0.1, 0.045, 2.54, M.black, scene, -HALF_W + 0.04, y, z, false));
    });
    // Щиток с трубами до потолка, розетка, выключатель
    box(0.16, 0.85, 0.62, zinc, scene, -HALF_W + 0.08, 1.95, 5.9); box(0.02, 0.75, 0.52, std(0x8a9198, 0.5, 0.6), scene, -HALF_W + 0.17, 1.95, 5.9); box(0.02, 0.09, 0.03, M.black, scene, -HALF_W + 0.185, 1.95, 5.68);
    [5.75, 5.9, 6.05].forEach((z) => cyl(0.022, 3.0, zinc, scene, -HALF_W + 0.05, 3.88, z, 'y', 10));
    { const t = canvasTexture(64, 64, (g) => { g.fillStyle = '#e8b200'; g.beginPath(); g.moveTo(32, 6); g.lineTo(60, 56); g.lineTo(4, 56); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.moveTo(36, 18); g.lineTo(24, 38); g.lineTo(32, 38); g.lineTo(28, 52); g.lineTo(41, 32); g.lineTo(33, 32); g.fill(); }); const m = mesh(new T.PlaneGeometry(0.17, 0.17), std(0xffffff, 0.6, 0, { map: t, transparent: true }), scene, -HALF_W + 0.186, 2.14, 5.9, false); m.rotation.y = Math.PI / 2; }
    // Огнетушители
    [[-HALF_W + 0.14, 5.1], [HALF_W - 0.14, -5.6]].forEach(([x, z]) => { cyl(0.085, 0.46, red, scene, x, 1.0, z, 'y', 26); mesh(new T.SphereGeometry(0.085, 22, 12), red, scene, x, 1.23, z); cyl(0.03, 0.08, M.steel, scene, x, 1.34, z); box(0.03, 0.03, 0.15, M.black, scene, x, 1.4, z + 0.04); tube([[x, 1.34, z], [x, 1.3, z + 0.13], [x, 1.0, z + 0.13], [x, 0.86, z + 0.1]], 0.013, M.black, scene, false, 20); box(0.004, 0.16, 0.1, white, scene, x + (x < 0 ? 0.086 : -0.086), 1.02, z, false); });
    // Катушка со шлангом для воздуха
    const reel = new T.Group(); reel.position.set(-HALF_W + 0.2, 2.35, -0.5); scene.add(reel);
    [-0.09, 0.09].forEach((x) => cyl(0.24, 0.016, M.black, reel, x, 0, 0, 'x', 40)); cyl(0.07, 0.24, M.steel, reel, 0, 0, 0, 'x', 24); for (let i = 0; i < 4; i++) { const m = mesh(new T.TorusGeometry(0.17 + (i % 2) * 0.03, 0.019, 10, 44), M.orange, reel, -0.06 + i * 0.04, 0, 0); m.rotation.y = Math.PI / 2; }
    tube([[0, -0.22, 0.05], [0.02, -0.6, 0.1], [0.05, -1.3, 0.05], [0.04, -1.55, 0.02]], 0.014, M.black, reel, false, 26); cyl(0.022, 0.14, M.steel, reel, 0.04, -1.62, 0.02);
    // Компрессор в углу
    const k = new T.Group(); k.position.set(5.9, 0, 3.6); scene.add(k);
    { const b = std(0x1d3d5c, 0.36, 0.35); cyl(0.29, 1.15, b, k, 0, 0.5, 0, 'z', 34); [-0.57, 0.57].forEach((z) => { const e = mesh(new T.SphereGeometry(0.29, 30, 16), b, k, 0, 0.5, z); e.scale.z = 0.35; }); box(0.34, 0.26, 0.4, M.black, k, 0, 0.95, -0.2); cyl(0.17, 0.05, M.steel, k, -0.2, 0.97, 0.22, 'x', 30); cyl(0.12, 0.2, M.cast, k, 0, 0.98, 0.25, 'y', 22); [-0.35, 0.35].forEach((z) => [-0.2, 0.2].forEach((x) => cyl(0.08, 0.05, M.rubber, k, x, 0.09, z, 'x', 18))); }
  }

  /* Подъёмник: две стойки, каретки, четыре лапы */
  const post = std(0x343b43, 0.45, 0.5);
  const carriages = [], arms = [];
  [-1, 1].forEach((s) => {
    const x = s * 1.92;
    box(0.5, 0.04, 0.62, M.black, scene, x, 0.02, 0);
    box(0.24, 3.3, 0.34, post, scene, x + s * 0.06, 1.65, 0);
    [0.42, 2.95].forEach((y) => box(0.25, 0.1, 0.35, M.orange, scene, x + s * 0.06, y, 0, false));
    box(0.05, 3.2, 0.14, M.steel, scene, x - s * 0.075, 1.65, 0);
    box(0.3, 0.16, 0.42, M.black, scene, x + s * 0.06, 3.36, 0);
    const c = new T.Group(); c.position.set(x - s * 0.12, 0, 0); scene.add(c); carriages.push(c);
    box(0.12, 0.62, 0.42, M.black, c, 0, 0.36, 0);
    [-1, 1].forEach((k) => {
      const a = new T.Group(); a.position.set(0, 0.045, k * 0.16); c.add(a);
      box(0.1, 0.07, 0.62, M.orange, a, 0, 0, k * 0.31);
      box(0.075, 0.05, 0.55, M.steel, a, 0, 0, k * 0.75);
      cyl(0.06, 0.05, M.rubber, a, 0, 0.045, k * 0.98);
      arms.push({ a, s, k });
    });
  });
  box(3.9, 0.12, 0.16, M.black, scene, 0, 3.38, 0);

  /* Шины на стеллаже. Колёса машины приходят вместе с моделью (js/car-model.js) */
  const wheelGeo = (() => {
    const lathe = (pts, seg) => { const g = new T.LatheGeometry(pts.map((p) => new T.Vector2(...p)), seg); g.rotateZ(-Math.PI / 2); return g; };
    return {
      tire: lathe([[0.225, -0.1], [0.27, -0.112], [0.31, -0.108], [0.333, -0.085], [0.336, -0.03], [0.33, -0.028], [0.33, -0.018], [0.336, -0.016], [0.336, 0.016], [0.33, 0.018], [0.33, 0.028], [0.336, 0.03], [0.333, 0.085], [0.31, 0.108], [0.27, 0.112], [0.225, 0.1]], small ? 30 : 52),
      rim: lathe([[0.2, -0.1], [0.232, -0.1], [0.215, -0.05], [0.212, 0.07], [0.234, 0.1], [0.224, 0.107], [0.206, 0.088]], small ? 30 : 52)
    };
  })();
  const makeWheel = () => window.STO_CAR.wheel(T, carGeo, M, small);

  /* Стеллаж с шинами */
  {
    const rack = new T.Group(); rack.position.set(-6.45, 0, 2.6); scene.add(rack);
    [-1.9, 0, 1.9].forEach((z) => [-0.32, 0.32].forEach((x) => box(0.06, 3, 0.06, M.orange, rack, x, 1.5, z)));
    const slots = [];
    [0.35, 1.3, 2.25].forEach((y) => {
      [-0.2, 0.2].forEach((x) => box(0.05, 0.06, 3.86, M.steel, rack, x, y, 0));
      for (let i = 0; i < 13; i++) if (rnd() > 0.1) slots.push([y + 0.36, -1.68 + i * 0.28, rnd()]);
    });
    const geo = wheelGeo.tire.clone(); geo.rotateY(Math.PI / 2);
    const inst = new T.InstancedMesh(geo, std(0x1a1c1e, 0.88, 0, { bumpMap: M.rubber.bumpMap, bumpScale: 3 }), slots.length);
    const o = new T.Object3D();
    slots.forEach(([y, z, r], i) => { o.position.set(0, y, z); o.rotation.set(0, 0, r * 6); o.updateMatrix(); inst.setMatrixAt(i, o.matrix); });
    inst.castShadow = true; rack.add(inst);
  }

  /* Верстак, инструментальная тележка, бочки */
  {
    const g = new T.Group(); g.position.set(-6.4, 0, -3.4); scene.add(g);
    box(0.95, 0.08, 3.2, M.steel, g, 0, 0.95, 0);
    [-1.45, 0, 1.45].forEach((z) => box(0.8, 0.9, 0.08, M.black, g, 0, 0.46, z));
    box(0.05, 1.3, 3.2, std(0x20262d, 0.7, 0.3), g, -0.52, 1.95, 0);
    for (let i = 0; i < 9; i++) { // ключи на щите, от меньшего к большему
      const len = 0.28 + i * 0.05;
      box(0.02, len, 0.04, M.steel, g, -0.48, 2.35 - len / 2, -1.3 + i * 0.24);
      cyl(0.045, 0.02, M.steel, g, -0.48, 2.35, -1.3 + i * 0.24, 'x', 6);
    }
    box(0.3, 0.2, 0.34, M.black, g, 0.1, 1.09, 0.9);

    const t = new T.Group(); t.position.set(-4.2, 0, -5.7); t.rotation.y = 0.5; scene.add(t);
    box(0.55, 0.82, 0.8, M.orange, t, 0, 0.56, 0);
    for (let i = 0; i < 5; i++) { box(0.02, 0.13, 0.72, M.black, t, 0.28, 0.25 + i * 0.155, 0); box(0.03, 0.02, 0.5, M.steel, t, 0.3, 0.29 + i * 0.155, 0); }
    box(0.6, 0.04, 0.86, M.black, t, 0, 0.99, 0);
    [[-0.2, -0.3], [0.2, -0.3], [-0.2, 0.3], [0.2, 0.3]].forEach(([x, z]) => cyl(0.07, 0.05, M.rubber, t, x, 0.07, z, 'x', 14));

    [[-5.9, 6.6, 0x23415e], [-5.2, 6.9, 0x2b3138], [5.9, 5.6, 0x2b3138]].forEach(([x, z, c]) => {
      const m = std(c, 0.45, 0.4);
      cyl(0.3, 0.88, m, scene, x, 0.44, z, 'y', 28);
      [0.05, 0.3, 0.58, 0.85].forEach((y) => cyl(0.312, 0.025, m, scene, x, y, z, 'y', 28));
    });
  }

  await rest();
  /* ------------------------------------------------------------------
     9. МАШИНА: готовая модель из js/car-model.js, нос к −Z
     ------------------------------------------------------------------ */
  const car = new T.Group(); scene.add(car);
  const { AXLE, WHEEL_R, HUB } = window.STO_CAR;
  const hood = window.STO_CAR.body(T, carGeo, M, car);
  const plateTex = canvasTexture(512, 112, (g, w, h) => { // номер
    g.fillStyle = '#eceff1'; g.fillRect(0, 0, w, h); g.strokeStyle = '#15181b'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#1c4fa3'; g.fillRect(12, 12, 46, h / 2 - 12); g.fillStyle = '#f0c419'; g.fillRect(12, h / 2, 46, h / 2 - 12);
    g.fillStyle = '#14171a'; g.font = '600 82px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ТАКТ 001', w / 2 + 24, h / 2 + 5);
  });
  { // номер едет вместе с капотом: он у модели цельный с бампером
    const [, hy, hz] = window.STO_CAR.HINGE, m = mesh(new T.PlaneGeometry(0.46, 0.1), std(0xffffff, 0.42, 0.05, { map: plateTex }), hood, 0, 0.36 - hy, -2.352 - hz, false); m.rotation.y = Math.PI;
    box(0.48, 0.115, 0.03, M.trim, hood, 0, 0.36 - hy, -2.334 - hz);
  }
  box(1.12, 0.62, 0.03, M.under, car, 0, 0.5, -1.13); // переборка между мотором и салоном
  [-1, 1].forEach((s) => box(0.05, 0.1, 1.05, M.under, car, s * 0.5, 0.3, -1.65)); box(1.0, 0.09, 0.08, M.under, car, 0, 0.27, -2.12); // лонжероны

  await rest();
  /* ------------------------------------------------------------------
     10. РАЗБИРАЕМЫЕ УЗЛЫ
         explode: { g, home, off, from, to } — смещение и своя доля времени
         swaps:   { old, fresh, out, from, to } — замена старой детали новой
     ------------------------------------------------------------------ */
  const explode = [], swaps = [], wheels = [], anchors = {};

  function component(parent, home, off, from = 0, to = 1) {
    const g = new T.Group(); g.position.set(...home); parent.add(g);
    explode.push({ g, home: new T.Vector3(...home), off: new T.Vector3(...off), from, to });
    return g;
  }
  function replaceable(g, out, from, to, build) {
    const old = new T.Group(), fresh = new T.Group();
    build(old, M.old, false); build(fresh, M.fresh, true);
    g.add(old, fresh);
    swaps.push({ old, fresh, out: new T.Vector3(...out), from, to });
  }
  const anchor = (name, parent, x, y, z) => { const o = new T.Object3D(); o.position.set(x, y, z); parent.add(o); anchors[name] = o; };

  /* 10.1 Двигатель: рядная четвёрка вдоль машины */
  const engine = new T.Group(); engine.position.set(0, 0.4, -1.45); car.add(engine);
  {
    // Блок остаётся на месте
    box(0.34, 0.26, 0.54, M.cast, engine, 0, 0.02, 0);
    [-1, 1].forEach((s) => { for (let i = 0; i < 6; i++) box(0.02, 0.2, 0.025, M.alu, engine, s * 0.178, 0.02, -0.22 + i * 0.088); });
    for (let i = 0; i < 4; i++) cyl(0.05, 0.02, M.dark, engine, 0, 0.146, -0.195 + i * 0.13);
    box(0.3, 0.1, 0.46, M.black, engine, 0, -0.15, 0);

    // Поршни
    const pistons = component(engine, [0, 0.08, 0], [0, 0.5, 0], 0.18, 0.9);
    for (let i = 0; i < 4; i++) {
      const one = new T.Group(); one.position.set(0, 0, -0.195 + i * 0.13); pistons.add(one);
      replaceable(one, [0.55, 0.35, 0], 0.02 + i * 0.09, 0.32 + i * 0.09, (g, mat, isNew) => {
        cyl(0.047, 0.072, mat, g, 0, 0.02, 0);
        [0.035, 0.018].forEach((y) => cyl(0.0485, 0.006, M.black, g, 0, y, 0));
        box(0.02, 0.13, 0.03, isNew ? M.steel : mat, g, 0, -0.07, 0);
        cyl(0.03, 0.026, isNew ? M.steel : mat, g, 0, -0.14, 0, 'x');
      });
    }
    anchor('pistons', pistons, 0.05, 0.02, -0.195);

    // Головка блока с распредвалами
    const head = component(engine, [0, 0.2, 0], [0, 0.92, 0], 0.08, 0.95);
    box(0.33, 0.1, 0.54, M.alu, head);
    for (let i = 0; i < 5; i++) box(0.345, 0.03, 0.02, M.cast, head, 0, 0.02, -0.24 + i * 0.12);
    [-0.08, 0.08].forEach((x) => {
      cyl(0.017, 0.56, M.steel, head, x, 0.07, 0, 'z', 14);
      for (let i = 0; i < 8; i++) { const c = cyl(0.03, 0.022, M.steel, head, x, 0.075 + 0.008 * (i % 2 ? 1 : -1), -0.23 + i * 0.066, 'z', 14); c.scale.y = 1.25; }
    });
    anchor('head', head, -0.17, 0, -0.2);

    // Крышка клапанов
    const cover = component(engine, [0, 0.285, 0], [0, 1.24, 0], 0, 1);
    box(0.32, 0.075, 0.52, M.black, cover);
    box(0.22, 0.03, 0.46, M.orange, cover, 0, 0.045, 0);
    for (let i = 0; i < 4; i++) cyl(0.02, 0.03, M.steel, cover, 0, 0.066, -0.195 + i * 0.13, 'y', 12);
    cyl(0.03, 0.03, M.black, cover, 0.1, 0.07, 0.2, 'y', 14);
    anchor('cover', cover, 0.16, 0.02, -0.2);

    // Шкивы и ремень
    const front = component(engine, [0, 0.03, -0.31], [0, 0.4, -0.72], 0.12, 0.95);
    [[0, -0.1, 0.07], [-0.14, 0.09, 0.045], [0.14, 0.09, 0.045]].forEach(([x, y, r]) => {
      cyl(r, 0.035, M.steel, front, x, y, 0, 'z', 26); cyl(r * 0.45, 0.045, M.black, front, x, y, 0, 'z', 18);
    });
    replaceable(front, [0, 0.45, -0.4], 0.42, 0.72, (g, mat, isNew) => {
      const b = tube([[0, -0.183, 0], [-0.062, -0.155, 0], [-0.183, 0.07, 0], [-0.178, 0.125, 0], [-0.135, 0.148, 0], [0.135, 0.148, 0], [0.178, 0.125, 0], [0.183, 0.07, 0], [0.062, -0.155, 0]], 0.012, isNew ? M.freshBelt : mat, g, true, 70);
      b.scale.z = 1.7;
    });
    anchor('belt', front, 0.16, 0.13, 0);

    // Радиатор
    const rad = component(engine, [0, 0.03, -0.5], [0.05, 0.62, -1.2], 0.04, 0.9);
    replaceable(rad, [0.1, 0.7, -0.35], 0.55, 0.9, (g, mat, isNew) => {
      box(0.78, 0.3, 0.03, isNew ? M.alu : mat, g);
      for (let i = 0; i < 11; i++) box(0.76, 0.006, 0.045, mat, g, 0, -0.13 + i * 0.026, 0, false);
      [-1, 1].forEach((s) => box(0.05, 0.33, 0.06, isNew ? M.black : mat, g, s * 0.41, 0, 0));
    });
    anchor('radiator', rad, 0.4, -0.05, 0);

    // Навесное: генератор, воздушный фильтр, коллектор
    const gen = component(engine, [-0.3, -0.02, -0.16], [-0.62, 0.62, -0.1], 0.1, 0.9);
    cyl(0.075, 0.14, M.alu, gen, 0, 0, 0, 'z', 22); cyl(0.05, 0.03, M.steel, gen, 0, 0, -0.09, 'z', 18);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; box(0.012, 0.012, 0.145, M.black, gen, Math.cos(a) * 0.075, Math.sin(a) * 0.075, 0, false); }
    const air = component(engine, [-0.36, 0.14, 0.22], [-0.75, 0.75, 0.2], 0.05, 0.9);
    box(0.24, 0.14, 0.26, M.black, air); box(0.25, 0.02, 0.27, M.steel, air, 0, 0.02, 0);
    const man = component(engine, [0.2, 0.05, 0], [0.55, 0.52, 0.1], 0.15, 0.95);
    for (let i = 0; i < 4; i++) tube([[0, 0.05, -0.195 + i * 0.13], [0.09, 0.05, -0.19 + i * 0.125], [0.14, -0.03, -0.1 + i * 0.07], [0.15, -0.16, 0.02 + i * 0.015]], 0.02, M.steel, man, false, 20);
    cyl(0.04, 0.1, M.steel, man, 0.15, -0.2, 0.04, 'y', 18);
  }

  /* 10.2 Колёса, тормоза, подвеска */
  [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([s, f], i) => { // f: 1 — перед, −1 — зад
    const hub = new T.Group(); hub.position.set(s * HUB, WHEEL_R, -f * AXLE); car.add(hub);
    if (s < 0) hub.rotation.y = Math.PI; // наружу всегда +X
    cyl(0.055, 0.12, M.cast, hub, -0.04, 0, 0, 'x');
    const lower = box(0.42, 0.035, 0.09, M.black, hub, -0.28, -0.1, 0); lower.rotation.z = -0.1;
    box(0.03, 0.24, 0.05, M.cast, hub, -0.09, 0, 0);
    cyl(0.028, 0.44, M.black, hub, -0.17, 0.2, 0.02, 'y');
    { const pts = []; for (let k = 0; k <= 60; k++) { const a = k / 60 * Math.PI * 2 * 5; pts.push([-0.17 + Math.cos(a) * 0.058, 0.12 + k / 60 * 0.26, 0.02 + Math.sin(a) * 0.058]); } tube(pts, 0.009, M.orange, hub, false, 120); }
    cyl(0.018, 0.5, M.steel, hub, -0.34, 0.0, 0.03, 'x');

    // Диск с суппортом: выезжает на треть пути колеса
    const brake = new T.Group(); brake.scale.set(1, 1.2, 1.2); hub.add(brake);
    replaceable(brake, [0.3, -0.75, 0], 0.1 + i * 0.16, 0.46 + i * 0.16, (g, mat, isNew) => {
      cyl(0.165, 0.012, mat, g, 0.012, 0, 0, 'x', 44); cyl(0.165, 0.012, mat, g, -0.012, 0, 0, 'x', 44);
      cyl(0.085, 0.05, isNew ? M.steel : mat, g, 0.02, 0, 0, 'x', 30);
      for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; cyl(0.007, 0.028, M.dark, g, 0.006, Math.cos(a) * 0.128, Math.sin(a) * 0.128, 'x', 8); }
    });
    carGeo.caliper.forEach(([, geo]) => { const c = mesh(geo, M.orange, brake); c.scale.set(1, 1 / 1.2, 1 / 1.2); c.rotation.x = f > 0 ? Math.PI : 0; });

    const wheel = new T.Group(); hub.add(wheel);
    const spin = makeWheel(); wheel.add(spin);
    wheels.push({ wheel, spin, brake, s, delay: i * 0.08 });
    if (i === 0) { anchor('brake', hub, 0.13, 0.05, 0); anchor('disc', brake, 0.02, -0.13, 0.08); }
    if (i === 2) anchor('susp', hub, 0.13, 0.36, 0);
  });
  anchor('oil', car, 0.62, 0.84, -1.5);

  await rest();
  /* ------------------------------------------------------------------
     11. СВЕТ
     ------------------------------------------------------------------ */
  const hemi = new T.HemisphereLight(0xcfdcec, 0x4a453e, 0.55); scene.add(hemi);
  const key = new T.SpotLight(0xffecd6, 1, 0, 1.0, 0.85, 1.6);
  key.position.set(3.2, 4.8, -6.4); key.target.position.set(0, 0.4, -0.2);
  key.castShadow = true; key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); key.shadow.bias = -0.0016; key.shadow.normalBias = 0.05; key.shadow.radius = 3.5;
  key.shadow.camera.near = 0.5; key.shadow.camera.far = 14;
  scene.add(key, key.target);
  const back = new T.SpotLight(0xffe4c8, 1, 0, 1.15, 0.9, 1.7); back.position.set(-2.8, 4.7, 3.6); back.target.position.set(0.4, 0, -0.6); scene.add(back, back.target);
  back.castShadow = !small; back.shadow.mapSize.set(1024, 1024); back.shadow.bias = -0.002; back.shadow.normalBias = 0.05; back.shadow.radius = 6; back.shadow.camera.near = 0.5; back.shadow.camera.far = 14;
  const cool = new T.DirectionalLight(0x9dc0ee, 0.6); cool.position.set(-6, 4, -7); scene.add(cool);
  const yardWarm = new T.PointLight(0xffb27a, 0, 0, 1.6); yardWarm.position.set(4.6, 3.4, -18); scene.add(yardWarm);
  const yardCool = new T.PointLight(0xccd9ea, 0, 0, 1.6); yardCool.position.set(-4.5, 3, -14); if (!small) scene.add(yardCool); // каждый источник считается на каждой точке экрана: телефону хватает одного фонаря

  // Фары: общий прожектор, два конуса света и блики
  const beam = new T.SpotLight(0xffeed2, 0, 22, 0.42, 0.9, 1.3);
  beam.position.set(0, 0.7, -2.3); beam.target.position.set(0, 0.25, -9); car.add(beam, beam.target);
  const glowTex = canvasTexture(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,240,215,.55)'); r.addColorStop(0.5, 'rgba(255,220,180,.12)'); r.addColorStop(1, 'rgba(255,220,180,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
  const additive = (extra) => ({ transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false, ...extra });
  const glowMat = new T.SpriteMaterial(additive({ map: glowTex }));
  // Луч гаснет к краям и пропадает, если смотреть прямо в фару: жёстких граней нет
  const coneMat = new T.ShaderMaterial(additive({
    side: T.DoubleSide, uniforms: { uOn: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN, vV, vAxis;
      void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.);
        vN = normalMatrix * normal; vV = -p.xyz; vAxis = normalMatrix * vec3(0., 0., 1.); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vN, vV, vAxis; uniform float uOn;
      void main(){ vec3 v = normalize(vV);
        float soft = pow(abs(dot(normalize(vN), v)), 2.5);
        float side = 1. - abs(dot(normalize(vAxis), v));
        gl_FragColor = vec4(vec3(1., .9, .74) * uOn * soft * smoothstep(0., .5, side) * pow(vUv.y, 2.5), 1.); }`
  }));
  [-1, 1].forEach((s) => {
    const sp = new T.Sprite(glowMat); sp.position.set(s * 0.6, 0.655, -2.24); sp.scale.setScalar(small ? 0.9 : 0.42); car.add(sp);
    const g = new T.ConeGeometry(0.85, 5, 28, 1, true); g.translate(0, -2.5, 0); g.rotateX(Math.PI / 2 - 0.05);
    const c = new T.Mesh(g, coneMat); c.position.set(s * 0.6, 0.655, -2.0); car.add(c);
  });

  // Мягкая тень-пятно под машиной (на телефоне заменяет настоящие тени)
  const blobMat = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTexture(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 10, 64, 64, 64);
    r.addColorStop(0, 'rgba(0,0,0,.9)'); r.addColorStop(0.6, 'rgba(0,0,0,.6)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  }) });
  const blob = new T.Mesh(new T.PlaneGeometry(2.5, 5.4), blobMat); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.006; scene.add(blob);

  await rest();
  /* ------------------------------------------------------------------
     12. СКАНЕР, ПЫЛЬ, ИСКРЫ
     ------------------------------------------------------------------ */
  const scanMat = new T.ShaderMaterial(additive({
    side: T.DoubleSide, uniforms: { uOn: uni.uScanOn },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uOn;
      void main(){
        vec2 m = vUv * vec2(3., 6.) * 4.; vec2 q = abs(fract(m - .5) - .5) / fwidth(m);
        float grid = 1. - min(min(q.x, q.y), 1.);
        vec2 e = min(vUv, 1. - vUv) * vec2(3., 6.);
        float edge = 1. - smoothstep(0., .035, min(e.x, e.y));
        gl_FragColor = vec4(vec3(.12, .5, 1.) * (.10 + grid * .28 + edge * 1.3) * uOn, 1.);
      }`
  }));
  const scan = new T.Mesh(new T.PlaneGeometry(3, 6), scanMat); scan.rotation.x = -Math.PI / 2; scene.add(scan);

  const DUST = small ? 160 : 520;
  const dustPos = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) dustPos.set([(rnd() - 0.5) * 11, rnd() * 4.8, (rnd() - 0.5) * 15], i * 3);
  const dustGeo = new T.BufferGeometry(); dustGeo.setAttribute('position', new T.BufferAttribute(dustPos, 3));
  scene.add(new T.Points(dustGeo, new T.PointsMaterial(additive({ map: glowTex, size: 0.02, color: 0xffe6cc, opacity: 0.5, sizeAttenuation: true }))));

  const SPARKS = small ? 60 : 170;
  const sparkPos = new Float32Array(SPARKS * 6), sparkCol = new Float32Array(SPARKS * 6);
  const sparks = Array.from({ length: SPARKS }, () => ({ life: 0, max: 1, p: new T.Vector3(0, -9, 0), v: new T.Vector3() }));
  const sparkGeo = new T.BufferGeometry();
  sparkGeo.setAttribute('position', new T.BufferAttribute(sparkPos, 3));
  sparkGeo.setAttribute('color', new T.BufferAttribute(sparkCol, 3));
  const sparkLines = new T.LineSegments(sparkGeo, new T.LineBasicMaterial(additive({ vertexColors: true })));
  sparkLines.frustumCulled = false; scene.add(sparkLines);
  const sparkLight = new T.PointLight(0xffa04a, 0, 5, 1.8); if (!small) scene.add(sparkLight); // на телефоне искры светятся сами, но не освещают детали
  const sparkGlow = new T.Sprite(new T.SpriteMaterial(additive({ map: glowTex, color: 0xffb060 }))); scene.add(sparkGlow);
  const sparkFrom = new T.Object3D(); sparkFrom.position.set(0.19, 0.1, -0.24); engine.add(sparkFrom); // точка сварки на блоке
  const sparkAt = new T.Vector3();

  function updateSparks(dt) {
    sparkFrom.getWorldPosition(sparkAt);
    let alive = false;
    sparks.forEach((s, i) => {
      s.life -= dt;
      if (s.life <= 0 && S.sparks > 0.02 && Math.random() < S.sparks * dt * 5) {
        s.max = s.life = 0.35 + Math.random() * 0.75;
        s.p.copy(sparkAt);
        s.v.set(0.7 + Math.random() * 2.2, 0.4 + Math.random() * 2.8, -1.4 + Math.random() * 2.2);
      }
      const k = s.life > 0 ? s.life / s.max : 0;
      if (k) {
        alive = true;
        s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt);
        if (s.p.y < 0.02 && s.v.y < 0) { s.p.y = 0.02; s.v.y *= -0.35; s.v.x *= 0.6; s.v.z *= 0.6; }
      }
      const o = i * 6, tail = 0.026;
      sparkPos.set([s.p.x, s.p.y, s.p.z, s.p.x - s.v.x * tail, s.p.y - s.v.y * tail, s.p.z - s.v.z * tail], o);
      sparkCol.set([3 * k, 1.9 * k * k + 0.5 * k, 0.9 * k * k * k, 1.2 * k, 0.35 * k * k, 0], o);
    });
    sparkLines.visible = alive;
    sparkGeo.attributes.position.needsUpdate = sparkGeo.attributes.color.needsUpdate = true;
    const flick = S.sparks * (0.55 + Math.random() * 0.45);
    sparkLight.position.copy(sparkAt).x += 0.25; sparkLight.intensity = flick * 9;
    sparkGlow.position.copy(sparkAt); sparkGlow.scale.setScalar(0.001 + flick * 0.55);
  }

  await rest();
  /* ------------------------------------------------------------------
     13. HTML-ВЫНОСКИ: подпись держится за точку на детали
     ------------------------------------------------------------------ */
  const svg = document.getElementById('callout-lines');
  const NS = 'http://www.w3.org/2000/svg';
  const callouts = gsap.utils.toArray('.callout').filter((el) => {
    if (small && 'desktop' in el.dataset) { el.remove(); return false; }
    return true;
  }).map((el) => {
    const line = document.createElementNS(NS, 'polyline'), dot = document.createElementNS(NS, 'circle');
    const color = getComputedStyle(el).borderTopColor === 'rgb(85, 96, 108)' ? '#C5CDD5' : getComputedStyle(el).borderTopColor;
    line.setAttribute('stroke', color); dot.setAttribute('fill', color); dot.setAttribute('r', 3.5);
    svg.append(line, dot);
    return { el, line, dot, w: el.offsetWidth, h: el.offsetHeight, dx: +el.dataset.dx, dy: +el.dataset.dy, group: el.dataset.group, target: anchors[el.dataset.anchor] };
  });
  ['scan', 'parts'].forEach((g) => { const list = callouts.filter((c) => c.group === g); list.forEach((c, i) => { c.i = i; c.n = list.length; }); });

  const v = new T.Vector3();
  function updateCallouts(W, H) {
    const k = small ? 0.5 : clamp(H / 900, 0.7, 1.15);
    callouts.forEach((c) => {
      const on = c.group === 'scan' ? S.tagsScan : S.tagsParts;
      const o = clamp(on * (c.n + 1) - c.i);
      c.el.style.opacity = o; c.line.style.opacity = c.dot.style.opacity = o;
      if (!o) return;
      c.target.getWorldPosition(v).project(camera);
      const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H, right = c.dx >= 0;
      // Конец линии, затем подпись рядом с ним; подпись не выходит за экран
      let lx = x + c.dx * k * o, ly = clamp(y + c.dy * k * o, 80, H - 40);
      lx = right ? Math.min(lx, W - c.w - (small ? 44 : 185)) : Math.max(lx, c.w + 16);
      c.el.style.transform = `translate(${(right ? lx : lx - c.w).toFixed(1)}px, ${(ly - c.h / 2).toFixed(1)}px)`;
      c.line.setAttribute('points', `${x},${y} ${lerp(x, lx, 0.62)},${ly} ${lx},${ly}`);
      c.dot.setAttribute('cx', x); c.dot.setAttribute('cy', y);
    });
  }

  /* ------------------------------------------------------------------
     14. ПЕРЕНОС СОСТОЯНИЯ НА СЦЕНУ
     ------------------------------------------------------------------ */
  const look = new T.Vector3(), pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  let out = { render() {}, setSize() {} }; // обработка кадра, подключается в конце
  // Кто отражает мастерскую и насколько сильно
  const mirrored = [[M.paint, 1.15], [M.glass, 1.5], [M.chrome, 1.2], [M.trim, 0.9], [M.rim, 1.15], [M.rimDark, 1], [M.second, 1], [M.steel, 1], [M.alu, 1]];
  let W = 1, H = 1;

  function applyState(time) {
    // Машина, подъёмник, ворота
    const lift = S.lift * LIFT_H;
    car.position.set(0, lift, S.carZ);
    carriages.forEach((c) => { c.position.y = lift; });
    arms.forEach(({ a, s, k }) => { a.rotation.y = s * k * lerp(0.02, -0.98, S.arms); });
    setGateIn(S.gateIn); setGateOut(S.gateOut);
    hood.rotation.x = S.hood * 1.02;

    // Колёса: катятся по пройденному пути, при разборе отъезжают вбок
    wheels.forEach((w) => {
      const k = smooth(part01(S.wheels, w.delay, w.delay + 0.7));
      w.spin.rotation.x = w.s * (S.carZ / WHEEL_R);
      w.wheel.position.x = k * 0.85; w.brake.position.x = k * 0.3;
    });

    // Разлёт деталей двигателя
    explode.forEach((e) => {
      const k = smooth(part01(S.explode, e.from, e.to));
      e.g.position.copy(e.home).addScaledVector(e.off, k);
    });

    // Старые детали уходят, новые приходят с другой стороны
    swaps.forEach((w) => {
      const k = part01(S.swap, w.from, w.to), a = smooth(k / 0.55), b = smooth((k - 0.4) / 0.6);
      w.old.visible = a < 0.995; w.old.position.copy(w.out).multiplyScalar(a); w.old.scale.setScalar(1 - 0.75 * a * a); w.old.rotation.z = a * 0.9;
      w.fresh.visible = b > 0.005; w.fresh.position.set(-w.out.x * 0.3, 0.7, w.out.z * 0.5).multiplyScalar(1 - b); w.fresh.scale.setScalar(0.35 + 0.65 * b);
    });

    // Кузов: пыль → блеск
    uni.uScanY.value = S.scanY; uni.uScanOn.value = S.scanOn; uni.uClean.value = S.clean;
    scan.position.set(0, S.scanY, S.carZ); scan.visible = S.scanOn > 0.01;
    M.paint.roughness = lerp(0.5, 0.36, S.clean); M.paint.clearcoat = lerp(0.6, 1, S.clean);
    M.paint.clearcoatRoughness = lerp(0.3, 0.03, S.clean);

    // Свет
    const flick = S.lamps < 0.98 ? 1 - 0.12 * Math.max(0, Math.sin(time * 23) * Math.sin(time * 7.3)) : 1;
    const L = S.lamps * flick;
    key.intensity = 150 * L; back.intensity = 85 * L; M.lamp.emissiveIntensity = 0.4 + 5 * L; M.shade.emissiveIntensity = 0.75 * L;
    mirrored.forEach(([m, k]) => { m.envMapIntensity = k * (0.25 + 0.75 * L); });
    hemi.intensity = 0.34 + 0.72 * L;
    beam.intensity = 42 * S.head; M.head.emissiveIntensity = 0.25 + 5 * S.head;
    glowMat.opacity = S.head * 0.9; coneMat.uniforms.uOn.value = S.head * 0.2;
    const outside = smooth(part01(S.carZ, -4, -11));
    yardWarm.intensity = 62 * outside; yardCool.intensity = 16 * outside;
    blobMat.opacity = lerp(0.9, 0.35, S.lift); blob.position.z = S.carZ;

    // Камера: точка из таймлайна + лёгкий параллакс от мыши
    pointer.sx += (pointer.x - pointer.sx) * 0.05; pointer.sy += (pointer.y - pointer.sy) * 0.05;
    camera.position.set(S.px + pointer.sx * 0.16, S.py - pointer.sy * 0.09, S.pz);
    look.set(S.tx, S.ty, S.tz); camera.lookAt(look);
    const aspect = W / H, wide = aspect > 0.95;
    // Узкий экран: угол шире, чтобы машина помещалась по ширине
    const need = wide ? Math.max(1, 1.45 / aspect) : Math.min(2.05, 1.0 / aspect);
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan(Math.tan(T.MathUtils.degToRad(S.fov / 2)) * need));
    camera.aspect = aspect;
    // Сдвиг кадра: на широком экране вправо от текста, на телефоне вверх
    camera.setViewOffset(W, H, wide ? -S.shift * W : 0, wide ? 0 : H * (0.05 + S.shift * 0.5), W, H);
  }

  /* ------------------------------------------------------------------
     15. ЦИКЛ ОТРИСОВКИ: работает, только пока сцена видна
     ------------------------------------------------------------------ */
  function resize() {
    const w = story.clientWidth, h = canvas.clientHeight || window.innerHeight;
    if (w === W && h === H) return; // адресная строка телефона шлёт resize, хотя сцена того же размера
    W = w; H = h;
    renderer.setSize(W, H, false); out.setSize(W, H);
    callouts.forEach((c) => { c.w = c.el.offsetWidth; c.h = c.el.offsetHeight; });
  }
  let time = 0, posed = '', viewed = '', tick = 0;
  function frame(dt) {
    const pose = [S.carZ, S.lift, S.arms, S.hood, S.explode, S.wheels, S.swap, S.gateIn, S.gateOut].map((n) => n.toFixed(4)).join();
    const view = pose + [S.px, S.py, S.pz, S.tx, S.ty, S.tz, S.fov, S.lamps, S.head, S.clean, S.scanY, S.scanOn, W, H].map((n) => n.toFixed(4)).join();
    const still = view === viewed && S.sparks < 0.01; viewed = view; tick++; time += dt;
    if (small && dt) {
      out.pace(!still);
      if (still && tick % 3) return; // экран не листают: 20 кадров в секунду хватает пылинкам, телефон не греется
    }
    // Тени пересчитываем, только когда что-то сдвинулось, на телефоне через кадр
    if (pose !== posed && (!small || !dt || tick % 2)) { posed = pose; renderer.shadowMap.needsUpdate = true; }
    applyState(time);
    updateSparks(dt);
    if (dt) {
      for (let i = 0; i < DUST; i++) {
        dustPos[i * 3] += Math.sin(time * 0.3 + i) * dt * 0.03;
        dustPos[i * 3 + 1] += dt * (0.015 + (i % 7) * 0.004);
        if (dustPos[i * 3 + 1] > 4.8) dustPos[i * 3 + 1] = 0;
      }
      dustGeo.attributes.position.needsUpdate = true;
    }
    out.render();
    updateCallouts(W, H);
  }

  /* Отражения: снимаем саму мастерскую с включёнными лампами и отдаём её краске,
     стёклам, хрому и дискам. Машина и свечение фар в снимок не попадают */
  {
    const now = { ...S };
    real.batch(scene, 5, (k) => {
      const q = k / 4; Object.assign(S, { gateIn: q, gateOut: q, carZ: lerp(CAR_START, CAR_END, q), arms: q, lift: q, hood: q, explode: q, wheels: q, swap: q, scanY: 1.75 - q, scanOn: q });
      applyState(0);
    }, [...Object.values(anchors), sparkFrom]);
    Object.assign(S, now); applyState(0);
    // Пол и стены рисуем последними: то, что закрыто машиной и подъёмником, видеокарта уже не считает
    scene.traverse((o) => { if (o.isMesh && !o.material.transparent && o.material.map && o.material.roughnessMap) o.renderOrder = 1; });
  }
  await rest();
  await real.warm(renderer, scene, camera);
  renderer.shadowMap.autoUpdate = false;
  await real.prime(renderer, scene, camera, rest);
  {
    M.lamp.emissiveIntensity = 14; M.shade.emissiveIntensity = 6; key.intensity = 90; back.intensity = 50; hemi.intensity = 0.7; beam.intensity = 0;
    // Прожектор фар не прячем, а гасим: от числа источников зависят шейдеры, и все они собирались бы заново
    const env = real.capture(renderer, scene, [0, 1.15, -0.4], [...car.children.filter((o) => !o.isLight), scan, blob, sparkLines, sparkGlow]);
    scene.environment = env; // всё остальное тоже освещено этой же мастерской
    mirrored.forEach(([m]) => { m.envMap = env; m.needsUpdate = true; });
  }
  await rest();
  out = await real.pipeline(renderer, scene, camera, { bloom: [0.3, 0.6, 1.1] });

  await rest();
  resize(); posed = '';
  if (reduced) {
    frame(0); // один неподвижный кадр
    window.addEventListener('resize', () => { resize(); frame(0); });
  } else {
    let visible = true;
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(story);
    window.addEventListener('resize', resize);
    if (!small) window.addEventListener('pointermove', (e) => { pointer.x = e.clientX / W * 2 - 1; pointer.y = e.clientY / H * 2 - 1; }, { passive: true });
    gsap.ticker.add((t, delta) => { if (visible) frame(Math.min(delta / 1000, 0.05)); });
    frame(0);
  }
  story.classList.add('is-ready');
})();
