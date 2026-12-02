// Skins. Each one only swaps the CSS color tokens defined in css/style.css.

export const THEMES = {
  rosewater: {
    name: 'Rosewater',
    vars: {}, // the defaults in style.css
    theme: '#e9c9cf',
  },
  lilac: {
    name: 'Lilac Haze',
    theme: '#d9cdea',
    vars: {
      '--bg': '#ebe4f5', '--bg-2': '#cfc2e6', '--shell-hi': '#f6f1fc', '--shell': '#dcd0ee', '--shell-lo': '#ab9bc8',
      '--edge': '#6f5f8e', '--ink': '#42355e', '--ink-soft': '#76689a',
      '--lcd-bg': '#2f2b3d', '--lcd-bg-2': '#1f1c2a', '--lcd-fg': '#e6dcff', '--lcd-dim': '#5a5272',
      '--spec-lo': '#b49cf0', '--spec-hi': '#f4efff', '--accent': '#9b7fe0',
      '--list-bg': '#7d7592', '--list-fg': '#f6f2ff', '--list-sel': '#a58fd6',
      '--btn-face': '#f1ecfa', '--btn-face-lo': '#c9bce3',
    },
  },
  melon: {
    name: 'Melon Soda',
    theme: '#cfe7d6',
    vars: {
      '--bg': '#e3f2e7', '--bg-2': '#bfe0c9', '--shell-hi': '#f3fbf5', '--shell': '#d2eadb', '--shell-lo': '#94c2a5',
      '--edge': '#4f7d61', '--ink': '#2f5240', '--ink-soft': '#5f8a71',
      '--lcd-bg': '#21342a', '--lcd-bg-2': '#15231b', '--lcd-fg': '#c8ffd9', '--lcd-dim': '#46624f',
      '--spec-lo': '#7ee0a3', '--spec-hi': '#eafff0', '--accent': '#ff8fa3',
      '--list-bg': '#6f8a7a', '--list-fg': '#f0fff5', '--list-sel': '#8fbf9f',
      '--btn-face': '#eef9f1', '--btn-face-lo': '#b4d8c0',
    },
  },
  chrome: {
    name: 'Chrome Heart',
    theme: '#d8dbe0',
    vars: {
      '--bg': '#e9ebee', '--bg-2': '#c6cad1', '--shell-hi': '#ffffff', '--shell': '#d9dce1', '--shell-lo': '#a3a8b1',
      '--edge': '#5d6370', '--ink': '#30343c', '--ink-soft': '#666c79',
      '--lcd-bg': '#1f2a36', '--lcd-bg-2': '#121a22', '--lcd-fg': '#9ff3ff', '--lcd-dim': '#3b5160',
      '--spec-lo': '#59c9ff', '--spec-hi': '#e8fbff', '--accent': '#ff5fa2',
      '--list-bg': '#6d7480', '--list-fg': '#f4f7fb', '--list-sel': '#8f98a8',
      '--btn-face': '#f5f6f8', '--btn-face-lo': '#c3c7ce',
    },
  },
  midnight: {
    name: 'Midnight Rose',
    theme: '#3a2a31',
    vars: {
      '--bg': '#2a1f24', '--bg-2': '#160f13', '--shell-hi': '#5a434c', '--shell': '#3e2e35', '--shell-lo': '#241a1f',
      '--edge': '#120c0f', '--ink': '#f3d6dd', '--ink-soft': '#b78f99',
      '--lcd-bg': '#1a1316', '--lcd-bg-2': '#0d090b', '--lcd-fg': '#ff9fb6', '--lcd-dim': '#4a2f37',
      '--spec-lo': '#c4456a', '--spec-hi': '#ffd1dc', '--accent': '#ff6f91',
      '--list-bg': '#2b2024', '--list-fg': '#f7dfe5', '--list-sel': '#6d3a4a',
      '--btn-face': '#5d4750', '--btn-face-lo': '#33252b',
    },
  },
  butter: {
    name: 'Butter Cream',
    theme: '#efe3c4',
    vars: {
      '--bg': '#f7f0dc', '--bg-2': '#eadbb3', '--shell-hi': '#fffaf0', '--shell': '#f1e6c9', '--shell-lo': '#cdb98a',
      '--edge': '#86724a', '--ink': '#54462a', '--ink-soft': '#8c7a55',
      '--lcd-bg': '#38332a', '--lcd-bg-2': '#26221b', '--lcd-fg': '#ffe7a8', '--lcd-dim': '#655c49',
      '--spec-lo': '#f0b860', '--spec-hi': '#fff6dc', '--accent': '#e88f6a',
      '--list-bg': '#8d8571', '--list-fg': '#fffaf0', '--list-sel': '#b9a77a',
      '--btn-face': '#fdf7e8', '--btn-face-lo': '#dccb9f',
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
