// Skins. Each one only swaps the CSS color tokens defined in css/style.css.

export const THEMES = {
  rosewater: { name: 'Rosewater', theme: '#cfb3b8', vars: {} }, // defaults in style.css
  lilac: {
    name: 'Lilac Haze', theme: '#c2b5d6',
    vars: {
      '--desk': '#a99cc0', '--desk-2': '#7c6f96', '--shell-hi': '#f1edf8', '--shell': '#d4cbe3', '--shell-lo': '#ab9fc2',
      '--edge': '#5b4f75', '--ink': '#3c3254', '--ink-soft': '#6f6390', '--title-1': '#ebe5f5', '--title-2': '#bfb2d6',
      '--lcd-bg': '#3f3b4b', '--lcd-bg-2': '#2f2b39', '--lcd-fg': '#e8e0fb', '--lcd-dim': '#55506a',
      '--spec-lo': '#a594cf', '--spec-hi': '#f1ecff', '--accent': '#9a7ee6',
      '--list-bg': '#827b91', '--list-fg': '#f6f3fc', '--list-sel': '#9e8cc5', '--btn-face': '#f4f1fa', '--btn-face-lo': '#c6bbda',
    },
  },
  melon: {
    name: 'Melon Soda', theme: '#b3d0bd',
    vars: {
      '--desk': '#9cbfa8', '--desk-2': '#6c917a', '--shell-hi': '#eef7f1', '--shell': '#cde2d4', '--shell-lo': '#9fbfaa',
      '--edge': '#456752', '--ink': '#2d4a39', '--ink-soft': '#5d806b', '--title-1': '#e6f2ea', '--title-2': '#b2d0bc',
      '--lcd-bg': '#34413a', '--lcd-bg-2': '#26312b', '--lcd-fg': '#dcf7e5', '--lcd-dim': '#4b5c52',
      '--spec-lo': '#8fcaa3', '--spec-hi': '#eafff0', '--accent': '#ee7f95',
      '--list-bg': '#7c8d83', '--list-fg': '#f2fbf5', '--list-sel': '#8fae9b', '--btn-face': '#f1f8f3', '--btn-face-lo': '#bcd6c4',
    },
  },
  chrome: {
    name: 'Silver Chrome', theme: '#c3c7ce',
    vars: {
      '--desk': '#3f6f9e', '--desk-2': '#244b74', '--shell-hi': '#f7f8fa', '--shell': '#d6d9de', '--shell-lo': '#a8adb6',
      '--edge': '#4f5560', '--ink': '#2c3038', '--ink-soft': '#5f6672', '--title-1': '#f1f3f6', '--title-2': '#b9bfc8',
      '--lcd-bg': '#283039', '--lcd-bg-2': '#1b2229', '--lcd-fg': '#a8f0ff', '--lcd-dim': '#3a4a55',
      '--spec-lo': '#5fc4ef', '--spec-hi': '#e5fbff', '--accent': '#3fb5e8',
      '--list-bg': '#6f7681', '--list-fg': '#f4f7fb', '--list-sel': '#5c87b3', '--btn-face': '#f7f8fa', '--btn-face-lo': '#c4c9d1',
    },
  },
  midnight: {
    name: 'Midnight Rose', theme: '#3a2a31',
    vars: {
      '--desk': '#2a1f24', '--desk-2': '#120c0f', '--shell-hi': '#5d4650', '--shell': '#3f2f36', '--shell-lo': '#291e23',
      '--edge': '#0f0a0c', '--ink': '#f0d5dc', '--ink-soft': '#b48e98', '--title-1': '#5a434c', '--title-2': '#33252b',
      '--lcd-bg': '#1c1518', '--lcd-bg-2': '#100b0d', '--lcd-fg': '#ff9fb6', '--lcd-dim': '#3f2a31',
      '--spec-lo': '#c4456a', '--spec-hi': '#ffd1dc', '--accent': '#ff6f91',
      '--list-bg': '#2b2024', '--list-fg': '#f7dfe5', '--list-sel': '#6d3a4a', '--btn-face': '#634c56', '--btn-face-lo': '#382930',
      '--emboss': 'rgba(0,0,0,.6)', '--gloss': 'rgba(255,255,255,.4)',
    },
  },
  butter: {
    name: 'Butter Cream', theme: '#dccfae',
    vars: {
      '--desk': '#c8b78e', '--desk-2': '#9c8a60', '--shell-hi': '#fbf6ea', '--shell': '#e8dcc0', '--shell-lo': '#c3b08a',
      '--edge': '#76643f', '--ink': '#4d4026', '--ink-soft': '#857350', '--title-1': '#f6efdc', '--title-2': '#d6c59c',
      '--lcd-bg': '#3e3a31', '--lcd-bg-2': '#2d2a22', '--lcd-fg': '#ffe9b0', '--lcd-dim': '#5a5444',
      '--spec-lo': '#e3b25e', '--spec-hi': '#fff6dc', '--accent': '#e2865f',
      '--list-bg': '#8c8572', '--list-fg': '#fffaf0', '--list-sel': '#b29e6e', '--btn-face': '#fdf9ee', '--btn-face-lo': '#d9c9a2',
    },
  },
};

const KEY = 'rp.theme';
const ALL_VARS = [...new Set(Object.values(THEMES).flatMap((t) => Object.keys(t.vars)))];

export function applyTheme(id) {
  const t = THEMES[id] || THEMES.rosewater;
  const root = document.documentElement.style;
  for (const v of ALL_VARS) root.removeProperty(v);
  for (const [k, v] of Object.entries(t.vars)) root.setProperty(k, v);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.theme);
  try { localStorage.setItem(KEY, id); } catch { /* ignore */ }
  document.dispatchEvent(new CustomEvent('themechange', { detail: id }));
}

export function savedTheme() {
  try { return localStorage.getItem(KEY) || 'rosewater'; } catch { return 'rosewater'; }
}

/** Read a token's current value (for canvas drawing). */
export function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
