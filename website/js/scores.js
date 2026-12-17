// Shared scores: saves the player's best game through the score API and shows the top 10.
// game.js only uses Scores.best() and Scores.submit().
window.Scores = (() => {
  const SCORES_URL = `${window.GLOW_CONFIG.apiBaseUrl}/scores`;
  const TOP_SIZE = 10;
  // Same rule as the API (handler.py): 3 to 16 letters, numbers, spaces, "_" or "-".
  const NICKNAME = /^[\p{L}\p{N}_][\p{L}\p{N}_ -]{1,14}[\p{L}\p{N}_]$/u;

  const list = document.getElementById('scoreList');
  const form = document.getElementById('nicknameForm');
  const input = document.getElementById('nickname');
  const message = document.getElementById('scoreMessage');

  let storageKey = '';   // one nickname per signed-in player
  let nickname = '';
  let best = 0;
  let pending = null;    // best game not saved yet
  let sending = false;

  // ---- API --------------------------------------------------------------
  async function request(options = {}) {
    const res = await fetch(SCORES_URL, {
      ...options,
      headers: {
        authorization: `Bearer ${await Auth.accessToken()}`,
        ...(options.body && { 'content-type': 'application/json' }),
      },
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw Object.assign(new Error(data.error || `Score API error (${res.status})`), { status: res.status });
    }
    return data;
  }

  async function refresh(savedGame) {
    const data = await request();
    best = Math.max(best, data.best);
    let top = data.top;
    if (savedGame) {
      // The index can be a moment behind, so add the game that was just saved.
      top = top.filter(s => !s.you);
      top.push({ ...savedGame, nickname, you: true });
      top.sort((a, b) => b.score - a.score);
      top = top.slice(0, TOP_SIZE);
    }
    render(top);
    return top;
  }

  // Sends the pending game, if there is one and the player has a nickname.
  async function flush() {
    if (!pending || sending) return;
    if (!nickname) {
      message.textContent = 'Choose a nickname to save your score.';
      input.focus();
      return;
    }
    const game = pending;
    sending = true;
    message.textContent = 'Saving your score…';
    try {
      const result = await request({ method: 'POST', body: JSON.stringify({ nickname, ...game }) });
      if (pending === game) pending = null;
      best = Math.max(best, result.best);
      message.textContent = result.saved ? 'New personal best saved!' : `Your best is still ${result.best}.`;
      await refresh(result.saved ? game : null).catch(console.error);
    } catch (err) {
      console.error(err);
      if (err.status === 400) {
        if (pending === game) pending = null; // the API will never accept it
        message.textContent = err.message;
      } else {
        message.textContent = 'Could not save your score. Press Save to try again.';
        return;
      }
    } finally {
      sending = false;
    }
    flush(); // another game may have finished meanwhile
  }

  // ---- Page -------------------------------------------------------------
  function render(top) {
    list.replaceChildren();
    if (!top.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = 'No scores yet — be the first!';
      list.append(li);
      return;
    }
    for (const s of top) {
      const li = document.createElement('li');
      if (s.you) li.className = 'you';
      li.textContent = `${s.score} — ${s.nickname} `;
      const meta = document.createElement('span');
      meta.textContent = `(level ${s.level})${s.you ? ' · you' : ''}`;
      li.append(meta);
      list.append(li);
    }
  }

  function setNickname(value) {
    nickname = value;
    input.value = value;
    try { localStorage.setItem(storageKey, value); } catch { /* storage full or blocked */ }
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    const value = input.value.normalize('NFC').trim().replace(/\s+/g, ' ');
    if (!NICKNAME.test(value)) {
      message.textContent = 'Use 3 to 16 letters, numbers, spaces, _ or -.';
      return;
    }
    setNickname(value);
    document.activeElement.blur(); // give the keyboard back to the game
    if (pending) flush();
    else message.textContent = 'Nickname saved. It will appear with your next score.';
  });

  Auth.ready.then(async user => {
    storageKey = `glowmaze.nickname.${user.id}`;
    try { nickname = localStorage.getItem(storageKey) || ''; } catch { /* storage blocked */ }
    input.value = nickname;
    try {
      const own = (await refresh()).find(s => s.you);
      if (own && !nickname) setNickname(own.nickname); // known from another device
    } catch (err) {
      console.error(err);
      message.textContent = 'Could not load the scores.';
    }
  });

  return {
    best: () => best,
    submit(game) {
      if (!game.score) return;
      if (!pending || game.score > pending.score) pending = game;
      flush();
    },
  };
})();
