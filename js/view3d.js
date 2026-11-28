// Vista 3D da demo (three.js). Coordenadas Source: X,Y no chão, Z para cima  ->  three: (X, Z, -Y)
import * as THREE from './vendor/three.module.js';
import { GLTFLoader } from './vendor/three-addons/loaders/GLTFLoader.js';

const DEG = Math.PI / 180;
const lerpAng = (a, b, f) => a + ((((b - a) % 360) + 540) % 360 - 180) * f;
const css = n => (n == 2 ? '#f08c00' : '#4dabf7');


// ---------- Alinhamento automático: encaixa o modelo do mapa nas posições reais dos jogadores ----------
// V: vértices do GLB em metros (x,y,z, Y para cima). P: posições dos jogadores em coordenadas three (X, Z, -Y), em unidades Source.
export function solveAlign(V, P, s) {
  const H = 32, n = P.length / 3;
  const build = (r, C) => {
    const c = [1, 0, -1, 0][r], sn = [0, 1, 0, -1][r];
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
    const m = V.length / 3, RX = new Float32Array(m), RY = new Float32Array(m), RZ = new Float32Array(m);
    for (let i = 0; i < m; i++) {
      const x = V[3 * i], y = V[3 * i + 1], z = V[3 * i + 2];
      const a = s * (x * c + z * sn), b = s * (-x * sn + z * c), h = s * y;
      RX[i] = a; RY[i] = h; RZ[i] = b;
      if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < z0) z0 = b; if (b > z1) z1 = b; if (h < y0) y0 = h; if (h > y1) y1 = h;
    }
    const gx = Math.ceil((x1 - x0) / C) + 2, gz = Math.ceil((z1 - z0) / C) + 2, gy = Math.ceil((y1 - y0) / H) + 12;
    const g = new Uint8Array(gx * gz * gy);
    for (let i = 0; i < m; i++) {
      const cx = ((RX[i] - x0) / C | 0) + 1, cz = ((RZ[i] - z0) / C | 0) + 1;
      const b0 = Math.floor((RY[i] - y0 - 110) / H) + 6, b1 = Math.floor((RY[i] - y0 + 40) / H) + 6, base = (cx * gz + cz) * gy;
      for (let b = Math.max(0, b0); b <= Math.min(gy - 1, b1); b++) g[base + b] = 1;
    }
    return { g, x0, z0, y0, gx, gz, gy, C };
  };
  const score = (G, tx, tz, ty) => {
    let hit = 0;
    for (let i = 0; i < n; i++) {
      const cx = ((P[3 * i] - tx - G.x0) / G.C | 0) + 1, cz = ((P[3 * i + 2] - tz - G.z0) / G.C | 0) + 1;
      if (cx < 0 || cz < 0 || cx >= G.gx || cz >= G.gz) continue;
      const b = Math.floor((P[3 * i + 1] - ty - G.y0) / H) + 6;
      if (b >= 0 && b < G.gy) hit += G.g[(cx * G.gz + cz) * G.gy + b];
    }
    return hit / n;
  };
  // centro dos jogadores, para limitar a procura
  let best = { sc: -1 };
  for (let r = 0; r < 4; r++) {
    const G = build(r, 96);
    for (let tx = -3600; tx <= 3600; tx += 48) for (let tz = -3600; tz <= 3600; tz += 48) {
      const sc = score(G, tx, tz, 0);
      if (sc > best.sc) best = { sc, r, tx, tz, ty: 0 };
    }
  }
  const G2 = build(best.r, 24);
  let fine = { sc: -1 };
  for (let tx = best.tx - 72; tx <= best.tx + 72; tx += 12) for (let tz = best.tz - 72; tz <= best.tz + 72; tz += 12) {
    const sc = score(G2, tx, tz, 0);
    if (sc > fine.sc) fine = { sc, tx, tz, ty: 0 };
  }
  for (let ty = -200; ty <= 200; ty += 8) {
    const sc = score(G2, fine.tx, fine.tz, ty);
    if (sc > fine.sc + 1e-9) fine = { sc, tx: fine.tx, tz: fine.tz, ty };
  }
  return { r: best.r, dx: fine.tx, dy: fine.ty, dz: fine.tz, score: fine.sc, coarse: best.sc };
}

