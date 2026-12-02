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

/** Markup for one CD. The print spins; the light sheen stays still like a real disc. */
export function cdMarkup(id, size) {
  const art = discArt(id, size);
  const clear = !art;
  return `<div class="cd${clear ? ' clear' : ''}"><div class="cd-spin"><div class="cd-base"></div>${art ? `<div class="cd-print" style="background-image:url('${art}')"></div>` : ''}<div class="cd-grooves"></div><div class="cd-hub"></div></div><div class="cd-sheen"></div></div>`;
}
