// Disc prints: osamu's chosen pictures used as the printed face of the CD,
// plus an option to print any picture from the phone.

const KEY = 'rp.disc';
const CUSTOM_KEY = 'rp.discCustom';

// ---------- designs: osamu's own pictures, cropped square in assets/discs ----------
const PICS = [
  { id: 'starglow', name: 'Starglow' },
  { id: 'denim', name: 'Rhinestone Denim' },
  { id: 'nightswirl', name: 'Night Swirl' },
  { id: 'spraystars', name: 'Spray Stars' },
  { id: 'strawberry', name: 'Strawberry Doodle' },
  { id: 'sweetheart', name: 'Sweetheart' },
  { id: 'goldbutterfly', name: 'Gold Butterfly' },
  { id: 'cybercherry', name: 'Cyber Cherry' },
  { id: 'glitterzebra', name: 'Glitter Zebra' },
  { id: 'roselace', name: 'Rose Lace' },
  { id: 'cosmicgrid', name: 'Cosmic Grid' },
  { id: 'plumplaid', name: 'Plum Plaid' },
  { id: 'solar', name: 'Solar Circuit' },
  { id: 'damask', name: 'Damask' },
  { id: 'woven', name: 'Woven Glitch' },
  { id: 'orchid', name: 'Wild Orchid' },
  { id: 'peppermint', name: 'Peppermint' },
  { id: 'kiss', name: 'Glitter Kiss' },
  { id: 'redstatic', name: 'Red Static' },
  { id: 'supernova', name: 'Pink Supernova' },
];
export const DISCS = [
  ...PICS,
  { id: 'custom', name: 'My Picture', custom: true },
];

const ADD_ART = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#d9c3c8"/><text x="50" y="16" font-family="Tahoma,sans-serif" font-size="8" fill="#7c6368" text-anchor="middle">+ YOUR PICTURE</text></svg>');

/** The print artwork URL for a design. */
export function discArt(id, size = 640) {
  const d = DISCS.find((x) => x.id === id) || DISCS[0];
  if (d.custom) return customArt() || ADD_ART;
  return `assets/discs/${d.id}${size <= 256 ? '-sm' : ''}.jpg`;
}

export function savedDisc() { try { const v = localStorage.getItem(KEY); return DISCS.some((d) => d.id === v) ? v : DISCS[0].id; } catch { return DISCS[0].id; } }
export function saveDisc(id) { try { localStorage.setItem(KEY, id); } catch { /* ignore */ } }
function customArt() { try { return localStorage.getItem(CUSTOM_KEY) || ''; } catch { return ''; } }

/** Center-crop a picked image to a square and keep it as the custom print. */
export async function setCustomArt(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const S = 640, cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const s = Math.min(img.width, img.height);
    cv.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, S, S);
    const data = cv.toDataURL('image/jpeg', 0.85);
    localStorage.setItem(CUSTOM_KEY, data);
    return data;
  } finally { URL.revokeObjectURL(url); }
}

// ---------- lighting ----------
// Real CD proportions, as a fraction of the radius (120 mm disc):
const R_HOLE = 0.125;     // 15 mm center hole
const R_STACK = 0.29;     // raised stacking ring
const R_MIRROR = 0.335;   // start of the shiny data area
const R_PRINT = 0.37;     // where the printed label begins
const R_EDGE = 0.978;     // print stops just short of the clear rim

