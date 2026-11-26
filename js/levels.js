'use strict';
/* SCRAPJACK - story text, level data and wave scripts. All names, ships and places are original. */
VR.STORY = {
  title: 'SCRAPJACK',
  subtitle: 'THE GREAT MODEL HEIST',
  intro: [
    'YEAR 3047. THE CONCORDAT COLLAPSED YEARS AGO, AND NOBODY BOTHERED TO REPLACE IT. THE PIRATES NOTICED FIRST.',
    'YOU ARE DEZ "SCRAPJACK" CALLOWAY: SALVAGER, RELUCTANT HERO, FULL-TIME COLLECTOR.',
    'YOUR PRIDE AND JOY IS A MINT-IN-BOX 1:72 MODEL OF THE LEGENDARY FREIGHTER OLD FAITHFUL. IT SAT ON YOUR SHELF FOR NINE YEARS.',
    'LAST NIGHT, CAPTAIN GIDEON RUSTBEARD WALKED INTO YOUR HANGAR AND TOOK IT. HE LEFT A NOTE: "FINDERS KEEPERS. LOVE, G.R." HE ALSO TOOK THE GOOD SPATULA.',
    'THREE SYSTEMS. ONE PATCHED-UP FIGHTER. NO REFUNDS.'
  ],
  ending: [
    'THE OVERDUE NOTICE SPLITS IN HALF AND RUSTBEARD EJECTS, SCREAMING ABOUT "TRADE SECRETS".',
    'OLD FAITHFUL DRIFTS OUT OF THE WRECKAGE. NOT A SCRATCH. THE BOX IS A LOSS, BUT YOU ALWAYS WANTED AN EXCUSE TO TAKE IT OUT.',
    'THE SPATULA WAS NEVER FOUND. SOME LOSSES ARE PERMANENT.'
  ]
};

VR.LEVELS = [
  {
    name: 'SLAG BELT', sys: 'CINDER SYSTEM',
    flavor: 'RUSTBEARD\'S CREW STRIP-MINES THIS ROCK FIELD. THE ROCKS ARE NOT HAPPY ABOUT IT.',
    music: 'l1', bs: 1.0, bossT: 74, boss: 'colander',
    bg: { bands: ['#0f0810', '#150a12', '#1c0d14', '#251018', '#2f1519'], stars: ['#6f5a6a', '#b9a0a0', '#fff1d6'],
          neb: ['#1b0e15', '#27131a', '#351a1d'], nebDensity: 0.52, far: 'ringed', plate: ['#3a2a30', '#58404a', '#7a5a60'] }
  },
  {
    name: 'VERDIGRIS REACH', sys: 'HOLLOW SYSTEM',
    flavor: 'A NEBULA FULL OF WRECKS, MINES, AND A SURPRISING AMOUNT OF PIRATE PAPERWORK.',
    music: 'l2', bs: 1.12, bossT: 84, boss: 'gertie',
    bg: { bands: ['#03100f', '#051a17', '#07241f', '#0a2e27', '#0e3830'], stars: ['#4f8a80', '#9ad8c4', '#e8fff4'],
          neb: ['#072723', '#0b3a33', '#115246'], nebDensity: 0.40, far: 'moon', plate: ['#1d3a3a', '#2f5d58', '#4b8a80'] }
  },
  {
    name: 'THE DEAD CROWN', sys: 'KORVAN\'S WAKE',
    flavor: 'THE PIRATE KING\'S HOME PORT. SOMEWHERE IN THERE: YOUR MODEL. PROBABLY ON A SHELF. PROBABLY GLOATING.',
    music: 'l3', bs: 1.25, bossT: 92, boss: 'overdue',
    bg: { bands: ['#0b0614', '#12081e', '#1a0b28', '#260e30', '#341238'], stars: ['#7a5a96', '#c9a0e6', '#fff0ff'],
          neb: ['#24102f', '#3c1642', '#5e1e55'], nebDensity: 0.46, far: 'crown', plate: ['#2f1d44', '#4c2f6a', '#7a4a96'] }
  }
];

