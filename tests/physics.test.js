'use strict';
// Headless physics & regression checks for ../index.html.
//
// Runs the game's real inline script under Node with real Three.js r128 (the
// version index.html loads from the CDN) and a stubbed DOM / WebGL renderer,
// then drives it frame by frame with real keydown/keyup events and a stubbed
// gamepad.
//
//   cd tests && npm install && npm test             # assert against ../index.html
//   node physics.test.js --compare path/to/old.html # side-by-side numbers
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const threeSrc = fs.readFileSync(require.resolve('three/build/three.min.js'), 'utf8');
const GAME = path.join(__dirname, '..', 'index.html');

// Exposes game internals (top-level let/const live in the script's scope).
const HOOK = `
;globalThis.__T = {
  get twins(){return twins}, get wisps(){return wisps}, get platforms(){return platforms},
  get zombies(){return zombies}, get state(){return state}, get active(){return active},
  get deaths(){return deaths}, get elapsed(){return elapsed},
  get allyOn(){return typeof allyOn !== 'undefined' && allyOn},
  get allyKills(){return typeof allyKills !== 'undefined' ? allyKills : 0},
  get allyDowns(){return typeof allyDowns !== 'undefined' ? allyDowns : 0},
  get allyWisps(){return typeof allyWisps !== 'undefined' ? allyWisps : null},
  get allyHorde(){return typeof allyHorde !== 'undefined' ? allyHorde : null},
  get lanterns(){return lanterns}, get hordeSlain(){return hordeSlain},
  get nav(){return typeof navigate !== 'undefined' ? navigate : null},
  get checkpoint(){return checkpoint},
  get optEasy(){return optEasy}, get optMute(){return optMute}, get optCalm(){return optCalm}, get tutDone(){return tutDone}, get enemies(){return enemies}, damageEnemy, bossSummon,
  navRoute, gapBest, navLinks, resetEnemy, v3: (x, y, z) => new THREE.Vector3(x, y, z),
  killZombie: (z, tw) => { z.hp = 1; damageEnemy(z, 9, tw || twins[active], 'slash'); },
  get score(){return score}, get combo(){return combo}, get hearts(){return hearts}, get bond(){return bond},
  get projs(){return projs}, fireProj, comboMult, trySlash, doBurst, swapTwin, addBond, hurt, PAD,
};`;

