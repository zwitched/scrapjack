'use strict';
/* SCRAPJACK - util: palette, sprite builder, pixel font, rng, helpers */
const VR = window.VR = { W: 320, H: 180 };

VR.rng = function (seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
VR.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
VR.lerp = (a, b, t) => a + (b - a) * t;
VR.rand = (a, b) => a + Math.random() * (b - a);
VR.irand = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
VR.pick = arr => arr[Math.floor(Math.random() * arr.length)];

VR.PAL = {
  k: '#0d0b14', w: '#f4f1e8', g: '#a9b1c4', G: '#5d667c', D: '#343a50',
  r: '#e8433f', R: '#8e2335', o: '#ff9a2e', y: '#ffd93b', Y: '#b88a1c',
  b: '#4a86ff', B: '#2447a8', c: '#47e6e0', C: '#1f8c93',
  n: '#49dc6e', N: '#1f8a4c', p: '#c65bff', P: '#6b2fa3', m: '#ff62b4',
  t: '#a8693e', T: '#5a3624', s: '#e6c9a0'
};

VR.makeCanvas = function (w, h, readback) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  if (readback) c.getContext('2d', { willReadFrequently: true });
  return c;
};

/* Build a sprite from rows of palette characters.
   opts.symV  : rows describe top half (incl. centre row); mirrored vertically
   opts.symH  : rows describe left half (incl. centre col); mirrored horizontally
   opts.flipX : face left
   opts.pal   : palette overrides {char: '#rrggbb'} */
VR.sprite = function (rows, opts) {
  opts = opts || {};
  let rs = rows.slice();
  if (opts.symV) rs = rs.concat(rows.slice(0, -1).reverse());
  if (opts.symH) rs = rs.map(r => r + r.slice(0, -1).split('').reverse().join(''));
  const h = rs.length, w = Math.max.apply(null, rs.map(r => r.length));
  const c = VR.makeCanvas(w, h), g = c.getContext('2d');
  const pal = Object.assign({}, VR.PAL, opts.pal || {});
  for (let y = 0; y < h; y++) {
    const r = rs[y];
    for (let x = 0; x < r.length; x++) {
      const ch = r[x]; if (ch === '.' || ch === ' ') continue;
      const col = pal[ch]; if (!col) continue;
      const px = opts.flipX ? (w - 1 - x) : x;
      g.fillStyle = col; g.fillRect(px, y, 1, 1);
    }
  }
  const s = { c: c, w: w, h: h };
  const f = VR.makeCanvas(w, h), fg = f.getContext('2d');
  fg.drawImage(c, 0, 0); fg.globalCompositeOperation = 'source-atop';
  fg.fillStyle = '#fff'; fg.fillRect(0, 0, w, h);
  s.flash = f;
  const d = VR.makeCanvas(w, h), dg = d.getContext('2d');
  dg.drawImage(c, 0, 0); dg.globalCompositeOperation = 'source-atop';
  dg.fillStyle = 'rgba(255,60,60,0.55)'; dg.fillRect(0, 0, w, h);
  s.hurt = d;
  return s;
};

/* ---- 3x5 pixel font ---- */
VR.FONT = {
  'A': '010101111101101', 'B': '110101110101110', 'C': '011100100100011', 'D': '110101101101110',
  'E': '111100110100111', 'F': '111100110100100', 'G': '011100101101011', 'H': '101101111101101',
  'I': '111010010010111', 'J': '001001001101010', 'K': '101101110101101', 'L': '100100100100111',
  'M': '101111111101101', 'N': '110101101101101', 'O': '010101101101010', 'P': '110101110100100',
  'Q': '010101101110011', 'R': '110101110101101', 'S': '011100010001110', 'T': '111010010010010',
  'U': '101101101101111', 'V': '101101101101010', 'W': '101101111111101', 'X': '101101010101101',
  'Y': '101101010010010', 'Z': '111001010100111',
  '0': '111101101101111', '1': '010110010010111', '2': '110001010100111', '3': '110001010001110',
  '4': '101101111001001', '5': '111100110001110', '6': '011100111101111', '7': '111001010010010',
  '8': '111101111101111', '9': '111101111001110',
  '.': '000000000000010', ',': '000000000010100', '!': '010010010000010', '?': '110001010000010',
  ':': '000010000010000', ';': '000010000010100', '-': '000000111000000', '+': '000010111010000',
  '/': '001001010100100', "'": '010010000000000', '"': '101101000000000', '(': '010100100100010',
  ')': '010001001001010', '<': '001010100010001', '>': '100010001010100', '=': '000111000111000',
  '*': '000101010101000', '%': '101001010100101', '_': '000000000000111', '#': '101111101111101',
  ' ': '000000000000000', '&': '010101010101011', '$': '011110010011110'
};
VR._glyphCache = {};
VR.glyph = function (ch, color) {
  const key = ch + color;
  let c = VR._glyphCache[key]; if (c) return c;
  const bits = VR.FONT[ch] || VR.FONT['?'];
  c = VR.makeCanvas(3, 5); const g = c.getContext('2d'); g.fillStyle = color;
  for (let i = 0; i < 15; i++) if (bits[i] === '1') g.fillRect(i % 3, (i / 3) | 0, 1, 1);
  VR._glyphCache[key] = c; return c;
};
VR.textWidth = (s, sc) => { sc = sc || 1; return s.length * 4 * sc - sc; };
/* align: 'left' | 'center' | 'right'; shadow: colour or falsy */
VR.text = function (g, str, x, y, color, sc, align, shadow) {
  str = String(str).toUpperCase(); sc = sc || 1;
  const w = VR.textWidth(str, sc);
  if (align === 'center') x -= Math.floor(w / 2); else if (align === 'right') x -= w;
  x = Math.round(x); y = Math.round(y);
  g.imageSmoothingEnabled = false;
  if (shadow) {
    for (let i = 0; i < str.length; i++) {
      if (str[i] !== ' ') g.drawImage(VR.glyph(str[i], shadow), x + i * 4 * sc + sc, y + sc, 3 * sc, 5 * sc);
    }
  }
  for (let i = 0; i < str.length; i++) {
    if (str[i] !== ' ') g.drawImage(VR.glyph(str[i], color), x + i * 4 * sc, y, 3 * sc, 5 * sc);
  }
};
VR.wrap = function (str, maxChars) {
  const words = String(str).split(' '), lines = []; let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur); return lines;
};
/* pixel circle outline (no anti-aliasing) */
VR.ring = function (g, cx, cy, r, color, th) {
  g.fillStyle = color; th = th || 1;
  const n = Math.max(12, Math.floor(r * 3));
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), th, th);
  }
};
VR.overlap = (a, b) => a.x - a.hw < b.x + b.hw && a.x + a.hw > b.x - b.hw && a.y - a.hh < b.y + b.hh && a.y + a.hh > b.y - b.hh;
