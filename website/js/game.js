// Glow Maze — an original maze-chase game.
// You are a firefly collecting light orbs; shadow wisps hunt you.
// Grab a lantern and the wisps flee — catch them for bonus points.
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
  function sfx(type) {
    if (muted) return;
    if (!audio) {
      try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    }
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
    // Neon tube: glowing outer stroke, dark core.
    g.strokeStyle = '#2ad4b8';
    g.lineWidth = TILE * 0.42;
    g.shadowColor = '#2ad4b8';
    g.shadowBlur = 12;
    g.stroke();
    g.shadowBlur = 0;
    g.strokeStyle = '#0b2a30';
    g.lineWidth = TILE * 0.2;
    g.stroke();
    return c;
  }

  function drawBoard() {
    ctx.fillStyle = '#05080f';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(wallLayer, 0, 0, W, H);

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const t = grid[y][x];
        const cx = x * TILE + TILE / 2, cy = y * TILE + TILE / 2;
        if (t === '.') {
          ctx.fillStyle = '#ffe9a8';
          ctx.beginPath(); ctx.arc(cx, cy, 2.4, 0, Math.PI * 2); ctx.fill();
        } else if (t === 'o') {
          const pulse = 5 + Math.sin(time * 6) * 1.5;
          ctx.shadowColor = '#ffb347'; ctx.shadowBlur = 16;
          ctx.fillStyle = '#ffb347';
          ctx.beginPath(); ctx.arc(cx, cy, pulse, 0, Math.PI * 2); ctx.fill();
          ctx.shadowBlur = 0;
        } else if (t === '-') {
          ctx.strokeStyle = '#ff9ecb'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(x * TILE, cy); ctx.lineTo(x * TILE + TILE, cy); ctx.stroke();
        }
      }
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
    glow.addColorStop(0, 'rgba(255, 214, 102, 0.5)');
    glow.addColorStop(1, 'rgba(255, 214, 102, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(px, py, TILE * 1.2 * scale, 0, Math.PI * 2); ctx.fill();

    // Wings, perpendicular to the facing direction.
    const flap = player.dir ? Math.sin(time * 32) * 0.5 + 0.5 : 0.4;
    const nx = -f.y, ny = f.x;
    ctx.fillStyle = 'rgba(200, 240, 255, 0.55)';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(
        px + nx * s * TILE * 0.28 * scale - f.x * TILE * 0.08,
        py + ny * s * TILE * 0.28 * scale - f.y * TILE * 0.08,
        TILE * 0.22 * scale, TILE * 0.1 * (0.5 + flap) * scale,
        Math.atan2(ny, nx), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(px, py, TILE * 0.3 * scale, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5a3d0a';
    ctx.beginPath();
    ctx.arc(px + f.x * TILE * 0.2 * scale, py + f.y * TILE * 0.2 * scale, TILE * 0.11 * scale, 0, Math.PI * 2);
    ctx.fill();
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
      const sway = Math.sin(time * 10 + w.start.x) * r * 0.35;
      ctx.shadowColor = color; ctx.shadowBlur = 14;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x + sway, y - r * 1.45);
      ctx.quadraticCurveTo(x + r * 1.05, y - r * 0.3, x + r, y + r * 0.2);
      ctx.arc(x, y + r * 0.2, r, 0, Math.PI);
      ctx.quadraticCurveTo(x - r * 1.05, y - r * 0.3, x + sway, y - r * 1.45);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    const d = w.dir ? DIRS[w.dir] : { x: 0, y: 0 };
    for (const s of [-1, 1]) {
      const ex = x + s * r * 0.38, ey = y + r * 0.05;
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
    if (state === 'ready') drawText('GET READY', msgY);
    if (state === 'levelclear') drawText(`LEVEL ${level} CLEAR!`, msgY, 22, '#2ad4b8');
    if (state === 'paused') drawOverlay([['PAUSED', 28], ['press P to resume', 14, '#8b96b8']]);
    if (state === 'title') drawOverlay([
      ['GLOW MAZE', 34],
      ['Collect every light orb. Avoid the wisps.', 14, '#e6ecff'],
      ['Lanterns make wisps flee — catch them!', 14, '#e6ecff'],
      ['press Enter or tap to start', 15, '#2ad4b8'],
    ]);
    if (state === 'gameover') drawOverlay([
      ['GAME OVER', 32, '#ff4d6d'],
      [`score ${score}`, 18, '#e6ecff'],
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
