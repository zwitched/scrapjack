'use strict';
/* SCRAPJACK - all art is drawn in code (pixel maps + procedural painters). No external assets. */
(function () {
  const S = VR.SPR = {};
  const F = { flipX: true };
  const E = (rows, extra) => VR.sprite(rows, Object.assign({ symV: true, flipX: true }, extra || {}));

  // ---- player: "The Patchwork" (faces right) ----
  S.player = VR.sprite([
    '...kk.............',
    '..kRRkk...........',
    '..kRrRkkkkk.......',
    '.kkRggggggkkk.....',
    'kGGgggbbbggggkkk..',
    '.kGggbccbggwwwwkk.',
    '..kkggbbggwwwwwwkk',
    '...kkggggggwwwwwwwk'
  ], { symV: true });
  S.playerFlame = [
    VR.sprite(['..yy', '.oyyw', 'roywww'].concat([]), { symV: true, flipX: true }),
    VR.sprite(['...y', '..oyw', '.roywww'], { symV: true, flipX: true })
  ];

  // ---- enemies (face left) ----
  S.scout = E([
    '...kk......',
    '..krrk.kk..',
    '.krRRkkrrk.',
    'kRooRRrrwyk'
  ]);
  S.dart = E([
    '..kk......',
    '.kRRkkk...',
    'kRoorrrrwk'
  ]);
  S.gunship = E([
    '....kkk.........',
    '...kGGGkk.......',
    '..kGgggGkkkk....',
    '.kGgDDgggGGGkk..',
    'kRRgDDDgggrrrGk.',
    'kRoogggwwgrrrrrk'
  ]);
  S.heavy = E([
    '......kkkk............',
    '.....kGGGGkk..........',
    '...kkGggggGGkkkk......',
    '..kGGggDDgggGGGGkk....',
    '.kRRGggDDDgggggrrGk...',
    'kRooRGggggggggrrrrGk..',
    'kRoyoRGGGGGGGGGrrrrrkk',
    'kRoyyooRRRRRRRRRrrrrrk'
  ]);
  S.turret = VR.sprite([
    '...kkkk...',
    '..kGggGk..',
    '.kGgrrgGk.',
    '.kGgrRgGk.',
    'kkDDDDDDkk'
  ]);
  S.mine = VR.sprite([
    '....y',
    '.k..k',
    '..kRR',
    '.kRrr',
    'ykRro'
  ], { symH: true, symV: true });
  S.drone = E([
    '..kk...',
    '.kGGk.k',
    'kGrrGGk',
    'kgrwrrk'
  ]);
  S.crate = VR.sprite([
    'kkkkkkkkkk', 'kssssssssk', 'ksTTTTTTsk', 'ksTyyyyTsk', 'ksTyTTyTsk',
    'ksTyTTyTsk', 'ksTyyyyTsk', 'ksTTTTTTsk', 'kssssssssk', 'kkkkkkkkkk'
  ]);
  S.hauler = E([
    '..kkkkkkkkkkkk......',
    '.kwwwwwwwwwwwkkk....',
    'kwggGGggGGggwwwkk...',
    'kRRRRRRRRRRRRwwwwk..',
    'kroooorroooorrrwwwwk'
  ]);
  S.model = VR.sprite([
    '...kkkkkkk....',
    '..kwwwwwwkkk..',
    '.kwggggggwwwk.',
    'kRRRRRRRRrrrwk'
  ], { symV: true });

  // ---- bullets ----
  S.eOrb = VR.sprite(['.kkk.', 'korok', 'kowok', 'korok', '.kkk.']);
  S.eOrbBig = VR.sprite(['..kkkkk..', '.koooook.', 'koyyyyyok', 'koywwwyok', 'koywwwyok', 'koywwwyok', 'koyyyyyok', '.koooook.', '..kkkkk..']);
  S.eOrbPink = VR.sprite(['.kkk.', 'kmpmk', 'kpwpk', 'kmpmk', '.kkk.']);
  S.eNeedle = VR.sprite(['.kkkkk.', 'korrwwk', '.kkkkk.']);
  S.eMissile = VR.sprite(['..kkkk.', 'kkRRrok', 'kyoRrrk', 'kkRRrok', '..kkkk.']);
  S.pBolt = VR.sprite(['kkkkkkk', 'kcwwwwc', 'kcwwwwc', 'kkkkkkk']);
  S.pBoltBig = VR.sprite(['kkkkkkk', 'cwwwwwc', 'cwwwwwc', 'kkkkkkk']);
  S.pMissile = VR.sprite(['.kkkk.', 'kowwck', '.kkkk.']);

  // ---- helpers for big painted boss sprites ----
  function rect(g, x, y, w, h, col) { g.fillStyle = col; g.fillRect(x, y, w, h); }
  function disk(g, cx, cy, r, col) {
    g.fillStyle = col;
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.4) g.fillRect(cx + x, cy + y, 1, 1);
  }
  function outline(c) { // add 1px dark outline around opaque pixels
    const w = c.width, h = c.height, g = c.getContext('2d');
    const d = g.getImageData(0, 0, w, h), o = g.getImageData(0, 0, w, h);
    const A = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : d.data[(y * w + x) * 4 + 3];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (A(x, y) === 0 && (A(x - 1, y) || A(x + 1, y) || A(x, y - 1) || A(x, y + 1))) {
        const i = (y * w + x) * 4; o.data[i] = 13; o.data[i + 1] = 11; o.data[i + 2] = 20; o.data[i + 3] = 255;
      }
    }
    g.putImageData(o, 0, 0);
  }
  function bossSprite(w, h, half, full, seed) {
    const hh = Math.ceil(h / 2), top = VR.makeCanvas(w, hh), tg = top.getContext('2d');
    const R = VR.rng(seed);
    half(tg, w, hh, R);
    const c = VR.makeCanvas(w + 2, h + 2, true), g = c.getContext('2d');
    g.drawImage(top, 1, 1);
    g.save(); g.translate(0, h + 1 + (h % 2 ? 0 : 0)); g.scale(1, -1); g.drawImage(top, 1, h % 2 ? 1 : 0 + 0); g.restore();
    if (full) full(g, w + 2, h + 2, R);
    outline(c);
    return c;
  }
  function wrapSprite(c) { // sprite object from canvas
    const w = c.width, h = c.height, o = VR.makeCanvas(w, h), g = o.getContext('2d');
    g.drawImage(c, 0, 0); /* boss art is drawn facing left already */
    const f = VR.makeCanvas(w, h), fg = f.getContext('2d');
    fg.drawImage(o, 0, 0); fg.globalCompositeOperation = 'source-atop'; fg.fillStyle = '#fff'; fg.fillRect(0, 0, w, h);
    return { c: o, w: w, h: h, flash: f, hurt: f };
  }
  function skull(g, x, y) {
    const rows = ['.wwwww.', 'wwwwwww', 'wkwwwkw', 'wkwwwkw', 'wwwkwww', '.wwwww.', '.wkwkw.'];
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { if (r[i] === '.') continue; rect(g, x + i, y + j, 1, 1, r[i] === 'w' ? '#f4f1e8' : '#0d0b14'); } });
  }

  // ---- Boss 1: THE COLANDER (scrap barge) ----
  S.colander = wrapSprite(bossSprite(64, 44, function (g, w, hh, R) {
    rect(g, 6, 5, 48, hh - 5, '#5d667c');
    rect(g, 4, 11, 4, hh - 11, '#5d667c');
    rect(g, 8, 5, 46, 2, '#a9b1c4');
    rect(g, 50, 7, 14, hh - 7, '#343a50');
    rect(g, 58, 12, 6, hh - 12, '#ff9a2e'); rect(g, 60, 13, 4, hh - 13, '#ffd93b');
    rect(g, 32, 0, 14, 5, '#a9b1c4'); rect(g, 34, 1, 10, 3, '#47e6e0'); rect(g, 34, 1, 10, 1, '#f4f1e8');
    for (let i = 0; i < 9; i++) { // rust
      rect(g, 8 + Math.floor(R() * 40), 7 + Math.floor(R() * (hh - 10)), 3 + Math.floor(R() * 4), 2 + Math.floor(R() * 2), R() < 0.5 ? '#a8693e' : '#5a3624');
    }
    for (let i = 0; i < 12; i++) { // colander holes
      const hx = 10 + Math.floor(R() * 36), hy = 8 + Math.floor(R() * (hh - 10));
      disk(g, hx, hy, 2, '#0d0b14'); rect(g, hx, hy, 1, 1, '#ff9a2e');
    }
    for (let x = 8; x < 52; x += 6) rect(g, x, 8, 1, 1, '#f4f1e8');
    rect(g, 0, 17, 12, 4, '#343a50'); rect(g, 0, 18, 6, 2, '#0d0b14');
  }, function (g, w, h) {
    skull(g, 26, Math.floor(h / 2) - 3);
    rect(g, 22, Math.floor(h / 2) + 5, 16, 2, '#e8433f');
  }, 11));

  // ---- Boss 2: BIG GERTIE (mining platform) ----
  S.gertie = wrapSprite(bossSprite(76, 56, function (g, w, hh, R) {
    for (let x = 0; x < 26; x++) { // drill cone
      const hgt = Math.floor(x * 0.55) + 1;
      for (let y = hh - hgt; y < hh; y++) rect(g, x, y, 1, 1, ((x + y) >> 2) & 1 ? '#ffd93b' : '#343a50');
    }
    rect(g, 26, 7, 38, hh - 7, '#ffd93b'); rect(g, 26, 7, 38, 2, '#fff2a0');
    for (let x = 26; x < 64; x += 8) { rect(g, x, 10, 4, 3, '#0d0b14'); rect(g, x + 4, 10, 4, 3, '#ffd93b'); }
    rect(g, 44, 0, 8, 8, '#a9b1c4'); rect(g, 40, 0, 16, 2, '#5d667c');
    rect(g, 64, 12, 12, hh - 12, '#343a50');
    for (let y = 14; y < hh; y += 6) { rect(g, 70, y, 6, 3, '#ff62b4'); rect(g, 72, y, 4, 3, '#f4f1e8'); }
    disk(g, 46, 17, 5, '#a9b1c4'); disk(g, 46, 17, 3, '#5d667c'); rect(g, 41, 16, 5, 2, '#0d0b14');
    disk(g, 33, 20, 4, '#47e6e0'); rect(g, 31, 18, 2, 2, '#f4f1e8');
    for (let i = 0; i < 7; i++) rect(g, 28 + Math.floor(R() * 34), 22 + Math.floor(R() * (hh - 24)), 3, 2, '#b88a1c');
  }, function (g, w, h) {
    rect(g, 36, Math.floor(h / 2) - 1, 22, 2, '#0d0b14');
  }, 22));

  // ---- Final boss: THE OVERDUE NOTICE (Rustbeard's cruiser) ----
  S.overdue = wrapSprite(bossSprite(88, 60, function (g, w, hh, R) {
    for (let x = 0; x < 20; x++) rect(g, x, hh - 1 - Math.floor(x * 0.5), 1, Math.floor(x * 0.5) + 1, '#a9b1c4'); // ram prow
    rect(g, 14, 8, 58, hh - 8, '#6b2fa3'); rect(g, 14, 8, 58, 2, '#c65bff');
    rect(g, 18, 12, 50, 2, '#ffd93b'); rect(g, 18, 15, 50, 1, '#8e2335');
    rect(g, 44, 0, 18, 9, '#343a50'); rect(g, 47, 2, 12, 4, '#47e6e0'); rect(g, 47, 2, 12, 1, '#f4f1e8');
    rect(g, 70, 10, 18, hh - 10, '#343a50');
    for (let y = 14; y < hh; y += 7) { rect(g, 80, y, 8, 4, '#ff9a2e'); rect(g, 83, y, 5, 4, '#ffd93b'); }
    rect(g, 4, hh - 8, 22, 5, '#5d667c'); rect(g, 0, hh - 7, 8, 3, '#0d0b14'); rect(g, 6, hh - 7, 18, 1, '#ff62b4');
    disk(g, 30, 20, 4, '#ff62b4'); disk(g, 30, 20, 2, '#f4f1e8');
    disk(g, 56, 22, 4, '#ff62b4'); disk(g, 56, 22, 2, '#f4f1e8');
    for (let i = 0; i < 10; i++) rect(g, 18 + Math.floor(R() * 48), 17 + Math.floor(R() * (hh - 19)), 2, 2, '#4d1f80');
    for (let x = 16; x < 70; x += 5) rect(g, x, 9, 1, 1, '#ffd93b');
  }, function (g, w, h) {
    skull(g, 36, Math.floor(h / 2) - 3);
    rect(g, 30, Math.floor(h / 2) + 6, 20, 2, '#e8433f');
    // captain on the bridge: ginger beard, black hat
    rect(g, 52, 7, 4, 3, '#e6c9a0'); rect(g, 52, 10, 4, 2, '#ff9a2e'); rect(g, 51, 5, 6, 2, '#0d0b14');
  }, 33));

  // ---- pickups ----
  function pickup(letter, col, dark) {
    const c = VR.makeCanvas(11, 11), g = c.getContext('2d');
    rect(g, 1, 0, 9, 11, '#0d0b14'); rect(g, 0, 1, 11, 9, '#0d0b14');
    rect(g, 1, 1, 9, 9, dark); rect(g, 2, 2, 7, 7, col);
    VR.text(g, letter, 4, 3, '#0d0b14', 1);
    return { c: c, w: 11, h: 11 };
  }
  S.pickups = {
    P: pickup('P', '#ff9a2e', '#8e2335'), S: pickup('S', '#47e6e0', '#1f8c93'),
    B: pickup('B', '#e8433f', '#5a1a28'), U: pickup('1', '#49dc6e', '#1f8a4c')
  };
  S.coin = VR.sprite(['..y..', '.yYy.', 'yYwYy', '.yYy.', '..y..']);
  S.lifeIcon = VR.sprite(['..kk....', '.kbbkkk.', 'kbggwwwk', '.kbbkkk.', '..kk....'].slice(0, 5), {});
  S.bombIcon = VR.sprite(['.kkk.', 'kroyk', 'kryyk', 'kroyk', '.kkk.']);

  // ---- asteroids per level palette ----
  VR.makeRocks = function (lvl) {
    const cols = [
      ['#4a2f1e', '#7a4a2c', '#a8693e', '#d08a52'],
      ['#1f3f3a', '#2f6a5f', '#4f9e8a', '#86d2b4'],
      ['#34204f', '#5a3a86', '#8a5cc0', '#bf92ee']
    ][lvl - 1];
    const R = VR.rng(100 + lvl), out = { s: [], m: [], l: [] };
    function rock(r) {
      const d = r * 2 + 3, c = VR.makeCanvas(d, d, true), g = c.getContext('2d');
      const lumps = []; for (let i = 0; i < 7; i++) lumps.push([R() * Math.PI * 2, 0.75 + R() * 0.45]);
      const cx = d / 2 - 0.5, cy = d / 2 - 0.5;
      for (let y = 0; y < d; y++) for (let x = 0; x < d; x++) {
        const dx = x - cx, dy = y - cy, dist = Math.sqrt(dx * dx + dy * dy), a = Math.atan2(dy, dx);
        let edge = r; for (const l of lumps) edge += Math.cos((a - l[0]) * 2) * 0.35 * (l[1] - 0.9) * r * 0.5;
        if (dist <= edge) {
          const lit = (-dx * 0.6 - dy * 0.8) / r; let sh = lit > 0.35 ? 3 : lit > -0.05 ? 2 : lit > -0.5 ? 1 : 0;
          if (R() < 0.08 && r > 5) sh = Math.max(0, sh - 1);
          g.fillStyle = cols[sh]; g.fillRect(x, y, 1, 1);
        }
      }
      if (r > 6) for (let i = 0; i < r / 3; i++) { // craters
        const px = Math.floor(cx + (R() - 0.5) * r), py = Math.floor(cy + (R() - 0.5) * r);
        g.fillStyle = cols[0]; g.fillRect(px, py, 2, 2); g.fillStyle = cols[3]; g.fillRect(px - 1, py - 1, 1, 1);
      }
      outline(c); return { c: c, w: d + 2, h: d + 2, flash: null };
    }
    for (let i = 0; i < 3; i++) { out.s.push(rock(4)); out.m.push(rock(7)); out.l.push(rock(12)); }
    ['s', 'm', 'l'].forEach(k => out[k].forEach(s => {
      const f = VR.makeCanvas(s.w, s.h), fg = f.getContext('2d'); fg.drawImage(s.c, 0, 0);
      fg.globalCompositeOperation = 'source-atop'; fg.fillStyle = '#fff'; fg.fillRect(0, 0, s.w, s.h); s.flash = f;
    }));
    return out;
  };
  VR.paint = { rect: rect, disk: disk, outline: outline };
})();
