'use strict';
/* SCRAPJACK - gameplay core: entities, player, enemies, bullets, pickups, levels flow, backgrounds, HUD */
(function () {
  const S = VR.SPR, W = VR.W, H = VR.H, A = VR.audio;
  const C = VR.core = {};
  C.E = []; C.PB = []; C.EB = []; C.PU = []; C.PT = []; C.TX = []; C.PL = []; C.RG = [];
  C.P = { x: 40, y: 90, hw: 3, hh: 2.5 };
  C.G = {};
  C.opts = { god: false };
  C.lvIdx = 0; C.level = VR.LEVELS[0]; C.phase = 'run'; C.lt = 0; C.script = []; C.si = 0;
  C.shake = 0; C.flash = 0; C.banner = null; C.caption = null; C.done = false; C.boss = null;
  C.stats = { kills: 0, hits: 0, time: 0 };
  let bg = null, rocks = null, time = 0;

  /* ------------------------------------------------------------ run / level setup */
  C.newRun = function (o) {
    o = o || {};
    Object.assign(C.G, { score: 0, lives: o.lives || 3, bombs: o.bombs || 3, kills: 0, dropCtr: 0, extraIdx: 0,
      combo: 0, comboT: 0, mult: 1, maxMult: 1 });
    C.G.startWeapon = o.power || 1;
  };
  C.resetPlayer = function (fresh) {
    const P = C.P;
    Object.assign(P, { x: -20, y: 90, hp: 3, inv: 2.5, dead: 0, fireT: 0, alt: 0, bombFx: 0, vx: 0, vy: 0, enter: 1 });
    if (fresh) P.weapon = C.G.startWeapon || 1;
  };
  C.startLevel = function (i, opts) {
    opts = opts || {};
    C.lvIdx = i; C.level = VR.LEVELS[i];
    C.E.length = C.PB.length = C.EB.length = C.PU.length = C.PT.length = C.TX.length = C.PL.length = C.RG.length = 0;
    C.script = VR.buildScript(i); C.si = 0; C.lt = 0; C.phase = 'run'; C.done = false; C.boss = null; C.caption = null;
    C.stats = { kills: 0, hits: 0, time: 0 }; C.bossDeadT = 0; C.warnT = 0;
    const t0 = opts.t || 0;
    if (t0) { C.lt = t0; while (C.si < C.script.length && C.script[C.si].t < t0) C.si++; }
    if (opts.boss) { C.si = C.script.length; C.lt = C.level.bossT; }
    bg = buildBG(i); rocks = VR.makeRocks(i + 1);
    if (opts.boss) bg.warp(C.level.bossT); else if (t0) bg.warp(t0);
    C.resetPlayer(!!opts.freshWeapon);
    if (opts.power) C.P.weapon = opts.power;
    C.bs = C.level.bs;
    C.banner = { title: 'SYSTEM ' + (i + 1) + ': ' + C.level.name, sub: C.level.flavor, t: 0, dur: 4.2 };
    A.music(C.level.music);
  };

  /* ------------------------------------------------------------ helpers */
  C.aim = (x, y) => Math.atan2(C.P.y - y, C.P.x - x);
  C.say = function (who, line, dur) { C.caption = { who: who, line: line, t: 0, dur: dur || 3.2 }; A.sfx('taunt'); };
  C.addScore = function (n) {
    const G = C.G; G.score += n;
    const marks = [15000, 50000, 100000, 180000, 300000, 500000];
    while (G.extraIdx < marks.length && G.score >= marks[G.extraIdx]) {
      G.extraIdx++; G.lives = Math.min(9, G.lives + 1); A.sfx('oneup'); C.popup(C.P.x, C.P.y - 12, '1UP!', '#49dc6e');
    }
  };
  C.popup = function (x, y, str, col) { C.TX.push({ x: x, y: y, str: str, col: col || '#fff', t: 0 }); };
  C.explode = function (x, y, size, big) {
    const n = Math.round(6 + size * 1.4), cols = ['#fff', '#ffd93b', '#ff9a2e', '#e8433f', '#8e2335'];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, v = VR.rand(20, 40 + size * 6);
      C.PT.push({ x: x + VR.rand(-size, size) * 0.4, y: y + VR.rand(-size, size) * 0.4, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: VR.rand(0.3, 0.8), max: 0.8, col: VR.pick(cols), sz: Math.random() < 0.4 ? 2 : 1 });
    }
    if (size >= 8) for (let i = 0; i < 4; i++) {
      const a = Math.random() * 6.283, v = VR.rand(15, 60);
      C.PT.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: VR.rand(0.5, 1.1), max: 1.1, col: '#5d667c', sz: 2 });
    }
    C.RG.push({ x: x, y: y, r: 2, max: 6 + size * 1.2, t: 0, col: '#ffd93b' });
    A.sfx(big ? 'bigboom' : 'boom');
  };
  C.ebullet = function (x, y, ang, speed, kind) {
    const k = kind || 'orb', sp = speed * C.bs;
    const spr = { orb: S.eOrb, big: S.eOrbBig, pink: S.eOrbPink, needle: S.eNeedle }[k];
    const hw = k === 'big' ? 3.2 : k === 'needle' ? 2.8 : 1.6, hh = k === 'big' ? 3.2 : k === 'needle' ? 1.2 : 1.6;
    C.EB.push({ x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, hw: hw, hh: hh, spr: spr });
  };
  C.fan = function (x, y, n, spread, speed, aim, kind) {
    const base = aim === undefined ? C.aim(x, y) : aim;
    for (let i = 0; i < n; i++) C.ebullet(x, y, base + (n === 1 ? 0 : (i / (n - 1) - 0.5) * spread), speed, kind);
  };
  C.ring = function (x, y, n, speed, off, kind) { for (let i = 0; i < n; i++) C.ebullet(x, y, off + i / n * 6.2832, speed, kind); };
  C.missile = function (x, y, ang) {
    C.EB.push({ x: x, y: y, vx: Math.cos(ang) * 55, vy: Math.sin(ang) * 55, hw: 2.6, hh: 2.6, spr: S.eMissile, homing: 1.5, life: 3.6, hp: 1, ang: ang, spd: 62 * C.bs });
  };
  C.drop = function (x, y, type) { C.PU.push({ x: x, y: y, type: type, age: 0, vx: -28 }); };

  /* ------------------------------------------------------------ enemies */
  const ET = {
    scout: { spr: 'scout', hp: 2, score: 100, hw: 5, hh: 4,
      init(e, o) { e.vx = -64; e.y0 = e.y; e.ph = Math.random() * 6; e.amp = o.amp || 24; e.fire = VR.rand(1.2, 3); },
      upd(e, dt) { e.x += e.vx * dt; e.y = e.y0 + Math.sin(e.age * 3 + e.ph) * e.amp;
        if (C.lvIdx >= 1 && e.x < W - 20 && e.x > 70 && (e.fire -= dt) <= 0) { e.fire = VR.rand(2.2, 3.6); C.ebullet(e.x - 5, e.y, C.aim(e.x, e.y), 70); } } },
    dart: { spr: 'dart', hp: 1, score: 120, hw: 5, hh: 3,
      init(e) { e.vx = -135; e.vy = 0; },
      upd(e, dt) { if (e.x > 170) e.vy = VR.clamp((C.P.y - e.y) * 1.8, -80, 80); e.x += e.vx * dt; e.y += e.vy * dt; } },
    gunship: { spr: 'gunship', hp: 9, score: 400, hw: 7, hh: 5,
      init(e) { e.vx = -80; e.tx = W - 50 - VR.rand(0, 60); e.vy = VR.pick([-18, 18]); e.fire = 1.2; e.st = 0; e.life = 0; },
      upd(e, dt) {
        if (e.st === 0) { e.x += e.vx * dt; if (e.x <= e.tx) { e.st = 1; e.vx = 0; } }
        else if (e.st === 1) { e.life += dt; e.y += e.vy * dt; if (e.y < 30 || e.y > H - 20) e.vy = -e.vy;
          if ((e.fire -= dt) <= 0) { e.fire = 2.3; e.burst = 3; e.bt = 0; }
          if (e.burst > 0 && (e.bt -= dt) <= 0) { e.bt = 0.14; e.burst--; C.ebullet(e.x - 8, e.y, C.aim(e.x, e.y), 82); A.sfx('ebullet'); }
          if (e.life > 9) { e.st = 2; e.vx = -70; } }
        else e.x += e.vx * dt; } },
    heavy: { spr: 'heavy', hp: 26, score: 1000, hw: 10, hh: 7,
      init(e) { e.vx = -45; e.tx = W - 62; e.fire = 1.5; e.st = 0; e.life = 0; e.vy = 14; },
      upd(e, dt) {
        if (e.st === 0) { e.x += e.vx * dt; if (e.x <= e.tx) { e.st = 1; e.vx = 0; } }
        else if (e.st === 1) { e.life += dt; e.y += e.vy * dt; if (e.y < 40 || e.y > H - 30) e.vy = -e.vy;
          if ((e.fire -= dt) <= 0) { e.fire = 2.4; C.fan(e.x - 10, e.y, 5, 0.9, 78); C.ebullet(e.x - 10, e.y, C.aim(e.x, e.y), 100, 'big'); A.sfx('ebullet'); }
          if (e.life > 14) { e.st = 2; e.vx = -50; } }
        else e.x += e.vx * dt; } },
    turret: { spr: 'turret', hp: 4, score: 200, hw: 5, hh: 3,
      init(e, o) { e.vx = -40; e.fire = VR.rand(0.8, 2.2); e.flipY = o.flipY; },
      upd(e, dt) { e.x += e.vx * dt; e.aim = C.aim(e.x, e.y);
        if (e.x < W - 12 && e.x > 40 && (e.fire -= dt) <= 0) { e.fire = 2.3; C.ebullet(e.x + Math.cos(e.aim) * 6, e.y + Math.sin(e.aim) * 6, e.aim, 78); A.sfx('ebullet'); } } },
    mine: { spr: 'mine', hp: 3, score: 150, hw: 4, hh: 4,
      init(e) { e.vx = -30; e.vy = 0; },
      upd(e, dt) { e.vy += VR.clamp(C.P.y - e.y, -1, 1) * 30 * dt; e.vy = VR.clamp(e.vy, -26, 26); e.x += e.vx * dt; e.y += e.vy * dt; },
      die(e) { C.ring(e.x, e.y, 8, 62, Math.random() * 6.28); } },
    drone: { spr: 'drone', hp: 1, score: 60, hw: 3, hh: 3,
      init(e, o) { e.vx = -85; e.y0 = e.y; e.ph = 0; e.amp = o.amp || 16; },
      upd(e, dt) { e.x += e.vx * dt; e.y = e.y0 + Math.sin(e.age * 4.2) * e.amp; } },
    crate: { spr: 'crate', hp: 3, score: 100, hw: 5, hh: 5, noCount: true,
      init(e, o) { e.vx = -36; e.dropType = o.drop || 'P'; },
      upd(e, dt) { e.x += e.vx * dt; e.y += Math.sin(e.age * 2) * 6 * dt; },
      die(e) { C.drop(e.x, e.y, e.dropType); } },
    hauler: { spr: 'hauler', hp: 16, score: 600, hw: 9, hh: 5, noCount: true,
      init(e, o) { e.vx = -32; e.drops = o.drops || ['P']; },
      upd(e, dt) { e.x += e.vx * dt; },
      die(e) { e.drops.forEach((d, i) => C.drop(e.x + i * 10, e.y + (i ? 6 : -6), d)); } },
    rock: { hp: 1, score: 50, hw: 4, hh: 4, noCount: true,
      init(e, o) { e.size = o.size || 'm'; e.vx = -VR.rand(26, 52); e.vy = o.vy !== undefined ? o.vy : VR.rand(-12, 12); e.v = Math.floor(Math.random() * 3);
        const d = { s: [1, 50, 4], m: [3, 100, 7], l: [8, 200, 12] }[e.size]; e.hp = e.max = d[0]; e.score = d[1]; e.hw = e.hh = d[2] - 1; },
      upd(e, dt) { e.x += e.vx * dt; e.y += e.vy * dt; if (e.y < 14 && e.vy < 0 || e.y > H - 6 && e.vy > 0) e.vy = -e.vy; },
      die(e) { if (e.size === 'l') for (let i = 0; i < 2; i++) C.spawnEnemy('rock', e.x, e.y, { size: 'm', vy: i ? 22 : -22 });
        else if (e.size === 'm') for (let i = 0; i < 2; i++) C.spawnEnemy('rock', e.x, e.y, { size: 's', vy: i ? 18 : -18 }); } }
  };
  C.ET = ET;
  C.spawnEnemy = function (type, x, y, o) {
    const d = ET[type]; o = o || {};
    const e = { type: type, x: x, y: y, vx: 0, vy: 0, hw: d.hw, hh: d.hh, hp: d.hp, max: d.hp, score: d.score, age: 0, flash: 0, d: d };
    d.init(e, o); C.E.push(e); return e;
  };
  function spawnEvent(ev) {
    const k = ev.k;
    if (k === 'plate') {
      const h = 14, top = ev.top, y = top ? 12 : H - h;
      C.PL.push({ x: W + 2, y: y, w: ev.w, h: h, top: top, vx: -40, cv: plateCanvas(ev.w, h, top) });
      for (let i = 0; i < ev.turrets; i++) {
        const e = C.spawnEnemy('turret', W + 2 + ev.w * (i + 1) / (ev.turrets + 1), top ? y + h + 3 : y - 3, { flipY: top });
        e.fire += i * 0.4;
      }
    } else C.spawnEnemy(k, W + 14, ev.y, ev);
  }
  function plateCanvas(w, h, top) {
    const t = C.level.bg.plate, c = VR.makeCanvas(w, h), g = c.getContext('2d'), R = VR.rng(w * 31 + (top ? 7 : 3));
    g.fillStyle = t[0]; g.fillRect(0, 0, w, h);
    g.fillStyle = t[1]; g.fillRect(0, top ? 0 : 3, w, h - 3);
    g.fillStyle = t[2]; g.fillRect(0, top ? h - 3 : 3, w, 1);
    for (let x = 6; x < w; x += 12 + Math.floor(R() * 10)) { g.fillStyle = t[0]; g.fillRect(x, 4, 1, h - 7); }
    for (let x = 3; x < w; x += 8) { g.fillStyle = t[2]; g.fillRect(x, top ? 2 : h - 3, 1, 1); }
    for (let x = 0; x < w; x += 3 + Math.floor(R() * 6)) { // jagged outer edge
      const j = 1 + Math.floor(R() * 4); g.clearRect(x, top ? 0 : h - j, 3, j);
    }
    return c;
  }

  /* ------------------------------------------------------------ damage / kills */
  C.damage = function (e, d) {
    if (e.dead) return;
    if (e.invuln > 0) { A.sfx('hit'); return; }
    e.hp -= d; e.flash = 0.07; A.sfx('hit');
    if (e.hp <= 0) C.kill(e);
  };
  C.kill = function (e) {
    if (e.dead) return; e.dead = true;
    const G = C.G;
    if (e.boss) { C.bossDown(e); return; }
    if (!e.d.noCount || e.type === 'rock') { G.combo++; G.comboT = 2.6; }
    const nm = Math.min(8, 1 + Math.floor(G.combo / 4));
    if (nm > G.mult) { A.sfx('combo'); C.popup(e.x, e.y - 8, 'X' + nm, '#ffd93b'); }
    G.mult = nm; G.maxMult = Math.max(G.maxMult, nm);
    C.addScore(e.score * G.mult);
    if (e.score >= 300) C.popup(e.x, e.y - 6, String(e.score * G.mult), '#fff');
    C.stats.kills++; G.kills++;
    C.explode(e.x, e.y, Math.max(e.hw, e.hh), e.score >= 1000);
    if (e.d.die) e.d.die(e);
    if (e.type !== 'rock' && !e.d.noCount) {
      if (++G.dropCtr >= 13) {
        G.dropCtr = 0;
        const P = C.P; let t = 'P';
        if (P.weapon >= 4) t = P.hp < 3 ? 'S' : (G.bombs < 5 ? 'B' : 'C');
        C.drop(e.x, e.y, t);
      } else if (Math.random() < 0.25) C.drop(e.x, e.y, 'C');
    }
  };

  /* ------------------------------------------------------------ player */
  C.hurt = function () {
    const P = C.P;
    if (P.inv > 0 || P.dead > 0 || C.opts.god || P.enter > 0) return;
    P.hp--; C.stats.hits++; C.shake = 12; A.sfx('hurt');
    C.G.combo = 0; C.G.mult = 1; C.G.comboT = 0;
    P.weapon = Math.max(1, P.weapon - 1);
    C.explode(P.x, P.y, 5);
    if (P.hp <= 0) {
      C.G.lives--; P.dead = 2.0; P.inv = 0; C.explode(P.x, P.y, 12, true); C.EB.length = 0; C.shake = 22; C.flash = 0.5;
    } else P.inv = 1.8;
  };
  C.bomb = function () {
    const P = C.P, G = C.G;
    if (G.bombs <= 0 || P.dead > 0 || P.bombFx > 0 || C.phase === 'warn') return false;
    G.bombs--; P.bombFx = 1.0; P.inv = Math.max(P.inv, 1.3); C.flash = 0.35; C.shake = 16; A.sfx('bomb');
    C.EB.forEach(b => { C.PT.push({ x: b.x, y: b.y, vx: 0, vy: -20, life: 0.5, max: 0.5, col: '#ffd93b', sz: 2 }); });
    C.EB.length = 0;
    C.E.slice().forEach(e => { if (e.x < W + 4 && !e.dead) { if (e.boss) { if (e.invuln > 0) return; } C.damage(e, e.boss ? 14 : 14); } });
    C.RG.push({ x: P.x, y: P.y, r: 4, max: 260, t: 0, col: '#fff', fast: true, th: 3 });
    return true;
  };
  function pb(x, y, ang, dmg, kind) {
    const sp = 280;
    C.PB.push({ x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, hw: 3, hh: kind === 'm' ? 2 : 1.5, dmg: dmg || 1, kind: kind || 'b', ang: ang });
  }
  function shoot() {
    const P = C.P, x = P.x + 9, y = P.y, w = P.weapon;
    if (w === 1) { pb(x, y, 0); A.sfx('shoot'); }
    else if (w === 2) { pb(x, y - 3, 0); pb(x, y + 3, 0); A.sfx('shoot'); }
    else { pb(x, y, 0, 1.2); pb(x - 2, y - 3, -0.13); pb(x - 2, y + 3, 0.13); A.sfx('shoot2');
      if (w >= 4 && (P.alt = (P.alt + 1) % 3) === 0) { pb(x - 4, y - 5, -0.5, 2, 'm'); pb(x - 4, y + 5, 0.5, 2, 'm'); A.sfx('missile'); } }
  }

  /* ------------------------------------------------------------ main update */
  C.update = function (dt, act) {
    time += dt; const P = C.P, G = C.G;
    bg.update(dt);
    if (C.banner) { C.banner.t += dt; if (C.banner.t > C.banner.dur) C.banner = null; }
    if (C.caption) { C.caption.t += dt; if (C.caption.t > C.caption.dur) C.caption = null; }
    if (C.shake > 0) C.shake--;
    if (C.flash > 0) C.flash -= dt;
    C.stats.time += dt;

    // ---- player
    if (P.enter > 0) { P.x += 80 * dt; P.y += (90 - P.y) * Math.min(1, dt * 4); if (P.x >= 44) { P.x = 44; P.enter = 0; } }
    if (P.dead > 0) {
      P.dead -= dt;
      if (P.dead <= 0 && G.lives > 0) { const w = P.weapon; C.resetPlayer(false); P.weapon = w; G.bombs = Math.max(G.bombs, 2); P.inv = 2.6; P.dead = 0; }
    } else if (P.enter <= 0) {
      let dx = (act.right ? 1 : 0) - (act.left ? 1 : 0), dy = (act.down ? 1 : 0) - (act.up ? 1 : 0);
      if (dx && dy) { dx *= 0.7071; dy *= 0.7071; }
      const sp = 112; P.x = VR.clamp(P.x + dx * sp * dt, 10, W - 10); P.y = VR.clamp(P.y + dy * sp * dt, 17, H - 9);
      P.vy = dy;
      P.fireT -= dt;
      if (act.fire && P.fireT <= 0) { shoot(); P.fireT = P.weapon >= 3 ? 0.125 : 0.14; }
      if (act.bombP) C.bomb();
    }
    if (P.inv > 0) P.inv -= dt;
    if (P.bombFx > 0) P.bombFx -= dt;

    // ---- level flow
    flow(dt);

    // ---- plates
    for (const p of C.PL) p.x += p.vx * dt;
    C.PL = C.PL.filter(p => p.x + p.w > -4);

    // ---- enemies
    for (const e of C.E) {
      e.age += dt; if (e.flash > 0) e.flash -= dt; if (e.invuln > 0) e.invuln -= dt;
      if (e.boss) e.upd(e, dt); else e.d.upd(e, dt);
    }
    // ---- player bullets
    for (const b of C.PB) {
      if (b.kind === 'm') { // homing missile
        let best = null, bd = 140 * 140;
        for (const e of C.E) { if (e.dead || e.x > W) continue; const d = (e.x - b.x) ** 2 + (e.y - b.y) ** 2; if (d < bd) { bd = d; best = e; } }
        if (best) { const want = Math.atan2(best.y - b.y, best.x - b.x); let da = want - b.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); b.ang += VR.clamp(da, -5 * dt, 5 * dt); }
        b.vx = Math.cos(b.ang) * 230; b.vy = Math.sin(b.ang) * 230;
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x > W + 8 || b.x < -8 || b.y < 8 || b.y > H + 8) { b.dead = true; continue; }
      for (const e of C.E) {
        if (e.dead || e.x > W + 2 && !e.boss) continue;
        if (VR.overlap(b, e)) { b.dead = true; C.damage(e, b.dmg); if (e.boss === undefined) C.PT.push({ x: b.x, y: b.y, vx: VR.rand(-10, 30), vy: VR.rand(-20, 20), life: 0.2, max: 0.2, col: '#fff', sz: 1 }); break; }
      }
      if (b.dead) continue;
      for (const q of C.EB) { // missiles can be shot
        if (q.hp && !q.dead && VR.overlap(b, q)) { b.dead = true; q.dead = true; C.explode(q.x, q.y, 3); C.addScore(50); break; }
      }
    }
    C.PB = C.PB.filter(b => !b.dead);
    C.E = C.E.filter(e => !e.dead && (e.boss || (e.x > -60 && e.x < W + 160 && e.y > -40 && e.y < H + 40)));
    // ---- enemy bullets
    for (const b of C.EB) {
      if (b.homing) {
        b.life -= dt; if (b.life <= 0) { b.dead = true; C.explode(b.x, b.y, 3); continue; }
        const want = C.aim(b.x, b.y); let da = want - b.ang; da = Math.atan2(Math.sin(da), Math.cos(da));
        b.ang += VR.clamp(da, -b.homing * dt, b.homing * dt); b.vx = Math.cos(b.ang) * b.spd; b.vy = Math.sin(b.ang) * b.spd;
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < -10 || b.x > W + 10 || b.y < -10 || b.y > H + 10) b.dead = true;
      else if (P.dead <= 0 && VR.overlap(b, P)) { b.dead = true; C.hurt(); }
    }
    C.EB = C.EB.filter(b => !b.dead);
    // ---- body collisions
    if (P.dead <= 0) for (const e of C.E) {
      if (!e.dead && e.x < W + 2 && VR.overlap({ x: P.x, y: P.y, hw: 4, hh: 3 }, e)) {
        if (e.boss) { if (!(e.invuln > 0)) C.hurt(); } else { C.hurt(); C.damage(e, 5); }
      }
    }
    // ---- pickups
    for (const u of C.PU) {
      u.age += dt; u.x += u.vx * dt;
      if (P.dead <= 0) { const dx = P.x - u.x, dy = P.y - u.y, d = Math.hypot(dx, dy); if (d < 46 && d > 1) { u.x += dx / d * 70 * dt; u.y += dy / d * 70 * dt; } }
      if (P.dead <= 0 && Math.abs(P.x - u.x) < 9 && Math.abs(P.y - u.y) < 9) { collect(u); u.dead = true; }
      if (u.x < -12) u.dead = true;
    }
    C.PU = C.PU.filter(u => !u.dead);
    // ---- combo timer
    if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) { G.combo = 0; G.mult = 1; } }
    // ---- fx
    for (const p of C.PT) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.985; p.vy *= 0.985; p.life -= dt; }
    C.PT = C.PT.filter(p => p.life > 0);
    for (const r of C.RG) { r.t += dt; r.r += (r.fast ? 340 : 60) * dt; }
    C.RG = C.RG.filter(r => r.r < r.max);
    for (const t of C.TX) { t.t += dt; t.y -= 12 * dt; }
    C.TX = C.TX.filter(t => t.t < 1.0);
  };
  function collect(u) {
    const P = C.P, G = C.G;
    if (u.type === 'C') { C.addScore(250); A.sfx('coin'); return; }
    A.sfx(u.type === 'U' ? 'oneup' : 'power');
    if (u.type === 'P') { if (P.weapon < 4) { P.weapon++; C.popup(P.x, P.y - 10, 'WEAPON ' + P.weapon, '#ff9a2e'); } else { C.addScore(2000); C.popup(P.x, P.y - 10, 'MAX +2000', '#ff9a2e'); } }
    else if (u.type === 'S') { if (P.hp < 3) { P.hp++; C.popup(P.x, P.y - 10, 'HULL +1', '#47e6e0'); } else { C.addScore(1000); C.popup(P.x, P.y - 10, 'FULL +1000', '#47e6e0'); } }
    else if (u.type === 'B') { if (G.bombs < 5) { G.bombs++; C.popup(P.x, P.y - 10, 'BOMB +1', '#e8433f'); } else { C.addScore(1000); C.popup(P.x, P.y - 10, 'FULL +1000', '#e8433f'); } }
    else if (u.type === 'U') { G.lives = Math.min(9, G.lives + 1); C.popup(P.x, P.y - 10, '1UP!', '#49dc6e'); }
  }

  function flow(dt) {
    if (C.phase === 'run') {
      C.lt += dt;
      while (C.si < C.script.length && C.script[C.si].t <= C.lt) spawnEvent(C.script[C.si++]);
      if (C.si >= C.script.length && C.lt >= C.level.bossT) { C.phase = 'warn'; C.warnT = 3.4; A.sfx('warn'); A.music(''); C.shake = 0; }
    } else if (C.phase === 'warn') {
      C.warnT -= dt;
      if (C.warnT <= 0) {
        C.phase = 'boss'; C.boss = VR.BOSSES[C.level.boss](); C.E.push(C.boss);
        A.music(C.lvIdx === 2 ? 'final' : 'boss');
      }
    } else if (C.phase === 'bossdead') {
      C.bossDeadT -= dt;
      const b = C.boss;
      if (Math.random() < dt * 14) C.explode(b.x + VR.rand(-b.hw, b.hw), b.y + VR.rand(-b.hh, b.hh), VR.irand(4, 9), Math.random() < 0.3);
      C.shake = Math.max(C.shake, 4);
      if (C.bossDeadT <= 0 && !C.done) { C.done = true; C.flash = 0.8; C.explode(b.x, b.y, 22, true); C.boss.dead = true; }
    }
  }
  C.bossDown = function (b) {
    C.phase = 'bossdead'; C.bossDeadT = C.lvIdx === 2 ? 4.0 : 3.0; C.EB.length = 0; C.addScore(b.score * C.G.mult);
    C.popup(b.x, b.y - 10, String(b.score * C.G.mult), '#ffd93b'); C.stats.kills++; C.G.kills++;
    b.dead = false; b.hp = 0; b.invuln = 99; b.upd = function () {}; C.shake = 20; C.flash = 0.4; A.music('');
    C.caption = null;
    if (b.onDown) b.onDown(b);
  };

  /* ------------------------------------------------------------ backgrounds */
  function noiseGrid(gw, gh, R) { const g = []; for (let i = 0; i < gw * (gh + 1); i++) g.push(R()); return g; }
  function sample(grid, gw, gh, u, v) {
    const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const g = (x, y) => grid[Math.min(y, gh) * gw + ((x % gw) + gw) % gw];
    const a = g(x0, y0), b = g(x0 + 1, y0), c = g(x0, y0 + 1), d = g(x0 + 1, y0 + 1);
    return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
  }
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function nebCanvas(cols, dens, seed) {
    const w = 640, h = 180, c = VR.makeCanvas(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), R = VR.rng(seed);
    const g1 = noiseGrid(16, 5, R), g2 = noiseGrid(32, 10, R);
    const rgb = cols.map(h2 => [parseInt(h2.slice(1, 3), 16), parseInt(h2.slice(3, 5), 16), parseInt(h2.slice(5, 7), 16)]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = 0.68 * sample(g1, 16, 5, x / 40, y / 36) + 0.32 * sample(g2, 32, 10, x / 20, y / 18);
      const v = n + (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 0.07;
      let k = -1; if (v > dens + 0.2) k = 2; else if (v > dens + 0.1) k = 1; else if (v > dens) k = 0;
      if (k >= 0) { const i = (y * w + x) * 4; img.data[i] = rgb[k][0]; img.data[i + 1] = rgb[k][1]; img.data[i + 2] = rgb[k][2]; img.data[i + 3] = 255; }
    }
    g.putImageData(img, 0, 0); return c;
  }
  function planetCanvas(r, cols, ring, seed) {
    const w = r * 2 + (ring ? 60 : 4), h = r * 2 + (ring ? 24 : 4), c = VR.makeCanvas(w, h), g = c.getContext('2d'), R = VR.rng(seed);
    const cx = w / 2, cy = h / 2;
    const ringPix = (front) => {
      if (!ring) return;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const dx = (x - cx) / (r + 26), dy = (y - cy) / 9, d = dx * dx + dy * dy;
        const inner = ((x - cx) / (r + 8)) ** 2 + ((y - cy) / 4) ** 2;
        if (d <= 1 && inner >= 1 && (y >= cy) === front) { g.fillStyle = d > 0.8 ? ring[0] : ring[1]; g.fillRect(x, y, 1, 1); }
      }
    };
    ringPix(false);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy <= r * r) {
        const lit = (-dx * 0.55 - dy * 0.7) / r + 0.35 + Math.sin(dy * 0.5 + R() * 0.3) * 0.08;
        const k = lit > 0.62 ? 3 : lit > 0.3 ? 2 : lit > -0.05 ? 1 : 0;
        g.fillStyle = cols[k]; g.fillRect(x, y, 1, 1);
      }
    }
    ringPix(true);
    return c;
  }
  function sunCanvas(r) {
    const R2 = r + 36, d = R2 * 2, c = VR.makeCanvas(d, d), g = c.getContext('2d');
    for (let y = 0; y < d; y++) for (let x = 0; x < d; x++) {
      const dx = x - R2, dy = y - R2, dist = Math.sqrt(dx * dx + dy * dy);
      let col = null;
      if (dist <= r) col = dist < r * 0.6 ? '#ffd0a0' : dist < r * 0.85 ? '#ff7a4a' : '#d03a3a';
      else { const f = (dist - r) / 36, thr = f * 16; if (f < 1 && BAYER[(y & 3) * 4 + (x & 3)] > thr) col = f < 0.4 ? '#7a1a3a' : '#43102f'; }
      if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
    }
    return c;
  }
  function crownCanvas() {
    const w = 150, h = 120, c = VR.makeCanvas(w, h), g = c.getContext('2d'), cx = 75, cy = 70, r = 38;
    g.fillStyle = '#2e1648';
    for (let a = 0; a < 6.283; a += 0.01) { for (let t = 0; t < 7; t++) g.fillRect(Math.round(cx + Math.cos(a) * (r - t)), Math.round(cy + Math.sin(a) * (r - t) * 0.9), 1, 1); }
    for (let i = 0; i < 9; i++) { // crown spikes along the upper arc
      const a = Math.PI + (i + 0.5) / 9 * Math.PI, len = 10 + (i % 2) * 14;
      for (let l = 0; l < len; l++) { const wd = Math.max(1, 4 - Math.floor(l / 4)); g.fillRect(Math.round(cx + Math.cos(a) * (r + l) - wd / 2), Math.round(cy + Math.sin(a) * (r + l) * 0.9), wd, 1); }
    }
    const R = VR.rng(3);
    for (let i = 0; i < 40; i++) { const a = R() * 6.283, rr = r - R() * 6; g.fillStyle = R() < 0.5 ? '#ff62b4' : '#ffd93b'; g.fillRect(Math.round(cx + Math.cos(a) * rr), Math.round(cy + Math.sin(a) * rr * 0.9), 1, 1); }
    return c;
  }
  function buildBG(i) {
    const t = VR.LEVELS[i].bg, R = VR.rng(55 + i * 17), b = { t: t, stars: [], x1: 0, x2: 0, fx: 0, scroll: 1 };
    [[46, 8, 0, 0], [30, 22, 1, 0], [16, 52, 2, 3]].forEach(l => { for (let k = 0; k < l[0]; k++) b.stars.push({ x: R() * W, y: R() * H, sp: l[1] * (0.8 + R() * 0.4), col: t.stars[l[2]], len: l[3] }); });
    b.neb = nebCanvas(t.neb, t.nebDensity, 900 + i);
    b.nebB = nebCanvas(t.neb, t.nebDensity + 0.08, 1900 + i);
    if (t.far === 'ringed') { b.far = planetCanvas(34, ['#2e140f', '#5f2a1a', '#a24f26', '#e5964f'], ['#7a5648', '#c49a74'], 5); b.fx0 = 190; b.fy = 62; }
    else if (t.far === 'moon') { b.far = planetCanvas(30, ['#10302f', '#256a62', '#4fa890', '#9ae0c6'], null, 8); b.fx0 = 200; b.fy = 70; b.far2 = planetCanvas(7, ['#10302f', '#256a62', '#4fa890', '#9ae0c6'], null, 9); }
    else { b.far = sunCanvas(34); b.fx0 = 170; b.fy = 74; b.crown = crownCanvas(); }
    b.fxp = b.fx0; b.cx = 400;
    b.update = function (dt) {
      b.cx -= 2.4 * dt;
      const k = (C.phase === 'warn') ? 3 : 1;
      b.x1 = (b.x1 + 10 * dt * k) % 640; b.x2 = (b.x2 + 24 * dt * k) % 640; b.fxp -= 1.6 * dt;
      for (const s of b.stars) { s.x -= s.sp * dt * k; if (s.x < -4) { s.x += W + 8; s.y = Math.random() * H; } }
    };
    b.draw = function (g) {
      const n = b.t.bands.length, bh = Math.ceil(H / n);
      for (let k = 0; k < n; k++) { g.fillStyle = b.t.bands[k]; g.fillRect(0, k * bh, W, bh); }
      for (const s of b.stars) { g.fillStyle = s.col; g.fillRect(Math.round(s.x), Math.round(s.y), s.len ? s.len : 1, 1); }
      const o1 = -Math.round(b.x1);
      g.drawImage(b.neb, o1, 0); g.drawImage(b.neb, o1 + 640, 0);
      const farX = Math.round(b.fxp);
      if (b.crown) { g.drawImage(b.far, farX - b.far.width / 2, b.fy - b.far.height / 2); g.drawImage(b.crown, Math.round(b.cx - b.crown.width / 2), 56); }
      else { g.drawImage(b.far, farX - b.far.width / 2, b.fy - b.far.height / 2); if (b.far2) g.drawImage(b.far2, farX - 60, b.fy + 30); }
    };
    b.drawFront = function (g) {
      const o2 = -Math.round(b.x2);
      g.globalAlpha = 0.28; g.drawImage(b.nebB, o2, 0); g.drawImage(b.nebB, o2 + 640, 0); g.globalAlpha = 1;
    };
    b.warp = function (sec) { for (let k = 0; k < sec * 4; k++) b.update(0.25); };
    return b;
  }

  /* ------------------------------------------------------------ drawing */
  function spr(g, s, x, y, flash, flipY) {
    const px = Math.round(x - s.w / 2), py = Math.round(y - s.h / 2);
    if (flipY) { g.save(); g.translate(0, py * 2 + s.h); g.scale(1, -1); }
    g.drawImage(s.c, px, py);
    if (flash && s.flash) { g.globalAlpha = 0.38; g.drawImage(s.flash, px, py); g.globalAlpha = 1; }
    if (flipY) g.restore();
  }
  C.spr = spr;
  C.drawWorld = function (g) {
    const P = C.P;
    bg.draw(g); bg.drawFront(g);
    for (const p of C.PL) g.drawImage(p.cv, Math.round(p.x), p.y);
    for (const u of C.PU) {
      if (u.type === 'C') { const s = S.coin; spr(g, s, u.x, u.y + Math.sin(u.age * 6) * 1.5); }
      else { const s = S.pickups[u.type], bob = Math.sin(u.age * 5) * 2; spr(g, s, u.x, u.y + bob);
        if (((u.age * 6) | 0) % 2) { g.fillStyle = '#fff'; g.fillRect(Math.round(u.x) - 6, Math.round(u.y + bob) - 6, 1, 1); } }
    }
    for (const e of C.E) {
      if (e.x > W + 80 && !e.boss) continue;
      if (e.type === 'rock') { const r = rocks[e.size][e.v]; spr(g, { c: r.c, flash: r.flash, w: r.w, h: r.h }, e.x, e.y, e.flash > 0); continue; }
      if (e.draw) { e.draw(g, e); continue; }
      const s = S[e.d.spr];
      if (e.type === 'turret') {
        const a = e.aim === undefined ? Math.PI : e.aim;
        g.fillStyle = '#343a50'; g.fillRect(Math.round(e.x + Math.cos(a) * 4 - 1), Math.round(e.y + Math.sin(a) * 4 - 1), 3, 3);
        g.fillStyle = '#a9b1c4'; g.fillRect(Math.round(e.x + Math.cos(a) * 6), Math.round(e.y + Math.sin(a) * 6), 2, 2);
      }
      spr(g, s, e.x, e.y, e.flash > 0, e.flipY);
    }
    for (const b of C.EB) {
      if (b.homing) { spr(g, b.spr, b.x, b.y); continue; }
      g.drawImage(b.spr.c, Math.round(b.x - b.spr.w / 2), Math.round(b.y - b.spr.h / 2));
    }
    for (const b of C.PB) {
      if (b.kind === 'm') spr(g, S.pMissile, b.x, b.y); else g.drawImage(S.pBolt.c, Math.round(b.x - 3), Math.round(b.y - 2));
    }
    if (P.dead <= 0 && !(P.inv > 0 && ((time * 20) | 0) % 2 && P.enter <= 0)) {
      const fl = ((time * 30) | 0) % 2;
      g.fillStyle = '#ff9a2e'; g.fillRect(Math.round(P.x) - 12 - fl, Math.round(P.y) - 1, 4 + fl, 3);
      g.fillStyle = '#ffd93b'; g.fillRect(Math.round(P.x) - 10, Math.round(P.y), 2, 1);
      spr(g, S.player, P.x, P.y);
      if (P.inv > 0 && P.bombFx > 0) VR.ring(g, P.x, P.y, 12, '#47e6e0');
    }
    for (const p of C.PT) { g.fillStyle = p.col; g.fillRect(Math.round(p.x), Math.round(p.y), p.sz, p.sz); }
    for (const r of C.RG) VR.ring(g, r.x, r.y, r.r, r.col, r.th || 1);
    for (const t of C.TX) VR.text(g, t.str, t.x, t.y, t.col, 1, 'center', '#0d0b14');
    if (C.flash > 0) { g.globalAlpha = Math.min(0.7, C.flash * 1.6); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  };

  const pad = (n, l) => { n = String(Math.floor(n)); while (n.length < l) n = '0' + n; return n; };
  C.pad = pad;
  C.drawHUD = function (g, hi) {
    const G = C.G, P = C.P;
    g.fillStyle = 'rgba(8,6,16,0.72)'; g.fillRect(0, 0, W, 11);
    g.fillStyle = '#343a50'; g.fillRect(0, 11, W, 1);
    VR.text(g, 'SCORE', 3, 3, '#a9b1c4'); VR.text(g, pad(G.score, 8), 26, 3, '#fff');
    VR.text(g, 'HI', 66, 3, '#a9b1c4'); VR.text(g, pad(Math.max(hi, G.score), 8), 78, 3, '#ffd93b');
    VR.text(g, 'X' + G.mult, 116, 3, G.mult > 1 ? '#ffd93b' : '#5d667c');
    g.fillStyle = '#343a50'; g.fillRect(128, 4, 26, 3);
    if (G.comboT > 0) { g.fillStyle = '#ffd93b'; g.fillRect(128, 4, Math.ceil(26 * Math.min(1, G.comboT / 2.6)), 3); }
    g.drawImage(S.player.c, 160, 2, 11, 8);
    VR.text(g, 'x' + Math.max(0, G.lives), 174, 3, '#fff');
    g.drawImage(S.bombIcon.c, 192, 3); VR.text(g, 'x' + G.bombs, 199, 3, '#fff');
    VR.text(g, 'HULL', 216, 3, '#a9b1c4');
    for (let i = 0; i < 3; i++) { g.fillStyle = i < P.hp ? (P.hp === 1 ? '#e8433f' : '#47e6e0') : '#343a50'; g.fillRect(236 + i * 6, 3, 5, 5); }
    VR.text(g, 'PWR', 260, 3, '#a9b1c4');
    for (let i = 0; i < 4; i++) { g.fillStyle = i < P.weapon ? '#ff9a2e' : '#343a50'; g.fillRect(276 + i * 5, 3, 4, 5); }
    VR.text(g, 'SYS' + (C.lvIdx + 1), 299, 3, '#a9b1c4');
    // boss bar
    const b = C.boss;
    if (b && C.phase === 'boss' && b.hp > 0) {
      const w = 180, x = (W - w) / 2, y = H - 9;
      VR.text(g, b.name, W / 2, y - 7, '#fff', 1, 'center', '#0d0b14');
      g.fillStyle = '#0d0b14'; g.fillRect(x - 1, y - 1, w + 2, 6);
      g.fillStyle = '#5a1a28'; g.fillRect(x, y, w, 4);
      g.fillStyle = b.invuln > 0 ? '#a9b1c4' : '#e8433f'; g.fillRect(x, y, Math.ceil(w * Math.max(0, b.hp) / b.max), 4);
      g.fillStyle = '#0d0b14'; [0.33, 0.66].forEach(f => g.fillRect(Math.round(x + w * f), y, 1, 4));
    }
    if (C.phase === 'warn') {
      if (((C.warnT * 3) | 0) % 2) { g.fillStyle = 'rgba(232,67,63,0.18)'; g.fillRect(0, 12, W, H - 12); }
      VR.text(g, 'WARNING', W / 2, 70, '#e8433f', 4, 'center', '#0d0b14');
      VR.text(g, 'LARGE PIRATE VESSEL APPROACHING', W / 2, 98, '#fff', 1, 'center', '#0d0b14');
    }
    if (C.banner && !C.hideOverlays) {
      const t = C.banner.t, a = t < 0.4 ? t / 0.4 : t > C.banner.dur - 0.5 ? (C.banner.dur - t) / 0.5 : 1;
      g.globalAlpha = Math.max(0, a);
      VR.text(g, C.banner.title, W / 2, 56, '#ffd93b', 2, 'center', '#0d0b14');
      VR.wrap(C.banner.sub, 64).forEach((l, i) => VR.text(g, l, W / 2, 76 + i * 8, '#fff', 1, 'center', '#0d0b14'));
      g.globalAlpha = 1;
    }
    if (C.caption && !C.hideOverlays) {
      const c = C.caption, lines = VR.wrap(c.line, 61), h = 8 + lines.length * 8 + 4;
      g.fillStyle = 'rgba(8,6,16,0.8)'; g.fillRect(34, H - 20 - h, W - 68, h);
      g.fillStyle = '#e8433f'; g.fillRect(34, H - 20 - h, W - 68, 1);
      VR.text(g, c.who, 38, H - 17 - h, '#ffd93b');
      lines.forEach((l, i) => VR.text(g, l, 38, H - 17 - h + 8 + i * 8, '#fff'));
    }
  };
})();
