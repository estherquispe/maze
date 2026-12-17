// Cognito sign-in: OAuth authorization code flow with PKCE, no libraries.
// Auth.ready resolves once the player is signed in; game.js waits for it.
//
// This only hides the game in the browser. Real access control belongs in the
// API, which must validate the token on every request.
window.Auth = (() => {
  const { clientId, loginDomain } = window.GLOW_CONFIG.cognito;
  const REDIRECT_URI = `${location.origin}/`; // must be registered in Cognito, with the final slash
  const TOKENS = 'glowmaze.tokens';
  const PENDING = 'glowmaze.login';
  const EXPIRY_MARGIN = 60; // seconds

  // sessionStorage: the tokens disappear when the tab is closed.
  const load = key => {
    try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; }
  };
  const save = (key, value) => sessionStorage.setItem(key, JSON.stringify(value));
  const drop = key => sessionStorage.removeItem(key);

  // ---- Encoding helpers -------------------------------------------------
  const base64url = bytes => btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const randomString = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

  // Reads the token's content for display only; it does not verify the signature.
  function claims(jwt) {
    const raw = atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, c => c.charCodeAt(0))));
  }

  // ---- Cognito calls ----------------------------------------------------
  async function login() {
    const verifier = randomString();
    const state = randomString();
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    save(PENDING, { verifier, state });
    location.assign(`${loginDomain}/oauth2/authorize?${new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: REDIRECT_URI,
      scope: 'openid email',
      state,
      code_challenge: base64url(new Uint8Array(hash)),
      code_challenge_method: 'S256',
    })}`);
  }

  async function requestTokens(params) {
    const res = await fetch(`${loginDomain}/oauth2/token`, {
      method: 'POST',
      body: new URLSearchParams({ client_id: clientId, ...params }),
    });
    if (!res.ok) {
      if (res.status < 500) drop(TOKENS); // rejected for good: a new sign-in is needed
      throw new Error(`Token request failed (${res.status})`);
    }
    const t = await res.json();
    const tokens = {
      id: t.id_token,
      access: t.access_token,
      refresh: t.refresh_token || params.refresh_token, // rotation returns a new one
    };
    save(TOKENS, tokens);
    return tokens;
  }

  async function logout() {
    const tokens = load(TOKENS);
    drop(TOKENS);
    if (tokens?.refresh) {
      try {
        await fetch(`${loginDomain}/oauth2/revoke`, {
          method: 'POST',
          body: new URLSearchParams({ token: tokens.refresh, client_id: clientId }),
          signal: AbortSignal.timeout(3000),
        });
      } catch { /* still end the Cognito session below */ }
    }
    location.assign(`${loginDomain}/logout?${new URLSearchParams({
      client_id: clientId,
      logout_uri: REDIRECT_URI,
    })}`);
  }

  // ---- Session on page load ---------------------------------------------
  // Returns tokens, or null when the player has to sign in.
  async function restoreSession() {
    const query = new URLSearchParams(location.search);
    if (query.has('code') || query.has('error')) {
      const pending = load(PENDING);
      drop(PENDING);
      history.replaceState(null, '', location.pathname); // the code works only once
      if (query.has('error')) throw new Error(query.get('error_description') || query.get('error'));
      if (!pending || pending.state !== query.get('state')) throw new Error('Sign-in state mismatch');
      return requestTokens({
        grant_type: 'authorization_code',
        code: query.get('code'),
        redirect_uri: REDIRECT_URI,
        code_verifier: pending.verifier,
      });
    }

    const tokens = load(TOKENS);
    if (!tokens) return null;
    return renewIfExpired(tokens);
  }

  // Renewal works once per refresh token, so simultaneous calls share the same request.
  let renewal = null;
  function renewIfExpired(tokens) {
    if (claims(tokens.access).exp > Date.now() / 1000 + EXPIRY_MARGIN) return tokens;
    renewal ??= requestTokens({ grant_type: 'refresh_token', refresh_token: tokens.refresh })
      .finally(() => { renewal = null; });
    return renewal;
  }

  // A valid access token for the API. Fails if the player has to sign in again.
  async function accessToken() {
    const tokens = load(TOKENS);
    if (!tokens) throw new Error('Not signed in');
    return (await renewIfExpired(tokens)).access;
  }

  // ---- Page -------------------------------------------------------------
  const el = id => document.getElementById(id);

  function showGate(message) {
    el('gateMessage').textContent = message;
    el('signIn').hidden = false;
  }

  el('signIn').addEventListener('click', () => {
    login().catch(err => {
      console.error(err);
      showGate('Could not open the sign-in page. Please try again.');
    });
  });
  el('signOut').addEventListener('click', logout);

  const ready = new Promise(resolve => {
    restoreSession().then(tokens => {
      if (!tokens) { showGate('Sign in to play.'); return; }
      const { sub, email } = claims(tokens.id);
      const user = { id: sub, email };
      el('userEmail').textContent = user.email;
      el('gate').hidden = true;
      el('app').hidden = false;
      resolve(user);
    }).catch(err => {
      console.error(err);
      showGate('Sign-in did not complete. Please try again.');
    });
  });

  return { ready, accessToken, logout };
})();
