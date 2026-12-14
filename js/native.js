// Bridge to the Rose Player Android app (window.RoseAndroid). There, YouTube Music plays the music
// and Rose Player reads and controls it through Android's media controls, so this stands in for
// the Spotify API with the same method names app.js already calls.

const bridge = typeof window.RoseAndroid === 'object' && window.RoseAndroid ? window.RoseAndroid : null;
export const NATIVE = !!bridge;
export const YTM_PKG = 'com.google.android.apps.youtube.music';

function cmd(name, arg = '') {
  const msg = bridge.command(name, String(arg));
  if (msg) throw new Error(msg);
  return null;
}
const nope = async () => { throw new Error('YouTube Music doesn’t share your library with other apps. Pick music in YouTube Music.'); };

export const nativeApi = {
  playback: async () => JSON.parse(bridge.state()),
  play: async () => cmd('play'),
  pause: async () => cmd('pause'),
  next: async () => cmd('next'),
  previous: async () => cmd('previous'),
  seek: async (ms) => cmd('seek', Math.round(ms)),
  volume: async (pct) => cmd('volume', Math.round(pct)),
  shuffle: async (on) => cmd('shuffle', on ? 'true' : 'false'),
  // app.js uses Spotify's words: off | context | track
  repeat: async (mode) => cmd('repeat', { off: 'off', context: 'all', track: 'one' }[mode] || 'off'),
  transfer: async () => null,
  devices: async () => ({ devices: [] }),
  me: async () => ({ display_name: 'you' }),
  myPlaylists: nope,
  likedTracks: nope,
  playlistItems: nope,
};

export const native = {
  state: () => JSON.parse(bridge.state()),
  sources: () => { try { return JSON.parse(bridge.sources()); } catch { return []; } },
  pickSource: (pkg) => bridge.pickSource(pkg),
  openPlayer: () => bridge.openPlayer(),
  openAccessSettings: () => bridge.openAccessSettings(),
  openAppInfo: () => bridge.openAppInfo(),
  version: () => { try { return bridge.version(); } catch { return ''; } },
  setDisc: (id, discPng, lightPng, colors) => { try { bridge.setDisc(id, discPng, lightPng, JSON.stringify(colors)); } catch { /* old app */ } },
};
