// Rose Player: UI wiring. State flows one way: Spotify (or, in the Android app, YouTube Music) -> `state` -> render().
import * as auth from './auth.js';
import { api as spotifyApi, ApiError } from './api.js?v=5';
import { NATIVE, nativeApi, native, YTM_PKG } from './native.js?v=1';
import { THEMES, applyTheme, savedTheme } from './themes.js?v=5';
import { createVisualizer } from './visualizer.js?v=5';
import { DISCS, cdMarkup, discCover, discLight, savedDisc, saveDisc, setCustomArt, setSongArt, songArtNow } from './discs.js?v=18';

const $ = (id) => document.getElementById(id);
const DEMO = new URLSearchParams(location.search).has('demo');
// In the Android app, YouTube Music plays and Rose Player is its remote (see js/native.js).
const api = NATIVE ? nativeApi : spotifyApi;

const state = {
  loggedIn: false,
  track: null,          // { id, uri, name, artists, album, art, durationMs }
  isPlaying: false,
  progressMs: 0,
  updatedAt: performance.now(),
  shuffle: false,
  repeat: 'off',        // off | context | track
  volume: null,
  device: null,         // { id, name, type, supportsVolume }
};

let sdkPlayer = null;
let sdkDeviceId = null;
let sdkFailed = false;
// Where music plays: 'browser' = inside Rose Player via the Web Playback SDK (default; osamu wants
// Rose Player's own notification), 'app' = the Spotify app with Rose Player as the remote.
let outputMode = (() => { try { return localStorage.getItem('rp.output') || 'browser'; } catch { return 'browser'; } })();
let showRemaining = false;
let seeking = false;
let pollTimer = 0;
const viz = createVisualizer($('spectrum'));

