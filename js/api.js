// Thin Spotify Web API client. Only endpoints still open to Development Mode apps
// (checked against Spotify's February 2026 changes) are used here.
import { accessToken } from './auth.js';

const BASE = 'https://api.spotify.com/v1';

export class ApiError extends Error {
  constructor(status, message, reason) { super(message); this.status = status; this.reason = reason; }
}

async function call(method, path, { query, body } = {}) {
  const token = await accessToken();
  if (!token) throw new ApiError(401, 'Not connected to Spotify.');
  const url = new URL(BASE + path);
  if (query) for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null) url.searchParams.set(k, v);
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204 || res.status === 202) return null;
  const text = await res.text();
  const data = text ? safeJson(text) : null;
  if (!res.ok) {
    const e = data?.error || {};
    throw new ApiError(res.status, friendly(res.status, e.message, e.reason), e.reason);
  }
  return data;
}
function safeJson(t) { try { return JSON.parse(t); } catch { return null; } }

function friendly(status, msg, reason) {
  if (reason === 'NO_ACTIVE_DEVICE' || status === 404) return 'No active device. Open the Devices tab and pick one.';
  if (reason === 'PREMIUM_REQUIRED') return 'Spotify Premium is needed for this.';
  if (status === 403) return msg ? `Spotify refused: ${msg}` : 'Spotify refused that. Is your account added to the app’s users?';
  if (status === 429) return 'Spotify says slow down. Try again in a moment.';
  return msg || `Spotify error ${status}`;
}

const dev = (deviceId) => (deviceId ? { device_id: deviceId } : undefined);

export const api = {
  me: () => call('GET', '/me'),
  playback: () => call('GET', '/me/player', { query: { additional_types: 'episode' } }),
  devices: () => call('GET', '/me/player/devices'),
  transfer: (deviceId, play = true) => call('PUT', '/me/player', { body: { device_ids: [deviceId], play } }),
  play: (opts = {}, deviceId) => call('PUT', '/me/player/play', { query: dev(deviceId), body: Object.keys(opts).length ? opts : undefined }),
  pause: (deviceId) => call('PUT', '/me/player/pause', { query: dev(deviceId) }),
  next: (deviceId) => call('POST', '/me/player/next', { query: dev(deviceId) }),
  previous: (deviceId) => call('POST', '/me/player/previous', { query: dev(deviceId) }),
  seek: (ms, deviceId) => call('PUT', '/me/player/seek', { query: { position_ms: Math.round(ms), ...dev(deviceId) } }),
  volume: (pct, deviceId) => call('PUT', '/me/player/volume', { query: { volume_percent: Math.round(pct), ...dev(deviceId) } }),
  shuffle: (on, deviceId) => call('PUT', '/me/player/shuffle', { query: { state: on, ...dev(deviceId) } }),
  repeat: (mode, deviceId) => call('PUT', '/me/player/repeat', { query: { state: mode, ...dev(deviceId) } }),
  myPlaylists: (offset = 0) => call('GET', '/me/playlists', { query: { limit: 50, offset } }),
  likedTracks: (offset = 0) => call('GET', '/me/tracks', { query: { limit: 50, offset } }),
  // Development Mode only lists songs for playlists you own or collaborate on.
  playlistItems: (id, offset = 0) => call('GET', `/playlists/${encodeURIComponent(id)}/items`, { query: { limit: 50, offset, additional_types: 'track,episode' } }),
};
