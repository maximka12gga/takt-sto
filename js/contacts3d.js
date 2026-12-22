/* =====================================================================
   contacts3d.js — ключ с биркой на крючке.
   Бирка рисуется на обычном canvas и натягивается на 3D-модель. Без WebGL
   тот же canvas показывается на странице как картинка.
   Управление из contacts.js: STO.tag.set({...}) и STO.tag.stamp().
   ===================================================================== */
(function () {
  'use strict';

  const stage = document.getElementById('tag-stage');
  if (!stage) return;
  const { reduced } = window.STO;

  /* ------------------------------------------------------------------
     1. БИРКА: рисуем поля формы
     ------------------------------------------------------------------ */
  const W = 1024, H = 1440;
  const paper = document.createElement('canvas'); paper.width = W; paper.height = H;
  const g = paper.getContext('2d');
  let data = { title: '', client: '', car: '', when: '', jobs: [], total: '' };
  let stampSize = 0; // 0 — печати нет, 1 — стоит

  // Перенос по словам, лишнее обрезается многоточием
  function wrap(text, width, max) {
    const lines = []; let line = '';
    text.split(/\s+/).forEach((word) => {
      const next = line ? line + ' ' + word : word;
      if (g.measureText(next).width <= width || !line) line = next; else { lines.push(line); line = word; }
    });
    lines.push(line);
    const cut = lines.slice(0, max);
    if (lines.length > max) cut[max - 1] += '…';
    return cut.map((l) => { if (g.measureText(l).width <= width) return l; while (l.length > 1 && g.measureText(l + '…').width > width) l = l.slice(0, -1); return l + '…'; });
  }

  function draw() {
    const L = 84, R = W - 84, width = R - L;
    g.fillStyle = '#ECEEF0'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#FF6A00'; g.fillRect(0, H - 34, W, 34);
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';

    g.fillStyle = '#0B0D10'; g.font = '700 66px Unbounded, sans-serif';
    g.fillText(wrap(data.title, width, 1)[0], L, 352);
    g.fillRect(L, 392, width, 6);

    let y = 392;
    const row = (label, value, max) => {
      g.font = '500 40px Inter, sans-serif'; g.fillStyle = '#5A646E'; g.fillText(label, L, y + 62);
      g.font = '600 58px Inter, sans-serif'; g.fillStyle = '#0B0D10';
      const lines = value ? wrap(value, width, max) : [''];
      lines.forEach((l, i) => g.fillText(l, L, y + 128 + i * 64));
      y += 156 + (lines.length - 1) * 64;
      g.fillStyle = '#AEB6BE'; g.fillRect(L, y, width, 2);
    };
    row(STO.say('Клієнт'), data.client, 1);
    row('Машина', data.car, 2);
    row(STO.say('Приїде'), data.when, 2);

    // Работы: сколько поместится, остальное числом
    g.font = '500 40px Inter, sans-serif'; g.fillStyle = '#5A646E'; g.fillText(STO.say('Роботи'), L, y + 62);
    const floor = H - (data.total ? 190 : 80), fits = Math.max(1, Math.floor((floor - y - 70) / 60));
    const list = data.jobs.length > fits ? data.jobs.slice(0, Math.max(1, fits - 1)) : data.jobs;
    g.font = '600 48px Inter, sans-serif'; g.fillStyle = '#0B0D10';
    list.forEach((j, i) => g.fillText(wrap(j, width, 1)[0], L, y + 122 + i * 60));
    if (list.length < data.jobs.length) { g.fillStyle = '#5A646E'; g.fillText(STO.say('і ще ') + (data.jobs.length - list.length), L, y + 122 + list.length * 60); }

    if (data.total) { g.font = '700 70px Unbounded, sans-serif'; g.fillStyle = '#0B0D10'; g.fillText(data.total, L, H - 88); }

    if (stampSize > 0) { // оттиск «Принято»: появляется после настоящей отправки
      g.save(); g.translate(W * 0.66, H * 0.8); g.rotate(-0.2); g.scale(2 - stampSize, 2 - stampSize); g.globalAlpha = stampSize * 0.92;
      g.strokeStyle = g.fillStyle = '#C8460A'; g.lineWidth = 12; g.strokeRect(-245, -78, 490, 156);
      g.font = '700 74px Unbounded, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(STO.say('Прийнято'), 0, 6);
      g.restore();
    }
  }

  let push = () => {}; // толчок модели, появится вместе с 3D
  let key = '';
  window.STO.tag = {
    set(next) {
      const k = JSON.stringify(next);
      if (k === key) return;
      const typing = key && next.client !== data.client; // при наборе имени качаем слабее
      key = k; data = next; draw(); push(typing ? 0.25 : 1);
    },
    stamp() { stamping = 0.001; push(2.4); if (reduced) { stampSize = 1; draw(); push(0); } }
  };
  let stamping = 0;
  draw();
  // Шрифты бирки: canvas сам их не ждёт
  Promise.all(['700 66px Unbounded', '600 58px Inter', '500 40px Inter'].map((f) => document.fonts.load(f, 'Бирка їієґ 0₴'))).then(() => { draw(); push(0); }).catch(() => {});

  scene().catch((err) => {
    console.warn('3D недоступно, бирка показана картинкой:', err);
    stage.replaceChildren(paper);
    stage.classList.add('is-flat');
  });

  /* ------------------------------------------------------------------
     2. 3D-СЦЕНА
     ------------------------------------------------------------------ */
  async function scene() {
    const T = await import('three');
    const canvas = document.getElementById('tag-scene');
    const small = window.matchMedia('(max-width: 820px), (pointer: coarse)').matches;
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.5 : 1.75));
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;

    const world = new T.Scene(), camera = new T.PerspectiveCamera(28, 1, 0.1, 40);
    const std = (color, rough, metal, extra) => new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
    const mesh = (geo, mat, p, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m; };

    /* Отражения и свет */
    {
      const env = new T.Scene(); env.background = new T.Color(0x14181d);
      const panel = (c, k, w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
      panel(0xffe6c8, 8, 5, 1.2, 0, 6, 3); panel(0xffffff, 4, 1.4, 6, 6, 1, 4); panel(0x9cc8ff, 3, 1.6, 6, -7, 1, 2);
      const pm = new T.PMREMGenerator(renderer); world.environment = pm.fromScene(env, 0.02).texture; pm.dispose();
    }
    const lamp = new T.SpotLight(0xffe0c0, 150, 0, 0.55, 0.7, 1.7); lamp.position.set(2.6, 4.2, 6.4); lamp.target.position.set(0, -0.2, 0);
    lamp.castShadow = true; lamp.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); lamp.shadow.bias = -0.0008; lamp.shadow.normalBias = 0.02; lamp.shadow.radius = 5;
    world.add(lamp, lamp.target);
    const cool = new T.DirectionalLight(0x7fb8ff, 0.9); cool.position.set(-5, 1, 3); world.add(cool);

    const M = {
      steel: std(0xc6cdd4, 0.25, 0.95), black: std(0x343b44, 0.42, 0.35), rubber: std(0x454d57, 0.6, 0.15), screw: std(0x7d868f, 0.5, 0.8),
      orange: std(0xff6200, 0.45, 0.1), board: std(0x20262d, 0.62, 0.35), edge: std(0xd4d8dc, 0.9, 0), cord: std(0xff6200, 0.8, 0)
    };
    const rounded = (w, h, r) => { const s = new T.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return s; };
    const slab = (shape, depth, bevel, mat, p) => { const e = new T.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 24 }); e.translate(0, 0, -depth / 2 + bevel); return mesh(e, mat, p); };
    const tube = (pts, r, mat, p, seg = 60, closed = false) => mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((q) => new T.Vector3(...q)), closed), seg, r, 10, closed), mat, p);

    /* Щиток для ключей: пластина и три крючка */
    slab(rounded(3.9, 5.5, 0.14), 0.12, 0.03, M.board, world).position.z = -0.5;
    [[-1.68, 2.46], [1.68, 2.46], [-1.68, -2.46], [1.68, -2.46]].forEach(([x, y]) => { const s = mesh(new T.CylinderGeometry(0.07, 0.07, 0.05, 20), M.screw, world, x, y, -0.43); s.rotation.x = Math.PI / 2; });
    [-1.2, 0, 1.2].forEach((x) => {
      const base = mesh(new T.CylinderGeometry(0.15, 0.15, 0.05, 28), M.screw, world, x, 2.12, -0.42); base.rotation.x = Math.PI / 2;
      tube([[x, 2.12, -0.42], [x, 2.1, -0.12], [x, 2.02, 0.1], [x, 1.98, 0.24], [x, 2.08, 0.32]], 0.045, M.steel, world, 40);
    });

    /* Всё, что висит на среднем крючке: кольцо, ключ и бирка. Точка подвеса — начало координат группы */
    const hang = new T.Group(); hang.position.set(0, 2.0, 0.16); world.add(hang);
    const ring = mesh(new T.TorusGeometry(0.27, 0.026, 12, 60), M.steel, hang, 0, -0.27, 0); ring.rotation.y = 0.25;

    // Ключ
    const keyArm = new T.Group(); keyArm.position.set(0, -0.5, -0.12); hang.add(keyArm);
    const fob = new T.Group(); fob.position.set(-0.84, -0.62, 0); fob.rotation.z = -0.62; keyArm.add(fob);
    slab(rounded(0.62, 1.12, 0.24), 0.24, 0.07, M.black, fob);
    slab(rounded(0.44, 0.86, 0.16), 0.29, 0.03, M.rubber, fob);
    [0.24, 0, -0.24].forEach((y, i) => slab(rounded(0.26, 0.15, 0.05), 0.33, 0.02, i === 0 ? M.orange : M.black, fob).position.y = y);
    mesh(new T.TorusGeometry(0.1, 0.03, 10, 30), M.steel, fob, 0, 0.66, 0);
    slab(rounded(0.2, 0.2, 0.05), 0.16, 0.03, M.steel, fob).position.y = -0.62;
    { // жало с насечкой
      const s = new T.Shape(); s.moveTo(-0.075, 0); s.lineTo(0.075, 0); s.lineTo(0.075, -0.98); s.lineTo(0, -1.08); s.lineTo(-0.075, -1.0);
      for (let i = 9; i > 1; i--) s.lineTo(-0.075 + (i % 2 ? 0.05 : 0.005), -0.1 * i);
      s.closePath(); slab(s, 0.05, 0.01, M.steel, fob).position.y = -0.7;
      mesh(new T.BoxGeometry(0.03, 0.8, 0.056), M.black, fob, 0.028, -1.16, 0);
    }

    // Бирка на шнурке
    const TW = 2.3, TH = TW * H / W, HOLE = TH / 2 - 0.27;
    const tagArm = new T.Group(); tagArm.position.set(0.02, -0.48, 0.1); hang.add(tagArm);
    const tag = new T.Group(); tag.position.set(0.56, -0.42 - HOLE, 0.06); tagArm.add(tag);
    const cut = 0.4, s = new T.Shape();
    s.moveTo(-TW / 2, -TH / 2); s.lineTo(TW / 2, -TH / 2); s.lineTo(TW / 2, TH / 2 - cut); s.lineTo(TW / 2 - cut, TH / 2); s.lineTo(-TW / 2 + cut, TH / 2); s.lineTo(-TW / 2, TH / 2 - cut); s.closePath();
    const hole = new T.Path(); hole.absarc(0, HOLE, 0.085, 0, Math.PI * 2, true); s.holes.push(hole);
    const tagGeo = new T.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false, curveSegments: 30 });
    const tex = new T.CanvasTexture(paper); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(1 / TW, 1 / TH); tex.offset.set(0.5, 0.5); // координаты фигуры → координаты картинки
    mesh(tagGeo, [std(0xffffff, 0.88, 0, { map: tex, envMapIntensity: 0.35 }), M.edge], tag);
    mesh(new T.TorusGeometry(0.115, 0.032, 10, 40), M.orange, tag, 0, HOLE, 0.03);
    tube([[0, 0, 0], [0.14, -0.13, 0.1], [0.4, -0.3, 0.13], [0.56, -0.42, 0.1], [0.55, -0.44, 0.0], [0.38, -0.36, -0.02], [0.1, -0.17, 0], [0, 0, 0]], 0.02, M.cord, tagArm, 70);

    /* ------------------------------------------------------------------
       3. КАЧАНИЕ: у кольца, ключа и бирки свои маятники
       ------------------------------------------------------------------ */
    const swing = { ring: [0, 0, 26, 1.5], key: [0, 0, 19, 1.1], tag: [0, 0, 12, 1.2], turn: [0, 0, 9, 1.7] }; // угол, скорость, жёсткость, затухание
    let side = 1;
    push = (k) => {
      if (reduced) { tex.needsUpdate = true; paint(0); return; }
      tex.needsUpdate = true; side = -side;
      swing.ring[1] += side * 0.35 * k; swing.key[1] -= side * 0.9 * k; swing.tag[1] += side * 0.42 * k; swing.turn[1] += side * 1.5 * k;
    };
    let mx = 0;
    if (!small && !reduced) window.addEventListener('pointermove', (e) => { const x = e.clientX / window.innerWidth - 0.5; swing.turn[1] += (x - mx) * 0.9; swing.tag[1] += (x - mx) * 0.35; mx = x; }, { passive: true });

    function paint(dt) {
      Object.values(swing).forEach((q) => { q[1] += (-q[0] * q[2] - q[1] * q[3]) * dt; q[0] += q[1] * dt; });
      hang.rotation.z = swing.ring[0] * 0.5;
      keyArm.rotation.z = swing.key[0]; keyArm.rotation.y = -0.28 + swing.turn[0] * 0.5;
      tagArm.rotation.z = swing.tag[0]; tag.rotation.y = -0.1 + swing.turn[0] * 0.55; tag.rotation.z = -0.045;
      if (stamping && stampSize < 1) { stamping += dt; stampSize = Math.min(1, stamping / 0.28); draw(); tex.needsUpdate = true; }
      renderer.render(world, camera);
    }

    const resize = () => {
      const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.position.set(0, 0, Math.max(11.7, 8.3 / camera.aspect)); // щиток помещается целиком
      camera.lookAt(0, 0, 0); camera.updateProjectionMatrix();
      paint(0);
    };
    new ResizeObserver(resize).observe(stage);
    resize();
    tex.needsUpdate = true; paint(0);
    stage.classList.add('is-ready');
    if (reduced) return;

    push(1.6); // лёгкое качание при появлении
    let visible = true, before = performance.now();
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(stage);
    (function loop(now) {
      const dt = Math.min(0.033, Math.max(0, (now - before) / 1000)); before = now;
      if (visible && dt) paint(dt);
      requestAnimationFrame(loop);
    })(before);
  }
})();