// ---------------------------------------------------------------- helpers
function fmt(ms) {
  if (!Number.isFinite(ms) || ms < 0) ms = 0;
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function currentProgress() {
  if (!state.track) return 0;
  const p = state.progressMs + (state.isPlaying ? performance.now() - state.updatedAt : 0);
  return Math.min(p, state.track.durationMs);
}
let toastTimer = 0;
function toast(msg, ms = 3200) {
  const t = $('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}
const BUILD = 'B31';
function setFill(input) {
  const pct = (input.value - input.min) / (input.max - input.min) * 100;
  input.style.setProperty('--fill', `${pct}%`);
  input.parentElement?.style.setProperty('--fill', `${pct}%`);
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------------------------------------------------------------- render
let lastMarquee = '';
let lastTrackId = null;
function render() {
  const t = state.track;
  if (setSongArt(t?.art || '') && savedDisc() === 'songcover') {
    renderDisc();
    if (!$('discPicker').hidden) renderDiscGrid();
  }
  $('lcdState').innerHTML = state.isPlaying ? '&#9654;' : (t ? '&#10074;&#10074;' : '&#9632;');
  $('lcdState').classList.toggle('off', !state.isPlaying);

  $('chipVol').textContent = state.volume == null ? '--' : String(state.volume);
  $('chipDevice').textContent = '∞ ' + (state.device ? state.device.name.toUpperCase()
    : (state.loggedIn ? (NATIVE ? 'NOTHING PLAYING' : 'NO DEVICE') : (NATIVE ? 'NO ACCESS' : 'NOT CONNECTED')));
  $('chipSrc').textContent = !state.device ? '--'
    : NATIVE ? (state.device.id === YTM_PKG ? 'YTM' : 'APP')
    : (state.device.id && state.device.id === sdkDeviceId ? 'APP' : 'SPOT');
  $('ledShuf').classList.toggle('on', state.shuffle);
  $('ledRpt').classList.toggle('on', state.repeat !== 'off');
  $('flagShuf').classList.toggle('on', state.shuffle);
  $('flagRpt').classList.toggle('on', state.repeat !== 'off');
  $('flagRpt').textContent = state.repeat === 'track' ? 'RPT1' : 'RPT';
  $('btnShuffle').setAttribute('aria-pressed', String(state.shuffle));
  $('btnRepeat').setAttribute('aria-pressed', String(state.repeat !== 'off'));
  $('btnPlay').classList.toggle('lit', state.isPlaying);
  $('btnPause').classList.toggle('lit', !!t && !state.isPlaying);

  const vol = $('volume');
  if (state.volume != null && document.activeElement !== vol) { vol.value = state.volume; setFill(vol); }
  vol.disabled = state.device ? !state.device.supportsVolume : false;

  let text;
  if (t) text = `${t.artists} - ${t.name}  (${fmt(t.durationMs)})`;
  else if (!state.loggedIn) text = NATIVE ? 'ROSE PLAYER  ✿  TAP ☰ TO LET ROSE PLAYER SEE YOUTUBE MUSIC' : 'ROSE PLAYER  ✿  TAP ☰ TO CONNECT SPOTIFY';
  else text = NATIVE ? 'ROSE PLAYER  ✿  PLAY SOMETHING IN YOUTUBE MUSIC' : 'ROSE PLAYER  ✿  PICK SOMETHING FROM THE LIBRARY';
  if (text !== lastMarquee) {
    lastMarquee = text;
    const m = $('marquee');
    m.innerHTML = `<span>${esc(text)}</span><span>${esc(text)}</span>`;
    m.classList.add('scroll');
    m.style.setProperty('--marquee-dur', `${Math.max(8, text.length * 0.38)}s`);
  }

  $('metaTitle').textContent = t ? t.name : 'Nothing spinning';
  $('metaArtist').textContent = t ? t.artists
    : NATIVE ? (state.loggedIn ? 'Play something in YouTube Music' : 'Tap ☰ to set up')
    : (state.loggedIn ? 'Pick a playlist in Library' : 'Connect Spotify to start');
  $('metaAlbum').textContent = t?.album ? t.album.toUpperCase() : '';
  $('disc').classList.toggle('spinning', state.isPlaying);
  if (t?.id !== lastTrackId) {
    lastTrackId = t?.id ?? null;
    viz.seedFrom(t?.id || '');
  }
  updateMediaSession();
  viz.setPlaying(state.isPlaying);
  syncKeepAlive();
  markNowPlaying();
  tick();
}

function tick() {
  const t = state.track;
  const p = currentProgress();
  const dur = t?.durationMs || 0;
  const time = $('lcdTime');
  time.textContent = showRemaining && t ? `-${fmt(dur - p)}` : fmt(p);
  time.classList.toggle('blink', !!t && !state.isPlaying);
  $('tCur').textContent = fmt(p);
  $('tDur').textContent = fmt(dur);
  if (!seeking) {
    const s = $('seek');
    s.value = dur ? Math.round((p / dur) * 1000) : 0;
    setFill(s);
  }
  if (t && state.isPlaying && dur > 0 && p >= dur - 50) schedulePoll(600);
}
setInterval(tick, 250);

// ---------------------------------------------------------------- spotify state
function fromApi(pb) {
  if (!pb) { state.isPlaying = false; state.device = null; return; }
  const it = pb.item;
  state.track = it ? {
    id: it.id,
    uri: it.uri,
    name: it.name,
    artists: it.artists ? it.artists.map((a) => a.name).join(', ') : (it.show?.name || ''),
    album: it.album?.name || it.show?.name || '',
    art: (it.album?.images || it.images || [])[0]?.url || '',
    durationMs: it.duration_ms,
  } : null;
  state.isPlaying = !!pb.is_playing;
  state.progressMs = pb.progress_ms || 0;
  state.updatedAt = performance.now();
  state.shuffle = !!pb.shuffle_state;
  state.repeat = pb.repeat_state || 'off';
  if (pb.device) {
    state.device = { id: pb.device.id, name: pb.device.name, type: pb.device.type, supportsVolume: pb.device.supports_volume !== false };
    state.volume = pb.device.volume_percent;
  }
}

function fromSdk(s) {
  if (!s) return;
  const it = s.track_window?.current_track;
  state.track = it ? {
    id: it.id, uri: it.uri, name: it.name,
    artists: it.artists.map((a) => a.name).join(', '),
    album: it.album?.name || '',
    art: it.album?.images?.[0]?.url || '',
    durationMs: s.duration,
  } : state.track;
  state.isPlaying = !s.paused;
  state.progressMs = s.position;
  state.updatedAt = performance.now();
  state.shuffle = s.shuffle;
  state.repeat = ['off', 'context', 'track'][s.repeat_mode] || 'off';
  state.device = { id: sdkDeviceId, name: 'This device', type: 'Computer', supportsVolume: true };
}

// The Android app reports YouTube Music's state (pushed on every change, polled as a backstop).
let lastAccess = null;
function fromNative(s) {
  if (!s) return;
  state.loggedIn = !!s.access;
  if (lastAccess === false && s.access) { closeSheet(); toast('Rose Player can see YouTube Music now ✿'); }
  lastAccess = !!s.access;
  if (!$('sheet').hidden) renderNativeSheet();
  if (!s.active) { state.track = null; state.isPlaying = false; state.device = null; return; }
  state.track = s.title || s.artist ? {
    id: s.id, uri: s.id, name: s.title, artists: s.artist, album: s.album, art: s.art || '', durationMs: s.durationMs || 0,
  } : null;
  state.isPlaying = !!s.playing;
  state.progressMs = s.positionMs || 0;
  state.updatedAt = performance.now();
  if (s.shuffle != null) state.shuffle = !!s.shuffle;
  if (s.repeat != null) state.repeat = { off: 'off', all: 'context', one: 'track' }[s.repeat] || 'off';
  if (s.volume != null) state.volume = s.volume;
  state.device = { id: s.pkg, name: s.appName || 'Player', type: 'App', supportsVolume: true };
}
window.__roseNative = (s) => { fromNative(s); render(); };

async function poll() {
  clearTimeout(pollTimer);
  if (NATIVE) {
    if (document.hidden) return;
    try { fromNative(await api.playback()); render(); } catch (e) { console.warn(e); }
    pollTimer = setTimeout(poll, 3000);
    return;
  }
  if (!state.loggedIn || document.hidden) return;
  try {
    fromApi(await api.playback());
    render();
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) { state.loggedIn = false; render(); return; }
    if (!(e instanceof ApiError && e.status === 429)) console.warn(e);
  }
  pollTimer = setTimeout(poll, state.isPlaying ? 2500 : 5000);
}
function schedulePoll(ms) { clearTimeout(pollTimer); pollTimer = setTimeout(poll, ms); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });

// ---------------------------------------------------------------- in-app playback (Web Playback SDK)
function initSdk() {
  if (NATIVE || outputMode !== 'browser' || sdkPlayer || !state.loggedIn || !window.Spotify) return;
  sdkPlayer = new window.Spotify.Player({
    name: 'Rose Player',
    getOAuthToken: (cb) => { auth.accessToken().then((t) => cb(t)); },
    volume: 0.6,
  });
  sdkPlayer.addListener('ready', ({ device_id }) => { sdkDeviceId = device_id; if ($('pane-dev').classList.contains('active')) loadDevices(); });
  sdkPlayer.addListener('not_ready', () => { sdkDeviceId = null; });
  sdkPlayer.addListener('player_state_changed', (s) => {
    if (s && state.device?.id === sdkDeviceId) { fromSdk(s); render(); }
  });
  const fail = (msg) => ({ message }) => { sdkFailed = true; console.warn(msg, message); };
  sdkPlayer.addListener('initialization_error', fail('SDK init'));
  sdkPlayer.addListener('authentication_error', fail('SDK auth'));
  sdkPlayer.addListener('account_error', ({ message }) => { sdkFailed = true; toast('In-app playback needs Premium.'); console.warn(message); });
  sdkPlayer.addListener('playback_error', ({ message }) => console.warn('SDK playback', message));
  sdkPlayer.connect();
}
document.addEventListener('spotify-sdk-ready', initSdk);

// Mobile browsers only allow audio after a tap, so unlock it on the first one.
let unlocked = false;
document.addEventListener('pointerdown', () => {
  if (unlocked || !sdkPlayer) return;
  unlocked = true;
  sdkPlayer.activateElement?.();
}, { capture: true });

// ---------------------------------------------------------------- commands
/** The device to wake up when nothing is active: the phone's Spotify app first, unless the person chose in-browser. */
const localId = () => (outputMode === 'browser' && sdkDeviceId ? sdkDeviceId : undefined);
async function pickDevice() {
  if (outputMode === 'browser' && sdkDeviceId) return sdkDeviceId;
  const { devices = [] } = (await api.devices()) || {};
  const others = devices.filter((d) => d.id && d.id !== sdkDeviceId && !d.is_restricted && d.name !== 'Rose Player');
  const phone = others.find((d) => d.type === 'Smartphone');
  return (phone || others[0])?.id || (outputMode === 'browser' ? sdkDeviceId : null);
}
function setOutput(mode) {
  outputMode = mode;
  try { localStorage.setItem('rp.output', mode); } catch { /* ignore */ }
  if (mode === 'browser') { initSdk(); toast('Playing inside Rose Player from now on.'); }
  else {
    if (sdkPlayer) { sdkPlayer.disconnect(); sdkPlayer = null; sdkDeviceId = null; }
    toast('Playing through the Spotify app from now on.');
    pickDevice().then((id) => id && run(() => api.transfer(id, state.isPlaying))).catch(() => {});
  }
}

async function run(fn, { pollAfter = 350 } = {}) {
  if (DEMO) return;
  if (!state.loggedIn) { openSheet(); return; }
  try {
    await fn();
  } catch (e) {
    if (e instanceof ApiError && e.reason === 'NO_ACTIVE_DEVICE' || e?.status === 404) {
      const target = await pickDevice().catch(() => null);
      if (target) {
        try {
          await api.transfer(target, false);
          await new Promise((r) => setTimeout(r, 700));
          await fn();
          schedulePoll(800);
          return;
        } catch { /* fall through */ }
      }
      toast(outputMode === 'app' ? 'Open the Spotify app on your phone once, then press play again.' : 'No device is playing. Pick one in DEVICES.');
      showPane('pane-dev'); loadDevices();
      return;
    }
    toast(e.message || 'Something went wrong.');
  }
  schedulePoll(pollAfter);
}

function optimistic(mut) { mut(); state.updatedAt = performance.now(); render(); }

function pressFx(id) {
  const b = $(id); b.classList.add('pressed');
  setTimeout(() => b.classList.remove('pressed'), 120);
}

$('btnPlay').addEventListener('click', () => {
  pressFx('btnPlay');
  if (DEMO) { optimistic(() => { state.progressMs = currentProgress(); state.isPlaying = true; }); return; }
  run(async () => {
    if (!state.device && outputMode === 'browser' && sdkDeviceId) return api.transfer(sdkDeviceId, true);
    optimistic(() => { state.progressMs = currentProgress(); state.isPlaying = true; });
    const here = localId();
    if (here && state.device?.id !== here) return api.transfer(here, true);
    return api.play();
  });
});
$('btnPause').addEventListener('click', () => {
  if (DEMO) { optimistic(() => { state.progressMs = currentProgress(); state.isPlaying = false; }); return; }
  run(() => { optimistic(() => { state.progressMs = currentProgress(); state.isPlaying = false; }); return api.pause(); });
});
$('btnStop').addEventListener('click', () => {
  if (DEMO) { optimistic(() => { state.isPlaying = false; state.progressMs = 0; }); return; }
  run(async () => {
    optimistic(() => { state.isPlaying = false; state.progressMs = 0; });
    await api.pause().catch(() => {});
    await api.seek(0);
  });
});
$('btnNext').addEventListener('click', () => run(() => api.next(), { pollAfter: 600 }));
$('btnPrev').addEventListener('click', () => run(() => api.previous(), { pollAfter: 600 }));
$('btnShuffle').addEventListener('click', () => {
  const on = !state.shuffle;
  optimistic(() => { state.shuffle = on; });
  run(() => api.shuffle(on));
});
$('btnRepeat').addEventListener('click', () => {
  const next = { off: 'context', context: 'track', track: 'off' }[state.repeat];
  optimistic(() => { state.repeat = next; });
  run(() => api.repeat(next));
});

const seek = $('seek');
seek.addEventListener('input', () => {
  seeking = true; setFill(seek);
  const ms = (seek.value / 1000) * (state.track?.durationMs || 0);
  $('tCur').textContent = fmt(ms);
});
seek.addEventListener('change', () => {
  seeking = false;
  if (!state.track) return;
  const ms = (seek.value / 1000) * state.track.durationMs;
  optimistic(() => { state.progressMs = ms; });
  run(() => api.seek(ms));
});

const vol = $('volume');
let volTimer = 0;
vol.addEventListener('input', () => {
  setFill(vol);
  state.volume = Number(vol.value);
  $('chipVol').textContent = vol.value;
  clearTimeout(volTimer);
  volTimer = setTimeout(() => run(() => api.volume(state.volume), { pollAfter: 1500 }), 250);
});

$('lcdTime').addEventListener('click', () => { showRemaining = !showRemaining; tick(); });

// ---------------------------------------------------------------- drawer tabs
function showPane(id) {
  document.querySelectorAll('.pane').forEach((p) => p.classList.toggle('active', p.id === id));
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.pane === id));
  if (id === 'pane-lib') loadLibrary();
  if (id === 'pane-dev') loadDevices();
}
document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => showPane(t.dataset.pane)));

