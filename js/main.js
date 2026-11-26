'use strict';
/* SCRAPJACK - input, screens, state machine, main loop */
(function () {
  const W = VR.W, H = VR.H, C = VR.core, A = VR.audio, S = VR.SPR, text = VR.text;
  const cv = document.getElementById('game'), g = cv.getContext('2d');
  const params = new URLSearchParams(location.search);
  const DBG = { god: params.get('god') === '1', bot: params.get('bot') === '1' };
  C.opts.god = DBG.god;

  /* ---------------------------------------------------------------- high scores */
  const SKEY = 'scrapjack.scores.v1';
  const DEFAULTS = [['RUS', 60000], ['GUT', 45000], ['MAG', 32000], ['PEG', 22000], ['BIL', 15000], ['NED', 9000], ['SAL', 5000], ['OLD', 2000]];
  function loadScores() {
    try { const j = JSON.parse(localStorage.getItem(SKEY)); if (Array.isArray(j) && j.length) return j.slice(0, 8); } catch (e) {}
    return DEFAULTS.map(d => ({ n: d[0], s: d[1], r: 'CPU' }));
  }
  let scores = loadScores();
  const saveScores = () => { try { localStorage.setItem(SKEY, JSON.stringify(scores)); } catch (e) {} };
  const qualifies = s => s > 0 && (scores.length < 8 || s > scores[scores.length - 1].s);
  function insertScore(n, s, r) {
    const entry = { n: n, s: s, r: r }; scores.push(entry); scores.sort((a, b) => b.s - a.s); scores = scores.slice(0, 8); saveScores();
    return scores.indexOf(entry);
  }

  /* ---------------------------------------------------------------- scaling (safe-area aware) */
  function safeInsets() {
    const cs = getComputedStyle(document.documentElement);
    const n = v => parseFloat(cs.getPropertyValue(v)) || 0;
    return { t: n('--sai-t'), r: n('--sai-r'), b: n('--sai-b'), l: n('--sai-l') };
  }
  function availBox() {
    const inv = safeInsets();
    return { w: Math.max(1, innerWidth - inv.l - inv.r), h: Math.max(1, innerHeight - inv.t - inv.b) };
  }
  function isPortrait() { return innerHeight > innerWidth * 1.08; }
  function resize() {
    const box = availBox();
    let s = Math.floor(Math.min(box.w / W, box.h / H));
    if (s < 1) s = Math.min(box.w / W, box.h / H);
    cv.style.width = (W * s) + 'px'; cv.style.height = (H * s) + 'px'; VR.scale = s;
    if (typeof syncRotatePrompt === 'function') syncRotatePrompt();
  }
  addEventListener('resize', resize);
  addEventListener('orientationchange', () => setTimeout(resize, 80));
  if (window.visualViewport) visualViewport.addEventListener('resize', resize);

  /* ---------------------------------------------------------------- input */
  const MAP = {
    left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
    fire: ['Space', 'KeyJ'], bomb: ['KeyK', 'KeyB'], pause: ['KeyP', 'Escape'], confirm: ['Enter', 'Space', 'KeyJ'], back: ['Escape']
  };
  const keys = {}, hit = {}; let typed = [], padState = {}, prev = {};
  const BLOCK = { ArrowLeft: 1, ArrowRight: 1, ArrowUp: 1, ArrowDown: 1, Space: 1 };
  addEventListener('keydown', e => {
    if (BLOCK[e.code]) e.preventDefault();
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!keys[e.code]) hit[e.code] = true;
    keys[e.code] = true;
    A.resume();
    if (!e.repeat) {
      if (/^[a-zA-Z0-9]$/.test(e.key)) typed.push(e.key.toUpperCase());
      else if (e.key === 'Backspace') typed.push('BS');
    }
    if (e.code === 'KeyF' && !e.repeat) { try { if (!document.fullscreenElement) document.documentElement.requestFullscreen(); else document.exitFullscreen(); } catch (x) {} }
    if (e.code === 'KeyM' && !e.repeat) { A.toggleMute(); }
  });
  addEventListener('keyup', e => { keys[e.code] = false; });
  function unlockAudio() { A.resume(); }
  addEventListener('pointerdown', () => { unlockAudio(); cv.focus(); tryFullscreen(); });
  addEventListener('touchstart', unlockAudio, { passive: true, capture: true });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (state === 'play' && !paused) setPause(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play' && !paused) setPause(true); });
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('gesturestart', e => e.preventDefault());
  addEventListener('gesturechange', e => e.preventDefault());
  document.addEventListener('touchmove', e => { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
  /* block iOS double-tap zoom on the canvas */
  let lastTapAt = 0;
  cv.addEventListener('touchend', e => {
    const now = performance.now();
    if (now - lastTapAt < 350) e.preventDefault();
    lastTapAt = now;
  }, { passive: false });

  function pollPad() {
    padState = {};
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0, b = i => p.buttons[i] && p.buttons[i].pressed;
      if (ax < -0.4 || b(14)) padState.left = true; if (ax > 0.4 || b(15)) padState.right = true;
      if (ay < -0.4 || b(12)) padState.up = true; if (ay > 0.4 || b(13)) padState.down = true;
      if (b(0) || b(2) || b(7)) { padState.fire = true; padState.confirm = true; }
      if (b(1) || b(3) || b(4) || b(5)) padState.bomb = true;
      if (b(9)) padState.pause = true;
      if (b(8)) padState.back = true;
    }
  }
  const act = {};
  function computeAct() {
    const T = touch, joyOn = T.joy.active, dead = 0.32;
    const auto = T.enabled && T.autoFire && state === 'play' && !paused && !rotateBlocks();
    for (const n in MAP) {
      let h = !!padState[n], p = false;
      for (const k of MAP[n]) { if (keys[k]) h = true; if (hit[k]) p = true; }
      if (n === 'left' && joyOn && T.joy.nx < -dead) h = true;
      if (n === 'right' && joyOn && T.joy.nx > dead) h = true;
      if (n === 'up' && joyOn && T.joy.ny < -dead) h = true;
      if (n === 'down' && joyOn && T.joy.ny > dead) h = true;
      if (n === 'fire' && (T.fireHeld || auto)) h = true;
      if (n === 'bomb' && T.bombHeld) h = true;
      p = p || (h && !prev[n]);
      if (n === 'bomb' && T.bombP) p = true;
      if (n === 'pause' && T.pauseP) p = true;
      if (n === 'confirm' && T.confirmP) { h = true; p = true; }
      if (n === 'back' && T.backP) { h = true; p = true; }
      if (n === 'up' && T.upP) p = true;
      if (n === 'down' && T.downP) p = true;
      if (n === 'left' && T.leftP) p = true;
      if (n === 'right' && T.rightP) p = true;
      act[n] = h; act[n + 'P'] = p; prev[n] = h;
    }
  }
  const enterConfirm = () => hit.Enter || hit.Space || (padState.confirm && !prevPadConfirm);
  let prevPadConfirm = false;


  /* ---------------------------------------------------------------- touch / phone */
  const touch = {
    forced: params.get('touch') === '1',
    seen: false,
    enabled: false,
    autoFire: true,
    pointers: {},
    joy: { active: false, id: null, cx: 44, cy: 142, kx: 44, ky: 142, nx: 0, ny: 0 },
    fireHeld: false, bombHeld: false, bombP: false, pauseP: false,
    confirmP: false, backP: false, upP: false, downP: false, leftP: false, rightP: false,
    ignorePortrait: false, askedFS: false
  };
  try { if (localStorage.getItem('scrapjack.autofire') === '0') touch.autoFire = false; } catch (e) {}
  function coarsePointer() {
    try { return !!(window.matchMedia && matchMedia('(pointer: coarse)').matches); } catch (e) { return false; }
  }
  function detectTouch() {
    return touch.forced || touch.seen || coarsePointer() || (('ontouchstart' in window) && (navigator.maxTouchPoints || 0) > 0);
  }
  function refreshTouchFlag() { touch.enabled = detectTouch(); }
  refreshTouchFlag();
  function setAutoFire(v) {
    touch.autoFire = !!v;
    try { localStorage.setItem('scrapjack.autofire', touch.autoFire ? '1' : '0'); } catch (e) {}
  }
  function rotateBlocks() {
    return touch.enabled && isPortrait() && !touch.ignorePortrait;
  }
  function syncRotatePrompt() {
    const el = document.getElementById('rotate');
    if (!el) return;
    refreshTouchFlag();
    if (touch.enabled && isPortrait() && !touch.ignorePortrait) el.removeAttribute('hidden');
    else el.setAttribute('hidden', '');
  }
  const anywayBtn = document.getElementById('play-anyway');
  if (anywayBtn) anywayBtn.addEventListener('click', ev => {
    ev.preventDefault(); ev.stopPropagation();
    touch.ignorePortrait = true; unlockAudio(); syncRotatePrompt(); tryFullscreen();
  });
  addEventListener('orientationchange', () => { if (!isPortrait()) touch.ignorePortrait = false; });
  addEventListener('resize', () => { if (!isPortrait()) touch.ignorePortrait = false; });

  let askedFS = false;
  function tryFullscreen() {
    if (askedFS || touch.askedFS) return;
    if (isPortrait()) return;
    const de = document.documentElement;
    const fn = de.requestFullscreen || de.webkitRequestFullscreen || de.webkitRequestFullScreen;
    if (!fn) return;
    askedFS = touch.askedFS = true;
    try { const r = fn.call(de); if (r && r.catch) r.catch(() => {}); } catch (e) {}
  }

  const JOY_R = 28, FIRE = { x: 292, y: 140, r: 22 }, BOMB = { x: 248, y: 106, r: 16 };
  const PAUSEB = { x: 308, y: 26, r: 10 }, AUTOB = { x: 248, y: 162, r: 12 };
  const JOY_HOME = { x: 44, y: 142 };

  let hits = [];
  function hitbox(id, x, y, w, h, data) { hits.push({ id: id, x: x, y: y, w: w, h: h, data: data }); }
  function hitAt(x, y) {
    for (let i = hits.length - 1; i >= 0; i--) {
      const b = hits[i]; if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) return b;
    }
    return null;
  }
  function inCirc(px, py, c) { const dx = px - c.x, dy = py - c.y; return dx * dx + dy * dy <= c.r * c.r; }
  function toGame(ev) {
    const r = cv.getBoundingClientRect();
    if (!r.width || !r.height) return { x: 0, y: 0 };
    return { x: (ev.clientX - r.left) / r.width * W, y: (ev.clientY - r.top) / r.height * H };
  }

  function startJoy(id, x, y) {
    const j = touch.joy;
    j.active = true; j.id = id;
    j.cx = VR.clamp(x, JOY_R + 2, W * 0.48 - 2); j.cy = VR.clamp(y, 16 + JOY_R, H - 2 - JOY_R);
    j.kx = j.cx; j.ky = j.cy; j.nx = 0; j.ny = 0;
  }
  function moveJoy(x, y) {
    const j = touch.joy, dx = x - j.cx, dy = y - j.cy, d = Math.hypot(dx, dy) || 0;
    const cl = d > JOY_R ? JOY_R / d : 1;
    j.kx = j.cx + dx * cl; j.ky = j.cy + dy * cl;
    j.nx = (j.kx - j.cx) / JOY_R; j.ny = (j.ky - j.cy) / JOY_R;
  }
  function endJoy() { const j = touch.joy; j.active = false; j.id = null; j.nx = 0; j.ny = 0; j.kx = j.cx; j.ky = j.cy; }

  function handleMenuTap(gx, gy) {
    if (rotateBlocks()) return;
    const b = hitAt(gx, gy);
    if (state === 'title') {
      if (b && b.id === 'menu') { sel = b.data; touch.confirmP = true; }
      return;
    }
    if (state === 'help' || state === 'scores') { touch.confirmP = true; return; }
    if (state === 'intro' || state === 'levelclear' || state === 'gameover' || state === 'victory') { touch.confirmP = true; return; }
    if (state === 'entername') {
      if (b) {
        if (b.id === 'letter') { enter.pos = b.data; A.sfx('select'); }
        else if (b.id === 'cell') {
          enter.letters[enter.pos] = b.data;
          if (enter.pos < 2) enter.pos++;
          A.sfx('select');
        } else if (b.id === 'cycle') {
          const d = b.data; /* {i, dir} */
          enter.pos = d.i;
          enter.letters[d.i] = (enter.letters[d.i] + d.dir + 26) % 26;
          A.sfx('select');
        } else if (b.id === 'ok') { touch.confirmP = true; enter._forceSubmit = true; }
      }
      return;
    }
    if (state === 'play' && paused) {
      if (b && b.id === 'menu') { sel = b.data; touch.confirmP = true; }
      return;
    }
  }

  function onPointerDown(ev) {
    if (ev.pointerType === 'touch' || ev.pointerType === 'pen') { touch.seen = true; refreshTouchFlag(); }
    unlockAudio(); cv.focus();
    if (rotateBlocks()) return;
    if (ev.pointerType !== 'mouse') tryFullscreen();
    const p = toGame(ev), id = ev.pointerId;
    touch.pointers[id] = { x: p.x, y: p.y, role: 'none' };
    try { cv.setPointerCapture(id); } catch (e) {}

    if (state === 'play' && !paused && touch.enabled) {
      if (inCirc(p.x, p.y, PAUSEB)) { touch.pauseP = true; touch.pointers[id].role = 'pause'; ev.preventDefault(); return; }
      if (inCirc(p.x, p.y, AUTOB)) { setAutoFire(!touch.autoFire); A.sfx('select'); touch.pointers[id].role = 'auto'; ev.preventDefault(); return; }
      if (inCirc(p.x, p.y, FIRE)) { touch.fireHeld = true; touch.pointers[id].role = 'fire'; ev.preventDefault(); return; }
      if (inCirc(p.x, p.y, BOMB)) { touch.bombHeld = true; touch.bombP = true; touch.pointers[id].role = 'bomb'; ev.preventDefault(); return; }
      if (p.x < W * 0.52) { startJoy(id, p.x, p.y); touch.pointers[id].role = 'joy'; ev.preventDefault(); return; }
    }
    if (!(state === 'play' && !paused)) handleMenuTap(p.x, p.y);
    ev.preventDefault();
  }
  function onPointerMove(ev) {
    const rec = touch.pointers[ev.pointerId]; if (!rec) return;
    const p = toGame(ev); rec.x = p.x; rec.y = p.y;
    if (rec.role === 'joy' && touch.joy.id === ev.pointerId) moveJoy(p.x, p.y);
  }
  function onPointerUp(ev) {
    const rec = touch.pointers[ev.pointerId];
    if (!rec) return;
    if (rec.role === 'joy') endJoy();
    if (rec.role === 'fire') {
      touch.fireHeld = Object.keys(touch.pointers).some(k => +k !== ev.pointerId && touch.pointers[k].role === 'fire');
    }
    if (rec.role === 'bomb') touch.bombHeld = false;
    delete touch.pointers[ev.pointerId];
    try { cv.releasePointerCapture(ev.pointerId); } catch (e) {}
  }
  cv.addEventListener('pointerdown', onPointerDown);
  cv.addEventListener('pointermove', onPointerMove);
  cv.addEventListener('pointerup', onPointerUp);
  cv.addEventListener('pointercancel', onPointerUp);
  cv.addEventListener('lostpointercapture', ev => { if (touch.pointers[ev.pointerId]) onPointerUp(ev); });

  function drawCircle(g, x, y, r, fill, stroke, sw) {
    x = Math.round(x); y = Math.round(y); r = Math.round(r);
    if (fill) {
      g.fillStyle = fill;
      for (let yy = -r; yy <= r; yy++) {
        const w = Math.floor(Math.sqrt(r * r - yy * yy));
        g.fillRect(x - w, y + yy, w * 2 + 1, 1);
      }
    }
    if (stroke) VR.ring(g, x, y, r, stroke, sw || 1);
  }
  function drawTouchPads(g) {
    if (!touch.enabled || state !== 'play' || paused) return;
    const a = 0.55;
    g.save();
    // pause
    drawCircle(g, PAUSEB.x, PAUSEB.y, PAUSEB.r, 'rgba(13,11,20,0.45)', 'rgba(169,177,196,0.85)', 1);
    g.fillStyle = 'rgba(244,241,232,0.9)';
    g.fillRect(PAUSEB.x - 4, PAUSEB.y - 5, 3, 10);
    g.fillRect(PAUSEB.x + 1, PAUSEB.y - 5, 3, 10);
    // bomb
    drawCircle(g, BOMB.x, BOMB.y, BOMB.r, touch.bombHeld ? 'rgba(232,67,63,0.55)' : 'rgba(13,11,20,0.45)', 'rgba(232,67,63,0.9)', 1);
    text(g, 'B', BOMB.x, BOMB.y - 3, '#ffd93b', 2, 'center');
    // fire
    const fireOn = touch.fireHeld || touch.autoFire;
    drawCircle(g, FIRE.x, FIRE.y, FIRE.r, fireOn ? 'rgba(71,230,224,0.40)' : 'rgba(13,11,20,0.45)', 'rgba(71,230,224,0.95)', 1);
    text(g, 'FIRE', FIRE.x, FIRE.y - 3, '#fff', 1, 'center');
    // auto
    drawCircle(g, AUTOB.x, AUTOB.y, AUTOB.r, touch.autoFire ? 'rgba(255,217,59,0.35)' : 'rgba(13,11,20,0.45)', touch.autoFire ? '#ffd93b' : 'rgba(169,177,196,0.7)', 1);
    text(g, 'A', AUTOB.x, AUTOB.y - 3, touch.autoFire ? '#ffd93b' : '#a9b1c4', 1, 'center');
    // joystick
    const j = touch.joy, cx = j.active ? j.cx : JOY_HOME.x, cy = j.active ? j.cy : JOY_HOME.y;
    const well = j.active ? 'rgba(71,230,224,0.28)' : 'rgba(169,177,196,0.18)';
    drawCircle(g, cx, cy, JOY_R, well, j.active ? 'rgba(71,230,224,0.85)' : 'rgba(169,177,196,0.55)', 1);
    if (j.active) drawCircle(g, j.kx, j.ky, 10, 'rgba(244,241,232,0.55)', '#fff', 1);
    else text(g, 'STEER', cx, cy - 3, 'rgba(169,177,196,0.8)', 1, 'center');
    g.restore();
    void a;
  }

  function clearTouchPulses() {
    touch.bombP = touch.pauseP = touch.confirmP = touch.backP = false;
    touch.upP = touch.downP = touch.leftP = touch.rightP = false;
  }

  /* ---------------------------------------------------------------- state */
  let state = 'title', st = 0, sel = 0, paused = false, psel = 0, time = 0;
  let titleSel = 0, intro = null, enter = null, lcData = null, vicData = null, goReturn = 'title', resultTag = '';
  function go(s) {
    state = s; st = 0; sel = s === 'title' ? titleSel : 0; paused = false;
    A.music({ title: 'title', intro: 'title', help: 'title', scores: 'title', entername: 'title', levelclear: '', gameover: 'gameover', victory: 'victory' }[s] || A.current());
  }
  function setPause(p) {
    paused = p; psel = 0; A.sfx('pause');
    if (p) { setTimeout(() => A.suspend(), 80); } else A.resume();
  }
  function startGame(opts) {
    opts = opts || {};
    C.newRun({ lives: opts.lives, bombs: opts.bombs, power: opts.power });
    C.startLevel(opts.level || 0, { freshWeapon: true, t: opts.t, boss: opts.boss, power: opts.power });
    state = 'play'; st = 0; paused = false; resultTag = '';
  }
  function levelDone() {
    const G = C.G, P = C.P, s = C.stats, i = C.lvIdx;
    if (i >= VR.LEVELS.length - 1) { // victory
      const bl = G.lives * 10000, bb = G.bombs * 1000, win = 25000;
      C.addScore(bl + bb + win); resultTag = 'WIN';
      vicData = { lives: bl, bombs: bb, win: win, st: 0, kills: G.kills };
      go('victory'); vicData.model = true; return;
    }
    const noHit = s.hits === 0 ? 5000 : 0, bomb = G.bombs * 1000, hull = P.hp * 500, clear = 5000;
    C.addScore(clear + noHit + bomb + hull);
    lcData = { i: i, kills: s.kills, hits: s.hits, clear: clear, noHit: noHit, bomb: bomb, hull: hull, time: s.time };
    go('levelclear');
  }
  function afterRun() { // game over or victory finished
    if (qualifies(C.G.score)) { enter = { letters: [0, 0, 0], pos: 0, score: C.G.score, tag: resultTag === 'WIN' ? 'CLEAR' : 'LV' + (C.lvIdx + 1) }; go('entername'); }
    else go('scores');
  }

  /* ---------------------------------------------------------------- bot (debug autopilot) */
  function botAct() {
    const P = C.P, a = { left: 0, right: 0, up: 0, down: 0, fire: 1, bombP: 0 };
    let ty = 90, bd = 1e9;
    for (const e of C.E) if (e.x > P.x && e.x < W + 5 && !e.dead) { const d = e.x - P.x; if (d < bd) { bd = d; ty = e.y; } }
    let dodge = 0;
    for (const b of C.EB) if (b.x > P.x - 8 && b.x < P.x + 64 && Math.abs(b.y - P.y) < 11) dodge += P.y >= b.y ? 1 : -1;
    if (dodge) { if (dodge > 0 && P.y < H - 12) a.down = 1; else if (P.y > 22) a.up = 1; else a.down = 1; }
    else if (Math.abs(ty - P.y) > 3) { if (ty > P.y) a.down = 1; else a.up = 1; }
    if (P.x < 40) a.right = 1; else if (P.x > 56) a.left = 1;
    if (C.G.bombs > 0 && P.hp <= 1 && C.EB.length > 12) a.bombP = 1;
    return a;
  }

  /* ---------------------------------------------------------------- per-state update */
  const MENU = ['START GAME', 'HOW TO PLAY', 'HIGH SCORES', 'SOUND'];
  function menuNav(n) {
    if (act.upP) { sel = (sel + n - 1) % n; A.sfx('select'); }
    if (act.downP) { sel = (sel + 1) % n; A.sfx('select'); }
  }
  const tstars = []; { const R = VR.rng(9); for (let i = 0; i < 90; i++) tstars.push({ x: R() * W, y: R() * H, s: 6 + R() * 60, c: R() < 0.2 ? '#fff' : R() < 0.5 ? '#9ad8c4' : '#6f5a96' }); }

  function update(dt) {
    time += dt; st += dt;
    for (const s of tstars) { s.x -= s.s * dt; if (s.x < 0) s.x += W; }
    if (state === 'title') {
      menuNav(4);
      if (act.confirmP) {
        A.sfx('confirm'); titleSel = sel;
        if (sel === 0) { intro = { n: 0, skipped: false }; go('intro'); }
        else if (sel === 1) go('help');
        else if (sel === 2) go('scores');
        else if (sel === 3) { A.toggleMute(); }
      }
    } else if (state === 'help' || state === 'scores') {
      if (act.confirmP || act.backP || act.pauseP) { A.sfx('back'); go('title'); }
    } else if (state === 'intro') {
      const total = introText().total;
      intro.n += dt * 55;
      if (act.confirmP || act.fireP) {
        if (intro.n < total) intro.n = total + 1; else { A.sfx('confirm'); startGame({}); }
      }
      if (act.backP) go('title');
    } else if (state === 'play') updatePlay(dt);
    else if (state === 'levelclear') {
      if (st > 2.2 && (act.confirmP || act.fireP)) { A.sfx('confirm'); C.startLevel(C.lvIdx + 1, {}); state = 'play'; st = 0; }
    } else if (state === 'gameover') {
      if (st > 1.8 && (act.confirmP || act.fireP)) afterRun();
    } else if (state === 'victory') {
      vicData.st += dt; C.update(dt, { left: 0, right: 0, up: 0, down: 0, fire: 0 });
      if (st > 4 && (act.confirmP || act.fireP)) afterRun();
    } else if (state === 'entername') updateEnter(dt);
    // clear edge buffers
    hit.Enter = hit.Space = false;
  }
  function updatePlay(dt) {
    if (paused) {
      if (act.pauseP) { setPause(false); return; }
      const nPause = touch.enabled ? 4 : 3;
      if (sel >= nPause) sel = 0;
      menuNav(nPause);
      if (act.confirmP) {
        if (sel === 0) setPause(false);
        else if (sel === 1) A.toggleMute();
        else if (touch.enabled && sel === 2) setAutoFire(!touch.autoFire);
        else { A.resume(); go('title'); }
      }
      return;
    }
    if (act.pauseP) { setPause(true); return; }
    C.update(dt, DBG.bot ? botAct() : act);
    if (C.G.lives <= 0 && C.P.dead <= 0) { resultTag = 'LOSE'; go('gameover'); }
    else if (C.done) levelDone();
  }
  function updateEnter(dt) {
    const e = enter, L = e.letters;
    while (typed.length) {
      const k = typed.shift();
      if (k === 'BS') { if (e.pos > 0) { e.pos--; } continue; }
      if (/^[A-Z]$/.test(k)) { L[e.pos] = k.charCodeAt(0) - 65; if (e.pos < 2) e.pos++; A.sfx('select'); }
      else if (/^[0-9]$/.test(k)) { /* digits ignored for initials */ }
    }
    if (act.upP) { L[e.pos] = (L[e.pos] + 1) % 26; A.sfx('select'); }
    if (act.downP) { L[e.pos] = (L[e.pos] + 25) % 26; A.sfx('select'); }
    if (act.leftP && e.pos > 0) { e.pos--; A.sfx('select'); }
    if (act.rightP && e.pos < 2) { e.pos++; A.sfx('select'); }
    const conf = hit.Enter || hit.Space || (padState.confirm && !prevPadConfirm) || touch.confirmP;
    if (conf) {
      const submit = e._forceSubmit || hit.Enter || e.pos >= 2;
      e._forceSubmit = false;
      if (!submit) { e.pos++; A.sfx('select'); }
      else { A.sfx('confirm'); e.idx = insertScore(L.map(n => String.fromCharCode(65 + n)).join(''), e.score, e.tag); e.done = true; go('scores'); }
    }
  }

  /* ---------------------------------------------------------------- drawing helpers */
  function stars(gg) { gg.fillStyle = '#0b0614'; gg.fillRect(0, 0, W, H); for (const s of tstars) { gg.fillStyle = s.c; gg.fillRect(Math.round(s.x), Math.round(s.y), s.s > 40 ? 2 : 1, 1); } }
  function center(str, y, col, sc, sh) { text(g, str, W / 2, y, col, sc || 1, 'center', sh === undefined ? '#0d0b14' : sh); }
  function blink(rate) { return ((time * (rate || 2)) | 0) % 2 === 0; }
  function logo(y) {
    const str = 'SCRAPJACK', sc = 6;
    for (const o of [[-1, 0], [1, 0], [0, -1], [0, 1], [2, 2], [3, 3]]) text(g, str, W / 2 + o[0], y + o[1], '#0d0b14', sc, 'center');
    text(g, str, W / 2, y, '#ffd93b', sc, 'center');
    g.save(); g.beginPath(); g.rect(0, y + 17, W, 20); g.clip(); text(g, str, W / 2, y, '#ff7a2e', sc, 'center'); g.restore();
    g.save(); g.beginPath(); g.rect(0, y + 26, W, 10); g.clip(); text(g, str, W / 2, y, '#e8433f', sc, 'center'); g.restore();
  }
  function flame(x, y) { const f = ((time * 30) | 0) % 2; g.fillStyle = '#ff9a2e'; g.fillRect(Math.round(x) - 12 - f, Math.round(y) - 1, 4 + f, 3); g.fillStyle = '#ffd93b'; g.fillRect(Math.round(x) - 10, Math.round(y), 2, 1); }

  function drawTitle() {
    stars(g);
    logo(26);
    center('THE GREAT MODEL HEIST', 66, '#47e6e0', 2);
    // chase scene
    const px = 70 + Math.sin(time * 1.2) * 6, py = (touch.enabled ? 86 : 98) + Math.sin(time * 2) * 3;
    flame(px, py); C.spr(g, S.player, px, py);
    for (let i = 0; i < 3; i++) { const x = 200 + i * 28 - ((time * 20 + i * 40) % 20), y = 98 + Math.sin(time * 3 + i) * 5 + (i - 1) * 10; C.spr(g, [S.dart, S.scout, S.drone][i], x, y); }
    for (let i = 0; i < 4; i++) { const bx = ((time * 160 + i * 70) % 220) + 80; g.fillStyle = '#47e6e0'; g.fillRect(Math.round(bx), Math.round(py), 5, 1); }
    // menu (taller rows on touch)
    const items = MENU.map((m, i) => i === 3 ? 'SOUND: ' + (A.isMuted() ? 'OFF' : 'ON') : m);
    const rowH = touch.enabled ? 14 : 11, y0 = touch.enabled ? 108 : 116;
    items.forEach((m, i) => {
      const y = y0 + i * rowH, on = i === sel;
      text(g, (on ? '> ' : '  ') + m + (on ? ' <' : '  '), W / 2, y, on ? '#ffd93b' : '#a9b1c4', 1, 'center', '#0d0b14');
      hitbox('menu', 50, y - 3, 220, rowH, i);
    });
    text(g, 'HI ' + C.pad(scores[0].s, 8), W / 2, 6, '#ffd93b', 1, 'center', '#0d0b14');
    if (touch.enabled) {
      center('TAP A MENU ITEM', 168, '#5d667c', 1);
    } else {
      center('UP/DOWN + SPACE OR ENTER', 163, '#5d667c', 1);
      center('ARROWS/WASD MOVE  SPACE/J FIRE  K/B BOMB  P PAUSE', 171, '#5d667c', 1);
    }
  }
  function introText() {
    const lines = []; let total = 0;
    VR.STORY.intro.forEach(p => { VR.wrap(p, 68).forEach((l, i, a) => { lines.push({ t: l, gap: i === a.length - 1 }); total += l.length; }); });
    return { lines: lines, total: total };
  }
  function drawIntro() {
    stars(g);
    const it = introText(), n = Math.floor(intro.n);
    // stage: the model on its shelf, then a pirate cruiser takes it
    const theftAt = it.lines.slice(0, 0).length; void theftAt;
    let before = 0, theftChars = 0; VR.STORY.intro.forEach((p, i) => { if (i < 3) theftChars += VR.wrap(p, 68).join('').length; });
    const stolen = n > theftChars + 20, tt = stolen ? Math.min(3, (n - theftChars - 20) / 40) : 0;
    g.fillStyle = '#343a50'; g.fillRect(100, 52, 120, 2); g.fillStyle = '#5d667c'; g.fillRect(100, 54, 120, 1);
    let mx = 160, my = 44;
    if (stolen) { mx = 160 + Math.max(0, tt - 1) * 130 * 0 - Math.max(0, tt - 1.6) * 160; my = 44; }
    if (stolen) {
      const sx = 160 + (1 - Math.min(1, tt / 1.5)) * 200 - Math.max(0, tt - 1.6) * 160;
      g.drawImage(S.overdue.c, Math.round(sx - 22), 10, 44, 30);
      mx = sx; my = 46;
    }
    g.save(); g.translate(Math.round(mx), my); g.scale(3, 3); g.drawImage(S.model.c, -S.model.w / 2, -S.model.h / 2 + (stolen ? 0 : 0)); g.restore();
    if (!stolen) text(g, 'OLD FAITHFUL', 160, 58, '#a9b1c4', 1, 'center');
    let y = 64, rem = n;
    for (const l of it.lines) {
      const s = l.t.slice(0, Math.max(0, Math.min(l.t.length, rem))); rem -= l.t.length;
      text(g, s, 20, y, '#f4f1e8', 1, 'left', '#0d0b14'); y += 7 + (l.gap ? 4 : 0);
      if (rem <= 0) break;
    }
    const launch = touch.enabled ? 'TAP TO LAUNCH' : 'PRESS FIRE TO LAUNCH';
    const skip = touch.enabled ? 'TAP TO SKIP' : 'FIRE: SKIP';
    if (n >= it.total && blink(2)) center(launch, 171, '#ffd93b', 1);
    else if (n < it.total) text(g, skip, W - 6, 172, '#5d667c', 1, 'right');
  }
  function drawHelp() {
    stars(g);
    center('HOW TO PLAY', 6, '#ffd93b', 2);
    if (touch.enabled) {
      text(g, 'TOUCH', 14, 22, '#ffd93b');
      const tc = [['LEFT SIDE', 'DRAG ANYWHERE TO STEER'], ['FIRE BUTTON', 'HOLD TO SHOOT'], ['A BUTTON', 'TOGGLE AUTO-FIRE'], ['B BUTTON', 'BOMB'], ['PAUSE BUTTON', 'PAUSE THE GAME']];
      tc.forEach((r, i) => { text(g, r[0], 14, 32 + i * 9, '#47e6e0'); text(g, r[1], 120, 32 + i * 9, '#fff'); });
      text(g, 'KEYS: ARROWS/WASD MOVE  SPACE/J FIRE  K/B BOMB  P PAUSE  M MUTE', 14, 80, '#5d667c');
      const pk = [['P', 'WEAPON UP, TO LEVEL 4'], ['S', 'REPAIR ONE HULL PIP'], ['B', 'EXTRA BOMB, MAX 5'], ['U', 'EXTRA LIFE']];
      text(g, 'PICKUPS', 14, 92, '#ffd93b');
      pk.forEach((p, i) => { C.spr(g, S.pickups[p[0]], 20, 106 + i * 11); text(g, p[1], 30, 104 + i * 11, '#fff'); });
      C.spr(g, S.coin, 20, 150); text(g, 'COIN: +250', 30, 148, '#fff');
      text(g, 'TIPS', 170, 92, '#ffd93b');
      ['CHAIN KILLS FOR UP TO X8.', 'A HIT RESETS IT AND YOUR GUN.', 'BOMBS CLEAR BULLETS, HURT ALL.', 'ONLY YOUR SHIP CENTRE IS HIT.', 'SLAG BELT > VERDIGRIS REACH >', 'THE DEAD CROWN. GOOD LUCK.'].forEach((t, i) => text(g, t, 170, 104 + i * 9, i > 3 ? '#47e6e0' : '#a9b1c4'));
      if (blink(2)) center('TAP TO RETURN', 170, '#ffd93b', 1);
    } else {
      const rows = [['MOVE', 'ARROWS OR WASD'], ['FIRE (HOLD)', 'SPACE OR J'], ['BOMB', 'K OR B'], ['PAUSE', 'P OR ESC'], ['SOUND / FULLSCREEN', 'M / F'], ['GAMEPAD', 'STICK/PAD MOVE, A FIRE, B BOMB, START']];
      rows.forEach((r, i) => { text(g, r[0], 14, 28 + i * 9, '#47e6e0'); text(g, r[1], 120, 28 + i * 9, '#fff'); });
      const pk = [['P', 'WEAPON UP, UP TO 4 LEVELS'], ['S', 'REPAIR ONE HULL PIP'], ['B', 'EXTRA BOMB, MAX 5'], ['U', 'EXTRA LIFE']];
      text(g, 'PICKUPS', 14, 86, '#ffd93b');
      pk.forEach((p, i) => { C.spr(g, S.pickups[p[0]], 20, 100 + i * 12); text(g, p[1], 30, 98 + i * 12, '#fff'); });
      C.spr(g, S.coin, 20, 148); text(g, 'COIN: +250 POINTS', 30, 146, '#fff');
      text(g, 'TIPS', 170, 86, '#ffd93b');
      ['CHAIN KILLS FOR UP TO X8 SCORE.', 'A HIT RESETS IT, LOWERS YOUR GUN.', 'BOMBS CLEAR BULLETS, HURT ALL.', 'ONLY YOUR SHIP\'S CENTRE IS HIT.', 'SLAG BELT > VERDIGRIS REACH >', 'THE DEAD CROWN. GOOD LUCK.'].forEach((t, i) => text(g, t, 170, 98 + i * 9 + (i > 3 ? 4 : 0), i > 3 ? '#47e6e0' : '#a9b1c4'));
      if (blink(2)) center('PRESS FIRE OR ESC TO RETURN', 170, '#ffd93b', 1);
    }
  }
  function drawScores() {
    stars(g);
    center('HIGH SCORES', 12, '#ffd93b', 2);
    scores.forEach((s, i) => {
      const y = 38 + i * 15, mine = enter && enter.done && enter.idx === i, col = mine && blink(4) ? '#fff' : i === 0 ? '#ffd93b' : mine ? '#47e6e0' : '#a9b1c4';
      text(g, (i + 1) + '.', 70, y, col, 1, 'right'); text(g, s.n, 82, y, col, 1); text(g, C.pad(s.s, 8), 160, y, col, 1); text(g, s.r || '', 230, y, '#5d667c', 1);
    });
    if (blink(2)) center(touch.enabled ? 'TAP TO RETURN' : 'PRESS FIRE', 164, '#ffd93b', 1);
  }
  function drawEnter() {
    stars(g);
    const e = enter;
    if (touch.enabled) {
      center('NEW HIGH SCORE!', 6, '#ffd93b', 2);
      center('YOUR SCORE ' + C.pad(e.score, 8), 22, '#fff', 1);
      for (let i = 0; i < 3; i++) {
        const x = 108 + i * 40, ch = String.fromCharCode(65 + e.letters[i]), on = i === e.pos;
        text(g, '^', x + 4, 34, on ? '#ffd93b' : '#5d667c', 1);
        hitbox('cycle', x - 4, 32, 24, 12, { i: i, dir: 1 });
        text(g, ch, x, 44, on ? '#ffd93b' : '#fff', 4, 'left', '#0d0b14');
        hitbox('letter', x - 4, 42, 24, 22, i);
        text(g, 'V', x + 4, 66, on ? '#ffd93b' : '#5d667c', 1);
        hitbox('cycle', x - 4, 64, 24, 12, { i: i, dir: -1 });
      }
      for (let n = 0; n < 26; n++) {
        const col = n % 13, row = (n / 13) | 0;
        const x = 18 + col * 22, y = 82 + row * 20, on = e.letters[e.pos] === n;
        const ch = String.fromCharCode(65 + n);
        if (on) { g.fillStyle = 'rgba(255,217,59,0.25)'; g.fillRect(x - 3, y - 3, 20, 16); }
        text(g, ch, x, y, on ? '#ffd93b' : '#a9b1c4', 2);
        hitbox('cell', x - 3, y - 3, 20, 16, n);
      }
      const ok = ' CONFIRM ';
      const okx = W / 2, oky = 128;
      g.fillStyle = '#ffd93b'; g.fillRect(okx - 40, oky - 4, 80, 16);
      text(g, ok, okx, oky, '#0d0b14', 1, 'center');
      hitbox('ok', okx - 44, oky - 6, 88, 20, 1);
      center('TAP A LETTER, OR THE ARROWS, THEN CONFIRM', 150, '#a9b1c4', 1);
    } else {
      center('NEW HIGH SCORE!', 24, '#ffd93b', 2);
      center('YOUR SCORE ' + C.pad(e.score, 8), 48, '#fff', 1);
      for (let i = 0; i < 3; i++) {
        const x = 130 + i * 24, ch = String.fromCharCode(65 + e.letters[i]), on = i === e.pos;
        text(g, ch, x, 80, on ? '#ffd93b' : '#fff', 4, 'left', '#0d0b14');
        if (on && blink(3)) { g.fillStyle = '#ffd93b'; g.fillRect(x, 104, 11, 2); }
      }
      center('TYPE LETTERS, OR UP/DOWN TO CHANGE, LEFT/RIGHT TO MOVE', 124, '#a9b1c4', 1);
      center('PRESS SPACE OR ENTER TO CONFIRM', 136, '#47e6e0', 1);
    }
  }
  function drawGameOver() {
    C.drawWorld(g); C.drawHUD(g, scores[0].s);
    g.fillStyle = 'rgba(8,6,16,0.6)'; g.fillRect(0, 0, W, H);
    center('GAME OVER', 56, '#e8433f', 4);
    center('FINAL SCORE ' + C.pad(C.G.score, 8), 92, '#fff', 1);
    center('REACHED SYSTEM ' + (C.lvIdx + 1) + ': ' + C.level.name, 104, '#a9b1c4', 1);
    center('RUSTBEARD STILL HAS YOUR MODEL.', 120, '#a9b1c4', 1);
    if (st > 1.8 && blink(2)) center(touch.enabled ? 'TAP TO CONTINUE' : 'PRESS FIRE', 150, '#ffd93b', 1);
  }
  function drawLevelClear() {
    C.drawWorld(g); g.fillStyle = 'rgba(8,6,16,0.72)'; g.fillRect(0, 0, W, H);
    const d = lcData, nx = VR.LEVELS[d.i + 1];
    center('SYSTEM ' + (d.i + 1) + ' CLEARED', 14, '#ffd93b', 3);
    center(VR.LEVELS[d.i].name, 38, '#47e6e0', 1);
    const rows = [['ENEMIES DESTROYED', d.kills], ['HITS TAKEN', d.hits], ['SYSTEM CLEAR BONUS', d.clear], ['NO HIT BONUS', d.noHit], ['BOMB BONUS', d.bomb], ['HULL BONUS', d.hull], ['TOTAL SCORE', C.G.score]];
    rows.forEach((r, i) => {
      if (st < 0.35 + i * 0.3) return;
      const y = 56 + i * 11, col = i === 6 ? '#ffd93b' : '#fff';
      text(g, r[0], 70, y, '#a9b1c4'); text(g, String(r[1]), 250, y, col, 1, 'right');
    });
    if (st > 2.4) {
      center('NEXT: ' + nx.name + ' (' + nx.sys + ')', 144, '#47e6e0', 1);
      if (blink(2)) center(touch.enabled ? 'TAP TO CONTINUE' : 'PRESS FIRE', 160, '#ffd93b', 1);
    }
  }
  function drawVictory() {
    C.drawWorld(g);
    g.fillStyle = 'rgba(8,6,16,' + Math.min(0.75, vicData.st * 0.4) + ')'; g.fillRect(0, 0, W, H);
    const v = vicData;
    center('YOU WIN', 8, '#ffd93b', 4);
    // the model drifts in
    const p = Math.min(1, v.st / 2.5), my = -20 + p * 60;
    g.save(); g.translate(160, Math.round(my + Math.sin(time * 2) * 2)); g.scale(3, 3); g.drawImage(S.model.c, -S.model.w / 2, -S.model.h / 2); g.restore();
    if (v.st > 2.4) center('OLD FAITHFUL IS HOME.', 66, '#47e6e0', 1);
    let y = 80, n = Math.floor(Math.max(0, v.st - 2.8) * 50);
    for (const para of VR.STORY.ending) {
      for (const l of VR.wrap(para, 68)) { if (n <= 0) break; text(g, l.slice(0, n), W / 2, y, '#f4f1e8', 1, 'center', '#0d0b14'); n -= l.length; y += 7; }
      y += 3;
    }
    if (v.st > 7) {
      text(g, 'LIVES BONUS ' + v.lives, 70, 134, '#a9b1c4'); text(g, 'BOMB BONUS ' + v.bombs, 70, 143, '#a9b1c4'); text(g, 'RESCUE BONUS ' + v.win, 70, 152, '#a9b1c4');
      text(g, 'FINAL SCORE ' + C.pad(C.G.score, 8), 250, 134, '#ffd93b', 1, 'right');
      if (blink(2)) center(touch.enabled ? 'TAP TO CONTINUE' : 'PRESS FIRE', 168, '#ffd93b', 1);
    }
  }
  function drawPlay() {
    let ox = 0, oy = 0;
    if (C.shake > 0 && !paused) { ox = Math.round((Math.random() - 0.5) * Math.min(6, C.shake / 3)); oy = Math.round((Math.random() - 0.5) * Math.min(6, C.shake / 3)); }
    g.save(); g.translate(ox, oy); C.drawWorld(g); g.restore();
    C.hideOverlays = paused;
    C.drawHUD(g, scores[0].s);
    if (paused) {
      g.fillStyle = 'rgba(8,6,16,0.7)'; g.fillRect(0, 12, W, H);
      center('PAUSED', 40, '#ffd93b', 4);
      const items = ['RESUME', 'SOUND: ' + (A.isMuted() ? 'OFF' : 'ON')];
      if (touch.enabled) items.push('AUTO-FIRE: ' + (touch.autoFire ? 'ON' : 'OFF'));
      items.push('QUIT TO TITLE');
      const rowH = touch.enabled ? 16 : 12, y0 = touch.enabled ? 78 : 84;
      items.forEach((m, i) => {
        const y = y0 + i * rowH, on = i === sel;
        text(g, (on ? '> ' : '  ') + m + (on ? ' <' : '  '), W / 2, y, on ? '#ffd93b' : '#a9b1c4', 1, 'center', '#0d0b14');
        hitbox('menu', 50, y - 4, 220, rowH, i);
      });
      if (touch.enabled) {
        center('TAP A MENU ITEM  -  OR THE PAUSE BUTTON', 150, '#5d667c', 1);
      } else {
        center('MOVE: ARROWS/WASD  FIRE: SPACE/J  BOMB: K/B', 140, '#5d667c', 1);
        center('P OR ESC TO RESUME', 150, '#5d667c', 1);
      }
    }
  }
  function render() {
    g.imageSmoothingEnabled = false;
    hits = [];
    switch (state) {
      case 'title': drawTitle(); break; case 'help': drawHelp(); break; case 'scores': drawScores(); break;
      case 'intro': drawIntro(); break; case 'play': drawPlay(); break; case 'levelclear': drawLevelClear(); break;
      case 'gameover': drawGameOver(); break; case 'victory': drawVictory(); break; case 'entername': drawEnter(); break;
    }
    drawTouchPads(g);
  }

  /* ---------------------------------------------------------------- loop */
  const STEP = 1 / 60; let last = 0, acc = 0;
  VR.perf = { frames: 0, upd: 0, ren: 0 };
  function tick() { pollPad(); computeAct(); update(STEP); typed.length = 0; for (const k in hit) hit[k] = false; prevPadConfirm = !!padState.confirm; clearTouchPulses(); }
  function frame(ts) {
    requestAnimationFrame(frame);
    let dt = (ts - last) / 1000; last = ts; if (dt > 0.25) dt = 0.25; acc += dt;
    let n = 0; const t0 = performance.now();
    while (acc >= STEP && n < 4) { tick(); acc -= STEP; n++; }
    if (n === 4) acc = 0;
    const t1 = performance.now(); render(); const t2 = performance.now();
    VR.perf.frames++; VR.perf.upd += t1 - t0; VR.perf.ren += t2 - t1;
  }

  /* ---------------------------------------------------------------- debug hooks + boot */
  VR.dbg = {
    state: () => state, paused: () => paused, level: () => C.lvIdx + 1, phase: () => C.phase,
    info: () => ({ state: state, paused: paused, level: C.lvIdx + 1, phase: C.phase, score: C.G.score, lives: C.G.lives, bombs: C.G.bombs, hp: C.P.hp,
      weapon: C.P.weapon, mult: C.G.mult, enemies: C.E.length, bullets: C.EB.length, lt: Math.round(C.lt * 10) / 10, bossHp: C.boss ? Math.round(C.boss.hp) : null,
      kills: C.G.kills, music: A.current(), audio: A.state(), scale: VR.scale,
      touch: touch.enabled, autoFire: touch.autoFire, portrait: isPortrait(), rotate: rotateBlocks(),
      joy: { active: touch.joy.active, nx: Math.round(touch.joy.nx * 100) / 100, ny: Math.round(touch.joy.ny * 100) / 100 },
      fireHeld: touch.fireHeld, px: C.P.x, py: C.P.y }),
    step: n => { for (let i = 0; i < n; i++) tick(); },   // advance n fixed ticks without rendering (testing)
    render: render, startGame: startGame, go: go, scores: () => scores, setScores: s => { scores = s; saveScores(); },
    key: (code, down) => { if (down) { if (!keys[code]) hit[code] = true; keys[code] = true; } else keys[code] = false; },
    enter: () => enter, setBot: b => { DBG.bot = b; }, setGod: b => { C.opts.god = b; },
    setTouch: v => { touch.forced = !!v; touch.seen = !!v; refreshTouchFlag(); syncRotatePrompt(); },
    setAutoFire: setAutoFire,
    pointer: (type, id, gx, gy) => {
      const ev = { pointerId: id || 1, pointerType: 'touch', clientX: 0, clientY: 0, preventDefault() {} };
      const r = cv.getBoundingClientRect();
      ev.clientX = r.left + (gx / W) * r.width; ev.clientY = r.top + (gy / H) * r.height;
      if (type === 'down') onPointerDown(ev);
      else if (type === 'move') onPointerMove(ev);
      else onPointerUp(ev);
    },
    hits: () => hits.slice(),
    ignorePortrait: v => { touch.ignorePortrait = !!v; syncRotatePrompt(); }
  };
  const lv = parseInt(params.get('level') || '0', 10);
  if (lv >= 1 && lv <= 3) {
    startGame({ level: lv - 1, boss: params.get('boss') === '1', t: parseFloat(params.get('t') || '0'), power: parseInt(params.get('power') || '0', 10) || undefined,
      lives: parseInt(params.get('lives') || '0', 10) || undefined, bombs: parseInt(params.get('bombs') || '0', 10) || undefined });
    if (params.get('power')) C.P.weapon = parseInt(params.get('power'), 10);
  } else go('title');
  resize();
  requestAnimationFrame(t => { last = t; frame(t); });
})();
