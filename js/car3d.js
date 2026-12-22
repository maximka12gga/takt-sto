/* =====================================================================
   car3d.js — машина и простые детали для 3D-мастерской на странице «О нас».
   Кузов и диски — модель из js/car-model.js, та же, что на главной.
   Вызов: const kit = STO_CAR3D(THREE, упростить, протектор, модель); kit.makeCar(0xdc4600)
   ===================================================================== */
window.STO_CAR3D = function (T, small, tread, carGeo) { // tread — рельеф протектора, carGeo — модель из STO_CAR.load()
  'use strict';
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };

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
  const std = (color, rough = 0.6, metal = 0, extra) =>
    new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
  const M = {
    trim: std(0x0b0d0f, 0.32, 0.1, { side: T.DoubleSide }),
    chrome: std(0xdfe4e8, 0.12, 1),
    second: std(0x14171a, 0.3, 0.45, { side: T.DoubleSide }), cabin: std(0x15181b, 0.75), rimDark: std(0x17191c, 0.32, 0.7),
    signal: std(0x3a1c00, 0.3, 0, { emissive: 0xff8a10, emissiveIntensity: 0.25 }),
    dark: std(0x0a0c0e, 0.85, 0.1, { side: T.DoubleSide }),
    under: std(0x2a2f35, 0.75, 0.45),
    glass: std(0x05080b, 0.03, 0.35, { transparent: true, opacity: 0.8, side: T.DoubleSide, depthWrite: false, envMapIntensity: 1.5 }),
    rubber: std(0x17191b, 0.86, 0, tread ? { bumpMap: tread, bumpScale: 3 } : {}),
    rim: std(0xc4cad0, 0.24, 0.95),
    steel: std(0xa9b1b9, 0.36, 0.9), cast: std(0x6d757d, 0.55, 0.75), black: std(0x1a1e23, 0.55, 0.3),
    seat: std(0x1b1f25, 0.8), orange: std(0xd94e00, 0.42, 0.1),
    head: std(0xcfd8e0, 0.1, 0, { emissive: 0xfff0d6, emissiveIntensity: 1.2, side: T.DoubleSide }),
    tail: std(0x4a0606, 0.25, 0, { emissive: 0xff1a0a, emissiveIntensity: 0.6, side: T.DoubleSide })
  };

  /* Колесо: протектор, диск, спицы. Ось вдоль X, наружу +X */
  const wheelGeo = (() => {
    const lathe = (pts, seg) => { const g = new T.LatheGeometry(pts.map((p) => new T.Vector2(...p)), seg); g.rotateZ(-Math.PI / 2); return g; };
    return {
      tire: lathe([[0.225, -0.1], [0.27, -0.112], [0.31, -0.108], [0.333, -0.085], [0.336, -0.03], [0.33, -0.028], [0.33, -0.018], [0.336, -0.016], [0.336, 0.016], [0.33, 0.018], [0.33, 0.028], [0.336, 0.03], [0.333, 0.085], [0.31, 0.108], [0.27, 0.112], [0.225, 0.1]], small ? 30 : 52),
      rim: lathe([[0.2, -0.1], [0.232, -0.1], [0.215, -0.05], [0.212, 0.07], [0.234, 0.1], [0.224, 0.107], [0.206, 0.088]], small ? 30 : 52)
    };
  })();
  const makeWheel = () => window.STO_CAR.wheel(T, carGeo, M, small);

  // Склеивает неподвижные детали с одним материалом: вместо сотен объектов остаются единицы
  function merge(group) {
    group.updateMatrixWorld(true);
    const inv = group.matrixWorld.clone().invert(), sets = new Map(), gone = [];
    group.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material) || o.material.map || o.material.bumpMap || o.userData.live) return;
      const key = o.material.uuid + o.castShadow;
      if (!sets.has(key)) sets.set(key, { mat: o.material, cast: o.castShadow, pos: [], nor: [] });
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(inv.clone().multiply(o.matrixWorld));
      sets.get(key).pos.push(g.attributes.position.array); sets.get(key).nor.push(g.attributes.normal.array);
      gone.push(o);
    });
    gone.forEach((o) => o.parent.remove(o));
    const join = (list) => { const out = new Float32Array(list.reduce((s, a) => s + a.length, 0)); let i = 0; list.forEach((a) => { out.set(a, i); i += a.length; }); return out; };
    sets.forEach(({ mat, cast, pos, nor }) => {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(join(pos), 3)); g.setAttribute('normal', new T.BufferAttribute(join(nor), 3));
      const m = new T.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = true; group.add(m);
    });
    return group;
  }

  // Машина целиком. Геометрия у всех машин общая, свой только цвет
  function makeCar(color) {
    const paint = new T.MeshPhysicalMaterial({ color, roughness: 0.36, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.03, side: T.DoubleSide });
    const car = new T.Group(), { AXLE, WHEEL_R, HUB } = window.STO_CAR;
    window.STO_CAR.body(T, carGeo, { ...M, paint }, car);
    [-1, 1].forEach((s) => [-AXLE, AXLE].forEach((z) => {
      const w = makeWheel(); w.position.set(s * HUB, WHEEL_R, z); if (s < 0) w.rotation.y = Math.PI; car.add(w);
      carGeo.caliper.forEach(([, g]) => { const k = new T.Mesh(g, M.orange); k.position.copy(w.position); k.rotation.set(z < 0 ? Math.PI : 0, s < 0 ? Math.PI : 0, 0); car.add(k); });
    }));
    return car;
  }

  return { clamp, lerp, smooth, mesh, box, cyl, tube, canvasTexture, std, M, wheelGeo, makeWheel, makeCar, merge };
};