let libLoaded = false;
let libItems = [];
// Pinned playlists (ids, 'liked' = Liked Songs), newest pin first. Kept on this phone.
let pins = (() => { try { return JSON.parse(localStorage.getItem('rp.pins') || '[]'); } catch { return []; } })();
function savePins() { try { localStorage.setItem('rp.pins', JSON.stringify(pins)); } catch {} }
function togglePin(id) {
  pins = pins.includes(id) ? pins.filter((x) => x !== id) : [id, ...pins];
  savePins();
  renderLib();
  toast(pins.includes(id) ? 'PINNED TO TOP' : 'UNPINNED');
}
// Glossy pushpin drawn in the theme's own colors (no emoji).
const PIN_SVG = `<svg class="pin-mark" viewBox="0 0 16 16" aria-label="pinned" role="img"><g transform="rotate(35 8 8)">
<path d="M8 9.6V15.6" stroke="var(--ink-soft)" stroke-width="1.3" stroke-linecap="round"/>
<path d="M7.8 10V14.8" stroke="#fff" stroke-opacity=".6" stroke-width=".45" stroke-linecap="round"/>
<path d="M4.6 .8h6.8a.9.9 0 0 1 0 1.8h-1.2v4.1l2.2 2.1a.6.6 0 0 1-.4 1H4a.6.6 0 0 1-.4-1l2.2-2.1V2.6H4.6a.9.9 0 0 1 0-1.8Z" fill="var(--accent)" stroke="var(--edge)" stroke-width=".7" stroke-linejoin="round"/>
<path d="M6.9 3v3.6M5 1.7h3.6" stroke="#fff" stroke-opacity=".75" stroke-width=".8" stroke-linecap="round"/>
</g></svg>`;
function renderLib() {
  const pin = (id) => pins.includes(id);
  const mark = (id) => (pin(id) ? PIN_SVG : '');
  const liked = { key: 'liked', html: `<button class="li${pin('liked') ? ' pinned' : ''}" data-liked="1" data-pin="liked"><span class="ph" style="background:linear-gradient(135deg,var(--accent),var(--spec-hi))"></span><span class="txt"><div class="t1">${mark('liked')}♥ Liked Songs</div><div class="t2">Your saved tracks</div></span></button>` };
  const rows = [liked, ...libItems.map((p) => {
    const img = p.images?.[0]?.url;
    const count = p.items?.total ?? p.tracks?.total;
    return { key: p.id, html: `<button class="li${pin(p.id) ? ' pinned' : ''}" data-uri="${esc(p.uri)}" data-id="${esc(p.id)}" data-pin="${esc(p.id)}" data-name="${esc(p.name)}">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<span class="txt"><div class="t1">${mark(p.id)}${esc(p.name)}</div><div class="t2">${count != null ? `${count} tracks · ` : ''}${esc(p.owner?.display_name || '')}</div></span></button>` };
  })];
  const pinned = pins.map((id) => rows.find((r) => r.key === id)).filter(Boolean);
  const rest = rows.filter((r) => !pin(r.key));
  $('libList').innerHTML = [...pinned, ...rest].map((r) => r.html).join('');
}
async function loadLibrary(force = false) {
  const box = $('libList');
  if (NATIVE) {
    box.innerHTML = '<div class="li-empty">YouTube Music doesn’t let other apps see your playlists or library, so pick what to play in YouTube Music. Rose Player follows along and controls it.</div>' +
      '<button class="li" id="libOpenYtm"><span class="ph" style="background:linear-gradient(135deg,var(--accent),var(--spec-hi))"></span><span class="txt"><div class="t1">Open YouTube Music</div><div class="t2">Choose a playlist, album or mix there</div></span></button>';
    return;
  }
  if (!state.loggedIn) { box.innerHTML = '<div class="li-empty">Connect Spotify to see your playlists.</div>'; return; }
  if (libLoaded && !force) return;
  box.innerHTML = '<div class="li-empty">Loading…</div>';
  try {
    const items = [];
    // Step by what Spotify actually returned, and keep going while it says there's more.
    for (let offset = 0, guard = 0; guard < 40; guard++) {
      const page = await api.myPlaylists(offset);
      const raw = page?.items || [];
      items.push(...raw.filter(Boolean));
      offset += raw.length;
      if (!raw.length || (!page?.next && !(offset < (page?.total ?? 0)))) break;
    }
    libItems = items;
    renderLib();
    libLoaded = true;
  } catch (e) {
    box.innerHTML = `<div class="li-empty">${esc(e.message)}</div>`;
  }
}
// Press and hold a playlist for its menu (pin / unpin).
let holdTimer = null, holdXY = null, holdFired = false;
function rowMenu(row) {
  const id = row.dataset.pin;
  if (!id) return;
  holdFired = true;
  if (navigator.vibrate) try { navigator.vibrate(15); } catch {}
  const r = row.getBoundingClientRect();
  const name = row.dataset.liked ? '♥ Liked Songs' : row.dataset.name;
  popup([
    [pins.includes(id) ? 'Unpin from top' : 'Pin to top', () => togglePin(id)],
    ['Open', () => row.click()],
  ], r.left + 24, r.bottom - 6, name);
}
$('libList').addEventListener('pointerdown', (ev) => {
  const row = ev.target.closest('.li');
  if (!row || NATIVE) return;
  holdFired = false;
  holdXY = [ev.clientX, ev.clientY];
  clearTimeout(holdTimer);
  holdTimer = setTimeout(() => rowMenu(row), 500);
});
$('libList').addEventListener('pointermove', (ev) => {
  if (holdXY && Math.hypot(ev.clientX - holdXY[0], ev.clientY - holdXY[1]) > 10) clearTimeout(holdTimer);
});
['pointerup', 'pointercancel', 'pointerleave'].forEach((e) => $('libList').addEventListener(e, () => clearTimeout(holdTimer)));
$('libList').addEventListener('contextmenu', (ev) => {
  const row = ev.target.closest('.li');
  if (!row) return;
  ev.preventDefault();
  clearTimeout(holdTimer);
  if (!holdFired) rowMenu(row);
});
$('libList').addEventListener('click', (ev) => {
  const row = ev.target.closest('.li');
  if (!row) return;
  if (row.id === 'libOpenYtm') { native.openPlayer(); return; }
  if (holdFired) { holdFired = false; ev.preventDefault(); ev.stopPropagation(); return; }
  document.querySelectorAll('#libList .li').forEach((r) => r.classList.toggle('sel', r === row));
  openTracks(row.dataset.liked
    ? { liked: true, name: '♥ Liked Songs' }
    : { id: row.dataset.id, uri: row.dataset.uri, name: row.dataset.name });
});