/* ---- script builder: returns a time-sorted list of spawn events ---- */
VR.buildScript = function (idx) {
  const R = VR.rng(7000 + idx * 131), ev = [];
  const add = (t, k, o) => ev.push(Object.assign({ t: t, k: k }, o || {}));
  const ry = (a, b) => Math.round(a + R() * (b - a));
  const row = (t, k, n, gap, y, o) => { for (let i = 0; i < n; i++) add(t + i * gap, k, Object.assign({ y: y }, o || {})); };
  const vee = (t, k, n, cy, gap, sp, o) => { for (let i = 0; i < n; i++) { const off = Math.ceil(i / 2) * sp * (i % 2 ? 1 : -1); add(t + Math.ceil(i / 2) * gap, k, Object.assign({ y: cy + off }, o || {})); } };
  const rocks = (t0, t1, every, sizes) => { for (let t = t0; t < t1; t += every * (0.7 + R() * 0.6)) add(t, 'rock', { y: ry(22, 162), size: sizes[Math.floor(R() * sizes.length)] }); };
  const plate = (t, top, w, nt) => add(t, 'plate', { top: top, w: w, turrets: nt });
  const crate = (t, y, drop) => add(t, 'crate', { y: y, drop: drop || 'P' });

  if (idx === 0) {
    rocks(1.5, 14, 1.2, ['s', 'm']);
    row(3, 'scout', 4, 0.5, 45); row(8, 'scout', 4, 0.5, 135);
    crate(11, 90, 'P');
    plate(14, false, 130, 2); row(15, 'dart', 3, 0.8, 60);
    plate(19, true, 130, 2); row(20, 'dart', 3, 0.8, 130);
    rocks(22, 30, 1.0, ['m', 'l']);
    vee(27, 'scout', 5, 90, 0.4, 20);
    crate(31, 40, 'B');
    row(33, 'drone', 6, 0.3, 60, { amp: 14 }); row(36, 'drone', 6, 0.3, 120, { amp: 14 });
    rocks(38, 52, 0.55, ['s', 'm', 'l']);
    row(42, 'dart', 4, 0.7, 90);
    add(45, 'hauler', { y: 90, drops: ['P', 'S'] });
    plate(50, false, 150, 3); plate(52, true, 150, 3);
    add(53, 'gunship', { y: 70 });
    vee(58, 'scout', 5, 90, 0.35, 22);
    rocks(58, 66, 0.9, ['m', 'l']);
    add(62, 'gunship', { y: 120 }); row(64, 'dart', 3, 0.6, 50); row(64.3, 'dart', 3, 0.6, 130);
    crate(68, 90, 'S');
    row(69, 'scout', 5, 0.4, 100);
  } else if (idx === 1) {
    rocks(1.5, 12, 1.4, ['s', 'm']);
    row(3, 'scout', 5, 0.4, 50); row(6, 'scout', 5, 0.4, 130);
    add(9, 'mine', { y: 90 }); add(11, 'mine', { y: 50 }); add(11, 'mine', { y: 130 });
    crate(12, 90, 'P');
    add(14, 'gunship', { y: 60 }); add(16, 'gunship', { y: 120 });
    plate(18, true, 140, 3); row(19, 'drone', 8, 0.25, 110, { amp: 16 });
    plate(22, false, 140, 3);
    vee(25, 'dart', 5, 90, 0.5, 25);
    rocks(28, 40, 0.8, ['m', 'l']);
    for (let i = 0; i < 6; i++) add(30 + i * 1.6, 'mine', { y: ry(30, 150) });
    add(34, 'hauler', { y: 60, drops: ['P', 'B'] });
    row(38, 'scout', 6, 0.35, 90);
    add(41, 'heavy', { y: 90 });
    crate(46, 40, 'S');
    plate(47, false, 160, 3); plate(48, true, 160, 3);
    vee(50, 'scout', 7, 90, 0.3, 18);
    add(54, 'gunship', { y: 50 }); add(54, 'gunship', { y: 130 });
    rocks(56, 66, 0.7, ['m', 'l']);
    row(60, 'drone', 8, 0.25, 50, { amp: 12 }); row(63, 'drone', 8, 0.25, 130, { amp: 12 });
    add(66, 'heavy', { y: 70 }); crate(68, 130, 'P');
    for (let i = 0; i < 5; i++) add(70 + i * 1.2, 'mine', { y: ry(30, 150) });
    vee(76, 'dart', 6, 90, 0.4, 20);
    add(79, 'gunship', { y: 90 });
  } else {
    row(2, 'dart', 4, 0.5, 90); vee(5, 'scout', 7, 90, 0.3, 20);
    add(8, 'gunship', { y: 55 }); add(8, 'gunship', { y: 125 });
    crate(10, 90, 'P');
    plate(12, true, 150, 3); plate(13, false, 150, 3);
    row(14, 'drone', 8, 0.2, 100, { amp: 20 });
    add(18, 'heavy', { y: 90 });
    rocks(20, 32, 0.8, ['m', 'l']);
    for (let i = 0; i < 5; i++) add(21 + i * 1.5, 'mine', { y: ry(30, 150) });
    vee(30, 'dart', 7, 90, 0.35, 18);
    add(33, 'hauler', { y: 100, drops: ['S', 'B'] });
    add(36, 'gunship', { y: 45 }); add(36, 'gunship', { y: 90 }); add(36, 'gunship', { y: 135 });
    plate(40, false, 170, 4); plate(42, true, 170, 4);
    row(42, 'drone', 10, 0.2, 60, { amp: 12 }); row(46, 'drone', 10, 0.2, 130, { amp: 12 });
    add(50, 'heavy', { y: 60 }); add(52, 'heavy', { y: 125 });
    crate(54, 90, 'P');
    rocks(55, 64, 0.5, ['s', 'm', 'l']);
    vee(60, 'scout', 7, 90, 0.3, 22);
    for (let i = 0; i < 6; i++) add(62 + i, 'mine', { y: ry(30, 150) });
    add(66, 'gunship', { y: 50 }); add(66, 'gunship', { y: 130 }); row(68, 'dart', 5, 0.5, 90);
    add(72, 'hauler', { y: 60, drops: ['P', 'B'] });
    plate(74, false, 180, 4); plate(75, true, 180, 4);
    add(78, 'heavy', { y: 90 }); vee(80, 'dart', 7, 90, 0.35, 20);
    row(84, 'drone', 10, 0.2, 90, { amp: 30 });
    add(87, 'gunship', { y: 60 }); add(87, 'gunship', { y: 120 });
    crate(88, 90, 'S');
  }
  ev.sort((a, b) => a.t - b.t);
  return ev;
};
