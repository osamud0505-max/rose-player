// Spotify login with Authorization Code + PKCE. No server and no client secret.
// Tokens live in this browser's localStorage only.

const AUTH_URL = 'https://accounts.spotify.com/authorize';
const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const K = {
  clientId: 'rp.clientId',
  verifier: 'rp.pkceVerifier',
  token: 'rp.token',
};

export const SCOPES = [
  'streaming',                    // play inside this app (Web Playback SDK)
  'user-read-email',
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
  'user-read-recently-played',
  'playlist-read-private',
  'playlist-read-collaborative',
  'user-library-read',
].join(' ');

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

export function redirectUri() {
  // The page's own address, without query or hash. Must match the Spotify dashboard exactly.
  return location.origin + location.pathname;
}

export function getClientId() { return store.get(K.clientId) || ''; }
export function setClientId(id) { store.set(K.clientId, id.trim()); }

function b64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function login() {
  const clientId = getClientId();
  if (!clientId) throw new Error('Add your Client ID first.');
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(64)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  store.set(K.verifier, verifier);
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri(),
    code_challenge_method: 'S256',
    code_challenge: challenge,
    scope: SCOPES,
  });
  location.assign(`${AUTH_URL}?${params}`);
}

function saveToken(json) {
  const prev = readToken();
  const tok = {
    access_token: json.access_token,
    refresh_token: json.refresh_token || prev?.refresh_token,
    expires_at: Date.now() + (json.expires_in - 60) * 1000,
  };
  store.set(K.token, JSON.stringify(tok));
  return tok;
}
function readToken() {
  try { return JSON.parse(store.get(K.token) || 'null'); } catch { return null; }
}

/** Finish the redirect back from Spotify, if this page load is one. Returns true when logged in. */
export async function handleRedirect() {
  const q = new URLSearchParams(location.search);
  const err = q.get('error');
  const code = q.get('code');
  if (!code && !err) return false;
  history.replaceState(null, '', redirectUri());
  if (err) throw new Error(err === 'access_denied' ? 'Spotify login was cancelled.' : `Spotify said: ${err}`);
  const verifier = store.get(K.verifier);
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: getClientId(),
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri(),
      code_verifier: verifier,
    }),
  });
  store.del(K.verifier);
  if (!res.ok) throw new Error(`Login failed (${res.status}). Check the Client ID and Redirect URI.`);
  saveToken(await res.json());
  return true;
}

let refreshing = null;
async function refresh(tok) {
  if (!refreshing) {
    refreshing = (async () => {
      const res = await fetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: getClientId(),
          grant_type: 'refresh_token',
          refresh_token: tok.refresh_token,
        }),
      });
      if (!res.ok) { logout(); throw new Error('Session expired. Connect Spotify again.'); }
      return saveToken(await res.json());
    })().finally(() => { refreshing = null; });
  }
  return refreshing;
}

/** A valid access token, refreshed if needed, or null when logged out. */
export async function accessToken() {
  let tok = readToken();
  if (!tok?.access_token) return null;
  if (Date.now() >= tok.expires_at) tok = await refresh(tok);
  return tok.access_token;
}

export function isLoggedIn() { return !!readToken()?.access_token; }
export function logout() { store.del(K.token); }