// seed: Math.random is made deterministic (zombie wandering and respawns use it).
function boot(htmlPath, seed = 1) {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  if (scripts.length !== 1) throw new Error('expected exactly one inline <script> in ' + htmlPath);
  const els = {};
  const el = id => els[id] || (els[id] = {
    id, style: {}, textContent: '', innerHTML: '',
    children: [], appendChild(c) { this.children.push(c); }, remove() {}, setAttribute() {}, addEventListener() {}, getContext: () => ctx2d, width: 0, height: 0,
    classList: { s: new Set(), add(c) { this.s.add(c); }, remove(c) { this.s.delete(c); }, toggle(c, f) { (f === undefined ? !this.s.has(c) : f) ? this.s.add(c) : this.s.delete(c); }, contains(c) { return this.s.has(c); } }
  });
  // Canvas 2D stub: every method is a no-op, gradients return themselves.
  const ctx2d = new Proxy({}, { get: (t, k) => k in t ? t[k] : (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 0 }) : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  const mkEl = () => ({ style: {}, width: 0, height: 0, children: [], getContext: () => ctx2d, addEventListener() {}, setAttribute() {}, appendChild(c) { this.children.push(c); }, remove() {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, textContent: '', innerHTML: '' });
  const listeners = {};
  let queue = [], pads = [];
  const sb = {
    console,
    innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
    setTimeout: () => 0, clearTimeout: () => {},
    requestAnimationFrame: cb => { queue.push(cb); return queue.length; },
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
    navigator: { getGamepads: () => pads },
    document: {
      getElementById: el,
      createElementNS: () => mkEl(),
      createElement: () => mkEl(),
      body: { appendChild() {}, classList: { add() {}, remove() {}, toggle() {} } },
    },
  };
  sb.window = sb; sb.self = sb;
  vm.createContext(sb);
  vm.runInContext(`(() => { let s = ${(seed >>> 0) || 1};
    Math.random = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  })();`, sb);
  vm.runInContext(threeSrc, sb, { filename: 'three.min.js' });
  vm.runInContext(`
    THREE.WebGLRenderer = function () { this.domElement = { style: {} }; this.shadowMap = {}; };
    THREE.WebGLRenderer.prototype.setPixelRatio = function () {};
    THREE.WebGLRenderer.prototype.setSize = function () {};
    THREE.WebGLRenderer.prototype.render = function () {};
  `, sb);
  vm.runInContext(scripts[0][1] + HOOK, sb, { filename: path.basename(htmlPath) });
  const T = sb.__T;
  let now = 1000;
  const g = {
    T, el,
    key(code, down) { for (const fn of listeners[down ? 'keydown' : 'keyup'] || []) fn({ code, preventDefault() {} }); },
    tap(code) { g.key(code, true); g.key(code, false); },
    frameMs(ms) { now += ms; const q = queue; queue = []; for (const cb of q) cb(now); },
    frame(fps) { g.frameMs(1000 / fps); },
    // Runs frames; after(i) is called after each frame and may return false to stop.
    run(sec, fps, after) {
      const n = Math.round(sec * fps);
      for (let i = 0; i < n; i++) { g.frame(fps); if (after && after(i) === false) return i + 1; }
      return n;
    },
    clearZombies() { for (const z of T.zombies) { z.alive = false; z.dying = false; z.respawnT = 1e9; z.group.visible = false; } },
    clearWisps() { for (const w of T.wisps) { w.alive = false; w.respawn = 1e9; w.mesh.visible = false; } },
    clearHazards() { g.clearZombies(); g.clearWisps(); },
    place(tw, x, y, z) {
      tw.pos.set(x, y, z); tw.vel.set(0, 0, 0); tw.standingOn = null; tw.onGround = false;
      if (tw.carry) tw.carry.set(0, 0, 0);
    },
    // Huge flat floor behind the spawn: away from the course and the evac pad win zone.
    addTestFloor() {
      T.platforms.push({ mesh: { position: { x: 0, y: 20, z: 1000 } }, x: 0, y: 20, z: 1000, w: 400, h: 1, d: 400,
        move: null, cx: 0, cz: 1000, lastX: 0, lastZ: 1000 });
    },
    setStick(ax, ay) { pads = [{ axes: [ax, ay, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) }]; },
    // Physics checks start with the ally AI off so the idle twin stays a plain
    // idle twin; ally checks pass { ally: true }. (Builds without the feature ignore KeyC.)
    start(opt) { g.tap('Enter'); if (T.allyOn !== !!(opt && opt.ally)) g.tap('KeyC'); },
  };
  return g;
}

// ----------------------------------------------------------- scenarios ----
const S = {};

S.jump = (file, fps) => {                       // full held jump from the spawn floor
  const g = boot(file); g.start(); g.clearHazards(); g.run(0.6, fps);
  const tw = g.T.twins[0], base = tw.pos.y;
  g.key('Space', true);
  let maxY = base, left = false;
  g.run(3, fps, () => { maxY = Math.max(maxY, tw.pos.y); if (!tw.onGround) left = true; else if (left) return false; });
  return maxY - base;
};
S.clock = (file, fps) => { const g = boot(file); g.start(); g.clearHazards(); g.run(10, fps); return g.T.elapsed; };
S.shortHop = file => {                          // ~60 ms tap
  const g = boot(file); g.start(); g.clearHazards(); g.run(0.6, 60);
  const tw = g.T.twins[0], base = tw.pos.y;
  g.key('Space', true); g.run(0.06, 60); g.key('Space', false);
  let maxY = tw.pos.y;
  g.run(1.5, 60, () => { maxY = Math.max(maxY, tw.pos.y); if (tw.onGround) return false; });
  return maxY - base;
};
S.buffered = file => {                          // tap already released when the buffered jump fires
  const g = boot(file); g.start(); g.clearHazards(); g.run(0.6, 60);
  const tw = g.T.twins[0], base = tw.pos.y;
  g.key('Space', true); g.run(0.2, 60); g.key('Space', false);
  g.run(2, 60, () => { if (tw.vel.y < 0) return false; });
  g.key('Space', true); g.run(0.15, 60); g.key('Space', false);
  g.run(3, 60, () => { if (tw.vel.y < 0 && (tw.pos.y - base) < -tw.vel.y * 0.08) { g.tap('Space'); return false; } });
  let fired = false, maxY = base;
  g.run(2, 60, () => { if (tw.vel.y > 0) fired = true; if (fired) { maxY = Math.max(maxY, tw.pos.y); if (tw.onGround) return false; } });
  return maxY - base;
};
S.dashJump = file => {                          // jump pressed right after a ground dash starts
  const g = boot(file); g.start(); g.clearHazards(); g.run(0.6, 60);
  const tw = g.T.twins[0], base = tw.pos.y;
  g.tap('ShiftLeft'); g.frame(60); g.key('Space', true);
  let maxY = base;
  g.run(1.2, 60, () => { maxY = Math.max(maxY, tw.pos.y); });
  return maxY - base;
};
S.neutralDash = file => {                       // dash left, run forward, stop, neutral dash
  const g = boot(file); g.start(); g.clearHazards(); g.run(0.6, 60);
  const tw = g.T.twins[0];
  g.key('KeyA', true); g.tap('ShiftLeft'); g.frame(60); g.key('KeyA', false); g.run(1.0, 60);
  g.key('KeyW', true); g.run(0.25, 60); g.key('KeyW', false); g.run(0.5, 60);
  const x0 = tw.pos.x, z0 = tw.pos.z, d0 = g.T.deaths;
  g.tap('ShiftLeft'); g.run(0.22, 60);
  const dx = tw.pos.x - x0, dz = tw.pos.z - z0;
  g.run(1.2, 60);
  return { dx, dz, died: g.T.deaths > d0 };
};
S.idleVoid = file => {                          // idle twin dropped into the void
  const g = boot(file); g.start(); g.clearHazards(); g.run(0.3, 60);
  const T = g.T, h0 = T.hearts, idle = T.twins[1];
  g.place(idle, 3.5, 5, -13.5);
  g.run(3, 60);
  return { deaths: T.deaths, hearts: T.hearts - h0, y: idle.pos.y };
};
S.idleWisp = file => {                          // idle twin placed inside a wisp
  const g = boot(file); g.start(); g.clearZombies(); g.run(0.3, 60);
  const T = g.T, h0 = T.hearts, w = T.wisps[2].mesh.position;
  g.place(T.twins[1], w.x, w.y, w.z);
  g.run(3, 60);
  return { deaths: T.deaths, lost: h0 - T.hearts };
};
S.victory = file => {                           // stand at the evac pad for 10 s after winning
  const g = boot(file); g.start(); g.run(0.3, 60);
  g.place(g.T.twins[0], 0, 0.9, -138.8);
  g.run(0.1, 60);
  const state = g.T.state, d0 = g.T.deaths;
  g.run(10, 60);
  return { state, deathsAfterWin: g.T.deaths - d0 };
};
S.dissolving = file => {                        // standing inside an already-slashed zombie
  const g = boot(file); g.start(); g.run(0.3, 60); g.clearWisps();
  const z = g.T.zombies[2], c = z.group.position, tw = g.T.twins[0];
  g.T.killZombie(z);
  g.place(tw, c.x, c.y + 0.9, c.z); tw.invuln = 0; tw.dashing = 0;
  g.run(0.2, 60);
  return g.T.deaths;
};
S.hordeSpawns = file => {                       // slay the horde repeatedly while standing in its spawn band
  const g = boot(file); g.start(); g.run(0.3, 60); g.clearWisps();
  const tw = g.T.twins[0];
  g.place(tw, 6.2, 0.9, -134);
  const horde = g.T.zombies.filter(z => z.horde), was = new Map(horde.map(z => [z, true]));
  let spawns = 0, inKillRange = 0;
  g.run(60, 60, () => {
    tw.invuln = 1e9; tw.pos.x = 6.2; tw.pos.z = -134;
    for (const z of horde) {
      const alive = z.alive && !z.dying;
      if (alive && !was.get(z)) {
        spawns++;
        if (Math.hypot(z.group.position.x - tw.pos.x, z.group.position.z - tw.pos.z) < 0.95) inKillRange++;
      }
      was.set(z, alive);
      if (alive) g.T.killZombie(z);
      if (!z.alive && !z.dying && z.respawnT > 0.1) z.respawnT = 0.05;
    }
  });
  return { spawns, inKillRange };
};
S.hud = file => {                               // swap to AKA, then restart
  const g = boot(file); g.start({ ally: true }); g.run(0.3, 60);
  g.tap('Tab'); g.run(0.3, 60); g.tap('KeyR'); g.run(0.1, 60);
  const tag = g.el('twinTag').innerHTML, m = /^<span[^>]*>(IKE|SHAY)<\/span>/.exec(tag);
  return { active: g.T.active === 0 ? 'IKE' : 'SHAY', hud: m ? m[1] : '(none)' };
};
S.moverHop = (file, axis) => {                   // straight-up full jump at peak platform speed
  const g = boot(file); g.start(); g.clearHazards(); g.run(0.3, 60);
  const p = g.T.platforms.find(q => q.move && q.move.axis === axis), tw = g.T.twins[0];
  g.place(tw, p.cx, p.y + 0.9, p.cz); g.run(0.4, 60);
  const off = () => p.move.axis === 'x' ? p.cx - p.x : p.cz - p.z;
  let prev = off();
  g.run(10, 60, () => { const o = off(); const cross = Math.sign(o) !== Math.sign(prev); prev = o; if (cross) return false; });
  const d0 = g.T.deaths;
  g.key('Space', true);
  let left = false, landedOn = null;
  g.run(2.5, 60, () => {
    if (g.T.deaths > d0) return false;
    if (!tw.onGround) left = true; else if (left) { landedOn = tw.standingOn; return false; }
  });
  return { backOnMover: landedOn === p, died: g.T.deaths > d0 };
};
S.longJump = (file, dbl) => {                   // running jump (optionally + double jump at the apex)
  const g = boot(file); g.start(); g.clearHazards(); g.addTestFloor(); g.run(0.3, 60);
  const tw = g.T.twins[0];
  g.place(tw, 0, 20.9, 1100); g.run(0.4, 60);
  g.key('KeyW', true); g.run(1.0, 60);
  const z0 = tw.pos.z, base = tw.pos.y;
  g.key('Space', true);
  let maxY = base, left = false, didDbl = false;
  g.run(4, 60, () => {
    maxY = Math.max(maxY, tw.pos.y);
    if (dbl && !didDbl && left && tw.vel.y <= 0) { g.key('Space', false); g.key('Space', true); didDbl = true; }
    if (!tw.onGround) left = true; else if (left) return false;
  });
  return { dist: z0 - tw.pos.z, apex: maxY - base };
};
S.hordeSpacing = file => {                      // closest pair after the horde chases for 10 s
  const g = boot(file); g.start(); g.run(0.3, 60); g.clearWisps();
  const tw = g.T.twins[0];
  g.place(tw, 0, 0.9, -131);
  g.run(10, 60, () => { tw.invuln = 1e9; });
  const h = g.T.zombies.filter(z => z.horde && z.alive && !z.dying).map(z => z.group.position);
  let min = Infinity;
  for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) min = Math.min(min, Math.hypot(h[i].x - h[j].x, h[i].z - h[j].z));
  return min;
};
S.stick = (file, ax, ay) => {                   // hold the stick for 1 s
  const g = boot(file); g.start(); g.clearHazards(); g.run(0.6, 60);
  const tw = g.T.twins[0], x0 = tw.pos.x, z0 = tw.pos.z;
  g.setStick(ax, ay); g.run(1.0, 60); g.setStick(0, 0);
  const dx = tw.pos.x - x0, dz = tw.pos.z - z0, dist = Math.hypot(dx, dz);
  return { dist, angleErr: dist > 1e-3 ? Math.abs(Math.atan2(dz, dx) - Math.atan2(ay, ax)) * 180 / Math.PI : null };
};
S.soak = (file, seconds, jitter) => {           // random input: no exceptions, no NaN
  const g = boot(file); g.start({ ally: true });
  let s = 12345; const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const codes = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'Tab', 'KeyC'];
  const held = new Set(); let nonFinite = 0;
  for (let i = 0; i < seconds * 60; i++) {
    if (rnd() < 0.08) { const c = codes[Math.floor(rnd() * codes.length)]; if (held.has(c)) { g.key(c, false); held.delete(c); } else { g.key(c, true); held.add(c); } }
    if (rnd() < 0.0015) g.tap('KeyR');
    g.frameMs(jitter ? 4 + rnd() * 120 : 1000 / 60);
    for (const tw of g.T.twins) if (![tw.pos.x, tw.pos.y, tw.pos.z, tw.vel.x, tw.vel.y, tw.vel.z].every(Number.isFinite)) nonFinite++;
  }
  return nonFinite;
};