// ---- songs inside a playlist (or Liked Songs)
let view = null;      // { liked, id, uri, name, tracks: [{uri,name,artists,ms}], token }
function showTrackView(on) {
  $('libList').hidden = on;
  $('libHead').hidden = on;
  $('trackView').hidden = !on;
}
$('btnSort').addEventListener('click', () => {
  sortNewest = !sortNewest;
  try { localStorage.setItem('rp.sort', sortNewest ? 'newest' : 'order'); } catch { /* ignore */ }
  renderTracks(); $('trackList').scrollTop = 0;
});
$('btnBack').addEventListener('click', () => { view = null; showTrackView(false); });

async function openTracks(src) {
  const token = Symbol('view');
  view = { ...src, tracks: [], token };
  showTrackView(true);
  $('tvName').textContent = src.name;
  $('tvSub').textContent = 'LOADING…';
  $('trackList').innerHTML = '<div class="li-empty">Loading songs…</div>';
  try {
    // Page by what Spotify actually returned (not a fixed 50), and keep going while it
    // reports a next page OR we're still short of its total. Relying on `next` alone,
    // or assuming full pages, can stop early and hide the newest songs at the end.
    let total = 0;
    const diag = view.diag = { pages: [], empty: 0, episodes: 0, nouri: 0, next: false };
    for (let offset = 0, guard = 0; guard < 400; guard++) {
      const page = src.liked ? await api.likedTracks(offset) : await api.playlistItems(src.id, offset);
      if (view?.token !== token) return;                 // user went back or opened another
      const raw = page?.items || [];
      total = page?.total ?? total;
      offset += raw.length;
      diag.pages.push(raw.length); diag.next = !!page?.next;
      for (const x of raw) {
        const t = x?.item && typeof x.item === 'object' ? x.item : (x?.track && typeof x.track === 'object' ? x.track : null);
        if (!t) diag.empty++; else if (t.type === 'episode') diag.episodes++; else if (!t.uri) diag.nouri++; else if (t.type && t.type !== 'track') diag.other = (diag.other || 0) + 1;
      }
      const got = raw
        .map((x) => [x?.item && typeof x.item === 'object' ? x.item : x?.track, x?.added_at || x?.added || ''])  // `item` after Spotify's 2026 rename; `track` may now be a boolean
        .filter(([t]) => t && typeof t === 'object' && t.uri)
        .map(([t, added]) => ({
          uri: t.uri,
          name: t.name,
          artists: (t.artists || []).map((a) => a.name).join(', ') || t.show?.name || '',
          ms: t.duration_ms,
          local: !!t.is_local,
          added,
        }));
      view.tracks.push(...got);
      renderTracks();
      if (!raw.length || (!page?.next && !(offset < total))) break;
    }
    const skipped = total - view.tracks.length;
    view.total = total;
    renderTracks();
    $('tvSub').textContent = `${view.tracks.length} SONGS` + (skipped > 0 ? ` · ${skipped} UNAVAILABLE` : '');
    if (!view.tracks.length) $('trackList').innerHTML = '<div class="li-empty">This playlist is empty.</div>';
  } catch (e) {
    if (view?.token !== token) return;
    $('tvSub').textContent = '';
    $('trackList').innerHTML = e.status === 403 || e.status === 404
      ? '<div class="li-empty">Spotify only lets personal apps list songs in playlists you made or collaborate on. You can still tap ▶ ALL to play this one.</div>'
      : `<div class="li-empty">${esc(e.message)}</div>`;
  }
}

