'use strict';
/* SCRAPJACK - the three bosses. */
(function () {
  const C = VR.core, S = VR.SPR, A = VR.audio, W = VR.W, H = VR.H;
  VR.BOSSES = {};

  function base(name, sprName, hp, score, hw, hh, tx) {
    const b = { boss: true, type: 'boss', name: name, x: W + 70, y: 92, hw: hw, hh: hh, hp: hp, max: hp, score: score,
      age: 0, flash: 0, invuln: 2.8, vx: 0, vy: 0, tx: tx, x0: W + 70, spr: S[sprName], d: { spr: sprName }, hidden: false };
    b.intro = function () { const p = Math.min(1, b.age / 2.6); b.x = b.x0 + (b.tx - b.x0) * (1 - (1 - p) * (1 - p)); return p < 1; };
    b.draw = function (g, e) { C.spr(g, e.spr, e.x, e.y, e.flash > 0); if (e.drawExtra) e.drawExtra(g, e); };
    return b;
  }
  const frac = b => b.hp / b.max;

  /* ---- 1. THE COLANDER ---- */
  VR.BOSSES.colander = function () {
    const b = base('THE COLANDER', 'colander', 160, 10000, 28, 19, W - 52);
    b.fan = 1.2; b.ringT = 3; b.spawnT = 4; b.said = 0;
    b.upd = function (b, dt) {
      b.age += dt; if (b.intro()) return;
      const t = b.age - 2.6, f = frac(b);
      b.y = 96 + Math.sin(t * 0.9) * 42;
      if (!b.said) { b.said = 1; C.say('PIRATE BARGE CREW', 'HALT! THIS IS A PRIVATE SCRAP FIELD. ALSO A VERY LEAKY SHIP. PLEASE DON\'T SHOOT THE HOLES.'); }
      if (f < 0.66 && b.said === 1) { b.said = 2; C.say('PIRATE BARGE CREW', 'THE HOLES WERE LOAD-BEARING! WHO IS PAYING FOR THIS?'); }
      if (f < 0.33 && b.said === 2) { b.said = 3; C.say('PIRATE BARGE CREW', 'ALL HANDS, WE ARE BELOW THE STRAINER LINE! LAUNCH THE DARTS!'); }
      b.fan -= dt;
      if (b.fan <= 0) { b.fan = f < 0.33 ? 1.15 : 1.7; C.fan(b.x - 30, b.y, 5, 0.95, 88); A.sfx('ebullet'); }
      if (f < 0.66) { b.ringT -= dt; if (b.ringT <= 0) { b.ringT = 3.4; C.ring(b.x - 24, b.y, 12, 58, b.age * 0.7); A.sfx('ebullet'); } }
      if (f < 0.33) { b.spawnT -= dt; if (b.spawnT <= 0) { b.spawnT = 4.6; C.spawnEnemy('dart', b.x - 22, b.y - 22, {}); C.spawnEnemy('dart', b.x - 22, b.y + 22, {}); } }
    };
    b.onDown = function () { C.say('PIRATE BARGE CREW', 'WE GIVE UP! IT\'S MOSTLY AIR NOW ANYWAY. THE CAPTAIN IS AT KORVAN\'S WAKE.', 3); };
    return b;
  };

  /* ---- 2. BIG GERTIE ---- */
  VR.BOSSES.gertie = function () {
    const b = base('BIG GERTIE', 'gertie', 300, 18000, 30, 22, W - 56);
    b.burstT = 2; b.burst = 0; b.bt = 0; b.misT = 5; b.beamT = 6.5; b.beams = []; b.ringT = 4; b.said = 0;
    b.upd = function (b, dt) {
      b.age += dt; if (b.intro()) return;
      const t = b.age - 2.6, f = frac(b);
      b.y = 96 + Math.sin(t * 0.7) * 38;
      if (!b.said) { b.said = 1; C.say('BIG GERTIE (MINING RIG)', 'NOW HIRING: STRIP MINERS. YOU ARE UNDER REVIEW. THE REVIEW IS A DRILL.'); }
      if (f < 0.5 && b.said === 1) { b.said = 2; C.say('BIG GERTIE (MINING RIG)', 'OVERTIME PAY! ALL BEAMS ON! NO UNION BREAKS!'); }
      b.burstT -= dt; if (b.burstT <= 0) { b.burstT = f < 0.5 ? 1.5 : 1.9; b.burst = 3; b.bt = 0; }
      if (b.burst > 0 && (b.bt -= dt) <= 0) { b.bt = 0.13; b.burst--; C.ebullet(b.x - 38, b.y, C.aim(b.x - 38, b.y), 92, 'needle'); A.sfx('ebullet'); }
      b.misT -= dt; if (b.misT <= 0 && !b.beams.length) { b.misT = 5.4; const a = C.aim(b.x, b.y); for (let i = -1; i <= 1; i++) C.missile(b.x - 30, b.y + i * 10, a + i * 0.5); A.sfx('missile'); }
      if (f < 0.5) { b.ringT -= dt; if (b.ringT <= 0) { b.ringT = 4; C.ring(b.x - 24, b.y, 14, 56, b.age); } }
      b.beamT -= dt;
      if (b.beamT <= 0 && !b.beams.length) {
        b.beamT = f < 0.5 ? 6.2 : 7.4; const y0 = VR.clamp(C.P.y, 24, H - 20);
        b.beams.push({ y: y0, t: 0 });
        if (f < 0.5) b.beams.push({ y: VR.clamp(y0 + (y0 > 90 ? -42 : 42), 24, H - 20), t: -0.15 });
        A.sfx('charge');
      }
      for (const m of b.beams) {
        m.t += dt;
        if (m.t > 1.0 && !m.fired) { m.fired = true; A.sfx('laser'); C.shake = 8; }
        if (m.t > 1.0 && m.t < 1.75 && C.P.dead <= 0 && Math.abs(C.P.y - m.y) < 6 && C.P.x < b.x - 36) C.hurt();
      }
      b.beams = b.beams.filter(m => m.t < 1.8);
    };
    b.drawExtra = function (g, e) {
      for (const m of e.beams) {
        const x1 = Math.round(e.x - 40);
        if (m.t >= 0 && m.t < 1.0) {
          if (((m.t * 10) | 0) % 2 === 0) { g.fillStyle = '#e8433f'; for (let x = 0; x < x1; x += 6) g.fillRect(x, Math.round(m.y), 3, 1); }
          g.fillStyle = '#ffd93b'; g.fillRect(x1 - 6, Math.round(m.y) - 1, 6, 3);
        } else if (m.t >= 1.0) {
          const th = m.t > 1.55 ? 3 : 10, y = Math.round(m.y - th / 2);
          g.fillStyle = '#ff62b4'; g.fillRect(0, y, x1, th); g.fillStyle = '#fff'; g.fillRect(0, y + 2, x1, Math.max(1, th - 4));
        }
      }
    };
    b.onDown = function () { C.say('BIG GERTIE (MINING RIG)', 'PLEASE REMAIN CALM. THIS UNIT IS NOW ENTERING EARLY RETIREMENT.', 3); };
    return b;
  };

  /* ---- 3. THE OVERDUE NOTICE: Captain Rustbeard ---- */
  VR.BOSSES.overdue = function () {
    const b = base('CAPT. RUSTBEARD', 'overdue', 560, 50000, 36, 24, W - 58);
    b.mode = 'norm'; b.mt = 0; b.fan = 1.5; b.dartT = 5; b.spA = 0; b.spT = 0; b.ringT = 3; b.mineT = 6; b.dashT = 8; b.said = 0; b.phase = 1; b.lockY = 90;
    function phaseChange(b, n) {
      b.phase = n; C.EB.length = 0; b.invuln = 1.2; C.shake = 14; C.explode(b.x, b.y, 14, true);
      if (n === 2) C.say('CAPT. RUSTBEARD', 'FINE, THE SHELF WAS NICE. BUT FINDERS KEEPERS IS A LEGALLY BINDING PHRASE IN THIS SECTOR!', 4);
      else C.say('CAPT. RUSTBEARD', 'IT\'S ONLY A TOY! ...AN EXTREMELY VALUABLE TOY! ALL WEAPONS, CHEAP AND EXPENSIVE ALIKE!', 4);
      b.mode = 'norm'; b.dashT = 4; if (b.x < b.tx - 2) { b.x = W + 60; b.x0 = W + 60; b.age2 = 0; b.mode = 'return'; b.mt = 0; }
    }
    b.upd = function (b, dt) {
      b.age += dt; if (b.age < 2.8) { b.intro(); return; }
      const f = frac(b);
      if (!b.said) { b.said = 1; C.say('CAPT. RUSTBEARD', 'OH, IT\'S YOU. THE MODEL IS FINE, I\'VE BEEN DUSTING IT. MOSTLY. COME ON IN, THE SPATULA IS ON THE STOVE.', 4.2); }
      if (f < 0.66 && b.phase === 1) phaseChange(b, 2);
      if (f < 0.33 && b.phase === 2) phaseChange(b, 3);
      const t = b.age - 2.8;
      if (b.mode === 'norm') {
        b.x += (b.tx - b.x) * Math.min(1, dt * 4);
        b.y = 92 + Math.sin(t * 0.8) * 44;
        // phase-specific fire
        if (b.phase === 1) {
          b.fan -= dt; if (b.fan <= 0) { b.fan = 1.5; C.fan(b.x - 40, b.y + 6, 5, 0.9, 94); A.sfx('ebullet'); }
          b.dartT -= dt; if (b.dartT <= 0) { b.dartT = 5.2; C.spawnEnemy('dart', b.x - 30, b.y - 26, {}); C.spawnEnemy('dart', b.x - 30, b.y + 26, {}); }
        } else {
          b.spT -= dt; const rate = b.phase === 2 ? 0.26 : 0.19;
          if (b.spT <= 0) { b.spT = rate; b.spA += b.phase === 2 ? 0.5 : -0.62; const arms = b.phase === 2 ? 3 : 2;
            for (let i = 0; i < arms; i++) C.ebullet(b.x - 36, b.y + 4, Math.PI + Math.sin(b.spA * 0.5) * 0.9 + (i - (arms - 1) / 2) * 0.5 + (b.phase === 3 ? Math.cos(b.spA) * 0.4 : 0), 78, 'pink'); A.sfx('ebullet'); }
          if (b.phase === 3) {
            b.fan -= dt; if (b.fan <= 0) { b.fan = 2.3; C.fan(b.x - 40, b.y + 6, 7, 1.2, 100); }
            b.ringT -= dt; if (b.ringT <= 0) { b.ringT = 3.6; C.ring(b.x - 30, b.y, 16, 56, t, 'big'); A.sfx('ebullet'); }
            b.mineT -= dt; if (b.mineT <= 0) { b.mineT = 6.5; C.spawnEnemy('mine', b.x - 30, b.y - 20, {}); C.spawnEnemy('mine', b.x - 30, b.y + 20, {}); }
          }
          b.dashT -= dt; if (b.dashT <= 0) { b.mode = 'tele'; b.mt = 0; b.dashT = b.phase === 2 ? 8.5 : 7; A.sfx('charge'); }
        }
      } else if (b.mode === 'tele') {
        b.mt += dt; b.x += (W - 44 - b.x) * Math.min(1, dt * 3);
        if (b.mt < 0.55) b.y += (VR.clamp(C.P.y, 40, H - 40) - b.y) * Math.min(1, dt * 5); else if (!b.lockSet) { b.lockSet = true; }
        b.x += Math.sin(b.mt * 70) * 0.6;
        if (b.mt > 1.0) { b.mode = 'dash'; b.lockSet = false; A.sfx('laser'); C.shake = 10; }
      } else if (b.mode === 'dash') {
        b.x -= 360 * dt;
        if (b.x < -90) { b.mode = 'away'; b.mt = 0; b.invuln = 1.6; }
      } else if (b.mode === 'away') {
        b.mt += dt; if (b.mt > 1.1) { b.mode = 'return'; b.mt = 0; b.x = W + 70; b.x0 = W + 70; }
      } else if (b.mode === 'return') {
        b.mt += dt; const p = Math.min(1, b.mt / 1.4); b.x = b.x0 + (b.tx - b.x0) * (1 - (1 - p) * (1 - p));
        b.y += (92 - b.y) * Math.min(1, dt * 2);
        if (p >= 1) { b.mode = 'norm'; }
      }
    };
    b.drawExtra = function (g, e) {
      if (e.mode === 'tele') {
        if (((e.mt * 12) | 0) % 2 === 0) { g.fillStyle = '#e8433f'; for (let x = 0; x < e.x - 40; x += 6) g.fillRect(x, Math.round(e.y), 3, 1); }
        VR.text(g, '!', e.x - 52, e.y - 3, '#ffd93b', 2);
      }
    };
    b.onDown = function () { C.say('CAPT. RUSTBEARD', 'TELL THE SPATULA I SAID HI! AAAAAAH!', 3.5); };
    return b;
  };
})();