// ------------------------------------------------------------ ally AI ----
// Leader dropped on each course platform in turn; seconds until the ally stands
// on it too, with no regroup (a regroup is the AI giving up and teleporting).
S.allyLegs = (file, hazards, seed, offset) => {
  const g = boot(file, seed); g.start({ ally: true });
  if (!hazards) g.clearHazards();
  g.run(0.5 + offset, 60);
  const T = g.T, L = T.twins[0], A = T.twins[1], out = [];
  let hits = 0, aiDowns = 0, wasDown = false;
  for (let k = 1; k <= 17; k++) {
    const p = T.platforms[k], d0 = T.allyDowns;
    g.place(L, p.cx, p.y + 0.9, p.cz); L.invuln = 1e9;   // invulnerable from the first frame (a floater can sit on the drop point)
    let ok = false;
    const n = g.run(20, 60, () => {
      L.invuln = 1e9;
      if (A.ai.down > 0 && !wasDown) { if (A.ai.why === 'hit' || A.ai.why === 'void') hits++; else aiDowns++; }   // damage vs the AI giving up
      wasDown = A.ai.down > 0;
      if (A.standingOn === p) { ok = true; return false; }
    });
    out.push({ k, ok, secs: n / 60, downs: T.allyDowns - d0 });
  }
  return { out, deaths: T.deaths, kills: T.allyKills, downs: T.allyDowns, hits, aiDowns };
};
// Leader stands (invulnerable) among the wandering start-zone zombies for 20 s.
S.allyFight = (file, ally) => {
  const g = boot(file, 3); g.start({ ally }); g.clearWisps(); g.run(0.3, 60);
  const L = g.T.twins[0];
  g.place(L, 0, 0.9, -1.5); g.run(0.3, 60);
  const slain0 = g.T.zombies.filter(z => !z.alive || z.dying).length;
  let slain = 0;
  g.run(20, 60, () => { L.invuln = 1e9; });
  return { kills: g.T.allyKills, downs: g.T.allyDowns, deaths: g.T.deaths };
};
// Leader (invulnerable) in the horde's yard for 20 s: how much of the horde does the ally cut down?
S.allyHorde = (file, ally) => {
  const g = boot(file, 5); g.start({ ally }); g.clearWisps(); g.run(0.3, 60);
  const T = g.T, L = T.twins[0], A = T.twins[1];
  g.place(L, 0, 0.9, -131); g.place(A, 1.2, 0.9, -130); g.run(0.3, 60);
  g.run(20, 60, () => { L.invuln = 1e9; });
  return { kills: T.allyKills, downs: T.allyDowns, deaths: T.deaths };
};
// A hit or fall costs the ally nothing: it re-forms by the leader, no death.
S.allyDown = file => {
  const g = boot(file, 2); g.start({ ally: true }); g.clearHazards(); g.run(0.3, 60);
  const T = g.T, L = T.twins[0], A = T.twins[1];
  g.place(L, 0, 1.0, -10); g.run(0.5, 60);
  g.place(A, 3.5, -9, -13.5);                   // already below the course, over the void
  const d0 = T.deaths, a0 = T.allyDowns;
  g.run(3, 60);
  return { deaths: T.deaths - d0, downs: T.allyDowns - a0, near: A.pos.distanceTo(L.pos), standing: !!A.standingOn };
};
S.allyOff = file => {                           // C turns it off: the idle twin just stands
  const g = boot(file); g.start({ ally: true }); g.clearHazards(); g.run(0.3, 60);
  const T = g.T, L = T.twins[0], A = T.twins[1];
  g.tap('KeyC'); g.run(0.2, 60);
  const off = !T.allyOn, tag = g.el('twinTag').innerHTML;
  g.place(L, 0, 0.9, -10); g.run(0.2, 60);
  const x0 = A.pos.x, z0 = A.pos.z;
  g.run(3, 60);
  return { off, hint: /ALLY/.test(tag), moved: Math.hypot(A.pos.x - x0, A.pos.z - z0) };
};
S.allySwap = file => {                          // swap bodies mid-course: the new ally carries on
  const g = boot(file, 4); g.start({ ally: true }); g.clearHazards(); g.run(0.3, 60);
  const T = g.T, d0 = T.deaths;
  g.place(T.twins[0], 0, 0.9, -10); g.run(1.5, 60);
  g.tap('Tab'); g.run(0.3, 60);
  const L = T.twins[T.active], A = T.twins[1 - T.active];
  g.place(L, 0, 1.55, -17); g.run(3, 60);
  return { active: T.active, deaths: T.deaths - d0, near: A.pos.distanceTo(L.pos) };
};
// The ally lights lanterns too, and its lantern is your respawn point — but the
// respawn point never moves back along the course, and a dissolved ally lights
// nothing.
S.allyLantern = file => {
  const g = boot(file, 6); g.start({ ally: true }); g.clearHazards(); g.run(0.3, 60);
  const T = g.T, L = T.twins[0], A = T.twins[1], lt = T.lanterns;
  const at = (tw, l) => { g.place(tw, l.pos.x, l.pos.y + 0.9, l.pos.z + 0.8); g.run(0.1, 60); };
  at(A, lt[0]);                                  // ally reaches lantern 1 on its own
  const lit0 = lt[0].lit, cp0 = T.checkpoint.z;
  g.place(L, 3.5, -9, -13.5); g.run(1.5, 60);    // you fall: back at the ally's lantern
  const respawnZ = L.pos.z;
  at(L, lt[2]);                                  // you light lantern 3...
  at(A, lt[1]);                                  // ...then the ally lights lantern 2, behind you
  const cpAfter = T.checkpoint.z;
  A.ai.down = 5; g.place(A, lt[3].pos.x, lt[3].pos.y + 0.9, lt[3].pos.z); g.run(0.1, 60);
  return { lit0, cp0, want0: lt[0].pos.z + 0.8, respawnZ, lit1: lt[1].lit, cpAfter, want2: lt[2].pos.z + 0.8, downLit: lt[3].lit, deaths: T.deaths };
};
// Win screen: the ally's kills are its share of the wisp and horde totals.
S.allyShare = file => {
  const g = boot(file, 5); g.start({ ally: true }); g.clearWisps(); g.run(0.3, 60);
  const T = g.T, L = T.twins[0], A = T.twins[1];
  g.place(L, 0, 0.9, -131); g.place(A, 1.2, 0.9, -130); g.run(0.3, 60);
  g.run(12, 60, () => { L.invuln = 1e9; });
  const mine = T.zombies.find(z => z.alive && !z.dying);
  if (mine) T.killZombie(mine);                  // one of the horde slain by you
  g.place(L, 0, 0.9, -138.8); g.run(0.2, 60);
  const stats = g.el('winStats').innerHTML.replace(/<br>/g, ' · ').replace(/<[^>]+>/g, '');
  const m = /SLAIN (\d+) \((\d+) BY ALLY\)/.exec(stats);
  return { won: T.state === 'won', line: m ? m[0] : stats, total: m ? +m[1] : null, byAlly: m ? +m[2] : null,
    hordeSlain: T.hordeSlain, allyHorde: T.allyHorde, allyWisps: T.allyWisps, allyKills: T.allyKills };
};
// Swap into the ally right after it ran flat out to catch up: you must get the
// plain run speed, not the ally's catch-up boost.
S.swapSpeed = file => {
  const g = boot(file); g.start({ ally: true }); g.clearHazards(); g.addTestFloor(); g.run(0.3, 60);
  const T = g.T;
  g.place(T.twins[0], 0, 20.9, 1100); g.place(T.twins[1], 0, 20.9, 1120); g.run(0.5, 60);
  T.twins[1].ctl.boost = 1.4;                    // as the ally's last step left it
  g.tap('Tab'); g.run(0.1, 60);
  const tw = T.twins[T.active];
  let top = 0;
  g.key('KeyW', true); g.run(1.5, 60, () => { top = Math.max(top, Math.hypot(tw.vel.x, tw.vel.z)); }); g.key('KeyW', false);
  return { active: T.active, top };
};
// A scripted (invulnerable) player runs the real course with the same navigation
// the ally uses, but through the real controls (stick, jump key); the ally has to
// keep up the whole way. Returns whether the player reached the evac pad and where
// the ally was at the end.
S.botRun = (file, ally, seed) => {
  const g = boot(file, seed); g.start({ ally });
  const T = g.T, L = () => T.twins[T.active];
  const ai = { down: 0, downT: 1, hop: null, go: false, prevGap: Infinity, aim: { x: 0, z: 0 }, farT: 0, stuckT: 0, stuckOn: null, brakeT: 0, why: '', mode: '', goal: null, holdUntil: 0 };
  const out = { x: 0, z: 0, hold: false, press: false };
  const goal = T.platforms[17];
  let held = false, wasPlat = null, t = 0, gapSum = 0, gapMax = 0, n = 0;
  const limit = 240 * 60;
  for (let f = 0; f < limit && T.state === 'playing'; f++) {
    const tw = L(); tw.invuln = 1e9;
    if (tw.standingOn || !wasPlat) wasPlat = tw.standingOn || wasPlat;
    T.nav(tw, goal, 0, -140, ai, out);
    const m = Math.hypot(out.x, out.z), sm = m > 0.01 ? 0.22 + 0.78 * Math.min(1, m) : 0;
    g.setStick(m > 0.01 ? out.x / m * sm : 0, m > 0.01 ? out.z / m * sm : 0);
    if (out.hold !== held) { g.key('Space', out.hold); held = out.hold; }
    if (out.press) { g.key('Space', false); g.key('Space', true); }
    g.frame(60); t += 1 / 60;
    const gp = T.twins[1 - T.active].pos.distanceTo(tw.pos); gapSum += gp; gapMax = Math.max(gapMax, gp); n++;
  }
  const A = T.twins[1 - T.active];
  return { won: T.state === 'won', secs: T.elapsed, deaths: T.deaths, kills: T.allyKills, downs: T.allyDowns, gap: A.pos.distanceTo(L().pos), meanGap: gapSum / n, maxGap: gapMax };
};