// A small readout under the last song, so a screenshot tells us exactly what Spotify sent.
function diagLine() {
  const d = view?.diag;
  if (!d || view.total == null) return '';
  return `<div class="tv-diag">LOADED ${view.tracks.length} OF ${view.total} · PAGES ${d.pages.join('+')}` +
    `${d.empty ? ` · ${d.empty} BLANK` : ''}${d.episodes ? ` · ${d.episodes} PODCAST` : ''}${d.nouri ? ` · ${d.nouri} NO-ID` : ''}${d.other ? ` · ${d.other} OTHER` : ''} · ${BUILD}</div>`;
}
let sortNewest = (() => { try { return localStorage.getItem('rp.sort') !== 'order'; } catch { return true; } })();
function renderTracks() {
  if (!view) return;
  const nowUri = state.track?.uri;
  const order = view.tracks.map((_, i) => i);
  if (sortNewest) order.sort((a, b) => (view.tracks[b].added || '').localeCompare(view.tracks[a].added || '') || b - a);
  $('btnSort').textContent = sortNewest ? 'NEWEST' : 'ORDER';
  $('trackList').innerHTML = order.map((i) => [view.tracks[i], i]).map(([t, i]) =>
    `<button class="tr${t.uri === nowUri ? ' now' : ''}${t.local ? ' dim' : ''}" data-i="${i}">` +
    `<span class="n">${t.uri === nowUri && state.isPlaying ? '♪' : i + 1}</span>` +
    `<span class="txt"><div class="t1">${esc(t.name)}</div><div class="t2">${esc(t.artists)}</div></span>` +
    `<span class="d">${fmt(t.ms)}</span></button>`).join('') + diagLine();
}
function markNowPlaying() {
  if (!view || $('trackView').hidden) return;
  const nowUri = state.track?.uri;
  $('trackList').querySelectorAll('.tr').forEach((el) => {
    const t = view.tracks[el.dataset.i];
    const now = t?.uri === nowUri;
    el.classList.toggle('now', now);
    el.querySelector('.n').textContent = now && state.isPlaying ? '♪' : Number(el.dataset.i) + 1;
  });
}

function playFromView(index) {
  if (!view) return;
  const t = view.tracks[index];
  if (t?.local) { toast('Local files can’t be played from here.'); return; }
  if (view.liked) {
    // Liked Songs has no playable context for apps, so queue a window of songs from the tapped one.
    const uris = view.tracks.slice(index ?? 0).filter((x) => !x.local).slice(0, 100).map((x) => x.uri);
    if (!uris.length) { toast('No liked songs yet.'); return; }
    run(() => api.play({ uris }, localId()), { pollAfter: 700 });
  } else {
    const body = { context_uri: view.uri };
    if (t) body.offset = { uri: t.uri };
    run(() => api.play(body, localId()), { pollAfter: 700 });
  }
}
$('trackList').addEventListener('click', (ev) => {
  const row = ev.target.closest('.tr');
  if (!row) return;
  playFromView(Number(row.dataset.i));
});
$('btnPlayAll').addEventListener('click', () => playFromView(null));

async function loadDevices() {
  const box = $('devList');
  if (NATIVE) {
    if (!state.loggedIn) { box.innerHTML = '<div class="li-empty">Tap ☰ and allow notification access first.</div>'; return; }
    const list = native.sources();
    box.innerHTML = list.length ? list.map((p) =>
      `<button class="li${p.current ? ' sel' : ''}" data-pkg="${esc(p.pkg)}"><span class="ph" style="display:grid;place-items:center;font-size:18px">${p.pkg === YTM_PKG ? '▶' : '🎵'}</span><span class="txt"><div class="t1">${esc(p.name)}${p.current ? ' ✓' : ''}</div><div class="t2">${p.playing ? 'Playing' : 'Paused'}${p.title ? ' · ' + esc(p.title) : ''}</div></span></button>`).join('')
      : '<div class="li-empty">No music app is open. Start a song in YouTube Music, then tap Refresh.</div>';
    return;
  }
  if (!state.loggedIn) { box.innerHTML = '<div class="li-empty">Connect Spotify first.</div>'; return; }
  box.innerHTML = '<div class="li-empty">Looking for devices…</div>';
  try {
    const { devices = [] } = (await api.devices()) || {};
    const icon = (t) => ({ Smartphone: '📱', Computer: '💻', Speaker: '🔊', TV: '📺', CastAudio: '📡' }[t] || '🎵');
    let rows = devices.map((d) => {
      const self = d.id === sdkDeviceId;
      return `<button class="li${d.is_active ? ' sel' : ''}" data-id="${esc(d.id)}"><span class="ph" style="display:grid;place-items:center;font-size:18px">${icon(d.type)}</span><span class="txt"><div class="t1">${self ? 'This device (in-app)' : esc(d.name)}</div><div class="t2">${d.is_active ? 'Playing here' : esc(d.type)}</div></span></button>`;
    });
    if (!devices.length) rows = ['<div class="li-empty">No devices found. Open the Spotify app on your phone, then tap Refresh.</div>'];
    if (sdkFailed && !sdkDeviceId) rows.push('<div class="li-empty">In-app playback isn’t available in this browser. Use the Spotify app as your player.</div>');
    box.innerHTML = rows.join('');
  } catch (e) {
    box.innerHTML = `<div class="li-empty">${esc(e.message)}</div>`;
  }
}
$('devList').addEventListener('click', (ev) => {
  const app = ev.target.closest('.li[data-pkg]');
  if (app) { native.pickSource(app.dataset.pkg); setTimeout(() => { poll(); loadDevices(); }, 300); return; }
  const row = ev.target.closest('.li[data-id]');
  if (!row) return;
  run(() => api.transfer(row.dataset.id, true), { pollAfter: 900 }).then(() => setTimeout(loadDevices, 1200));
});
$('btnRefreshDev').addEventListener('click', loadDevices);

const SKIN_IDS = Object.keys(THEMES);
let skinCursor = Math.max(0, SKIN_IDS.indexOf(savedTheme()));
function renderSkins() {
  const cur = savedTheme();
  $('skinList').innerHTML = SKIN_IDS.map((id, i) => {
    const v = THEMES[id].vars;
    const shell = v['--shell'] || '#dcc4c8', acc = v['--accent'] || '#e0788e', lcd = v['--lcd-bg'] || '#4a4245';
    return `<button class="li${i === skinCursor ? ' sel' : ''}" data-id="${id}"><span class="skin-dot" style="background:linear-gradient(90deg,${shell} 0 50%,${lcd} 50% 75%,${acc} 75%)"></span><span class="txt"><div class="t1">${esc(THEMES[id].name)}${id === cur ? ' ✓' : ''}</div></span></button>`;
  }).join('');
  $('skinList').querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
}
function pickSkin(i, apply) {
  skinCursor = (i + SKIN_IDS.length) % SKIN_IDS.length;
  if (apply) applyTheme(SKIN_IDS[skinCursor]);
  renderSkins();
}
$('skinList').addEventListener('click', (ev) => {
  const b = ev.target.closest('.li');
  if (b) pickSkin(SKIN_IDS.indexOf(b.dataset.id), true);
});
$('skinPrev').addEventListener('click', () => pickSkin(skinCursor - 1, false));
$('skinNext').addEventListener('click', () => pickSkin(skinCursor + 1, false));
$('skinSwitch').addEventListener('click', () => pickSkin(skinCursor, true));

