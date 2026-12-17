// Glow Maze — an original maze-chase game.
// Christmas edition: you are Santa collecting snowflakes; naughty baubles hunt you.
// Grab a gift and the baubles flee — catch them for bonus points.
// In the code they keep their original names: orbs, lanterns and wisps.
// Runs only after sign-in (see auth.js).
Auth.ready.then(() => {
  'use strict';

  // ---- Map --------------------------------------------------------------
  // #: wall   .: orb   o: lantern   -: nest gate   G: wisp nest   P: player start
  const MAP = [
    '###################',
    '#........#........#',
    '#o##.###.#.###.##o#',
    '#.................#',
    '#.##.#.#####.#.##.#',
    '#....#...#...#....#',
    '####.###.#.###.####',
    '#....#.......#....#',
    '#.##.#.##-##.#.##.#',
    '#......#GGG#......#',
    '#.##.#.#####.#.##.#',
    '#....#.......#....#',
    '####.#.#####.#.####',
    '#........#........#',
    '#.##.###.#.###.##.#',
    '#o.#.....P.....#.o#',
    '##.#.#.#####.#.#.##',
    '#....#...#...#....#',
    '#.######.#.######.#',
    '#.................#',
    '###################',
  ];
  const COLS = MAP[0].length;
  const ROWS = MAP.length;
  const TILE = 24;
  const W = COLS * TILE;
  const H = ROWS * TILE;

  const DIRS = {
    up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
    left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
  };
  const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
  const DIR_ORDER = ['up', 'left', 'down', 'right'];

  const EXIT = { x: 9, y: 7 };  // tile just outside the nest gate
  const HOME = { x: 9, y: 9 };  // centre of the nest

  const WISP_DEFS = [
    { name: 'Ember', color: '#ff4d6d', start: { x: 9, y: 7 },  corner: { x: COLS - 2, y: -2 },  release: 0 },
    { name: 'Mist',  color: '#4dd6ff', start: { x: 8, y: 9 },  corner: { x: 1, y: -2 },         release: 3 },
    { name: 'Moss',  color: '#8cff66', start: { x: 9, y: 9 },  corner: { x: COLS - 2, y: ROWS + 1 }, release: 7 },
    { name: 'Dusk',  color: '#c77dff', start: { x: 10, y: 9 }, corner: { x: 1, y: ROWS + 1 },    release: 11 },
  ];

  // ---- Canvas -----------------------------------------------------------
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.scale(dpr, dpr);

  const ui = {
    score: document.getElementById('score'),
    best: document.getElementById('best'),
    level: document.getElementById('level'),
    lives: document.getElementById('lives'),
    list: document.getElementById('scoreList'),
  };

  // ---- State ------------------------------------------------------------
  let grid, orbsLeft, playerStart, wallLayer;
  let player, wisps = [];
  let score = 0, lives = 3, level = 1;
  let highScore = Scores.best();
  let state = 'title';          // title | ready | play | dying | levelclear | gameover | paused
  let pausedFrom = null;
  let stateTimer = 0;
  let mode = 'scatter', modeTimer = 7, modeIndex = 0;
  let frightTimer = 0, eatChain = 0;
  let time = 0;
  let popups = [];

  // ---- Sound (tiny WebAudio blips, created on first user gesture) -------
  let audio = null, muted = false, orbToggle = false;
  function audioReady() {
    if (muted) return false;
    if (!audio) {
      try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { return false; }
    }
    return true;
  }

  // Opening bars of "Jingle Bells" (public domain): [frequency, beats].
  const JINGLE = [
    [659, 1], [659, 1], [659, 2], [659, 1], [659, 1], [659, 2],
    [659, 1], [784, 1], [523, 1.5], [587, 0.5], [659, 3],
  ];
  function jingle() {
    if (!audioReady()) return;
    let t = audio.currentTime + 0.05;
    for (const [freq, beats] of JINGLE) {
      const dur = beats * 0.14;
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = 'triangle';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.07, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + dur);
      t += dur;
    }
  }

  function sfx(type) {
    if (!audioReady()) return;
    const presets = {
      orb:     [orbToggle ? 740 : 880, 0.05, 'square', 0.025],
      lantern: [220, 0.35, 'sawtooth', 0.05],
      eat:     [520, 0.25, 'triangle', 0.08],
      die:     [440, 0.9, 'sawtooth', 0.06],
      clear:   [523, 0.6, 'triangle', 0.07],
    };
    if (type === 'orb') orbToggle = !orbToggle;
    const [freq, dur, wave, vol] = presets[type];
    const t = audio.currentTime;
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = wave;
    o.frequency.setValueAtTime(freq, t);
    if (type === 'die') o.frequency.exponentialRampToValueAtTime(60, t + dur);
    if (type === 'eat' || type === 'clear') o.frequency.exponentialRampToValueAtTime(freq * 2, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + dur);
  }

  // ---- Level setup ------------------------------------------------------
  function loadLevel() {
    grid = MAP.map(row => row.split(''));
    orbsLeft = 0;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const t = grid[y][x];
        if (t === '.' || t === 'o') orbsLeft++;
        if (t === 'P') { playerStart = { x, y }; grid[y][x] = ' '; }
      }
    }
    wallLayer = buildWalls();
  }

  function resetPositions() {
    player = { x: playerStart.x, y: playerStart.y, dir: null, want: null, face: 'left' };
    const releaseScale = 1 + 0.25 * (level - 1);
    wisps = WISP_DEFS.map(d => ({
      ...d,
      x: d.start.x, y: d.start.y,
      dir: d.release === 0 ? 'left' : 'up',
      state: d.release === 0 ? 'active' : 'house',
      releaseTimer: d.release / releaseScale,
      frightened: false,
    }));
    mode = 'scatter'; modeIndex = 0; modeTimer = 7;
    frightTimer = 0; eatChain = 0;
  }

  function startGame() {
    score = 0; lives = 3; level = 1;
    popups = [];
    loadLevel();
    resetPositions();
    setState('ready', 2);
    jingle();
  }

  function setState(s, timer = 0) { state = s; stateTimer = timer; }

  // ---- Tiles ------------------------------------------------------------
  function tileAt(x, y) {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return '#';
    return grid[y][x];
  }
  function playerCan(x, y) {
    const t = tileAt(x, y);
    return t !== '#' && t !== '-' && t !== 'G';
  }
  function wispCan(w, x, y) {
    const t = tileAt(x, y);
    if (t === '#') return false;
    if (t === '-' || t === 'G') return w.state === 'leaving' || w.state === 'eaten';
    return true;
  }

  // ---- Movement ---------------------------------------------------------
  // Entities live on float tile coordinates. They can only turn at tile centres;
  // onCenter() picks the next direction each time a centre is reached.
  function move(e, dist, onCenter) {
    let guard = 0;
    while (dist > 1e-9 && guard++ < 32) {
      const cx = Math.round(e.x), cy = Math.round(e.y);
      const atCenter = Math.abs(e.x - cx) < 1e-6 && Math.abs(e.y - cy) < 1e-6;
      if (atCenter) {
        e.x = cx; e.y = cy;
        onCenter(e, cx, cy);
        if (!e.dir) return;
        const d = DIRS[e.dir];
        const step = Math.min(dist, 1);
        e.x += d.x * step; e.y += d.y * step;
        dist -= step;
      } else {
        if (!e.dir) return;
        const d = DIRS[e.dir];
        const tx = d.x > 0 ? Math.ceil(e.x) : d.x < 0 ? Math.floor(e.x) : e.x;
        const ty = d.y > 0 ? Math.ceil(e.y) : d.y < 0 ? Math.floor(e.y) : e.y;
        const rem = Math.abs(tx - e.x) + Math.abs(ty - e.y);
        const step = Math.min(dist, rem);
        e.x += d.x * step; e.y += d.y * step;
        dist -= step;
        if (step === rem) { e.x = tx; e.y = ty; }
      }
    }
  }

  const speedMul = () => 1 + Math.min(level - 1, 8) * 0.05;
  const playerSpeed = () => 7.2 * speedMul();
  function wispSpeed(w) {
    if (w.state === 'eaten') return 15;
    if (w.state === 'leaving') return 4;
    if (w.frightened) return 4;
    return 6.6 * speedMul();
  }

  function playerCenter(p, cx, cy) {
    if (p.want) {
      const d = DIRS[p.want];
      if (playerCan(cx + d.x, cy + d.y)) { p.dir = p.want; return; }
    }
    if (p.dir) {
      const d = DIRS[p.dir];
      if (!playerCan(cx + d.x, cy + d.y)) p.dir = null;
    }
  }

  const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

  function wispTarget(w) {
    if (w.state === 'leaving') return EXIT;
    if (w.state === 'eaten') return HOME;
    if (mode === 'scatter') return w.corner;
    const p = { x: Math.round(player.x), y: Math.round(player.y) };
    const f = DIRS[player.face];
    switch (w.name) {
      case 'Ember': return p;                                         // hunts you directly
      case 'Mist':  return { x: p.x + f.x * 4, y: p.y + f.y * 4 };    // cuts you off ahead
      case 'Moss':  return dist2(w, p) > 36 ? p : w.corner;           // shy up close
      default:      return { x: Math.random() * COLS, y: Math.random() * ROWS }; // Dusk wanders
    }
  }

  function wispCenter(w, cx, cy) {
    if (w.state === 'leaving' && cx === EXIT.x && cy === EXIT.y) {
      w.state = 'active';
      w.frightened = false;
    }
    if (w.state === 'eaten' && cx === HOME.x && cy === HOME.y) {
      w.state = 'leaving';
      w.dir = 'up';
      return;
    }
    const open = d => wispCan(w, cx + DIRS[d].x, cy + DIRS[d].y);
    let options = DIR_ORDER.filter(d => d !== OPP[w.dir] && open(d));
    if (!options.length) options = DIR_ORDER.filter(open);
    if (!options.length) { w.dir = null; return; }
    if (w.state === 'active' && w.frightened) {
      w.dir = options[Math.floor(Math.random() * options.length)];
      return;
    }
    const target = wispTarget(w);
    let best = options[0], bestD = Infinity;
    for (const d of options) {
      const dd = dist2({ x: cx + DIRS[d].x, y: cy + DIRS[d].y }, target);
      if (dd < bestD) { bestD = dd; best = d; }
    }
    w.dir = best;
  }

  // ---- Game rules -------------------------------------------------------
  function eatAt(x, y) {
    const t = grid[y][x];
    if (t === '.') {
      grid[y][x] = ' ';
      score += 10; orbsLeft--;
      sfx('orb');
    } else if (t === 'o') {
      grid[y][x] = ' ';
      score += 50; orbsLeft--;
      frighten();
    } else {
      return;
    }
    if (orbsLeft === 0) {
      sfx('clear');
      setState('levelclear', 2.2);
    }
  }

  function frighten() {
    sfx('lantern');
    frightTimer = Math.max(2, 7 - (level - 1) * 0.7);
    eatChain = 0;
    for (const w of wisps) {
      if (w.state === 'active') {
        w.frightened = true;
        if (w.dir) w.dir = OPP[w.dir];
      }
    }
  }

  function gameOver() {
    setState('gameover');
    const list = Scores.submit({ name: 'Player', score, level });
    highScore = Math.max(highScore, score);
    renderScores(list);
  }

  function updatePlay(dt) {
    // Scatter/chase cycle pauses while the lantern is lit.
    if (frightTimer > 0) {
      frightTimer -= dt;
      if (frightTimer <= 0) wisps.forEach(w => { w.frightened = false; });
    } else {
      modeTimer -= dt;
      if (modeTimer <= 0) {
        modeIndex++;
        mode = modeIndex % 2 ? 'chase' : 'scatter';
        modeTimer = mode === 'chase' ? 20 : (level > 2 ? 5 : 7);
        for (const w of wisps) if (w.state === 'active' && w.dir) w.dir = OPP[w.dir];
      }
    }

    // Player: reversing is allowed mid-tile, turning only at centres.
    if (player.dir && player.want === OPP[player.dir]) player.dir = player.want;
    move(player, playerSpeed() * dt, playerCenter);
    if (player.dir) player.face = player.dir;
    eatAt(Math.round(player.x), Math.round(player.y));
    if (state !== 'play') return;

    for (const w of wisps) {
      if (w.state === 'house') {
        w.releaseTimer -= dt;
        if (w.releaseTimer <= 0) w.state = 'leaving';
        continue;
      }
      move(w, wispSpeed(w) * dt, wispCenter);
    }

    for (const w of wisps) {
      if (w.state !== 'active') continue;
      if (Math.abs(w.x - player.x) + Math.abs(w.y - player.y) > 0.7) continue;
      if (w.frightened) {
        w.state = 'eaten';
        w.frightened = false;
        eatChain++;
        const pts = 200 * 2 ** (eatChain - 1);
        score += pts;
        popups.push({ x: w.x, y: w.y, text: String(pts), t: 1 });
        sfx('eat');
      } else {
        sfx('die');
        setState('dying', 1.6);
        return;
      }
    }
  }

  function update(dt) {
    time += dt;
    popups = popups.filter(p => (p.t -= dt) > 0);

    switch (state) {
      case 'ready':
        stateTimer -= dt;
        if (stateTimer <= 0) setState('play');
        break;
      case 'play':
        updatePlay(dt);
        break;
      case 'dying':
        stateTimer -= dt;
        if (stateTimer <= 0) {
          lives--;
          if (lives <= 0) gameOver();
          else { resetPositions(); setState('ready', 1.5); }
        }
        break;
      case 'levelclear':
        stateTimer -= dt;
        if (stateTimer <= 0) {
          level++;
          loadLevel();
          resetPositions();
          setState('ready', 2);
        }
        break;
    }
    if (score > highScore) highScore = score;
  }

  // ---- Rendering --------------------------------------------------------
  function buildWalls() {
    const c = document.createElement('canvas');
    c.width = W * dpr; c.height = H * dpr;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    g.lineCap = 'round';
    g.beginPath();
    const isWall = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS && grid[y][x] === '#';
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (!isWall(x, y)) continue;
        const cx = x * TILE + TILE / 2, cy = y * TILE + TILE / 2;
        g.moveTo(cx, cy); g.lineTo(cx + 0.01, cy);
        if (isWall(x + 1, y)) { g.moveTo(cx, cy); g.lineTo(cx + TILE, cy); }
        if (isWall(x, y + 1)) { g.moveTo(cx, cy); g.lineTo(cx, cy + TILE); }
      }
    }
    // Garland: glowing green branch with a darker core.
    g.strokeStyle = '#1f8a4c';
    g.lineWidth = TILE * 0.42;
    g.shadowColor = '#1f8a4c';
    g.shadowBlur = 10;
    g.stroke();
    g.shadowBlur = 0;
    g.strokeStyle = '#0f5130';
    g.lineWidth = TILE * 0.22;
    g.stroke();
    return c;
  }

  const LIGHTS = ['#ff4d6d', '#ffd166', '#4dd6ff', '#ff9ecb'];

  function drawBoard() {
    ctx.fillStyle = '#05080f';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(wallLayer, 0, 0, W, H);

    const flakes = new Path2D();
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const t = grid[y][x];
        const cx = x * TILE + TILE / 2, cy = y * TILE + TILE / 2;
        if (t === '.') {
          for (let a = 0; a < 3; a++) {
            const dx = Math.cos(a * Math.PI / 3) * 3.6, dy = Math.sin(a * Math.PI / 3) * 3.6;
            flakes.moveTo(cx - dx, cy - dy); flakes.lineTo(cx + dx, cy + dy);
          }
        } else if (t === 'o') {
          drawGift(cx, cy);
        } else if (t === '-') {
          ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(x * TILE, cy); ctx.lineTo(x * TILE + TILE, cy); ctx.stroke();
        } else if (t === '#' && (x + y) % 2 === 0) {
          // Fairy lights twinkle out of step with each other.
          const i = (x * 7 + y * 3) / 2;
          ctx.globalAlpha = 0.55 + 0.45 * Math.sin(time * 2.5 + i);
          ctx.fillStyle = LIGHTS[i % LIGHTS.length];
          ctx.beginPath(); ctx.arc(cx, cy, 2.6, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
    }
    ctx.strokeStyle = '#e4f4ff'; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
    ctx.stroke(flakes);
  }

  function drawGift(cx, cy) {
    const s = 7.5 + Math.sin(time * 6) * 0.9; // half the box size
    ctx.shadowColor = '#ff5a6e'; ctx.shadowBlur = 14;
    ctx.fillStyle = '#d7263d';
    ctx.fillRect(cx - s, cy - s * 0.7, s * 2, s * 1.7);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(cx - s * 0.18, cy - s * 0.7, s * 0.36, s * 1.7);
    ctx.fillRect(cx - s, cy - s * 0.05, s * 2, s * 0.36);
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.8;
    for (const side of [-1, 1]) { // bow
      ctx.beginPath();
      ctx.ellipse(cx + side * s * 0.38, cy - s * 0.95, s * 0.38, s * 0.22, side * -0.4, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawPlayer() {
    const px = player.x * TILE + TILE / 2, py = player.y * TILE + TILE / 2;
    let scale = 1, alpha = 1;
    if (state === 'dying') { const k = Math.max(0, stateTimer / 1.6); scale = k; alpha = k; }
    const f = DIRS[player.face];
    ctx.save();
    ctx.globalAlpha = alpha;

    const glow = ctx.createRadialGradient(px, py, 0, px, py, TILE * 1.2);
    glow.addColorStop(0, 'rgba(255, 214, 102, 0.45)');
    glow.addColorStop(1, 'rgba(255, 214, 102, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(px, py, TILE * 1.2 * scale, 0, Math.PI * 2); ctx.fill();

    // Santa, drawn around (0, 0) with r as head radius. He bobs while walking.
    const r = TILE * 0.36;
    const bob = player.dir ? Math.sin(time * 18) * 1.2 : 0;
    const back = player.face === 'left' ? 1 : -1; // the hat tip trails behind
    const circle = (x, y, radius, color) => {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    };
    ctx.translate(px, py + bob + r * 0.2);
    ctx.scale(scale, scale);

    // Beard, then face on top of it.
    for (const [x, y, size] of [[-0.75, 0.3, 0.42], [0.75, 0.3, 0.42], [-0.45, 0.75, 0.45], [0.45, 0.75, 0.45], [0, 0.95, 0.45]]) {
      circle(x * r, y * r, size * r, '#ffffff');
    }
    circle(0, 0, r * 0.85, '#ffd2b0');
    for (const side of [-1, 1]) {
      circle(side * r * 0.3 + f.x * r * 0.15, -r * 0.08 + f.y * r * 0.1, r * 0.13, '#2b1a12');
      ctx.fillStyle = '#ffffff'; // moustache
      ctx.beginPath();
      ctx.ellipse(side * r * 0.32, r * 0.48, r * 0.42, r * 0.22, side * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    circle(f.x * r * 0.15, r * 0.22, r * 0.17, '#f0806a');

    // Hat, brim and pompom.
    ctx.fillStyle = '#d7263d';
    ctx.beginPath();
    ctx.moveTo(-r * 0.88, -r * 0.4);
    ctx.quadraticCurveTo(-r * 0.5 + back * r * 0.2, -r * 1.6, back * r * 1.15, -r * 1.2);
    ctx.quadraticCurveTo(back * r * 0.9, -r * 0.9, r * 0.88, -r * 0.4);
    ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = r * 0.36; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-r * 0.8, -r * 0.45); ctx.lineTo(r * 0.8, -r * 0.45); ctx.stroke();
    circle(back * r * 1.2, -r * 1.15, r * 0.28, '#ffffff');
    ctx.restore();
  }

  function drawWisp(w) {
    const x = w.x * TILE + TILE / 2;
    let y = w.y * TILE + TILE / 2;
    if (w.state === 'house') y += Math.sin(time * 4 + w.start.x) * TILE * 0.15;
    const r = TILE * 0.36;

    if (w.state !== 'eaten') {
      let color = w.color;
      if (w.frightened) color = (frightTimer < 2 && Math.floor(time * 8) % 2) ? '#e8f0ff' : '#5b7cff';
      // Bauble: gold cap with a loop, round body, white band and a highlight.
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, y - r * 1.4, r * 0.22, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(x - r * 0.3, y - r * 1.2, r * 0.6, r * 0.35);
      ctx.shadowColor = color; ctx.shadowBlur = 14;
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)'; ctx.lineWidth = r * 0.16;
      ctx.beginPath(); ctx.arc(x, y - r * 0.55, r * 1.2, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.beginPath(); ctx.ellipse(x - r * 0.5, y - r * 0.55, r * 0.2, r * 0.12, -0.7, 0, Math.PI * 2); ctx.fill();
    }

    const d = w.dir ? DIRS[w.dir] : { x: 0, y: 0 };
    for (const s of [-1, 1]) {
      const ex = x + s * r * 0.38, ey = y - r * 0.05;
      if (w.frightened) {
        ctx.fillStyle = '#e8f0ff';
        ctx.beginPath(); ctx.arc(ex, ey, r * 0.12, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.ellipse(ex, ey, r * 0.2, r * 0.26, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#10142a';
        ctx.beginPath(); ctx.arc(ex + d.x * r * 0.09, ey + d.y * r * 0.11, r * 0.11, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function drawText(text, y, size = 22, color = '#ffd166') {
    ctx.font = `bold ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = color; ctx.shadowBlur = 10;
    ctx.fillStyle = color;
    ctx.fillText(text, W / 2, y);
    ctx.shadowBlur = 0;
  }

  function drawOverlay(lines) {
    ctx.fillStyle = 'rgba(3, 5, 12, 0.72)';
    ctx.fillRect(0, 0, W, H);
    let y = H / 2 - (lines.length - 1) * 18;
    for (const [text, size, color] of lines) { drawText(text, y, size, color); y += 36; }
  }

  function render() {
    drawBoard();
    if (state !== 'dying' || stateTimer > 1.2) wisps.forEach(drawWisp);
    drawPlayer();

    for (const p of popups) {
      ctx.globalAlpha = Math.min(1, p.t * 2);
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#9ff7ff';
      ctx.fillText(p.text, p.x * TILE + TILE / 2, (p.y - (1 - p.t) * 0.8) * TILE + TILE / 2);
      ctx.globalAlpha = 1;
    }

    const msgY = 11 * TILE + TILE / 2;
    if (state === 'ready') drawText('HO HO HO!', msgY);
    if (state === 'levelclear') drawText(`LEVEL ${level} CLEAR!`, msgY, 22, '#2ad4b8');
    if (state === 'paused') drawOverlay([['PAUSED', 28], ['press P to resume', 14, '#8b96b8']]);
    if (state === 'title') drawOverlay([
      ['GLOW MAZE', 34],
      ['Help Santa collect every snowflake!', 14, '#e6ecff'],
      ['Gifts make the naughty baubles flee — catch them!', 14, '#e6ecff'],
      ['press Enter or tap to start', 15, '#2ad4b8'],
    ]);
    if (state === 'gameover') drawOverlay([
      ['GAME OVER', 32, '#ff4d6d'],
      [`score ${score}`, 18, '#e6ecff'],
      ['Merry Christmas!', 18],
      ['press Enter or tap to play again', 15, '#2ad4b8'],
    ]);
  }

  // ---- HUD / scores -----------------------------------------------------
  const last = {};
  function hud() {
    const vals = { score, best: highScore, level, lives: Math.max(lives, 0) };
    for (const k in vals) {
      if (last[k] !== vals[k]) { ui[k].textContent = vals[k]; last[k] = vals[k]; }
    }
  }

  function renderScores(list = Scores.top()) {
    ui.list.replaceChildren();
    if (!list.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = 'No scores yet — be the first!';
      ui.list.append(li);
      return;
    }
    for (const s of list) {
      const li = document.createElement('li');
      li.textContent = `${s.score} — ${s.name} `;
      const meta = document.createElement('span');
      meta.textContent = `(level ${s.level})`;
      li.append(meta);
      ui.list.append(li);
    }
  }

  // ---- Input ------------------------------------------------------------
  const KEYS = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    w: 'up', s: 'down', a: 'left', d: 'right',
    W: 'up', S: 'down', A: 'left', D: 'right',
  };

  function steer(dir) {
    if (player) player.want = dir;
  }

  function togglePause() {
    if (state === 'paused') { state = pausedFrom; pausedFrom = null; }
    else if (state === 'play' || state === 'ready') { pausedFrom = state; state = 'paused'; }
  }

  function startIfIdle() {
    if (state === 'title' || state === 'gameover') { startGame(); return true; }
    return false;
  }

  window.addEventListener('keydown', e => {
    const dir = KEYS[e.key];
    if (dir) { e.preventDefault(); steer(dir); return; }
    if (e.target.id === 'signOut') return; // let Enter / Space press the button
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); startIfIdle(); }
    else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') togglePause();
    else if (e.key === 'm' || e.key === 'M') muted = !muted;
  });

  canvas.addEventListener('click', startIfIdle);

  let touchStart = null;
  canvas.addEventListener('touchstart', e => {
    const t = e.changedTouches[0];
    touchStart = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  canvas.addEventListener('touchend', e => {
    if (!touchStart) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStart.x, dy = t.clientY - touchStart.y;
    touchStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return; // a tap: handled by click
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  }, { passive: true });

  document.querySelectorAll('.dpad button').forEach(btn => {
    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (!startIfIdle()) steer(btn.dataset.dir);
    });
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (state === 'play' || state === 'ready')) togglePause();
  });

  // ---- Main loop --------------------------------------------------------
  let prev = performance.now();
  function frame(now) {
    const dt = Math.min((now - prev) / 1000, 0.05);
    prev = now;
    if (state !== 'paused') update(dt);
    render();
    hud();
    requestAnimationFrame(frame);
  }

  loadLevel();
  resetPositions();
  renderScores();
  requestAnimationFrame(frame);
});