// ------------------------------------------------------- combat (Ike & Shay) ----
// Revive one enemy at (x, z) on the spawn road and pin it there (no wandering).
function pin(g, e, x, z) {
  g.T.resetEnemy(e); e.group.position.set(x, e.plat.y, z); e.bounds = { x0: x, x1: x, z0: z, z1: z }; e.aggro = 0.1; e.horde = false;
}
function combatBoot(seed) {
  const g = boot('../index.html', seed); g.start(); g.clearHazards(); g.run(0.3, 60);
  const T = g.T, a = T.twins[0], b = T.twins[1];
  g.place(a, 0, 0.85, 4); g.place(b, 3.5, 0.85, 4.6); a.facingY = 0; b.facingY = 0; g.run(0.3, 60);
  return { g, T, a, b };
}
S.slashKill = file => {
  const { g, T, a } = combatBoot(21);
  const e = T.zombies[0]; pin(g, e, 0, 2.4);              // 1.6 m ahead (forward is -z)
  g.tap('KeyK'); g.run(0.6, 60);
  return { dead: !e.alive || e.dying, score: T.score, combo: T.combo, bond: T.bond, hearts: T.hearts };
};
S.tagIn = file => {                                       // kill one, swap, the free tag-in slash kills the next and keeps the combo
  const { g, T, a, b } = combatBoot(22);
  const e1 = T.zombies[0], e2 = T.zombies[1]; pin(g, e1, 0, 2.4);
  g.tap('KeyK'); g.run(0.6, 60);
  const c1 = T.combo; g.place(a, -4, 0.85, 4); g.place(b, 0, 0.85, 4.6); pin(g, e2, 0, 3.2);   // Ike steps aside, Shay takes the next zombie
  g.tap('Tab'); g.run(0.6, 60);
  return { c1, combo: T.combo, active: T.active, e2dead: !e2.alive || e2.dying };
};
S.burst = file => {
  const { g, T, a } = combatBoot(23);
  const near = T.zombies.slice(0, 3); near.forEach((e, i) => pin(g, e, -2 + i * 2, 0.5));
  const early = T.bond; g.tap('KeyE'); g.run(0.3, 60);    // not full yet: nothing happens
  const noop = near.every(e => e.alive && !e.dying) && T.bond === early;
  T.addBond(100); g.tap('KeyE'); g.run(0.9, 60);
  return { noop, bond: T.bond, killed: near.filter(e => !e.alive || e.dying).length };
};
S.parry = file => {                                       // slash a spit projectile out of the air
  const { g, T, a } = combatBoot(24);
  T.fireProj(T.v3(0, a.pos.y, -3), T.v3(0, a.pos.y, 4));
  const pr = T.projs.find(q => q.on), h0 = T.hearts, b0 = T.bond;
  g.run(1, 60, () => { if (pr.m.position.distanceTo(a.pos) < 2.4) return false; });
  g.tap('KeyK'); g.run(0.8, 60);
  return { cleared: !pr.on, hearts: T.hearts - h0, bond: T.bond - b0 };
};
S.contact = file => {                                     // contact costs a heart, three hearts = a down
  const { g, T, a } = combatBoot(25);
  const e = T.zombies[0]; pin(g, e, 0, 4.2); a.invuln = 0; g.run(0.1, 60);
  const one = T.hearts, inv = a.invuln > 0;
  let deaths = 0;
  for (let i = 0; i < 2; i++) { a.invuln = 0; T.hurt(a, null); }
  return { one, inv, hearts: T.hearts, deaths: T.deaths };
};
S.brute = file => {                                       // winds up for ~0.75 s; a slash inside the wind-up is a parry
  const { g, T, a } = combatBoot(26);
  const e = T.zombies.find(z => z.type === 'brute'); pin(g, e, 0, 2.2); e.state = 'wind'; e.windT = 0.75;
  g.run(0.2, 60); const wound = e.state === 'wind'; g.tap('KeyK'); g.run(0.5, 60);
  return { wound, dead: !e.alive || e.dying, hearts: T.hearts, bond: T.bond };
};