// ---------------------------------------------------------------- setup sheet
function renderNativeSheet() {
  const ok = state.loggedIn;
  $('nativeStatus').innerHTML = ok
    ? 'Rose Player can see YouTube Music. ✿ Play something there and it shows up here and on the widget.'
    : 'Rose Player needs <b>notification access</b> to see what YouTube Music is playing and to send play, pause and skip.';
  $('nativeSteps').hidden = ok;
  $('btnAccess').textContent = ok ? 'Notification access settings' : 'Allow notification access';
  $('nativeVer').textContent = `Rose Player ${native.version() || ''} · ${BUILD}`;
}
function openSheet() {
  $('sheet').hidden = false;
  if (NATIVE) {
    $('setupLoggedOut').hidden = true;
    $('setupLoggedIn').hidden = true;
    $('setupNative').hidden = false;
    renderNativeSheet();
    return;
  }
  $('setupLoggedOut').hidden = state.loggedIn;
  $('setupLoggedIn').hidden = !state.loggedIn;
  $('clientId').value = auth.getClientId();
  $('redirectUri').textContent = auth.redirectUri();
}
function closeSheet() { $('sheet').hidden = true; $('sheetErr').hidden = true; }
function sheetError(msg) { const e = $('sheetErr'); e.textContent = msg; e.hidden = false; $('sheet').hidden = false; }

$('btnMenu').addEventListener('click', openSheet);
$('btnX').addEventListener('click', openSheet);
$('btnShade').addEventListener('click', () => $('window').classList.toggle('shaded'));
$('btnFull').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.().catch(() => toast('Full screen isn’t available here.'));
});
$('btnEject').addEventListener('click', () => showPane('pane-dev'));
$('btnPL').addEventListener('click', () => showPane('pane-lib'));
$('btnCD').addEventListener('click', () => showPane('pane-disc'));
$('btnDrop').addEventListener('click', () => $('window').classList.toggle('shaded'));
let volBeforeMute = null;
$('btnMute').addEventListener('click', () => {
  const v = $('volume');
  if (Number(v.value) > 0) { volBeforeMute = Number(v.value); v.value = 0; }
  else v.value = volBeforeMute ?? 50;
  v.dispatchEvent(new Event('input'));
});
$('btnCloseSheet').addEventListener('click', closeSheet);
$('sheet').addEventListener('click', (e) => { if (e.target === $('sheet')) closeSheet(); });
$('btnCopy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(auth.redirectUri()); toast('Copied'); }
  catch { toast('Long-press the address to copy it'); }
});
$('btnConnect').addEventListener('click', async () => {
  const id = $('clientId').value.trim();
  if (!/^[0-9a-f]{32}$/i.test(id)) { sheetError('That doesn’t look like a Client ID. It’s 32 letters and numbers.'); return; }
  auth.setClientId(id);
  try { await auth.login(); } catch (e) { sheetError(e.message); }
});
$('btnLogout').addEventListener('click', () => {
  auth.logout();
  sdkPlayer?.disconnect(); sdkPlayer = null; sdkDeviceId = null;
  Object.assign(state, { loggedIn: false, track: null, isPlaying: false, device: null, volume: null });
  libLoaded = false;
  closeSheet(); render();
});

// ---------------------------------------------------------------- media session (lock screen, when audio plays in-app)
let coverFor = '';
let coverFrames = [];       // URLs of the disc turned a little further in each frame
let coverFrame = 0;
const FRAMES = 16;   // 22.5 degrees per step
let spinNote = (() => { try { return localStorage.getItem('rp.spinNote2') === 'on'; } catch { return false; } })();
// Android's media notification ignores some image URLs (and the Spotify SDK can overwrite our
// metadata), so serve the generated covers from real same-site URLs via the service worker,
// and re-apply our metadata whenever it's been replaced.
async function publishCovers(dataUrls, name) {
  try {
    if (!('caches' in window) || !navigator.serviceWorker?.controller) return dataUrls;
    const cache = await caches.open('rp-covers');
    for (const k of await cache.keys()) await cache.delete(k);
    return Promise.all(dataUrls.map(async (d, i) => {
      const url = new URL(`cover/${name}-${i}.png`, location.href).href;
      const blob = await (await fetch(d)).blob();
      await cache.put(url, new Response(blob, { headers: { 'Content-Type': 'image/png' } }));
      return url;
    }));
  } catch { return dataUrls; }
}
async function buildCovers(key) {
  const id = savedDisc();
  const n = spinNote ? FRAMES : 1;
  const datas = [];
  let urls;
  try {
    for (let i = 0; i < n; i++) datas.push(await discCover(id, 512, (i / FRAMES) * Math.PI * 2));
    urls = await publishCovers(datas, `${key.replace(/[^a-z0-9-]/gi, '').slice(-40)}-${Date.now() % 1e6}`);
  } catch (e) {
    // the album picture couldn't be drawn here: show Spotify's own picture instead
    if (id === 'songcover' && songArtNow()) urls = [songArtNow()]; else throw e;
  }
  if (coverFor === key) { coverFrames = urls; coverFrame = 0; updateMediaSession(); }
}
function updateMediaSession() {
  if (NATIVE || !('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;
  const t = state.track;
  if (!t) return;
  const key = `${savedDisc()}-${savedTheme()}-${spinNote ? 's' : 'f'}${savedDisc() === 'songcover' ? '-' + songArtNow() : ''}`;
  if (coverFor !== key) { coverFor = key; buildCovers(key).catch(() => {}); }
  const cur = ms.metadata;
  const want = coverFrames[coverFrame % (coverFrames.length || 1)] || '';
  if (!cur || cur.title !== t.name || (cur.artwork?.[0]?.src || '') !== want) {
    ms.metadata = new MediaMetadata({
      title: t.name, artist: t.artists, album: 'Rose Player',
      artwork: want ? [{ src: want, sizes: want.endsWith('.png') || want.startsWith('data:image/png') ? '512x512' : '640x640', ...(want.includes('i.scdn.co') ? {} : { type: 'image/png' }) }] : [],
    });
  }
  ms.playbackState = state.isPlaying ? 'playing' : 'paused';
  try {
    const dur = (t.durationMs || 0) / 1000;
    if (dur) ms.setPositionState({ duration: dur, position: Math.min(dur, currentProgress() / 1000), playbackRate: 1 });
  } catch { /* ignore */ }
}
// turn the notification's disc while music plays
setInterval(() => {
  if (!spinNote || !state.isPlaying || coverFrames.length < 2) return;
  coverFrame = (coverFrame + 1) % coverFrames.length;
  updateMediaSession();
}, 200);           // 16 steps x 200 ms = one even turn every 3.2 s
function setSpinNote(on) {
  spinNote = on;
  try { localStorage.setItem('rp.spinNote2', on ? 'on' : 'off'); } catch { /* ignore */ }
  updateMediaSession();
}
if (!NATIVE && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// The Spotify SDK plays its audio inside its own hidden iframe, so the phone's media notification
// reads THAT frame (no song info, so it falls back to the site name and icon) and ignores ours.
// Chrome routes the notification to the top-most frame that is playing media, so we play a
// silent loop in Rose Player itself while the in-app player is going; then our title, disc
// picture and buttons are the ones the phone shows.
const keepAlive = (() => {
  const rate = 8000, secs = 2, n = rate * secs;
  const buf = new ArrayBuffer(44 + n), d = new DataView(buf);
  const w = (o, str) => { for (let i = 0; i < str.length; i++) d.setUint8(o + i, str.charCodeAt(i)); };
  w(0, 'RIFF'); d.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt ');
  d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, rate, true); d.setUint32(28, rate, true); d.setUint16(32, 1, true); d.setUint16(34, 8, true);
  w(36, 'data'); d.setUint32(40, n, true);
  for (let i = 0; i < n; i++) d.setUint8(44 + i, 128);
  const a = new Audio(URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })));
  a.loop = true; a.preload = 'auto'; a.setAttribute('playsinline', '');
  return a;
})();
function syncKeepAlive() {
  if (NATIVE) return;
  const want = outputMode === 'browser' && state.isPlaying && !!sdkDeviceId && state.device?.id === sdkDeviceId;
  if (want && keepAlive.paused) keepAlive.play().then(() => { metaRefresh(); }).catch(() => {});
  else if (!want && !keepAlive.paused) keepAlive.pause();
}
function metaRefresh() { if ('mediaSession' in navigator) navigator.mediaSession.metadata = null; updateMediaSession(); }

