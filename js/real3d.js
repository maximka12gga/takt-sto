/* =====================================================================
   real3d.js — общий набор для реалистичной картинки (главная и «О нас»):
   поверхности (бетон, стена из блоков, протектор), отражения самой сцены
   и финальная обработка кадра: тени в стыках, свечение ламп, цвет.
   Всё рисуется кодом, картинок и чужих моделей нет.
   Вызов: const real = STO_REAL3D(THREE, упростить)
   ===================================================================== */
window.STO_REAL3D = function (T, small) {
  'use strict';
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const mix = (a, b, k) => a + (b - a) * k;

  /* ------------------------------------------------------------------
     1. ШУМ. p — период: рисунок стыкуется сам с собой
     ------------------------------------------------------------------ */
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const grid = new Float32Array(65536).map(rnd);
  function noise(x, y, p) {
    const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
    const h = (m, n) => grid[((((n % p) + p) % p) * 251 + (((m % p) + p) % p)) & 65535];
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
  }
  function fbm(u, v, f, n) { let s = 0, a = 0.5, t = 0; for (let i = 0; i < n; i++) { s += a * noise(u * f, v * f, f); t += a; a *= 0.5; f *= 2; } return clamp((s / t - 0.5) * 1.9 + 0.5); }

  /* ------------------------------------------------------------------
     2. ХОЛСТЫ И ТЕКСТУРЫ
     ------------------------------------------------------------------ */
  function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (draw) draw(g, w, h); return c; }
  function pixels(size, fn) { // fn(u, v) → [r, g, b, a] 0…255
    return canvas(size, size, (g) => {
      const d = g.createImageData(size, size);
      for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) { const o = fn((x + 0.5) / size, (y + 0.5) / size); d.data[i] = o[0]; d.data[i + 1] = o[1]; d.data[i + 2] = o[2]; d.data[i + 3] = o[3] === undefined ? 255 : o[3]; }
      g.putImageData(d, 0, 0);
    });
  }
  function texture(c, srgb, repeat) {
    const t = new T.CanvasTexture(c);
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = small ? 4 : 12;
    if (repeat) t.repeat.set(...repeat);
    return t;
  }
  const tileSize = small ? 256 : 512;
  // Бетон: крупные разводы, мелкая крошка, поры
  const concrete = pixels(tileSize, (u, v) => {
    const a = fbm(u, v, 3, 5), b = fbm(u + 0.4, v + 0.2, 24, 3), g = noise(u * tileSize / 2, v * tileSize / 2, tileSize / 2), k = 104 + a * 46 + (b - 0.5) * 26 + (g - 0.5) * 22;
    return [k * 1.01, k, k * 0.965];
  });
  const concreteBump = pixels(tileSize, (u, v) => {
    const g = noise(u * tileSize / 2, v * tileSize / 2, tileSize / 2), b = fbm(u, v, 30, 3), pit = smooth(0.8, 0.9, noise(u * 90, v * 90, 90));
    const k = 150 + (b - 0.5) * 70 + (g - 0.5) * 50 - pit * 80; return [k, k, k];
  });
  // Пятна для износа: непрозрачность рваная
  const wear = pixels(tileSize, (u, v) => { const a = fbm(u, v, 8, 5), b = fbm(u + 0.3, v, 60, 2); return [0, 0, 0, 255 * smooth(0.52, 0.72, a * 0.72 + b * 0.28)]; });
  const fillWith = (g, c, w, h, scale, alpha, mode) => { g.save(); g.globalAlpha = alpha; g.globalCompositeOperation = mode || 'source-over'; g.scale(scale, scale); g.fillStyle = g.createPattern(c, 'repeat'); g.fillRect(0, 0, w / scale, h / scale); g.restore(); };
  const grey = (k, a = 1) => `rgba(${k},${k},${k},${a})`;
  function blob(g, x, y, r, color, a) { // рваное пятно из нескольких мягких кругов
    for (let i = 0; i < 9; i++) { const q = i ? r * (0.2 + rnd() * 0.45) : r * 0.62, px = x + (i ? (rnd() - 0.5) * r * 1.3 : 0), py = y + (i ? (rnd() - 0.5) * r * 1.3 : 0), s = g.createRadialGradient(px, py, 0, px, py, q); s.addColorStop(0, color(a)); s.addColorStop(0.7, color(a * 0.7)); s.addColorStop(1, color(0)); g.fillStyle = s; g.fillRect(px - q, py - q, q * 2, q * 2); }
  }

  /* Пол. w, h — метры, ppm — точек на метр; marks(g, px) рисует разметку, stains — [x, y, радиус] в метрах */
  function floor({ w, h, ppm, marks, stains = [], tracks = [], tone = 1, joints = 4 }) {
    const W = Math.round(w * ppm), H = Math.round(h * ppm), s = ppm * 4 / tileSize;
    const paint = canvas(W, H, (g) => { if (marks) marks(g, ppm); fillWith(g, wear, W, H, s * 0.8, 0.9, 'destination-out'); });
    const lines = (g, color, width) => { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); for (let i = 1; i * joints < h; i++) { g.moveTo(0, i * joints * ppm); g.lineTo(W, i * joints * ppm); } for (let i = 1; i * joints < w; i++) { g.moveTo(i * joints * ppm, 0); g.lineTo(i * joints * ppm, H); } g.stroke(); };
    const spots = stains.map((q) => q.concat(rnd()));
    const map = canvas(W, H, (g) => {
      fillWith(g, concrete, W, H, s, 1); fillWith(g, concrete, W, H, s * 3.3, 0.6, 'overlay');
      if (tone !== 1) { g.fillStyle = grey(tone < 1 ? 0 : 255, Math.abs(1 - tone)); g.fillRect(0, 0, W, H); }
      lines(g, 'rgba(18,18,18,.75)', Math.max(2, ppm * 0.018));
      g.drawImage(paint, 0, 0);
      tracks.forEach(([x, y0, y1]) => { const q = g.createLinearGradient((x - 0.12) * ppm, 0, (x + 0.12) * ppm, 0); q.addColorStop(0, grey(10, 0)); q.addColorStop(0.25, grey(10, 0.26)); q.addColorStop(0.75, grey(10, 0.26)); q.addColorStop(1, grey(10, 0)); g.fillStyle = q; g.fillRect((x - 0.12) * ppm, y0 * ppm, 0.24 * ppm, (y1 - y0) * ppm); });
      spots.forEach(([x, y, r]) => blob(g, x * ppm, y * ppm, r * ppm, (a) => `rgba(20,17,14,${a})`, 0.42));
    });
    const rough = canvas(W, H, (g) => { // светлее — матовее
      g.fillStyle = grey(150); g.fillRect(0, 0, W, H); fillWith(g, concrete, W, H, s * 1.7, 0.55, 'overlay'); fillWith(g, wear, W, H, s * 2.1, 0.22);
      g.globalAlpha = 0.6; g.drawImage(canvas(W, H, (q) => { q.drawImage(paint, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = grey(95); q.fillRect(0, 0, W, H); }), 0, 0); g.globalAlpha = 1;
      spots.forEach(([x, y, r]) => blob(g, x * ppm, y * ppm, r * ppm, (a) => grey(38, a), 0.6));
      lines(g, grey(235), Math.max(2, ppm * 0.02));
    });
    const bump = texture(concreteBump, false, [w / 1.6, h / 1.6]);
    return new T.MeshStandardMaterial({ map: texture(map, true), roughnessMap: texture(rough), roughness: 1, metalness: 0, bumpMap: bump, bumpScale: 0.9 });
  }

  /* Стена из бетонных блоков 40 × 20 см: тёмный глянцевый низ, полоса, светлый верх.
     Возвращает функцию: сколько метров стены показать → материал */
  function blockWall({ w, h, ppm, low = 1.5, upper = [176, 176, 170], lower = [44, 50, 57], draw }) {
    const W = Math.round(w * ppm), H = Math.round(h * ppm), bw = 0.4 * ppm, bh = 0.2 * ppm, s = ppm * 2.4 / tileSize, y0 = H - low * ppm;
    const joints = (g, color, t) => { g.fillStyle = color; for (let r = 0; r * bh < H; r++) { const y = H - (r + 1) * bh; g.fillRect(0, y - t / 2, W, t); for (let x = (r % 2) * bw / 2; x < W; x += bw) g.fillRect(x - t / 2, y, t, bh); } };
    const map = canvas(W, H, (g) => {
      g.fillStyle = `rgb(${upper})`; g.fillRect(0, 0, W, H);
      for (let r = 0; r * bh < H; r++) for (let x = (r % 2) * bw / 2 - bw; x < W; x += bw) { g.fillStyle = grey(rnd() > 0.5 ? 255 : 0, rnd() * 0.055); g.fillRect(x, H - (r + 1) * bh, bw, bh); }
      g.fillStyle = `rgb(${lower})`; g.fillRect(0, y0, W, low * ppm);
      fillWith(g, concrete, W, H, s, 0.5, 'overlay'); fillWith(g, concrete, W, H, s * 3.1, 0.55, 'overlay');
      joints(g, 'rgba(0,0,0,.34)', Math.max(1.5, ppm * 0.011));
      const stripe = canvas(W, H, (q) => { q.fillStyle = '#e85f00'; q.fillRect(0, y0 - 0.09 * ppm, W, 0.09 * ppm); fillWith(q, wear, W, H, s, 0.75, 'destination-out'); }); g.drawImage(stripe, 0, 0);
      if (draw) { const words = canvas(W, H, (q) => { draw(q, ppm, W, H); fillWith(q, wear, W, H, s * 0.7, 0.22, 'destination-out'); }); g.drawImage(words, 0, 0); }
      const dirt = g.createLinearGradient(0, H, 0, H - 0.7 * ppm); dirt.addColorStop(0, 'rgba(16,13,10,.62)'); dirt.addColorStop(0.35, 'rgba(16,13,10,.2)'); dirt.addColorStop(1, 'rgba(16,13,10,0)'); g.fillStyle = dirt; g.fillRect(0, 0, W, H);
      for (let i = 0; i < w * 3; i++) { const x = rnd() * W, len = (0.3 + rnd() * 1.3) * ppm, q = g.createLinearGradient(0, 0, 0, len); q.addColorStop(0, 'rgba(24,20,16,.2)'); q.addColorStop(1, 'rgba(24,20,16,0)'); g.fillStyle = q; g.fillRect(x, 0, (0.02 + rnd() * 0.09) * ppm, len); } // подтёки сверху
    });
    const rough = canvas(W, H, (g) => { g.fillStyle = grey(232); g.fillRect(0, 0, W, H); g.fillStyle = grey(112); g.fillRect(0, y0, W, low * ppm); fillWith(g, concrete, W, H, s, 0.4, 'overlay'); joints(g, grey(240), Math.max(1.5, ppm * 0.011)); });
    const bump = canvas(W, H, (g) => { g.fillStyle = grey(170); g.fillRect(0, 0, W, H); fillWith(g, concreteBump, W, H, s * 0.6, 0.45); joints(g, grey(40), Math.max(2, ppm * 0.014)); });
    const set = { map: texture(map, true), roughnessMap: texture(rough), bumpMap: texture(bump) };
    return (len) => {
      const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 0, bumpScale: 2.2 });
      Object.keys(set).forEach((k) => { const t = len === w ? set[k] : set[k].clone(); t.repeat.set(len / w, 1); t.needsUpdate = true; m[k] = t; });
      return m;
    };
  }

  // Протектор и боковина: u по окружности, v по профилю шины
  function treadBump() {
    return texture(canvas(1024, 128, (g, w, h) => {
      g.fillStyle = grey(200); g.fillRect(0, 0, w, h);
      g.fillStyle = grey(20);
      for (let i = 0; i < 64; i++) { const x = i * 16; g.save(); g.translate(x, h * 0.3); g.transform(1, 0, 0.45, 1, 0, 0); g.fillRect(0, 0, 3.5, h * 0.17); g.restore(); g.save(); g.translate(x + 8, h * 0.53); g.transform(1, 0, -0.45, 1, 0, 0); g.fillRect(0, 0, 3.5, h * 0.17); g.restore(); g.fillRect(x + 4, h * 0.45, 2, h * 0.07); }
      [0.1, 0.16, 0.84, 0.9].forEach((v) => { g.fillStyle = grey(245); g.fillRect(0, h * v, w, 2); });
    }), false);
  }

  /* ------------------------------------------------------------------
     3. ОТРАЖЕНИЯ: снимок сцены вокруг точки. hide — что не должно попасть в снимок
     ------------------------------------------------------------------ */
  function capture(renderer, scene, at, hide, blur = 0) {
    const pm = new T.PMREMGenerator(renderer), was = hide.map((o) => o.visible), keep = scene.position.clone(), fog = scene.fog, haze = fog && { density: fog.density, near: fog.near, far: fog.far };
    hide.forEach((o) => { o.visible = false; }); scene.position.set(-at[0], -at[1], -at[2]);
    if (fog) { if (fog.isFogExp2) fog.density = 0; else { fog.near = 1e5; fog.far = 1e6; } } // туман не убираем, а разрежаем: без него все шейдеры собирались бы заново
    scene.updateMatrixWorld(true);
    const env = pm.fromScene(scene, blur, 0.05, 60).texture;
    scene.position.copy(keep); if (fog) { if (fog.isFogExp2) fog.density = haze.density; else { fog.near = haze.near; fog.far = haze.far; } } hide.forEach((o, i) => { o.visible = was[i]; }); scene.updateMatrixWorld(true);
    pm.dispose();
    return env;
  }

  /* ------------------------------------------------------------------
     СКЛЕЙКА: сотни мелких деталей, которые не двигаются друг относительно друга, становятся единицами.
     Картинка та же, а телефону не нужно отдавать видеокарте каждый болт отдельно.
     pose(k) ставит сцену в k-ю позу из poses: всё, что при этом сдвинулось или исчезло, остаётся живым.
     keep — детали, на которые ссылается остальной код
     ------------------------------------------------------------------ */
  function batch(scene, poses, pose, keep) {
    const live = new Set(keep), first = new Map(), snap = (o) => o.position.toArray().concat(o.quaternion.toArray(), o.scale.toArray(), +o.visible);
    for (let k = 0; k < poses; k++) {
      pose(k);
      scene.traverse((o) => { const now = snap(o), was = first.get(o); if (!was) first.set(o, now); else if (now.some((v, i) => Math.abs(v - was[i]) > 1e-6)) live.add(o); });
    }
    pose(0); scene.updateMatrixWorld(true);
    const sets = new Map();
    scene.traverse((o) => {
      const m = o.material;
      if (!o.isMesh || o.isInstancedMesh || o.children.length || live.has(o) || Array.isArray(m) || m.transparent || !o.visible) return;
      if (Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')) return; // пыль на кузове привязана к координатам детали
      let root = o.parent, shown = true;
      while (root !== scene && !live.has(root)) { shown = shown && root.visible; root = root.parent; }
      if (!shown) return;
      const names = Object.keys(o.geometry.attributes).filter((n) => n !== 'uv' || m.map || m.bumpMap || m.normalMap || m.roughnessMap).sort();
      const key = [root.uuid, m.uuid, o.castShadow, o.receiveShadow, o.renderOrder, names].join('|');
      if (!sets.has(key)) sets.set(key, { root, names, list: [] });
      sets.get(key).list.push(o);
    });
    sets.forEach(({ root, names, list }) => {
      if (list.length < 2) return;
      const inv = root.matrixWorld.clone().invert(), parts = list.map((o) => { const mx = inv.clone().multiply(o.matrixWorld); return { g: o.geometry.clone().applyMatrix4(mx), flip: mx.determinant() < 0 }; });
      const total = parts.reduce((s, p) => s + p.g.attributes.position.count, 0), out = new T.BufferGeometry(), idx = [];
      names.forEach((n) => {
        const size = parts[0].g.attributes[n].itemSize, arr = new Float32Array(total * size); let at = 0;
        parts.forEach((p) => { const a = p.g.attributes[n]; for (let i = 0; i < a.count; i++) for (let c = 0; c < size; c++) arr[at++] = a.getComponent(i, c); });
        out.setAttribute(n, new T.BufferAttribute(arr, size));
      });
      let base = 0;
      parts.forEach(({ g, flip }) => {
        const n = g.attributes.position.count, ix = g.index, count = ix ? ix.count : n, get = (i) => base + (ix ? ix.getX(i) : i);
        for (let i = 0; i < count; i += 3) idx.push(get(i), get(i + (flip ? 2 : 1)), get(i + (flip ? 1 : 2)));
        base += n;
      });
      out.setIndex(idx);
      const o = list[0], mesh = new T.Mesh(out, o.material);
      mesh.castShadow = o.castShadow; mesh.receiveShadow = o.receiveShadow; mesh.renderOrder = o.renderOrder;
      list.forEach((q) => q.parent.remove(q)); root.add(mesh);
    });
  }

  /* Плёнка: яркое мягко уходит в белый, а насыщенные цвета (оранжевая краска) не розовеют.
     Формула Khronos PBR Neutral, одна и та же с обработкой кадра и без неё */
  const FILM = `vec3 stoFilm(vec3 c){
      float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o;
      float p = max(c.r, max(c.g, c.b)); if (p < .76) return c;
      float d = .24, n = 1. - d * d / (p + d - .76); c *= n / p;
      return mix(c, vec3(n), 1. - 1. / (.07 * (p - n) + 1.)); }`;
  function film(renderer, exposure) {
    const chunk = T.ShaderChunk.tonemapping_pars_fragment;
    if (!chunk.includes('stoFilm')) T.ShaderChunk.tonemapping_pars_fragment = chunk.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', FILM + '\nvec3 CustomToneMapping( vec3 color ) { return stoFilm( color * toneMappingExposure ); }');
    renderer.toneMapping = T.CustomToneMapping; renderer.toneMappingExposure = exposure;
  }

  /* Шейдеры собираются все сразу и в фоне, а не по одному в первом кадре: страница не замирает */
  async function warm(renderer, scene, camera) {
    renderer.debug.checkShaderErrors = false; // проверка каждого шейдера останавливает страницу
    const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType });
    renderer.setRenderTarget(rt); const job = renderer.compileAsync(scene, camera); renderer.setRenderTarget(null);
    await job; rt.dispose();
    if (small) await renderer.compileAsync(scene, camera); // без обработки кадр идёт прямо на экран
  }

  /* Текстуры и детали уходят в видеокарту порциями, с передышкой между ними. Иначе первый кадр отправил бы всё разом
     и страница замерла бы почти на секунду. Рисуем в крошечный кадр, на экране ничего не видно */
  async function prime(renderer, scene, camera, rest) {
    const meshes = [], maps = new Set();
    scene.traverse((o) => { if (o.isMesh) { meshes.push(o); [].concat(o.material).forEach((m) => Object.values(m).forEach((v) => { if (v && v.isTexture && v.image) maps.add(v); })); } });
    for (const t of maps) { renderer.initTexture(t); await rest(); }
    const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType }), was = meshes.map((o) => [o.layers.mask, o.frustumCulled]), size = 8;
    for (let i = 0; i < meshes.length; i += size) {
      meshes.forEach((o, k) => { o.layers.mask = k >= i && k < i + size ? 1 : 0; o.frustumCulled = false; });
      renderer.shadowMap.needsUpdate = true;
      renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null);
      meshes.forEach((o, k) => { [o.layers.mask, o.frustumCulled] = was[k]; });
      await rest();
    }
    rt.dispose(); renderer.shadowMap.needsUpdate = true;
  }

  /* ------------------------------------------------------------------
     4. ФИНАЛЬНАЯ ОБРАБОТКА. Не загрузилась или не тянет компьютер —
        кадр рисуется обычным способом
     ------------------------------------------------------------------ */
  async function pipeline(renderer, scene, camera, { ao = {}, bloom = [0.28, 0.55, 1.05], grade = {} } = {}) {
    const plain = { render: () => renderer.render(scene, camera), setSize() {}, level: 0 };
    if (small) { // телефон не успевает за экраном — понемногу снижаем чёткость, но не ниже 0,7
      let last = 0, sum = 0, n = 0;
      plain.pace = (moving) => { // зовут на каждом кадре; считаем только кадры подряд, во время движения
        const t = performance.now(), dt = t - last; last = t;
        if (!moving || dt > 200) return;
        sum += dt; n++;
        if (n < 60) return;
        const q = renderer.getPixelRatio();
        if (sum / n > 21 && q > 0.7) renderer.setPixelRatio(Math.max(0.7, q - 0.15));
        sum = n = 0;
      };
      return plain;
    }
    let A;
    try {
      const get = (n) => import('three/addons/' + n + '.js');
      const [c, r, g, b, s] = await Promise.all(['postprocessing/EffectComposer', 'postprocessing/RenderPass', 'postprocessing/GTAOPass', 'postprocessing/UnrealBloomPass', 'postprocessing/ShaderPass'].map(get));
      A = { ...c, ...r, ...g, ...b, ...s };
    } catch (err) { console.warn('Обработка кадра не загрузилась, сцена работает без неё:', err); return plain; }

    const target = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 });
    const composer = new A.EffectComposer(renderer, target);
    composer.addPass(new A.RenderPass(scene, camera));

    const gtao = new A.GTAOPass(scene, camera, 4, 4);
    gtao.updateGtaoMaterial({ radius: 0.42, distanceExponent: 1.4, thickness: 1, scale: 1.1, samples: 16, ...ao });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 14, rings: 2.5, samples: 16 });
    gtao.normalMaterial.side = T.DoubleSide; // у кузова есть поверхности, повёрнутые к камере изнанкой
    // Прозрачное, блики и линии теней в стыках не дают: на время расчёта их прячем
    const hidden = [];
    gtao.overrideVisibility = () => { scene.traverse((o) => { if (o.visible && (o.isPoints || o.isLine || o.isSprite || (o.isMesh && !Array.isArray(o.material) && o.material.transparent))) { o.visible = false; hidden.push(o); } }); };
    gtao.restoreVisibility = () => { hidden.forEach((o) => { o.visible = true; }); hidden.length = 0; };
    const full = gtao.setSize.bind(gtao); gtao.setSize = (w, h) => full(Math.ceil(w * 0.75), Math.ceil(h * 0.75)); // хватает трёх четвертей точек
    composer.addPass(gtao);

    const screen = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
    // Одна битая или слепящая точка расползлась бы свечением на пол-экрана: отсекаем такие заранее
    composer.addPass(new A.ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: screen,
      fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; bool ok = c.r >= 0. && c.g >= 0. && c.b >= 0. && c.r < 1e4 && c.g < 1e4 && c.b < 1e4; gl_FragColor = vec4(ok ? min(c, vec3(24.)) : vec3(0.), 1.); }' }));
    composer.addPass(new A.UnrealBloomPass(new T.Vector2(4, 4), ...bloom));
    const look = new A.ShaderPass({
      uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uE: { value: 1 }, uC: { value: grade.contrast || 1.02 }, uS: { value: grade.saturation || 0.92 }, uV: { value: grade.vignette === undefined ? 0.26 : grade.vignette } },
      vertexShader: screen,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uT, uE, uC, uS, uV; varying vec2 vUv;
        ${FILM}
        float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        void main(){
          vec3 c = clamp(stoFilm(texture2D(tDiffuse, vUv).rgb * uE), 0., 1.);
          c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); // в цвет экрана
          c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, uS);
          c = clamp((c - .42) * uC + .42, 0., 1.);
          vec2 q = vUv - .5; c *= 1. - uV * smoothstep(.25, .85, length(q));
          c += (h(vUv * 913. + fract(uT)) - .5) * .022;
          gl_FragColor = vec4(c, 1.);
        }`
    });
    look.material.toneMapped = false; // цвет уже посчитан в самом проходе
    composer.addPass(look);

    // Не успеваем за экраном — сначала отключаем тени в стыках, потом всю обработку
    const self = { level: 2, composer, gtao, look };
    let sum = 0, n = 0, skip = 30, before = 0;
    self.setSize = (w, h) => { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); skip = 20; };
    self.render = () => {
      const t = performance.now(), dt = t - before; before = t;
      if (skip > 0) skip--; else if (dt < 200) { sum += dt; n++; }
      if (n === 90) { if (sum / n > 24 && self.level) { self.level--; gtao.enabled = false; skip = 30; } sum = n = 0; }
      if (!self.level) { plain.render(); return; }
      look.uniforms.uT.value = t * 0.001 % 10; look.uniforms.uE.value = renderer.toneMappingExposure;
      composer.render();
    };
    return self;
  }

  return { noise, fbm, rnd, canvas, texture, concrete, concreteBump, wear, floor, blockWall, treadBump, film, warm, prime, batch, capture, pipeline, grey };
};