// ------------------------------------------------------- polish pass checks ----
S.screamer = file => {                                     // a shriek alerts the neighbours
  const { g, T, a } = combatBoot(31);
  const sc = T.zombies.find(z => z.type === 'screamer'), other = T.zombies[0];
  g.place(T.twins[1], -4, 0.85, 6);
  pin(g, sc, 0, -3.2); sc.aggro = 8; sc.plat = T.platforms[0]; pin(g, other, 3, -1); sc.atkCd = 0; sc.state = 'walk';
  let alerted = false; g.run(3, 60, () => { a.invuln = 1e9; if (other.alertT > 0) { alerted = true; return false; } });
  return { alerted, hearts: T.hearts };
};
S.boss = file => {
  const { g, T, a } = combatBoot(32);
  const e = T.zombies.find(z => z.type === 'boss'); const hp0 = e.T.hp;
  pin(g, e, 0, -2); e.plat = T.platforms[0]; e.aggro = 0.1;
  let hits = 0; while (e.hp > hp0 / 2 + 1) { T.damageEnemy(e, 1, a, 'slash'); e.stun = 0; hits++; }
  const before = e.enraged; T.damageEnemy(e, 1, a, 'slash');   // crosses half: enrage
  const enraged = e.enraged, hpMid = e.hp;
  const horde = T.zombies.filter(z => z.horde); const alive0 = horde.filter(z => z.alive).length;
  T.damageEnemy(e, 99, a, 'burst'); g.run(4, 60, () => { a.invuln = 1e9; });
  return { hp0, before, enraged, hpMid, hordeWoken: horde.filter(z => z.respawnT < 1e8 || z.alive).length - alive0, dead: !e.alive, stays: e.respawnT > 1e8 };
};
S.easyMode = file => { const g = boot(file); g.tap('KeyG'); g.tap('Enter'); return { hearts: g.T.hearts, easy: g.T.optEasy, max: g.T.hearts }; };
S.mute = file => { const g = boot(file); g.tap('KeyM'); const on = g.T.optMute; g.tap('KeyV'); const calm = g.T.optCalm; g.tap('KeyM'); return { on, calm, off: !g.T.optMute }; };
S.tutorial = file => { const { g, T, a } = combatBoot(33); const before = !!T.tutDone.slash; g.tap('KeyK'); g.run(0.3, 60); return { before, after: !!T.tutDone.slash }; };
S.slashBuffer = file => {                                   // a press just before the swing is ready still fires
  const { g, T, a } = combatBoot(34);
  g.tap('KeyK'); const id1 = a.cutId; g.run(0.3, 60); g.tap('KeyK'); g.run(0.5, 60);
  return { fired: a.cutId > id1 };
};