const lightCache = new Map();
/** A still image of everything that doesn't rotate: clear hub, rings, mirror band, rim, gloss and shading. */
function lightArt(size) {
  if (lightCache.has(size)) return lightCache.get(size);
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  const c = size / 2, R = size / 2;
  const ring = (r0, r1, fill) => { g.beginPath(); g.arc(c, c, r1 * R, 0, Math.PI * 2); g.arc(c, c, r0 * R, 0, Math.PI * 2, true); g.fillStyle = fill; g.fill(); };
  const circle = (r, stroke, w) => { g.beginPath(); g.arc(c, c, r * R, 0, Math.PI * 2); g.strokeStyle = stroke; g.lineWidth = w * R; g.stroke(); };
  const radial = (r0, r1, stops) => { const gr = g.createRadialGradient(c, c, r0 * R, c, c, r1 * R); stops.forEach(([o, col]) => gr.addColorStop(o, col)); return gr; };

  // --- clear plastic hub: faint fill, molded rings, stacking ring ridge
  ring(R_HOLE, R_MIRROR, 'rgba(255,255,255,.10)');
  ring(R_HOLE, R_HOLE + 0.012, 'rgba(255,255,255,.55)');               // hole lip catches light
  ring(R_HOLE + 0.012, R_HOLE + 0.02, 'rgba(0,0,0,.18)');
  for (let r = 0.16; r < 0.27; r += 0.011) { circle(r, 'rgba(255,255,255,.16)', 0.003); circle(r + 0.004, 'rgba(0,0,0,.07)', 0.002); }
  ring(R_STACK - 0.018, R_STACK, radial(R_STACK - 0.018, R_STACK, [[0, 'rgba(255,255,255,.05)'], [0.6, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,.2)']]));
  ring(R_STACK, R_STACK + 0.012, 'rgba(0,0,0,.22)');
  for (let r = 0.305; r < R_MIRROR; r += 0.008) circle(r, 'rgba(255,255,255,.14)', 0.002);

  // --- mirror band: polished metal with a sweep of light
  const metal = g.createConicGradient ? g.createConicGradient(-Math.PI / 4, c, c) : null;
  if (metal) {
    [[0, '#8d929e'], [0.08, '#f4f6fa'], [0.2, '#a6abb6'], [0.33, '#dfe2e8'], [0.5, '#7f8491'], [0.58, '#eef0f4'], [0.75, '#9a9faa'], [0.9, '#e6e8ee'], [1, '#8d929e']]
      .forEach(([o, col]) => metal.addColorStop(o, col));
  }
  ring(R_MIRROR, R_PRINT, metal || '#c8ccd4');
  circle(R_MIRROR, 'rgba(255,255,255,.8)', 0.004);
  circle(R_PRINT, 'rgba(0,0,0,.35)', 0.004);

  // --- clear outer rim
  ring(R_EDGE, 1, 'rgba(255,255,255,.28)');
  circle(R_EDGE, 'rgba(0,0,0,.25)', 0.004);
  circle(0.996, 'rgba(255,255,255,.75)', 0.006);

  // --- lacquer gloss and shading over the whole face (clipped to the disc, not the hole)
  g.save();
  g.beginPath(); g.arc(c, c, R, 0, Math.PI * 2); g.arc(c, c, R_HOLE * R, 0, Math.PI * 2, true); g.clip('evenodd');
  // edge falloff on the print, like a curved glossy surface
  g.fillStyle = radial(0.78, 1, [[0, 'rgba(0,0,0,0)'], [0.85, 'rgba(0,0,0,.16)'], [1, 'rgba(0,0,0,.05)']]);
  g.fillRect(0, 0, size, size);
  // big soft window reflection, upper left
  const hl = g.createRadialGradient(c - R * 0.42, c - R * 0.5, 0, c - R * 0.42, c - R * 0.5, R * 0.95);
  hl.addColorStop(0, 'rgba(255,255,255,.42)'); hl.addColorStop(0.45, 'rgba(255,255,255,.13)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = hl; g.fillRect(0, 0, size, size);
  // shade lower right
  const sh = g.createLinearGradient(c - R, c - R, c + R, c + R);
  sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(0.55, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.22)');
  g.fillStyle = sh; g.fillRect(0, 0, size, size);
  // crisp specular streaks: one long arc, one short opposite
  g.lineCap = 'round';
  const streak = (r, a0, a1, w, alpha) => {
    const gr = g.createLinearGradient(c + Math.cos(a0) * r * R, c + Math.sin(a0) * r * R, c + Math.cos(a1) * r * R, c + Math.sin(a1) * r * R);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(255,255,255,${alpha})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.beginPath(); g.arc(c, c, r * R, a0, a1); g.strokeStyle = gr; g.lineWidth = w * R; g.stroke();
  };
  streak(0.9, Math.PI * 1.05, Math.PI * 1.45, 0.05, 0.5);
  streak(0.66, Math.PI * 1.1, Math.PI * 1.35, 0.03, 0.35);
  streak(0.88, Math.PI * 0.1, Math.PI * 0.28, 0.025, 0.28);
  // rainbow diffraction where the plastic/metal is bare: a narrow band through the hub
  if (g.createConicGradient) {
    const rb = g.createConicGradient(-Math.PI * 0.85, c, c);
    const hues = [[0, 'rgba(255,0,150,0)'], [0.02, 'rgba(255,80,180,.45)'], [0.04, 'rgba(120,170,255,.45)'], [0.06, 'rgba(90,255,190,.45)'], [0.08, 'rgba(255,240,120,.45)'], [0.1, 'rgba(255,120,80,0)'],
      [0.5, 'rgba(255,0,150,0)'], [0.52, 'rgba(255,80,180,.35)'], [0.54, 'rgba(120,170,255,.35)'], [0.56, 'rgba(90,255,190,.35)'], [0.58, 'rgba(255,240,120,.35)'], [0.6, 'rgba(255,120,80,0)'], [1, 'rgba(0,0,0,0)']];
    hues.forEach(([o, col]) => rb.addColorStop(o, col));
    ring(R_HOLE + 0.02, R_PRINT, rb);
    ring(R_EDGE, 1, rb);
  }
  g.restore();

  const url = cv.toDataURL('image/png');
  lightCache.set(size, url);
  return url;
}

/** Markup for one CD. The print spins underneath; the light stays still, like a real disc under a lamp. */
export function cdMarkup(id, size) {
  const art = discArt(id, size);
  const light = lightArt(size <= 256 ? 320 : 720);
  return `<div class="cd"><div class="cd-spin"><div class="cd-print" style="background-image:url('${art}')"></div></div><div class="cd-light" style="background-image:url('${light}')"></div></div>`;
}