if ('mediaSession' in navigator) {
  const h = (a, fn) => { try { navigator.mediaSession.setActionHandler(a, fn); } catch { /* unsupported */ } };
  h('play', () => $('btnPlay').click());
  h('pause', () => $('btnPause').click());
  h('stop', () => $('btnStop').click());
  h('nexttrack', () => $('btnNext').click());
  h('previoustrack', () => $('btnPrev').click());
  h('seekto', (d) => { if (d.seekTime != null) run(() => api.seek(Math.round(d.seekTime * 1000))); });
}
document.addEventListener('themechange', () => { coverFor = ''; updateMediaSession(); syncWidget(); });

// Hand the chosen disc and theme colors to the Android home-screen widget.
let widgetTimer = 0;
function syncWidget() {
  if (!NATIVE) return;
  clearTimeout(widgetTimer);
  widgetTimer = setTimeout(async () => {
    const id = savedDisc();
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => cs.getPropertyValue(n).trim();
    const colors = { shell: v('--shell'), lcdBg: v('--lcd-bg'), lcdFg: v('--lcd-fg'), ink: v('--ink'), accent: v('--accent') };
    let png = '';
    // the Song Cover disc is drawn by the app itself from the album art, so it stays current
    if (id !== 'songcover') try { png = await discCover(id, 320, 0, { card: false }); } catch { /* keep the last one */ }
    native.setDisc(id, png, discLight(320), colors);
  }, 150);
}

// ---------------------------------------------------------------- boot
async function boot() {
  applyTheme(savedTheme());
  renderDisc();
  renderSkins();
  if (DEMO) {
    Object.assign(state, {
      loggedIn: true,
      track: { id: 'demo', uri: '', name: 'Strawberry Static', artists: 'The Velvet Satellites', album: 'Glitter Modem', art: '', durationMs: 214000 },
      isPlaying: true, progressMs: 34000, updatedAt: performance.now(), volume: 62, shuffle: true,
      device: { id: 'demo', name: 'Pixel', type: 'Smartphone', supportsVolume: true },
    });
    render();
    return;
  }
  if (NATIVE) {
    setupNativeUi();
    fromNative(native.state());
    render();
    poll();
    syncWidget();
    if (!state.loggedIn) openSheet();
    return;
  }
  try {
    if (await auth.handleRedirect()) toast('Connected to Spotify ✿');
  } catch (e) { sheetError(e.message); }
  state.loggedIn = auth.isLoggedIn();
  render();
  if (!state.loggedIn) return;
  try {
    const me = await api.me();
    $('whoami').textContent = me?.display_name || me?.id || 'you';
  } catch (e) { if (e.status === 403) sheetError('Spotify refused this account. In your Spotify developer app, add your account under User Management.'); }
  if (window.__sdkReady) initSdk();
  poll();
}
function setupNativeUi() {
  document.body.classList.add('native');
  document.querySelector('#pane-dev .emboss').innerHTML = '<i class="led"></i>PLAYER <small>APPS</small>';
  document.querySelector('.tab[data-pane="pane-dev"]').textContent = 'APPS';
  $('devHint').textContent = 'Rose Player follows YouTube Music. If another music app is open too, pick which one to show here.';
  const open = document.querySelector('.open-sp');
  open.textContent = 'Open YouTube Music';
  open.addEventListener('click', (ev) => { ev.preventDefault(); native.openPlayer(); });
  $('btnAccess').addEventListener('click', () => native.openAccessSettings());
  $('btnAppInfo').addEventListener('click', () => native.openAppInfo());
  $('btnOpenYtm').addEventListener('click', () => { closeSheet(); native.openPlayer(); });
}
boot();

