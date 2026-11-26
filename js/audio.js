'use strict';
/* SCRAPJACK - WebAudio chiptune engine: synthesized SFX + a small step sequencer. No audio files. */
VR.audio = (function () {
  let ctx = null, master = null, musicBus = null, sfxBus = null, noiseBuf = null;
  let muted = false, timer = null, track = null, step = 0, nextT = 0, trackName = '', loopCount = 0;
  const A = { ready: false };
  try { muted = localStorage.getItem('scrapjack.muted') === '1'; } catch (e) {}

  const NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
  function midi(tok) {
    const m = /^([a-g])(#|b)?(\d)$/.exec(tok); if (!m) return null;
    return 12 * (parseInt(m[3], 10) + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const seq = s => s.trim().split(/\s+/).map(t => t === '.' ? null : t === '-' ? '-' : midi(t));

  /* tracks: 8th-note grid. lead/bass/arp are token strings; drums: k/s/h strings per bar (8 chars) cycle */
  const TRACKS = {
    title: { bpm: 104, loop: true,
      lead: seq('a4 - c5 - e5 - d5 c5  b4 - - - g4 - a4 b4  c5 - e5 - g5 - e5 d5  c5 - - - . . . .'),
      bass: seq('a2 - a2 - a2 - a2 a2  g2 - g2 - g2 - g2 g2  f2 - f2 - f2 - f2 f2  e2 - e2 - e2 - e2 e2'),
      arp: seq('a3 c4 e4 c4 a3 c4 e4 c4  g3 b3 d4 b3 g3 b3 d4 b3  f3 a3 c4 a3 f3 a3 c4 a3  e3 g#3 b3 g#3 e3 g#3 b3 g#3'),
      kick: 'x.......', snare: '....x...', hat: 'x.x.x.x.' },
    l1: { bpm: 148, loop: true,
      lead: seq('e5 - . e5 g5 - e5 d5  e5 - . b4 d5 - . .  e5 - . e5 g5 - a5 g5  e5 - d5 - b4 - . .  c5 - . c5 e5 - c5 b4  c5 - . g4 b4 - . .  a4 - c5 - e5 - g5 - a5 - - - g5 e5 d5 b4'),
      bass: seq('e2 e2 e3 e2 e2 e3 e2 e3  e2 e2 e3 e2 e2 e3 d3 e3  c2 c2 c3 c2 c2 c3 c2 c3  a1 a1 a2 a1 a1 a2 b1 b1'),
      arp: seq('e4 g4 b4 g4 e4 g4 b4 g4  e4 g4 b4 g4 e4 g4 b4 g4  c4 e4 g4 e4 c4 e4 g4 e4  a3 c4 e4 c4 b3 d4 f#4 d4'),
      kick: 'x..xx...', snare: '....x..x', hat: 'xxxxxxxx' },
    l2: { bpm: 132, loop: true,
      lead: seq('d5 - - f5 - - a5 -  g5 - f5 - e5 - - .  d5 - - f5 - - c6 -  bb5 - a5 - g5 - - .  bb4 - d5 - f5 - g5 -  a5 - - - f5 - d5 -  e5 - g5 - bb5 - a5 -  g5 - f5 - d5 - - -'),
      bass: seq('d2 . d3 . d2 . d3 d2  d2 . d3 . d2 . c3 d2  bb1 . bb2 . bb1 . bb2 bb1  a1 . a2 . a1 . a2 a1'),
      arp: seq('d4 a4 f4 a4 d5 a4 f4 a4  d4 a4 f4 a4 d5 a4 f4 a4  bb3 f4 d4 f4 bb4 f4 d4 f4  a3 e4 c#4 e4 a4 e4 c#4 e4'),
      kick: 'x...x...', snare: '....x...', hat: '..x...x.' },
    l3: { bpm: 160, loop: true,
      lead: seq('b4 b4 - d5 - b4 - a4  b4 b4 - e5 - d5 - b4  g4 g4 - b4 - g4 - f#4  e4 - g4 - b4 - - -  b4 b4 - d5 - b4 - a4  b4 b4 - f#5 - e5 - d5  c5 - e5 - g5 - e5 -  f#5 - e5 - d5 - b4 -'),
      bass: seq('b1 b1 b2 b1 b1 b2 b1 b2  b1 b1 b2 b1 b1 b2 a2 b2  g1 g1 g2 g1 g1 g2 g1 g2  e1 e1 e2 e1 f#1 f#1 f#2 f#1'),
      arp: seq('b3 d4 f#4 d4 b3 d4 f#4 d4  b3 d4 f#4 d4 b3 d4 f#4 d4  g3 b3 d4 b3 g3 b3 d4 b3  e3 g3 b3 g3 f#3 a3 c#4 a3'),
      kick: 'x.x.x.xx', snare: '..x...x.', hat: 'xxxxxxxx' },
    boss: { bpm: 170, loop: true,
      lead: seq('f#5 - f#5 - a5 - f#5 e5  d5 - d5 - f#5 - e5 d5  c#5 - c#5 - e5 - c#5 b4  c#5 - e5 - f#5 - - -'),
      bass: seq('f#1 f#2 f#1 f#2 f#1 f#2 f#1 f#2  d1 d2 d1 d2 d1 d2 d1 d2  c#2 c#3 c#2 c#3 c#2 c#3 c#2 c#3  f#1 f#2 f#1 f#2 a1 a2 c#2 c#3'),
      arp: seq('f#4 a4 c#5 a4 f#4 a4 c#5 a4  d4 f#4 a4 f#4 d4 f#4 a4 f#4  c#4 e4 g#4 e4 c#4 e4 g#4 e4  f#4 a4 c#5 a4 f#4 a4 c#5 a4'),
      kick: 'x.xxx.xx', snare: '..x...x.', hat: 'xxxxxxxx' },
    final: { bpm: 180, loop: true,
      lead: seq('e5 e5 g5 - e5 - b5 -  a5 - g5 - e5 - d5 -  c5 c5 e5 - c5 - g5 -  f#5 - e5 - d#5 - b4 -  e5 e5 g5 - e5 - b5 -  c6 - b5 - a5 - g5 -  f#5 g5 a5 b5 c6 b5 a5 g5  f#5 - d#5 - e5 - - -'),
      bass: seq('e1 e2 e1 e2 e1 e2 e1 e2  a1 a2 a1 a2 a1 a2 a1 a2  c2 c3 c2 c3 c2 c3 c2 c3  b1 b2 b1 b2 b1 b2 b1 b2'),
      arp: seq('e4 g4 b4 g4 e4 g4 b4 g4  a3 c4 e4 c4 a3 c4 e4 c4  c4 e4 g4 e4 c4 e4 g4 e4  b3 d#4 f#4 d#4 b3 d#4 f#4 d#4'),
      kick: 'xx.xx.xx', snare: '..x...xx', hat: 'xxxxxxxx' },
    victory: { bpm: 120, loop: false,
      lead: seq('c5 - e5 - g5 - c6 - . - g5 - c6 - - - e6 - d6 - c6 - g5 - e5 - c5 - - - . .'),
      bass: seq('c3 - c3 - e3 - g3 -  c3 - c3 - g2 - c3 -  c3 - c3 - e3 - g3 -  c3 - - - - - - -'),
      arp: seq('c4 e4 g4 e4 c4 e4 g4 e4  c4 e4 g4 e4 c4 e4 g4 e4  c4 e4 g4 e4 c4 e4 g4 e4  e4 g4 c5 g4 e4 g4 c5 -'),
      kick: 'x...x...', snare: '....x...', hat: 'x.x.x.x.' },
    gameover: { bpm: 70, loop: false,
      lead: seq('e4 - - - d4 - - -  c4 - - - b3 - - -  a3 - - - - - - -  . . . . . . . .'),
      bass: seq('a2 - - - - - - -  f2 - - - e2 - - -  a1 - - - - - - -  . . . . . . . .'),
      arp: null, kick: '........', snare: '........', hat: '........' }
  };

  function init() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
      master.connect(comp); comp.connect(ctx.destination);
      musicBus = ctx.createGain(); musicBus.gain.value = 0.34; musicBus.connect(master);
      sfxBus = ctx.createGain(); sfxBus.gain.value = 0.7; sfxBus.connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      A.ready = true; if (track) nextT = ctx.currentTime + 0.1;
    } catch (e) { ctx = null; }
    return ctx;
  }
  function resume() {
    init();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    /* iOS Safari: a silent buffer in the same user-gesture tick unlocks audio. */
    try {
      const b = ctx.createBuffer(1, 1, ctx.sampleRate || 22050);
      const src = ctx.createBufferSource(); src.buffer = b; src.connect(ctx.destination); src.start(0);
    } catch (e) {}
  }

  function tone(bus, type, f0, f1, t, dur, vol, attack) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    attack = attack || 0.004;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(bus, t, dur, vol, f0, f1) {
    if (!ctx) return;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(f0 || 4000, t);
    if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  /* ---- SFX ---- */
  const lastPlay = {};
  function gate(name, ms) { const n = performance.now(); if (lastPlay[name] && n - lastPlay[name] < ms) return false; lastPlay[name] = n; return true; }
  const SFX = {
    shoot() { const t = ctx.currentTime; tone(sfxBus, 'square', 880, 330, t, 0.07, 0.10); },
    shoot2() { const t = ctx.currentTime; tone(sfxBus, 'square', 1000, 400, t, 0.08, 0.10); tone(sfxBus, 'square', 700, 300, t, 0.08, 0.06); },
    missile() { const t = ctx.currentTime; noise(sfxBus, t, 0.18, 0.12, 3000, 500); tone(sfxBus, 'sawtooth', 300, 120, t, 0.18, 0.06); },
    hit() { const t = ctx.currentTime; tone(sfxBus, 'square', 220, 110, t, 0.05, 0.12); noise(sfxBus, t, 0.05, 0.08, 6000); },
    boom() { const t = ctx.currentTime; noise(sfxBus, t, 0.35, 0.35, 2600, 150); tone(sfxBus, 'triangle', 140, 40, t, 0.3, 0.3); },
    bigboom() { const t = ctx.currentTime; noise(sfxBus, t, 0.9, 0.5, 2200, 80); tone(sfxBus, 'triangle', 110, 28, t, 0.8, 0.45); tone(sfxBus, 'sawtooth', 70, 25, t, 0.7, 0.2); },
    hurt() { const t = ctx.currentTime; noise(sfxBus, t, 0.4, 0.4, 3000, 200); tone(sfxBus, 'sawtooth', 300, 60, t, 0.4, 0.25); },
    bomb() { const t = ctx.currentTime; noise(sfxBus, t, 1.1, 0.5, 5000, 100); tone(sfxBus, 'sawtooth', 80, 600, t, 0.5, 0.2); tone(sfxBus, 'triangle', 200, 30, t + 0.1, 0.9, 0.35); },
    power() { const t = ctx.currentTime; [523, 659, 784, 1047].forEach((f, i) => tone(sfxBus, 'square', f, f, t + i * 0.055, 0.09, 0.14)); },
    coin() { const t = ctx.currentTime; tone(sfxBus, 'square', 1320, 1320, t, 0.04, 0.09); tone(sfxBus, 'square', 1760, 1760, t + 0.04, 0.07, 0.09); },
    oneup() { const t = ctx.currentTime; [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(sfxBus, 'square', f, f, t + i * 0.07, 0.1, 0.14)); },
    select() { const t = ctx.currentTime; tone(sfxBus, 'square', 660, 660, t, 0.05, 0.12); },
    confirm() { const t = ctx.currentTime; tone(sfxBus, 'square', 523, 523, t, 0.05, 0.14); tone(sfxBus, 'square', 784, 784, t + 0.05, 0.1, 0.14); },
    back() { const t = ctx.currentTime; tone(sfxBus, 'square', 500, 300, t, 0.1, 0.12); },
    pause() { const t = ctx.currentTime; tone(sfxBus, 'triangle', 440, 440, t, 0.08, 0.2); tone(sfxBus, 'triangle', 330, 330, t + 0.08, 0.1, 0.2); },
    combo() { const t = ctx.currentTime; tone(sfxBus, 'triangle', 700, 1400, t, 0.12, 0.16); },
    warn() { const t = ctx.currentTime; for (let i = 0; i < 3; i++) { tone(sfxBus, 'sawtooth', 440, 440, t + i * 0.5, 0.25, 0.2); tone(sfxBus, 'sawtooth', 330, 330, t + i * 0.5 + 0.25, 0.25, 0.2); } },
    laser() { const t = ctx.currentTime; noise(sfxBus, t, 0.7, 0.2, 1500, 800); tone(sfxBus, 'sawtooth', 120, 100, t, 0.7, 0.2); },
    charge() { const t = ctx.currentTime; tone(sfxBus, 'sawtooth', 80, 700, t, 0.8, 0.14); },
    ebullet() { const t = ctx.currentTime; tone(sfxBus, 'square', 440, 220, t, 0.06, 0.05); },
    taunt() { const t = ctx.currentTime; tone(sfxBus, 'square', 220, 180, t, 0.08, 0.1); tone(sfxBus, 'square', 260, 200, t + 0.1, 0.08, 0.1); }
  };
  A.sfx = function (name) {
    if (!ctx || muted || ctx.state !== 'running') return;
    const lim = { shoot: 70, shoot2: 70, hit: 40, ebullet: 90, boom: 30, missile: 100, coin: 30 }[name];
    if (lim && !gate(name, lim)) return;
    try { SFX[name](); } catch (e) {}
  };

  /* ---- music sequencer ---- */
  function scheduleStep(t) {
    const T = track, sd = 60 / T.bpm / 2, len = T.lead.length;
    const i = step % len, bar = Math.floor(i / 8) % 4, pos = i % 8;
    function play(arr, type, bus, vol, dur, oct) {
      if (!arr) return; const n = arr[i % arr.length]; if (n === null || n === '-' || n === undefined) return;
      let d = sd * dur; for (let k = 1; k < 8; k++) { if (arr[(i + k) % arr.length] === '-') d += sd; else break; }
      tone(bus, type, hz(n + (oct || 0)), hz(n + (oct || 0)), t, d, vol, 0.006);
    }
    play(T.lead, 'square', musicBus, 0.16, 0.9);
    play(T.bass, 'triangle', musicBus, 0.42, 0.85);
    if (T.arp) { const n = T.arp[i % T.arp.length]; if (n) tone(musicBus, 'square', hz(n), hz(n), t, sd * 0.7, 0.045, 0.004); }
    if (T.kick[pos] === 'x') tone(musicBus, 'triangle', 150, 45, t, 0.12, 0.6, 0.002);
    if (T.snare[pos] === 'x') noise(musicBus, t, 0.11, 0.3, 7000, 1500);
    if (T.hat[pos] === 'x') noise(musicBus, t, 0.03, 0.07, 9000, 6000);
    void bar;
  }
  function tick() {
    if (!ctx || !track) return;
    const sd = 60 / track.bpm / 2;
    if (nextT < ctx.currentTime - 0.2 || nextT > ctx.currentTime + 2) nextT = ctx.currentTime + 0.06;
    while (nextT < ctx.currentTime + 0.15) {
      if (ctx.state === 'running') scheduleStep(nextT);
      nextT += sd; step++;
      if (!track.loop && step >= track.lead.length) { track = null; trackName = ''; return; }
      if (step % track.lead.length === 0) loopCount++;
    }
  }
  A.music = function (name) {
    if (name === trackName) return;
    trackName = name; loopCount = 0;
    if (!name || !TRACKS[name]) { track = null; return; }
    track = TRACKS[name]; step = 0;
    if (ctx) nextT = ctx.currentTime + 0.08;
    if (!timer) timer = setInterval(tick, 40);
  };
  A.current = () => trackName;
  A.setMuted = function (m) {
    muted = !!m; try { localStorage.setItem('scrapjack.muted', muted ? '1' : '0'); } catch (e) {}
    if (master) master.gain.value = muted ? 0 : 0.55;
  };
  A.toggleMute = function () { A.setMuted(!muted); return muted; };
  A.isMuted = () => muted;
  A.resume = resume;
  A.suspend = function () { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); };
  A.state = () => ctx ? ctx.state : 'none';
  A.tracks = Object.keys(TRACKS);
  return A;
})();