// ---------------------------------------------------------- assertions ----
// Original build (before the physics pass) for the reach floor: running jump
// 6.39 m / apex 2.55 m, with double jump 10.52 m / apex 4.52 m.
const CHECKS = [
  ['jump height is frame-rate independent (30-240 fps, < 5 cm spread)', f => {
    const a = [30, 60, 144, 240].map(fps => S.jump(f, fps));
    return { ok: Math.max(...a) - Math.min(...a) < 0.05 && Math.min(...a) > 2.5, got: a.map(v => v.toFixed(3)).join(' / ') + ' m' };
  }],
  ['no slow motion at 20 fps (game clock keeps real time)', f => { const t = S.clock(f, 20); return { ok: t > 9.9, got: t.toFixed(2) + ' s of 10' }; }],
  ['tapping jump gives a short hop', f => { const h = S.shortHop(f), full = S.jump(f, 60); return { ok: h < 0.6 * full, got: h.toFixed(2) + ' m vs full ' + full.toFixed(2) + ' m' }; }],
  ['a buffered tap (already released) still gets the full jump', f => { const h = S.buffered(f); return { ok: h > 2.45, got: h.toFixed(2) + ' m' }; }],
  ['jump pressed mid-dash becomes a dash-jump (no hover, not wasted)', f => { const h = S.dashJump(f); return { ok: h > 2.4, got: h.toFixed(2) + ' m' }; }],
  ['neutral dash follows facing, not the last dash', f => { const r = S.neutralDash(f); return { ok: r.dz < -3 && Math.abs(r.dx) < 0.5 && !r.died, got: `dx ${r.dx.toFixed(2)} dz ${r.dz.toFixed(2)} died ${r.died}` }; }],
  ['idle twin falling into the void is recovered beside you (no death loop)', f => { const r = S.idleVoid(f); return { ok: r.y > -12 && r.deaths <= 1 && r.hearts >= -1, got: JSON.stringify(r) }; }],
  ['idle twin touching a floater costs exactly one heart (no hit loop)', f => { const r = S.idleWisp(f); return { ok: r.lost === 1 && r.deaths === 0, got: JSON.stringify(r) }; }],
  ['no deaths on the victory screen', f => { const r = S.victory(f); return { ok: r.state === 'won' && r.deathsAfterWin === 0, got: `${r.state}, +${r.deathsAfterWin} deaths` }; }],
  ['a dissolving (slashed) zombie cannot kill', f => { const d = S.dissolving(f); return { ok: d === 0, got: d + ' deaths' }; }],
  ['horde never respawns inside kill range of a twin', f => { const r = S.hordeSpawns(f); return { ok: r.spawns > 100 && r.inKillRange === 0, got: `${r.inKillRange} of ${r.spawns} spawns` }; }],
  ['HUD names the twin in control after a restart', f => { const r = S.hud(f); return { ok: r.hud === r.active, got: `active ${r.active}, HUD ${r.hud}` }; }],
  ['hop on the X mover lands back on it', f => { const r = S.moverHop(f, 'x'); return { ok: r.backOnMover && !r.died, got: JSON.stringify(r) }; }],
  ['hop on the Z mover lands back on it', f => { const r = S.moverHop(f, 'z'); return { ok: r.backOnMover && !r.died, got: JSON.stringify(r) }; }],
  ['running jump reach >= original (6.39 m, apex 2.55 m)', f => { const r = S.longJump(f, false); return { ok: r.dist >= 6.39 && r.apex >= 2.54, got: `${r.dist.toFixed(2)} m, apex ${r.apex.toFixed(2)} m` }; }],
  ['double-jump reach >= original (10.52 m, apex 4.52 m)', f => { const r = S.longJump(f, true); return { ok: r.dist >= 10.52 && r.apex >= 4.5, got: `${r.dist.toFixed(2)} m, apex ${r.apex.toFixed(2)} m` }; }],
  ['horde keeps its spacing instead of stacking', f => { const d = S.hordeSpacing(f); return { ok: d > 0.6, got: 'closest pair ' + d.toFixed(2) + ' m' }; }],
  ['gentle stick diagonal moves, along the true angle', f => { const r = S.stick(f, 0.2, -0.2); return { ok: r.dist > 0.2 && r.angleErr < 1, got: `${r.dist.toFixed(2)} m, ${r.angleErr === null ? '-' : r.angleErr.toFixed(1)} deg off` }; }],
  ['near-axis stick keeps its angle (no snap)', f => { const r = S.stick(f, 0.6, -0.2); return { ok: r.angleErr !== null && r.angleErr < 1, got: `${r.angleErr === null ? '-' : r.angleErr.toFixed(1)} deg off` }; }],
  ['ally on by default, C toggles it, HUD shows it', f => { const g = boot(f); g.tap('Enter'); const on = g.T.allyOn, tag = g.el('twinTag').innerHTML; return { ok: on && /ALLY AI/.test(tag), got: `on ${on}, HUD ${/ALLY AI/.test(tag)}` }; }],
  ['ally walks the whole course leg by leg with no regroup (hazards off)', f => {
    const r = S.allyLegs(f, false, 7, 0), bad = r.out.filter(o => !o.ok || o.downs || o.secs > 6), slow = Math.max(...r.out.map(o => o.secs));
    return { ok: bad.length === 0, got: `${r.out.filter(o => o.ok).length}/17 legs, slowest ${slow.toFixed(1)} s, ${r.downs} regroups` };
  }],
  ['ally keeps up with live hazards: always arrives, no deaths, rarely regroups', f => {
    let legs = 0, ok = 0, hits = 0, aiDowns = 0, deaths = 0, runs = 6;
    for (let i = 0; i < runs; i++) { const r = S.allyLegs(f, true, 7 + i, i * 0.37); legs += r.out.length; ok += r.out.filter(o => o.ok).length; hits += r.hits; aiDowns += r.aiDowns; deaths += r.deaths; }
    // A hit dissolves the ally by design (live hazards bite); the AI itself giving up (fall / far / stuck) must stay rare.
    return { ok: ok === legs && deaths === 0 && aiDowns <= runs, got: `${ok}/${legs} legs, ${deaths} deaths, ${hits} hit-dissolves, ${aiDowns} AI regroups in ${runs} runs` };
  }],
  ['ally fights: slashes the start-zone zombies, and an idle twin does not', f => {
    const a = S.allyFight(f, true), b = S.allyFight(f, false);
    return { ok: a.kills >= 3 && a.deaths === 0 && b.kills === 0, got: `ally ${a.kills} kills / ${a.downs} downs; off ${b.kills} kills` };
  }],
  ['ally cuts into the horde', f => { const r = S.allyHorde(f, true); return { ok: r.kills >= 10 && r.deaths === 0, got: `${r.kills} kills, ${r.downs} downs, ${r.deaths} deaths` }; }],
  ['ally falling in the void re-forms beside you: no death', f => { const r = S.allyDown(f); return { ok: r.deaths === 0 && r.downs === 1 && r.near < 4 && r.standing, got: `${r.deaths} deaths, ${r.downs} downs, ${r.near.toFixed(1)} m away` }; }],
  ['C turns the ally off: the idle twin stands still', f => { const r = S.allyOff(f); return { ok: r.off && !r.hint && r.moved < 0.3, got: `off ${r.off}, HUD ally ${r.hint}, moved ${r.moved.toFixed(2)} m` }; }],
  ['swapping bodies mid-course: the new ally keeps up', f => { const r = S.allySwap(f); return { ok: r.active === 1 && r.deaths === 0 && r.near < 4, got: `active ${r.active}, ${r.deaths} deaths, ${r.near.toFixed(1)} m apart` }; }],
  ['an ally keeps up with a player running the whole course', f => {
    const runs = [11, 12, 13].map(seed => S.botRun(f, true, seed));
    const won = runs.filter(r => r.won).length, meanGap = runs.reduce((n, r) => n + r.meanGap, 0) / runs.length, maxGap = Math.max(...runs.map(r => r.maxGap)), downs = runs.reduce((n, r) => n + r.downs, 0), kills = runs.reduce((n, r) => n + r.kills, 0);
    return { ok: won === runs.length && meanGap < 11 && maxGap < 40 && downs <= 9 && kills >= 10, got: `${won}/3 runs reach the evac pad (${runs.map(r => r.secs.toFixed(0)).join('/')} s), ally ${meanGap.toFixed(1)} m away on average (max ${maxGap.toFixed(0)}), ${kills} ally kills, ${downs} regroups` };
  }],
  ['the ally lights lanterns; the respawn point only moves forward', f => {
    const r = S.allyLantern(f);
    const ok = r.lit0 && Math.abs(r.cp0 - r.want0) < 0.01 && Math.abs(r.respawnZ - r.want0) < 1.5 && r.lit1 && Math.abs(r.cpAfter - r.want2) < 0.01 && !r.downLit;
    return { ok, got: `ally lit 1: ${r.lit0}, you respawn at z ${r.respawnZ.toFixed(1)} (lantern ${r.want0.toFixed(1)}); ally lit 2 behind you: ${r.lit1}, respawn stays at ${r.cpAfter.toFixed(1)}; dissolved ally lit 4: ${r.downLit}` };
  }],
  ['win screen shows the ally\'s share of the kills', f => {
    const r = S.allyShare(f);
    const ok = r.won && r.allyHorde > 0 && r.byAlly === r.allyKills && r.total === r.hordeSlain && r.total > r.byAlly && r.allyKills === r.allyHorde + r.allyWisps;
    return { ok, got: r.line + `; ally kills ${r.allyKills} = ${r.allyHorde} horde + ${r.allyWisps} wisps` };
  }],
  ['swapping into the ally gives you the plain run speed', f => { const r = S.swapSpeed(f); return { ok: r.active === 1 && r.top > 7.5 && r.top < 8.05, got: `top speed ${r.top.toFixed(2)} m/s (run 8)` }; }],
  ['slash kills a zombie in the cone: score, combo, bond', f => { const r = S.slashKill(f); return { ok: r.dead && r.score >= 100 && r.combo === 1 && r.bond >= 10 && r.hearts === 3, got: JSON.stringify(r) }; }],
  ['tag-in: swapping gives a free slash and keeps the combo', f => { const r = S.tagIn(f); return { ok: r.c1 === 1 && r.active === 1 && r.e2dead && r.combo === 2, got: JSON.stringify(r) }; }],
  ['bond burst needs a full meter, spends it, and clears nearby zombies', f => { const r = S.burst(f); return { ok: r.noop && r.bond <= 30 && r.killed === 3, got: JSON.stringify(r) }; }],
  ['slashing a spit projectile parries it (no damage, bond up)', f => { const r = S.parry(f); return { ok: r.cleared && r.hearts === 0 && r.bond > 0, got: JSON.stringify(r) }; }],
  ['hearts: a hit costs one, the third is a down that refills them', f => { const r = S.contact(f); return { ok: r.one === 2 && r.inv && r.hearts === 3 && r.deaths === 1, got: JSON.stringify(r) }; }],
  ['brute wind-up can be parried by slashing into it', f => { const r = S.brute(f); return { ok: r.wound && r.dead && r.hearts === 3 && r.bond >= 20, got: JSON.stringify(r) }; }],
  ['screamer shriek alerts nearby zombies', f => { const r = S.screamer(f); return { ok: r.alerted, got: JSON.stringify(r) }; }],
  ['boss enrages at half health, summons the horde, dies for good', f => { const r = S.boss(f); return { ok: !r.before && r.enraged && r.hpMid <= r.hp0 / 2 && r.hordeWoken >= 1 && r.dead && r.stays, got: JSON.stringify(r) }; }],
  ['easy assist gives five hearts', f => { const r = S.easyMode(f); return { ok: r.easy && r.hearts === 5, got: JSON.stringify(r) }; }],
  ['M mutes and V toggles calm fx', f => { const r = S.mute(f); return { ok: r.on && r.calm && r.off, got: JSON.stringify(r) }; }],
  ['tutorial prompt is one-shot per action (slash)', f => { const r = S.tutorial(f); return { ok: !r.before && r.after, got: JSON.stringify(r) }; }],
  ['a slash pressed just before recovery ends is buffered', f => { const r = S.slashBuffer(f); return { ok: r.fired, got: JSON.stringify(r) }; }],
  ['soak: 120 s random input @60fps, all finite', f => { const n = S.soak(f, 120, false); return { ok: n === 0, got: n + ' non-finite samples' }; }],
  ['soak: 120 s random input, jittery 4-124 ms frames, all finite', f => { const n = S.soak(f, 120, true); return { ok: n === 0, got: n + ' non-finite samples' }; }],
];

function main() {
  const args = process.argv.slice(2);
  const ci = args.indexOf('--compare');
  const other = ci >= 0 ? args[ci + 1] : null;
  let failed = 0;
  for (const [name, fn] of CHECKS) {
    let res;
    try { res = fn(GAME); } catch (e) { res = { ok: false, got: 'EXCEPTION ' + (e && e.stack || e) }; }
    if (!res.ok) failed++;
    let line = `${res.ok ? 'PASS' : 'FAIL'}  ${name.padEnd(66)} ${res.got}`;
    if (other) {
      let o;
      try { o = fn(other); } catch (e) { o = { ok: false, got: 'EXCEPTION ' + (e && e.message) }; }
      line += `\n      vs ${path.basename(other)}: ${o.ok ? 'pass' : 'FAIL'}  ${o.got}`;
    }
    console.log(line);
  }
  console.log(`\n${CHECKS.length - failed}/${CHECKS.length} checks passed`);
  process.exitCode = failed ? 1 : 0;
}
if (require.main === module) main();
module.exports = { boot, S };