// ---------------------------------------------------------------- menus (File / Play / Options / View / Help)
const MENUS = {
  file: () => NATIVE ? [
    ['Open YouTube Music', () => native.openPlayer()],
    ['Notification access…', openSheet],
  ] : [
    state.loggedIn ? ['Disconnect Spotify', () => $('btnLogout').click()] : ['Connect Spotify…', openSheet],
    ['Setup…', openSheet],
  ],
  play: () => [
    ['Play', () => $('btnPlay').click(), 'X'],
    ['Pause', () => $('btnPause').click(), 'C'],
    ['Stop', () => $('btnStop').click(), 'V'],
    '-',
    ['Previous', () => $('btnPrev').click(), 'Z'],
    ['Next', () => $('btnNext').click(), 'B'],
    '-',
    ['Shuffle', () => $('btnShuffle').click(), 'S', state.shuffle],
    ['Repeat', () => $('btnRepeat').click(), 'R', state.repeat !== 'off'],
  ],
  options: () => [
    ['Color themes…', () => showPane('pane-skin')],
    ['Show time remaining', () => { showRemaining = !showRemaining; tick(); }, '', showRemaining],
    ['Button clicks', () => setClicks(!clicksOn), '', clicksOn],
    ['Windowshade mode', () => $('window').classList.toggle('shaded'), '', $('window').classList.contains('shaded')],
    ...(NATIVE ? [] : [
      ['Play through Spotify app', () => setOutput('app'), '', outputMode === 'app'],
      ['Play inside Rose Player', () => setOutput('browser'), '', outputMode === 'browser'],
      ['Spin disc in notification', () => setSpinNote(!spinNote), '', spinNote],
    ]),
  ],
  view: () => [
    ['Now spinning', () => showPane('pane-disc')],
    ['Playlists', () => showPane('pane-lib')],
    [NATIVE ? 'Player apps' : 'Devices', () => showPane('pane-dev')],
    ['Color themes', () => showPane('pane-skin')],
  ],
  help: () => [
    ['Setup guide', () => window.open('https://github.com/osamud0505-max/rose-player#one-time-setup', '_blank')],
    ['About Rose Player', () => toast(`ROSE PLAYER ${BUILD} ✿ made for osamu`)],
  ],
};
let openMenu = null;
function closeMenu() {
  openMenu = null;
  $('dropdown').hidden = true;
  document.querySelectorAll('.menu.open').forEach((m) => m.classList.remove('open'));
}
function showMenu(btn) {
  const name = btn.dataset.menu;
  if (openMenu === name) { closeMenu(); return; }
  closeMenu();
  openMenu = name;
  btn.classList.add('open');
  const r = btn.getBoundingClientRect();
  popup(MENUS[name](), r.left, r.bottom);
}
function popup(items, x, y, title) {
  const dd = $('dropdown');
  dd.innerHTML = (title ? `<div class="dd-title">${esc(title)}</div>` : '') + items.map((it, i) => it === '-' ? '<div class="dd-sep"></div>'
    : `<button class="dd-item${it[3] ? ' on' : ''}" data-i="${i}"><span>${esc(it[0])}</span><span class="k">${esc(it[2] || '')}</span></button>`).join('');
  const w = $('window').getBoundingClientRect();
  dd.style.left = `${Math.max(0, Math.min(x - w.left, w.width - 206))}px`;
  dd.style.top = `${y - w.top}px`;
  dd.hidden = false;
  if (!openMenu) openMenu = 'popup';
  dd.onclick = (ev) => {
    const b = ev.target.closest('.dd-item');
    if (!b) return;
    const fn = items[b.dataset.i][1];
    closeMenu();
    fn();
  };
}
document.querySelectorAll('.menu').forEach((m) => m.addEventListener('click', (ev) => { ev.stopPropagation(); showMenu(m); }));
document.addEventListener('click', (ev) => { if (openMenu && !ev.target.closest('#dropdown')) closeMenu(); });

// keyboard shortcuts, old-player style (desktop)
document.addEventListener('keydown', (ev) => {
  if (ev.target.closest('input')) return;
  const map = { z: 'btnPrev', x: 'btnPlay', c: 'btnPause', v: 'btnStop', b: 'btnNext', s: 'btnShuffle', r: 'btnRepeat' };
  const id = map[ev.key.toLowerCase()];
  if (id) $(id).click();
  if (ev.key === 'Escape') { closeMenu(); closeSheet(); }
});

// ---------------------------------------------------------------- instant pressed-in feel + optional click sound
const PRESSABLE = '.tbtn, .mini, .pill, .tb-btn, .tb-icon, .li, .tr, .case, .menu, .dd-item, .tab';
let pressed = null, pressTimer = 0;
function release() { clearTimeout(pressTimer); pressed?.classList.remove('down'); pressed = null; }
document.addEventListener('pointerdown', (ev) => {
  const el = ev.target.closest(PRESSABLE);
  if (!el) return;
  release();
  pressed = el;
  // list rows wait a beat so a scroll doesn't flash them
  if (el.matches('.li, .tr, .case')) pressTimer = setTimeout(() => el.classList.add('down'), 70);
  else { el.classList.add('down'); clickSound(); }
}, { passive: true });
['pointerup', 'pointercancel', 'pointerleave', 'scroll'].forEach((t) =>
  document.addEventListener(t, (ev) => {
    if (t === 'pointerup' && pressed?.matches('.li, .tr, .case') && pressed.contains(ev.target)) clickSound();
    setTimeout(release, t === 'pointerup' ? 60 : 0);
  }, { passive: true, capture: true }));

let clicksOn = (() => { try { return localStorage.getItem('rp.clicks') !== 'off'; } catch { return true; } })();
function setClicks(on) { clicksOn = on; try { localStorage.setItem('rp.clicks', on ? 'on' : 'off'); } catch { /* ignore */ } }
let actx = null;
function clickSound() {
  if (!clicksOn) return;
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime;
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(1800, t);
    o.frequency.exponentialRampToValueAtTime(600, t + 0.025);
    g.gain.setValueAtTime(0.035, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    o.connect(g).connect(actx.destination);
    o.start(t); o.stop(t + 0.045);
  } catch { /* no audio */ }
}

// ---------------------------------------------------------------- disc designs
function renderDisc() { $('disc').innerHTML = cdMarkup(savedDisc(), 512); }
function renderDiscGrid() {
  const cur = savedDisc();
  $('discGrid').innerHTML = DISCS.map((d) =>
    `<button class="case${d.id === cur ? ' sel' : ''}" data-id="${d.id}" aria-label="${esc(d.name)}">${cdMarkup(d.id, 256)}<span class="name">${esc(d.name)}</span></button>`).join('');
}
function showDiscPicker(on) {
  $('discView').hidden = on;
  $('discPicker').hidden = !on;
  if (on) renderDiscGrid();
}
$('btnDiscs').addEventListener('click', () => showDiscPicker(true));
$('btnDiscsDone').addEventListener('click', () => showDiscPicker(false));
$('discGrid').addEventListener('click', (ev) => {
  const c = ev.target.closest('.case');
  if (!c) return;
  if (c.dataset.id === 'custom') { $('discFile').click(); return; }
  saveDisc(c.dataset.id); coverFor = ''; updateMediaSession(); syncWidget();
  renderDisc();
  renderDiscGrid();
});
$('discFile').addEventListener('change', async () => {
  const f = $('discFile').files?.[0];
  $('discFile').value = '';
  if (!f) return;
  try {
    await setCustomArt(f);
    saveDisc('custom'); coverFor = ''; updateMediaSession(); syncWidget();
    renderDisc();
    renderDiscGrid();
    toast('Printed your picture on a disc ✿');
  } catch { toast('Couldn’t use that picture. Try a smaller one.'); }
});
MENUS.view = ((orig) => () => [...orig(), '-', ['Pick a disc…', () => { showPane('pane-disc'); showDiscPicker(true); }]])(MENUS.view);

// Android back button: close whatever is open before leaving the app.
window.__roseBack = () => {
  if (openMenu) { closeMenu(); return true; }
  if (!$('sheet').hidden) { closeSheet(); return true; }
  if (!$('discPicker').hidden) { showDiscPicker(false); return true; }
  if (view) { view = null; showTrackView(false); return true; }
  if (!$('pane-disc').classList.contains('active')) { showPane('pane-disc'); return true; }
  return false;
};