export function create3D({ host, D, R, map }) {
  const wrap = document.createElement('div');
  wrap.className = 'v3d';
  wrap.innerHTML = `<canvas></canvas>
   <div class="v3b">
    <button class="g solid on" data-m="free" title="Câmara livre">Livre</button>
    <button class="g solid" data-m="follow" title="Ver pelos olhos do jogador">Seguir</button>
    <select class="v3p" title="Jogador a seguir"></select>
    <button class="g solid" data-al title="Ajustar o modelo 3D do mapa ao radar">Alinhar mapa</button>
    <span class="v3s mut"></span>
   </div>
   <div class="v3a" hidden>
    <label>Escala <input type="number" step="0.01" data-k="s"></label>
    <label>Rodar <select data-k="r"><option value="0">0°</option><option value="1">90°</option><option value="2">180°</option><option value="3">270°</option></select></label>
    <label>X <input type="number" step="10" data-k="dx"></label>
    <label>Altura <input type="number" step="10" data-k="dy"></label>
    <label>Y <input type="number" step="10" data-k="dz"></label>
    <button class="g solid" data-auto title="Encaixar o mapa nas posições dos jogadores">Auto-alinhar</button><button class="g solid" data-reset>Repor</button>
   </div>
   <div class="v3t mut">Arrastar = olhar · W A S D = mover · Q/E = descer/subir · Shift = rápido · roda = velocidade · clicar num jogador = seguir</div>`;
  host.appendChild(wrap);
  const $ = s => wrap.querySelector(s);
  const status = $('.v3s'), sel = $('.v3p'), panel = $('.v3a'), cv = $('canvas');

  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0e14);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 1.15));
  const sun = new THREE.DirectionalLight(0xffffff, 1.2);
  sun.position.set(1500, 3000, 800);
  scene.add(sun);
  const cam = new THREE.PerspectiveCamera(75, 1, 4, 60000);

  const resize = () => {
    const w = wrap.clientWidth || 800, h = wrap.clientHeight || 500;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(wrap);
  resize();

  // ---------- Mapa ----------
  const mapG = new THREE.Group();
  scene.add(mapG);
  const key = 'ugr3d:' + map;
  let al = { s: 1, r: 0, dx: 0, dy: 0, dz: 0 };
  let hasSaved = false, glb = null;
  try { const v = JSON.parse(localStorage.getItem(key) || 'null'); if (v) { al = Object.assign(al, v); hasSaved = true; } } catch (e) { }
  const applyAl = () => {
    if (!glb) return;
    glb.scale.setScalar(al.s);
    glb.rotation.y = al.r * Math.PI / 2;
    glb.position.set(al.dx, al.dy, al.dz);
  };
  const fillPanel = () => { for (const el of panel.querySelectorAll('[data-k]')) el.value = al[el.dataset.k]; };
  panel.addEventListener('input', e => {
    const k = e.target.dataset.k; if (!k) return;
    const v = parseFloat(e.target.value);
    if (isFinite(v)) { al[k] = v; applyAl(); try { localStorage.setItem(key, JSON.stringify(al)); } catch (x) { } }
  });
  panel.querySelector('[data-reset]').onclick = () => {
    try { localStorage.removeItem(key); } catch (x) { }
    al = { s: autoScale, r: 0, dx: 0, dy: 0, dz: 0 }; applyAl(); fillPanel();
  };
  panel.querySelector('[data-auto]').onclick = () => autoAlign(false);
  $('[data-al]').onclick = () => { panel.hidden = !panel.hidden; };
  let autoScale = 1;
  const playerPts = () => {
    const out = [], step = Math.max(1, Math.floor(D.T.length / 500));
    for (let i = 0; i < D.T.length; i += step) { const f = D.fr.get(D.T[i]); if (!f) continue; for (const r of f) if (r.health > 0 && isFinite(r.X) && isFinite(r.Z)) out.push(r.X, r.Z, -r.Y); }
    return new Float32Array(out.length > 12000 ? out.slice(0, 12000) : out);
  };
  const autoAlign = auto => {
    if (!glb) return;
    status.textContent = 'A alinhar o mapa com as posições dos jogadores…';
    setTimeout(() => {
      try {
        glb.position.set(0, 0, 0); glb.rotation.set(0, 0, 0); glb.scale.setScalar(1); glb.updateMatrixWorld(true);
        const vs = [];
        glb.traverse(o => { if (o.isMesh && o.geometry.attributes.position) { const p = o.geometry.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); vs.push(v.x, v.y, v.z); } } });
        const P = playerPts();
        if (P.length < 90) { applyAl(); status.textContent = 'Poucas posições para alinhar automaticamente: usa "Alinhar mapa".'; return; }
        const res = solveAlign(new Float32Array(vs), P, autoScale);
        al = { s: autoScale, r: res.r, dx: res.dx, dy: res.dy, dz: res.dz };
        applyAl(); fillPanel();
        try { localStorage.setItem(key, JSON.stringify(al)); } catch (x) { }
        status.textContent = 'Mapa alinhado automaticamente (' + Math.round(res.score * 100) + '% dos jogadores em zonas com geometria). Se estiver torto, usa "Alinhar mapa".';
      } catch (e) { applyAl(); status.textContent = 'Não foi possível alinhar sozinho: usa "Alinhar mapa".'; }
    }, 30);
  };

  // altura do chão estimada a partir das posições dos jogadores
  const zs = [];
  for (const f of D.fr.values()) for (const r of f) if (isFinite(r.Z)) zs.push(r.Z);
  zs.sort((a, b) => a - b);
  const pct = (arr, p) => arr.length ? arr[Math.floor((arr.length - 1) * p)] : 0;
  const th = R && R.th != null ? R.th : null;

  const radarPlane = (src, z) => {
    const [p0, p1, sc] = R.p, size = 1024 * sc;
    const tex = new THREE.TextureLoader().load(src);
    tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(p0 + size / 2, z, -(p1 - size / 2));
    mapG.add(m);
  };
  const radarFallback = () => {
    if (!R) { status.textContent = 'Sem radar para este mapa: só se vêem os jogadores.'; return; }
    if (th != null && R.low) {
      const up = zs.filter(z => z >= th), lo = zs.filter(z => z < th);
      radarPlane(R.up, pct(up, 0.05) - 2);
      radarPlane(R.low, pct(lo, 0.05) - 2);
    } else radarPlane(R.up, pct(zs, 0.03) - 2);
  };

  (async () => {
    status.textContent = 'A carregar o mapa 3D…';
    let cfg = {};
    try { const r = await fetch('maps3d/maps3d.json'); if (r.ok) cfg = await r.json(); } catch (e) { }
    const c = cfg[map] || {};
    const file = c.file || 'maps3d/' + map + '.glb';
    try {
      const g = await new GLTFLoader().loadAsync(file);
      glb = g.scene;
      mapG.add(glb);
      const box = new THREE.Box3().setFromObject(glb), sz = box.getSize(new THREE.Vector3());
      const exp = R ? 1024 * R.p[2] : 4000;
      autoScale = c.scale != null ? c.scale : (Math.max(sz.x, sz.z) < exp * 0.25 ? 39.37 : 1);
      if (!hasSaved) al = { s: autoScale, r: c.rot || 0, dx: (c.offset || [0, 0, 0])[0], dy: (c.offset || [0, 0, 0])[1], dz: (c.offset || [0, 0, 0])[2] };
      glb.traverse(o => { if (o.isMesh) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(mm => { mm.flatShading = true; mm.side = THREE.DoubleSide; mm.needsUpdate = true; }); } });
      applyAl(); fillPanel();
      status.textContent = 'Mapa 3D carregado.';
      if (!hasSaved && c.scale == null && !c.offset && c.rot == null) setTimeout(() => autoAlign(true), 50);
    } catch (e) {
      console.warn('3D: falha a carregar ' + file, e);
      status.textContent = 'Não foi possível carregar ' + file + ' (' + String((e && e.message) || e).slice(0, 90) + ') — a usar o radar no chão.';
      radarFallback();
    }
  })();

  // ---------- Jogadores ----------
  const players = new Map();
  const roster = new Map();
  for (const f of D.fr.values()) for (const r of f) if (r.steamid != null && !roster.has(r.steamid)) roster.set(r.steamid, { name: r.name || String(r.steamid), team: r.team_num });
  sel.innerHTML = [...roster].sort((a, b) => (b[1].team - a[1].team) || String(a[1].name).localeCompare(String(b[1].name)))
    .map(([id, v]) => `<option value="${id}">${v.team == 2 ? '🟠' : '🔵'} ${String(v.name).replace(/</g, '&lt;')}</option>`).join('');
  let followId = sel.value || null;
  sel.onchange = () => { followId = sel.value; };

  const mkLabel = () => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sp.scale.set(120, 30, 1); sp.renderOrder = 10;
    return { sp, c, tex, txt: '' };
  };
  const setLabel = (L, text, color) => {
    const t = text + color; if (L.txt === t) return; L.txt = t;
    const g = L.c.getContext('2d'); g.clearRect(0, 0, 256, 64);
    g.fillStyle = 'rgba(11,14,20,.72)'; g.fillRect(0, 8, 256, 48);
    g.font = '600 26px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color;
    g.fillText(text, 128, 33); L.tex.needsUpdate = true;
  };
  const mkPlayer = r => {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: r.team_num == 2 ? 0xf08c00 : 0x4dabf7, roughness: .6 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 54, 14), mat); body.position.y = 27;
    const head = new THREE.Mesh(new THREE.SphereGeometry(10, 14, 10), mat); head.position.y = 62;
    const piv = new THREE.Group(); piv.position.y = 54;
    const gun = new THREE.Mesh(new THREE.BoxGeometry(34, 5, 5), new THREE.MeshStandardMaterial({ color: 0x222222 })); gun.position.x = 22;
    piv.add(gun);
    const L = mkLabel(); L.sp.position.y = 95;
    g.add(body, head, piv, L.sp);
    scene.add(g);
    body.userData.pid = head.userData.pid = gun.userData.pid = r.steamid;
    return { g, mat, piv, L, parts: [body, head, gun] };
  };

  let A = null, B = null, F = 0;
  const free = { x: 0, y: 1500, z: 0, yaw: 0, pit: 45, init: false };
  let mode = 'free', speedK = 1, upd = 0;
  const upd3 = () => {
    if (!A) return;
    const seen = new Set();
    const bm = new Map((B || A).map(r => [r.steamid, r]));
    let sx = 0, sz = 0, n = 0, my = -1e9;
    for (const r of A) {
      const q = bm.get(r.steamid) || r;
      const alive = r.health > 0;
      let p = players.get(r.steamid);
      if (!p) { p = mkPlayer(r); players.set(r.steamid, p); }
      seen.add(r.steamid);
      p.g.visible = alive && !(mode === 'follow' && r.steamid == followId);
      const X = r.X + (q.X - r.X) * F, Y = r.Y + (q.Y - r.Y) * F, Z = r.Z + (q.Z - r.Z) * F;
      const yaw = lerpAng(r.yaw || 0, q.yaw != null ? q.yaw : (r.yaw || 0), F);
      const pit = r.pitch != null ? r.pitch + ((q.pitch != null ? q.pitch : r.pitch) - r.pitch) * F : 0;
      p.g.position.set(X, Z, -Y);
      p.g.rotation.y = yaw * DEG;
      p.piv.rotation.z = -pit * DEG;
      p.mat.color.set(css(r.team_num));
      setLabel(p.L, (r.name || '') + '  ' + Math.max(0, r.health | 0), css(r.team_num));
      if (alive) { sx += X; sz += -Y; n++; my = Math.max(my, Z); }
      if (mode === 'follow' && r.steamid == followId && alive) {
        const eye = new THREE.Vector3(X, Z + 64, -Y);
        const y = yaw * DEG, pp = pit * DEG;
        cam.position.copy(eye);
        cam.lookAt(eye.x + Math.cos(pp) * Math.cos(y), eye.y - Math.sin(pp), eye.z - Math.cos(pp) * Math.sin(y));
      }
    }
    for (const [id, p] of players) if (!seen.has(id)) p.g.visible = false;
    if (!free.init && n) {
      free.init = true; free.x = sx / n; free.z = sz / n + 900; free.y = my + 1100; free.yaw = -90; free.pit = 55;
    }
  };

  // ---------- Controlos ----------
  const keys = new Set();
  const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '');
  const kd = e => { if (typing(e) || wrap.hidden) return; if (/^(KeyW|KeyA|KeyS|KeyD|KeyQ|KeyE|ShiftLeft|ShiftRight)$/.test(e.code)) { keys.add(e.code); e.preventDefault(); } };
  const ku = e => keys.delete(e.code);
  const bl = () => keys.clear();
  addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', bl);

  let drag = null;
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, mx: 0 }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY; drag.mx += Math.abs(dx) + Math.abs(dy);
    if (mode === 'free') { free.yaw -= dx * 0.2; free.pit = Math.max(-89, Math.min(89, free.pit + dy * 0.2)); }
  });
  cv.addEventListener('pointerup', e => {
    const moved = drag ? drag.mx : 99; drag = null;
    if (moved > 4) return;
    const r = cv.getBoundingClientRect(), m = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    const rc = new THREE.Raycaster(); rc.setFromCamera(m, cam);
    const hit = rc.intersectObjects([...players.values()].flatMap(p => p.g.visible ? p.parts : []), false)[0];
    if (hit) { followId = String(hit.object.userData.pid); sel.value = followId; setMode('follow'); }
  });
  cv.addEventListener('wheel', e => { e.preventDefault(); speedK = Math.max(0.1, Math.min(8, speedK * (e.deltaY < 0 ? 1.2 : 1 / 1.2))); }, { passive: false });

  const setMode = m => {
    mode = m;
    for (const b of wrap.querySelectorAll('[data-m]')) b.classList.toggle('on', b.dataset.m === m);
  };
  for (const b of wrap.querySelectorAll('[data-m]')) b.onclick = () => setMode(b.dataset.m);

  // ---------- Loop ----------
  let raf = 0, last = performance.now(), running = false;
  const tick = now => {
    if (!running) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (mode === 'free') {
      const y = free.yaw * DEG, p = free.pit * DEG;
      const d = new THREE.Vector3(Math.cos(p) * Math.cos(y), -Math.sin(p), -Math.cos(p) * Math.sin(y));
      const rt = new THREE.Vector3(-d.z, 0, d.x).normalize();
      const sp = 700 * speedK * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 4 : 1) * dt;
      if (keys.has('KeyW')) { free.x += d.x * sp; free.y += d.y * sp; free.z += d.z * sp; }
      if (keys.has('KeyS')) { free.x -= d.x * sp; free.y -= d.y * sp; free.z -= d.z * sp; }
      if (keys.has('KeyD')) { free.x += rt.x * sp; free.z += rt.z * sp; }
      if (keys.has('KeyA')) { free.x -= rt.x * sp; free.z -= rt.z * sp; }
      if (keys.has('KeyE')) free.y += sp;
      if (keys.has('KeyQ')) free.y -= sp;
      cam.position.set(free.x, free.y, free.z);
      cam.lookAt(free.x + d.x, free.y + d.y, free.z + d.z);
    }
    upd3();
    renderer.render(scene, cam);
    raf = requestAnimationFrame(tick);
  };

  return {
    start() { wrap.hidden = false; if (!running) { running = true; last = performance.now(); resize(); raf = requestAnimationFrame(tick); } },
    stop() { running = false; cancelAnimationFrame(raf); wrap.hidden = true; keys.clear(); },
    setFrame(a, b, f) { A = a; B = b; F = f; },
    destroy() {
      this.stop(); ro.disconnect();
      removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', bl);
      renderer.dispose(); wrap.remove();
    },
  };
}
