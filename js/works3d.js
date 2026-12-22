/* =====================================================================
   works3d.js — детали «до» и «после» для страницы «Работы».
   Каждая деталь собрана дважды в одной позе: изношенная и новая. Кадр
   рисуется в два прохода: слева от линии первая, справа вторая.
   Свет одинаковый с обеих сторон, отличаются только сами детали и фон.
   Управление из works.js: STO.worksScene.show(модель) и .split(0…1).
   ===================================================================== */
(function () {
  'use strict';

  const stage = document.getElementById('cmp-stage');
  if (!stage) return;
  const { reduced } = window.STO;

  let line = 0.5, wanted = null, change = () => {}, redraw = () => {};
  window.STO.worksScene = {
    split(v) { line = v; redraw(); },
    show(model) { wanted = model; change(); }
  };

  scene().catch((err) => {
    console.warn('3D недоступно, остаются тексты:', err);
    document.getElementById('cmp').classList.add('is-flat');
  });

  async function scene() {
    const T = await import('three');
    const canvas = document.getElementById('cmp-scene');
    const small = window.matchMedia('(max-width: 820px), (pointer: coarse)').matches;
    const renderer = new T.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.5 : 1.75));
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;

    const world = new T.Scene(), camera = new T.PerspectiveCamera(26, 1, 0.1, 60);
    const BACK = { old: new T.Color(0x111418), fresh: new T.Color(0x232930) };
    const TAU = Math.PI * 2;
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };

    /* ------------------------------------------------------------------
       1. СВЕТ
       ------------------------------------------------------------------ */
    {
      const env = new T.Scene(); env.background = new T.Color(0x1a1f25);
      const panel = (c, k, w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
      panel(0xfff0dd, 7, 7, 1.6, 0, 7, 3); panel(0xffffff, 3.5, 1.6, 7, 7, 1, 4); panel(0xffffff, 3.5, 1.6, 7, -7, 1, 4); panel(0xa9cfff, 2, 8, 1, 0, -2, 8); panel(0xffffff, 0.85, 12, 7, 0, 2, 11);
      const pm = new T.PMREMGenerator(renderer); world.environment = pm.fromScene(env, 0.03).texture; pm.dispose();
    }
    const lamp = new T.SpotLight(0xfff1e0, 260, 0, 0.5, 0.8, 1.7); lamp.position.set(1.2, 6.4, 7.6);
    lamp.castShadow = true; lamp.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); lamp.shadow.bias = -0.0008; lamp.shadow.normalBias = 0.025; lamp.shadow.radius = 5;
    world.add(lamp, lamp.target);
    const floor = new T.Mesh(new T.PlaneGeometry(40, 20), new T.ShadowMaterial({ opacity: 0.5 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -1.86; floor.receiveShadow = true; world.add(floor);

    /* ------------------------------------------------------------------
       2. ПОВЕРХНОСТИ: ржавчина, пыль, нагар рисуются шумом
       ------------------------------------------------------------------ */
    const grid = new Float32Array(4096); { let s = 7; for (let i = 0; i < 4096; i++) { s = (s * 16807) % 2147483647; grid[i] = s / 2147483647; } }
    function noise(x, y, p) { // p — период, по нему рисунок стыкуется сам с собой
      const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
      const h = (m, n) => grid[((((m % p) + p) % p) * 57 + (((n % p) + p) % p) * 131) & 4095];
      return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
    }
    function fbm(u, v, f, n = 4) { let s = 0, a = 0.5, t = 0; for (let i = 0; i < n; i++) { s += a * noise(u * f, v * f, f); t += a; a *= 0.5; f *= 2; } return clamp((s / t - 0.5) * 1.9 + 0.5); }
    const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

    // fn(u, v) → { c: цвет 0…255, r: шероховатость, m: металличность, h: высота }
    function skin(size, fn, bump = 1, setup) {
      const make = () => { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); return { c, g, d: g.createImageData(size, size) }; };
      const col = make(), rm = make(), hh = make();
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const o = fn((x + 0.5) / size, 1 - (y + 0.5) / size), i = (y * size + x) * 4;
        col.d.data.set([o.c[0], o.c[1], o.c[2], 255], i); rm.d.data.set([0, o.r * 255, o.m * 255, 255], i); hh.d.data.set([o.h * 255, o.h * 255, o.h * 255, 255], i);
      }
      const tex = (q, srgb) => { q.g.putImageData(q.d, 0, 0); const t = new T.CanvasTexture(q.c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (setup) setup(t); return t; };
      const map = tex(col, true), rough = tex(rm), bumpMap = tex(hh);
      return new T.MeshStandardMaterial({ map, roughnessMap: rough, metalnessMap: rough, bumpMap, bumpScale: bump, roughness: 1, metalness: 1 });
    }
    const rustColor = (n, d) => mix(mix([52, 27, 17], [142, 68, 28], n), [186, 104, 52], smooth(0.62, 0.95, d) * 0.7);
    // Ржавчина поверх основы: amount 0…1 — какая часть закрыта
    const rust = (base, amount, baseRough = 0.5, baseMetal = 0.7) => (u, v) => {
      const n = fbm(u, v, 5, 5), d = fbm(u + 0.31, v + 0.17, 20, 3), k = smooth(0.92 - amount, 1.12 - amount, n * 0.7 + d * 0.3);
      return { c: mix(mix(base, [base[0] * 0.6, base[1] * 0.58, base[2] * 0.55], d), rustColor(n, d), k), r: baseRough + (0.95 - baseRough) * k, m: baseMetal * (1 - k), h: 0.4 + k * (0.2 + d * 0.4) };
    };
    const std = (color, r, m, extra) => new T.MeshStandardMaterial({ color, roughness: r, metalness: m, ...extra });
    const M = {
      steel: std(0xc9cfd5, 0.28, 0.95), chrome: std(0xe6eaee, 0.1, 1), black: std(0x24292f, 0.42, 0.3), dark: std(0x0c0e10, 0.9, 0), orange: std(0xff6200, 0.4, 0.1),
      rust: skin(256, rust([92, 88, 84], 0.62), 1.6),
      rustSmall: skin(256, rust([98, 92, 86], 0.6), 1, (t) => t.repeat.set(1, 0.22)), rustWire: skin(256, rust([70, 60, 54], 0.8), 1.4, (t) => t.repeat.set(22, 1)), rustHard: skin(256, rust([70, 60, 54], 0.85), 3), grime: skin(256, rust([58, 56, 54], 0.32, 0.8, 0.2), 1.5)
    };

    /* ------------------------------------------------------------------
       3. ПОМОЩНИКИ ГЕОМЕТРИИ
       ------------------------------------------------------------------ */
    const mesh = (p, geo, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m; };
    function lathe(pts, seg = 72) { // контур по часовой стрелке вывернул бы тело наизнанку: разворачиваем
      const loop = [[0, pts[0][1]], ...pts, [0, pts[pts.length - 1][1]]];
      const area = loop.reduce((s, p, i) => { const q = loop[(i + 1) % loop.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
      return new T.LatheGeometry((area < 0 ? pts.slice().reverse() : pts).map((q) => new T.Vector2(...q)), seg);
    }
    const cyl = (r, h, seg = 40, r2 = r) => new T.CylinderGeometry(r2, r, h, seg);
    const box = (w, h, d) => new T.BoxGeometry(w, h, d);
    function extrude(shape, depth, bevel = 0) {
      const g = new T.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 48 });
      g.translate(0, 0, -depth / 2 + bevel); return g;
    }
    function arc(r0, r1, a0, a1) { const s = new T.Shape(); s.absarc(0, 0, r1, a0, a1, false); s.absarc(0, 0, r0, a1, a0, true); s.closePath(); return s; }
    const round = (w, h, r) => { const s = new T.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return s; };

    /* ------------------------------------------------------------------
       4. ДЕТАЛИ. Функция получает old: true — изношенная, false — новая
       ------------------------------------------------------------------ */
    const PARTS = {
      /* Тормозной диск, колодка и суппорт сверху: линия делит их пополам */
      brakes(old) {
        const g = new T.Group(), R = 1.56;
        const place = (t) => { t.repeat.set(1 / 3.2, 1 / 3.2); t.offset.set(0.5, 0.5); }; // координаты фигуры → картинка
        const face = skin(512, (u, v) => {
          const x = (u - 0.5) * 3.2, y = (v - 0.5) * 3.2, r = Math.hypot(x, y), ring = noise(r * 46, 3, 512), fine = noise(r * 60, 9, 512);
          if (!old) return { c: mix([196, 200, 204], [226, 229, 232], fine), r: 0.3 + fine * 0.12, m: 0.88, h: 0.5 };
          const n = fbm(u, v, 7, 5), d = fbm(u + 0.4, v, 26, 3);
          const edge = smooth(1.4, 1.5, r) + smooth(0.98, 0.88, r), k = clamp(edge + smooth(0.55, 0.8, n * 0.75 + d * 0.25) * 0.85);
          const steel = mix([84, 80, 76], [142, 138, 132], ring);
          return { c: mix(steel, rustColor(n, d), k), r: 0.42 + ring * 0.2 + k * 0.4, m: 0.9 * (1 - k), h: ring * 0.62 * (1 - k) + k * (0.55 + d * 0.4) };
        }, old ? 4 : 0, place);
        const plate = arc(0.86, old ? R - 0.03 : R, 0, TAU);
        const full = new T.Shape(); full.absarc(0, 0, R, 0, TAU, false);
        const hole = new T.Path(); hole.absarc(0, 0, 0.8, 0, TAU, true); full.holes.push(hole);
        for (let i = 0; i < 10; i++) for (let k = 0; k < 3; k++) { const a = i / 10 * TAU + k * 0.13, r = 1.0 + k * 0.19, h = new T.Path(); h.absarc(Math.cos(a) * r, Math.sin(a) * r, 0.038, 0, TAU, true); full.holes.push(h); }
        const side = old ? M.rustHard : M.steel;
        [0.11, -0.11].forEach((z) => mesh(g, extrude(full, 0.09), [face, side], 0, 0, z));
        for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, m = mesh(g, box(0.58, 0.035, 0.14), side, Math.cos(a) * 1.22, Math.sin(a) * 1.22, 0); m.rotation.z = a; }
        if (old) mesh(g, new T.TorusGeometry(R - 0.01, 0.034, 10, 120), M.rustHard, 0, 0, 0.155); // бортик по краю
        mesh(g, extrude(plate, 0.01), M.dark, 0, 0, 0);
        // Ступичная часть
        const hat = old ? M.rust : std(0x767e86, 0.5, 0.75);
        mesh(g, lathe([[0.3, 0.42], [0.72, 0.42], [0.78, 0.36], [0.84, 0.12], [0.9, 0.1]]).rotateX(Math.PI / 2), hat);
        mesh(g, lathe([[0.001, 0.5], [0.24, 0.5], [0.28, 0.46], [0.3, 0.3]]).rotateX(Math.PI / 2), old ? M.rustHard : M.steel);
        hat.side = T.DoubleSide;
        for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + Math.PI / 2; const s = mesh(g, cyl(0.055, 0.34, 20), old ? M.rust : M.steel, Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0.56); s.rotation.x = Math.PI / 2; }
        // Колодка: старая тонкая, новая толстая
        const lining = old ? 0.04 : 0.15, A = [Math.PI / 2 - 0.56, Math.PI / 2 + 0.56];
        mesh(g, extrude(arc(0.95, 1.5, ...A), lining, 0.008), old ? std(0x3b332d, 0.95, 0.05) : std(0x4a4e53, 0.9, 0.1), 0, 0, 0.165 + lining / 2);
        mesh(g, extrude(arc(0.93, 1.56, ...A), 0.05, 0.01), old ? M.rustHard : M.black, 0, 0, 0.19 + lining);
        // Суппорт
        const paint = old ? M.rust : M.orange, C = [Math.PI / 2 - 0.42, Math.PI / 2 + 0.42];
        mesh(g, extrude(arc(1.06, 1.86, ...C), 0.24, 0.05), paint, 0, 0, 0.46);
        mesh(g, extrude(arc(1.62, 1.86, ...C), 0.9, 0.05), paint, 0, 0, 0.1);
        [-0.2, 0.2].forEach((a) => { const q = Math.PI / 2 + a, p = mesh(g, cyl(0.17, 0.08, 36), old ? M.rustHard : std(0xd95300, 0.45, 0.1), Math.cos(q) * 1.38, Math.sin(q) * 1.38, 0.6); p.rotation.x = Math.PI / 2; });
        [-0.36, 0.36].forEach((a) => { const q = Math.PI / 2 + a, p = mesh(g, cyl(0.06, 0.1, 6), old ? M.rustHard : M.steel, Math.cos(q) * 1.68, Math.sin(q) * 1.68, 0.61); p.rotation.x = Math.PI / 2; });
        g.rotation.set(0.06, -0.38, 0); g.position.y = -0.14;
        return g;
      },

      /* Воздушный фильтр: рамка и бумага складками */
      filter(old) {
        const g = new T.Group(), W = 4.1, H = 2.5, N = 40;
        const paper = new T.PlaneGeometry(W, H, N * 2, 1), p = paper.attributes.position;
        for (let i = 0; i < p.count; i++) p.setZ(i, (i % (N * 2 + 1)) % 2 ? 0.17 : -0.17);
        const folds = paper.toNonIndexed(); folds.computeVertexNormals(); // острые складки
        const sheet = skin(512, (u, v) => {
          const n = fbm(u, v, 6, 5), d = fbm(u, v + 0.3, 40, 2);
          if (!old) return { c: mix([240, 230, 204], [226, 214, 184], d), r: 0.95, m: 0, h: d };
          const mid = 1 - smooth(0.15, 0.62, Math.hypot((u - 0.5) * 1.1, v - 0.5)), k = clamp(0.42 + mid * 0.42 + (n - 0.5) * 0.9);
          return { c: mix(mix([176, 158, 126], [92, 78, 62], k), [34, 30, 27], smooth(0.62, 1, k) * 0.9), r: 0.98, m: 0, h: d };
        }, 1);
        sheet.side = T.DoubleSide;
        mesh(g, folds, sheet);
        const frame = round(W + 0.36, H + 0.36, 0.16), inner = round(W - 0.04, H - 0.04, 0.06); frame.holes.push(inner);
        mesh(g, extrude(frame, 0.52, 0.05), old ? skin(256, (u, v) => { const n = fbm(u, v, 6, 5); return { c: mix([124, 84, 58], [72, 62, 54], n), r: 0.94, m: 0, h: n }; }, 0.8) : M.orange);
        [-0.42, 0.42].forEach((y) => mesh(g, box(W, 0.035, 0.03), old ? std(0x4a4036, 0.95, 0) : std(0xf4ecd6, 0.8, 0), 0, y, 0.18));
        if (old) { // листья и сор в складках
          const leaf = new T.Shape(); leaf.moveTo(0, -0.26); leaf.quadraticCurveTo(0.2, -0.02, 0, 0.3); leaf.quadraticCurveTo(-0.2, -0.02, 0, -0.26);
          const lg = new T.ShapeGeometry(leaf, 12), a = lg.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.abs(a.getX(i)) * 0.5 + a.getY(i) ** 2 * 0.5); lg.computeVertexNormals();
          [[-1.5, 0.62, 0.6, 1.1], [-0.72, -0.72, 2.2, 0.9], [0.5, 0.5, 4.4, 1.2], [1.42, -0.5, 1.4, 1], [-0.1, 0.02, 3.3, 0.75], [1.1, 0.86, 5.3, 0.7]].forEach(([x, y, r, k], i) => {
            const m = mesh(g, lg, std([0x7a4a1e, 0x5f4a22, 0x8a5a24][i % 3], 0.85, 0, { side: T.DoubleSide }), x, y, 0.2); m.rotation.z = r; m.scale.setScalar(k);
          });
          for (let i = 0; i < 70; i++) mesh(g, new T.IcosahedronGeometry(0.018 + grid[i] * 0.03, 0), M.dark, (grid[i + 90] - 0.5) * W * 0.92, (grid[i + 200] - 0.5) * H * 0.9, 0.16);
        }
        g.rotation.set(-0.34, 0.22, 0.02); g.position.y = -0.2;
        return g;
      },

      /* Комплект из четырёх свечей электродом вверх */
      plugs(old) {
        const all = new T.Group();
        const ceramic = old ? skin(256, (u, v) => { const n = fbm(u, v, 5, 5), k = clamp(smooth(0.35, 1, v) * 0.75 + (n - 0.5) * 0.7); return { c: mix([206, 198, 184], [112, 76, 46], k), r: 0.4 + k * 0.4, m: 0, h: n }; }, 0.6) : std(0xf5f5f2, 0.16, 0);
        const soot = skin(256, (u, v) => { const n = fbm(u, v, 8, 4), d = fbm(u, v, 40, 2); return { c: mix([30, 27, 25], [96, 84, 74], n * d), r: 0.98, m: 0, h: d }; }, 3);
        const metal = old ? M.rustSmall : M.steel, tip = old ? soot : M.steel;
        const thread = [[0.12, 0.4]]; for (let i = 0; i <= 15; i++) { thread.push([0.225, 0.42 + i * 0.05], [0.198, 0.445 + i * 0.05]); } thread.push([0.21, 1.22], [0.15, 1.22], [0.14, 1.0]);
        const ribs = [[0.001, -1.46], [0.13, -1.46], [0.15, -1.42]]; for (let i = 0; i < 5; i++) ribs.push([0.15, -1.36 + i * 0.13], [0.185, -1.32 + i * 0.13], [0.185, -1.28 + i * 0.13], [0.15, -1.24 + i * 0.13]); ribs.push([0.2, -0.6], [0.215, -0.2]);
        for (let i = 0; i < 4; i++) {
          const g = new T.Group(); g.position.x = (i - 1.5) * 1.06; all.add(g);
          mesh(g, lathe([[0.001, -1.74], [0.07, -1.74], [0.1, -1.7], [0.1, -1.6], [0.065, -1.56], [0.065, -1.52], [0.1, -1.48], [0.1, -1.44]], 32), metal);
          mesh(g, lathe(ribs), ceramic);
          mesh(g, lathe([[0.215, -0.24], [0.27, -0.22], [0.29, -0.12]], 48), metal);
          mesh(g, cyl(0.36, 0.32, 6), metal, 0, 0.04, 0).rotation.y = 0.2 + i * 0.5;
          mesh(g, lathe([[0.28, 0.2], [0.31, 0.22], [0.31, 0.3], [0.34, 0.31], [0.34, 0.36], [0.2, 0.38], [0.2, 0.42]], 48), metal);
          mesh(g, lathe(thread), old ? skinThread() : M.steel);
          mesh(g, lathe([[0.12, 0.9], [0.12, 1.1], [0.075, 1.29], [0.05, 1.31], [0.001, 1.31]], 32), old ? soot : std(0xf5f5f2, 0.25, 0));
          mesh(g, old ? new T.SphereGeometry(0.05, 16, 12) : cyl(0.042, 0.12, 20), tip, 0, old ? 1.32 : 1.36, 0);
          // Боковой электрод: у старой свечи подгорел и стал короче
          const strap = new T.Group(); strap.rotation.y = 0.5 - i * 0.35; g.add(strap);
          mesh(strap, box(0.06, 0.36, 0.12), tip, 0.18, 1.36, 0);
          mesh(strap, box(old ? 0.15 : 0.25, old ? 0.045 : 0.06, 0.12), tip, old ? 0.135 : 0.085, 1.54, 0).rotation.z = old ? -0.12 : 0;
          if (old) for (let k = 0; k < 9; k++) mesh(g, new T.IcosahedronGeometry(0.02 + grid[k + i * 9] * 0.03, 1), soot, Math.cos(k * 0.7 + i) * 0.17, 1.22 + grid[k + 60] * 0.03, Math.sin(k * 0.7 + i) * 0.17);
        }
        function skinThread() { return PARTS.threadSkin || (PARTS.threadSkin = skin(256, (u, v) => { const n = fbm(u, v, 8, 4), k = smooth(0.25, 0.8, v + (n - 0.5) * 0.5); return { c: mix([104, 92, 80], [24, 21, 19], k), r: 0.6 + k * 0.38, m: 0.6 * (1 - k), h: n }; }, 2)); }
        all.rotation.set(0.1, -0.14, 0); all.scale.setScalar(1.02); all.position.y = -0.02;
        return all;
      },

      /* Пара амортизаторов с пружинами */
      shocks(old) {
        const all = new T.Group();
        const body = old ? skin(512, (u, v) => { // подтёки масла сверху вниз
          const base = rust([62, 60, 60], 0.42, 0.75, 0.3)(u, v), run = noise(u * 26, 1, 26) * 0.6 + noise(u * 9, 4, 9) * 0.4, k = smooth(0, 0.16, v - (1.02 - run * 0.95));
          return { c: mix(base.c, [20, 14, 9], k * 0.88), r: base.r + (0.08 - base.r) * k, m: base.m * (1 - k), h: base.h * (1 - k * 0.8) };
        }, 2) : M.black;
        const coil = (from, to, turns, r, y0, y1, dx = 0) => { const pts = []; for (let i = 0; i <= 260; i++) { const t = from + (to - from) * i / 260, a = t * turns * TAU; pts.push(new T.Vector3(Math.cos(a) * r + dx, y0 + (y1 - y0) * t, Math.sin(a) * r)); } return new T.TubeGeometry(new T.CatmullRomCurve3(pts), 300, 0.062, 12); };
        [-1.02, 1.02].forEach((x, i) => {
          const g = new T.Group(); g.position.x = x; g.rotation.y = i * 0.9; all.add(g);
          const metal = old ? M.rust : M.steel, spring = old ? M.rustWire : M.orange;
          const eye = mesh(g, new T.TorusGeometry(0.17, 0.065, 16, 40), metal, 0, -1.62, 0); eye.rotation.y = 0.3;
          mesh(g, cyl(0.11, 0.2, 28), old ? M.grime : std(0x15181b, 0.85, 0), 0, -1.62, 0).rotation.set(Math.PI / 2, 0, -0.3);
          mesh(g, lathe([[0.001, -1.42], [0.24, -1.42], [0.28, -1.36], [0.28, 0.1], [0.25, 0.16], [0.09, 0.17]]), body);
          mesh(g, lathe([[0.28, -0.44], [0.52, -0.4], [0.58, -0.32], [0.55, -0.32], [0.5, -0.36], [0.28, -0.37]]), old ? M.rust : M.black);
          mesh(g, cyl(0.075, 1.5, 28), old ? M.grime : M.chrome, 0, 0.85, 0);
          mesh(g, cyl(0.17, 0.34, 32, 0.13), old ? M.grime : std(0xd8c06a, 0.85, 0), 0, 1.24, 0);
          mesh(g, lathe([[0.001, 1.62], [0.18, 1.62], [0.24, 1.54], [0.56, 1.5], [0.58, 1.42], [0.2, 1.38], [0.001, 1.38]]), old ? M.rust : M.black);
          for (let k = 0; k < 3; k++) mesh(g, cyl(0.04, 0.24, 16), metal, Math.cos(k * TAU / 3) * 0.4, 1.6, Math.sin(k * TAU / 3) * 0.4);
          mesh(g, cyl(0.06, 0.26, 20), metal, 0, 1.72, 0);
          if (old) { mesh(g, coil(0, 0.17, 6, 0.44, -0.27, 1.38, 0.05), spring); mesh(g, coil(0.19, 1, 6, 0.44, -0.2, 1.38), spring); } // лопнувший нижний виток
          else mesh(g, coil(0, 1, 6, 0.44, -0.27, 1.38), spring);
        });
        all.rotation.set(0.12, -0.12, 0); all.position.y = -0.03;
        return all;
      },

      /* Колесо: стёртая шина и шина с полным протектором */
      tire(old) {
        const g = new T.Group(), R = 1.62;
        const top = old ? R - 0.07 : R - 0.09;
        const rubber = old ? skin(512, (u, v) => { // v идёт по профилю: боковина, протектор, боковина
          const n = fbm(u, v, 6, 5), d = fbm(u, v, 48, 2), tread = smooth(0.32, 0.36, v) * smooth(0.68, 0.64, v), wall = 1 - tread;
          const crack = wall * smooth(0.07, 0, Math.abs(noise(u * 90, v * 22, 90) - 0.5)) * smooth(0.4, 0.7, n);
          const groove = tread * [0.42, 0.5, 0.58].reduce((s, q) => Math.max(s, smooth(0.008, 0.003, Math.abs(v - q))), 0);
          return { c: mix(mix([50, 48, 46], [92, 84, 74], clamp(n * 0.7 + wall * 0.15)), [14, 13, 13], Math.max(crack, groove * 0.7)), r: 0.75 + wall * 0.2 - tread * 0.12, m: 0, h: 0.6 + d * 0.15 - crack * 0.5 - groove * 0.35 };
        }, 4) : skin(256, (u, v) => { const d = fbm(u, v, 60, 2); return { c: [24 + d * 6, 25 + d * 6, 27 + d * 6], r: 0.72, m: 0, h: d }; }, 0.6);
        const prof = [[1.0, -0.4], [1.08, -0.5], [1.28, -0.54], [1.46, -0.5], [top - 0.03, -0.42], [top, -0.34], [top, -0.17], [top, 0], [top, 0.17], [top, 0.34], [top - 0.03, 0.42], [1.46, 0.5], [1.28, 0.54], [1.08, 0.5], [1.0, 0.4]];
        const curve = new T.SplineCurve(prof.map((q) => new T.Vector2(...q)));
        rubber.side = T.DoubleSide;
        mesh(g, new T.LatheGeometry(curve.getPoints(70), 140).rotateX(Math.PI / 2), rubber);
        if (!old) { // шашки протектора
          const count = 60, rows = [[-0.36, 0.17, 0.2, 0], [-0.17, 0.13, -0.28, 0.5], [0, 0.12, 0.28, 0], [0.17, 0.13, -0.28, 0.5], [0.36, 0.17, 0.2, 0]];
          const block = new T.InstancedMesh(box(0.13, 0.12, 1), std(0x1d1f22, 0.78, 0), count * rows.length), o = new T.Object3D(); let n = 0;
          rows.forEach(([z, w, skew, shift]) => { for (let i = 0; i < count; i++) {
            const a = (i + shift) / count * TAU, r = R - 0.06 - (Math.abs(z) > 0.3 ? 0.012 : 0);
            o.position.set(Math.cos(a) * r, Math.sin(a) * r, z); o.rotation.set(0, 0, a - Math.PI / 2); o.rotateY(skew); o.scale.set(1, 1, w); o.updateMatrix(); block.setMatrixAt(n++, o.matrix);
          } });
          block.castShadow = block.receiveShadow = true; g.add(block);
          [1.17, 1.34].forEach((r) => mesh(g, new T.TorusGeometry(r, 0.008, 8, 120), rubber, 0, 0, r > 1.2 ? 0.536 : 0.53));
        }
        // Диск колеса один и тот же, у старого колеса в тормозной пыли
        const alloy = old ? skin(256, (u, v) => { const n = fbm(u, v, 5, 5); return { c: mix([104, 100, 95], [58, 48, 39], n), r: 0.7 + n * 0.25, m: 0.35, h: n }; }, 1) : std(0xb9c0c7, 0.26, 0.9);
        const barrel = lathe([[1.02, 0.46], [0.99, 0.42], [0.95, 0.3], [0.9, 0], [0.95, -0.4]]).rotateX(Math.PI / 2);
        const alloyIn = alloy.clone(); alloyIn.side = T.DoubleSide; mesh(g, barrel, alloyIn);
        mesh(g, new T.TorusGeometry(1.0, 0.03, 12, 100), alloy, 0, 0, 0.45);
        mesh(g, cyl(0.9, 0.05, 60), M.dark, 0, 0, -0.1).rotation.x = Math.PI / 2;
        mesh(g, lathe([[0.001, 0.36], [0.15, 0.36], [0.2, 0.32], [0.3, 0.28], [0.32, 0.1]]).rotateX(Math.PI / 2), alloy);
        const spoke = new T.Shape(); spoke.moveTo(-0.13, 0.2); spoke.lineTo(0.13, 0.2); spoke.lineTo(0.085, 0.6); spoke.lineTo(0.17, 0.99); spoke.lineTo(-0.17, 0.99); spoke.lineTo(-0.085, 0.6); spoke.closePath();
        const sg = extrude(spoke, 0.16, 0.03);
        for (let i = 0; i < 5; i++) {
          mesh(g, sg, alloy, 0, 0, 0.24).rotation.z = i / 5 * TAU;
          const a = (i + 0.5) / 5 * TAU + Math.PI / 2, b = mesh(g, cyl(0.045, 0.08, 6), M.black, Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0.32); b.rotation.x = Math.PI / 2;
        }
        g.rotation.set(0.1, 1.27, 0); g.position.y = -0.22;
        return g;
      }
    };

    /* ------------------------------------------------------------------
       5. СМЕНА ДЕТАЛИ
       ------------------------------------------------------------------ */
    const ready = {}; // пары собираются при первом показе
    function pair(name) {
      if (ready[name]) return ready[name];
      const root = new T.Group(), old = PARTS[name](true), fresh = PARTS[name](false);
      root.add(old, fresh); root.visible = false; world.add(root);
      return (ready[name] = { root, old, fresh });
    }
    let W = 1, H = 1, current = null, enter = 1, time = 0;
    change = () => {
      if (current) current.root.visible = false;
      current = wanted && PARTS[wanted] ? pair(wanted) : null;
      if (current) { current.root.visible = true; enter = reduced ? 1 : 0; }
      resize();
    };

    /* ------------------------------------------------------------------
       6. КАДР В ДВА ПРОХОДА
       ------------------------------------------------------------------ */
    const WIDE = { brakes: 3.8, filter: 4.9, plugs: 4.4, shocks: 3.6, tire: 3.6 }; // ширина детали: чтобы помещалась на телефоне
    function pass(side, x, w) {
      if (w <= 0) return;
      current.old.visible = side === 'old'; current.fresh.visible = side === 'fresh';
      world.background = BACK[side];
      renderer.setScissor(x, 0, w, H);
      renderer.render(world, camera);
    }
    function paint(dt) {
      if (!current) return;
      time += dt; enter = Math.min(1, enter + dt / 0.9);
      const k = 1 - Math.pow(1 - enter, 3);
      current.root.rotation.y = (reduced ? 0 : Math.sin(time * 0.5) * 0.07) - (1 - k) * 0.8;
      current.root.position.y = (1 - k) * -0.5;
      const x = Math.round(W * line);
      renderer.setScissorTest(true);
      pass('old', 0, x); pass('fresh', x, W - x);
    }
    function resize() {
      W = stage.clientWidth || 1; H = stage.clientHeight || 1;
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      // Сверху на широком экране стоит заголовок: деталь чуть мельче и ниже
      const dist = Math.max(W <= 1200 ? 10 : 11, (WIDE[wanted] || 4.4) / 0.4617 / camera.aspect);
      camera.position.set(0, 0.5, dist); camera.lookAt(0, 0, 0);
      camera.setViewOffset(W, H, 0, W <= 1200 ? H * 0.035 : -H * 0.07, W, H);
      paint(0);
    }
    new ResizeObserver(resize).observe(stage);
    if (reduced) redraw = () => paint(0);
    change();
    stage.classList.add('is-ready');

    // Остальные детали готовим заранее, по одной, когда браузер свободен
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200));
    const rest = Object.keys(PARTS); (function next() { const n = rest.shift(); if (!n) return; idle(() => { if (typeof PARTS[n] === 'function') pair(n); next(); }); })();
    if (reduced) return;

    let visible = true, before = performance.now();
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(stage);
    (function loop(now) {
      const dt = clamp((now - before) / 1000, 0, 0.05); before = now;
      if (visible && dt) paint(dt);
      requestAnimationFrame(loop);
    })(before);
  }
})();
