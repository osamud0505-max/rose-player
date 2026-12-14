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
  { id: 'angelwings', name: 'Angel Wings' },
  { id: 'loveneverdies', name: 'Love Never Dies' },
  { id: 'pinkpixels', name: 'Pink Pixels' },
  { id: 'holohearts', name: 'Holo Hearts' },
  { id: 'pinkzebra', name: 'Hot Pink Zebra' },
  { id: 'glitterleopard', name: 'Glitter Leopard' },
  { id: 'pinkweb', name: 'Pink Web' },
  { id: 'mermaid', name: 'Mermaid Glitter' },
  { id: 'sparklevhs', name: 'Sparkle VHS' },
  { id: 'starslime', name: 'Star Slime' },
  { id: 'fuzzyhearts', name: 'Fuzzy Hearts' },
  { id: 'holofoil', name: 'Holo Foil' },
  { id: 'pinkswirl', name: 'Pink Swirl' },
  { id: 'neonsparkle', name: 'Neon Sparkle' },
  { id: 'rosespray', name: 'Rose Spray Stars' },
  { id: 'blurstars', name: 'Blur Stars' },
  { id: 'bronzeleopard', name: 'Bronze Leopard' },
  { id: 'sequinstar', name: 'Sequin Star' },
  { id: 'pinksequins', name: 'Pink Sequins' },
  { id: 'plumleopard', name: 'Plum Leopard' },
  { id: 'glossycherry', name: 'Glossy Cherry' },
  { id: 'neonstars', name: 'Neon Stars' },
  { id: 'glitterdaisy', name: 'Glitter Daisies' },
  { id: 'rhinestonebow', name: 'Rhinestone Bows' },
  { id: 'superstar', name: 'Superstar' },
  { id: 'neonscribble', name: 'Neon Scribbles' },
  { id: 'dizzycat', name: 'Dizzy Kitty' },
  { id: 'demonkitty', name: 'Demon Kitty' },
  { id: 'hellokitty', name: 'Fuzzy Kitty' },
  { id: 'glassbloom', name: 'Glass Bloom' },
  { id: 'blurbloom', name: 'Flower Blur' },
  { id: 'monarch', name: 'Monarch' },
  { id: 'crackedscreen', name: 'Cracked Screen' },
  { id: 'purpleeyes', name: 'Eye Tunnel' },
  { id: 'lilacswirl', name: 'Lilac Swirl' },
  { id: 'violetgalaxy', name: 'Violet Galaxy' },
  { id: 'hearteye', name: 'Heart Eye' },
  { id: 'hypnospiral', name: 'Hypno Spiral' },
  { id: 'violetmoths', name: 'Violet Butterflies' },
  { id: 'lucky7', name: 'Lucky 7' },
  { id: 'redzebra', name: 'Red Zebra' },
  { id: 'pixelskull', name: 'Pixel Skull' },
  { id: 'redribs', name: 'Red Ribs' },
  { id: 'leopardkiss', name: 'Leopard Kiss' },
  // a photo of a whole disc: shown as-is (cracks see-through), no print ring or extra lighting
  { id: 'brokendisc', name: 'Shattered', full: true, ext: 'webp?v=2' },
];
export const DISCS = [
  ...PICS,
  { id: 'songcover', name: 'Song Cover', song: true },
  { id: 'custom', name: 'My Picture', custom: true },
];

const ADD_ART = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#d9c3c8"/><text x="50" y="16" font-family="Tahoma,sans-serif" font-size="8" fill="#7c6368" text-anchor="middle">+ YOUR PICTURE</text></svg>');

const SONG_ART = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6c1d3"/><stop offset="1" stop-color="#b98aa0"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><text x="50" y="14" font-family="Tahoma,sans-serif" font-size="7.5" font-weight="bold" fill="#fff" text-anchor="middle">♪ SONG COVER ♪</text></svg>');
// The album art of whatever is playing now (used by the 'Song Cover' disc).
let songArt = '';
/** Returns true when the art changed. */
export function setSongArt(url) { if (url === songArt) return false; songArt = url || ''; return true; }
export function songArtNow() { return songArt; }

/** The print artwork URL for a design. */
export function discArt(id, size = 640) {
  const d = DISCS.find((x) => x.id === id) || DISCS[0];
  if (d.custom) return customArt() || ADD_ART;
  if (d.song) return songArt || SONG_ART;
  return `assets/discs/${d.id}${size <= 256 ? '-sm' : ''}.${d.ext || 'jpg'}`;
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
// Proportions taken from photos of printed discs: big clear center, print from ~41% out.
const R_HOLE = 0.165;
const R_PRINT = 0.41;
const R_EDGE = 0.975;

const lightCache = new Map();
/** A still overlay for everything that doesn't rotate: clear hub rings, pressed grooves, rim, soft gloss. */
function lightArt(size) {
  if (lightCache.has(size)) return lightCache.get(size);
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  const c = size / 2, R = size / 2;
  const ring = (r0, r1, fill) => { g.beginPath(); g.arc(c, c, r1 * R, 0, Math.PI * 2); g.arc(c, c, r0 * R, 0, Math.PI * 2, true); g.fillStyle = fill; g.fill(); };
  const circle = (r, stroke, w) => { g.beginPath(); g.arc(c, c, r * R, 0, Math.PI * 2); g.strokeStyle = stroke; g.lineWidth = Math.max(1, w * R); g.stroke(); };
  const ridge = (r, w, a) => { // a molded ridge: light edge facing the lamp, dark edge away
    circle(r - w / 2, `rgba(255,255,255,${a})`, w * 0.45);
    circle(r + w / 2, `rgba(0,0,0,${a * 0.6})`, w * 0.35);
  };

  // clear plastic center: very faint body, molded ridges like a real hub
  ring(R_HOLE, R_PRINT, 'rgba(255,255,255,.06)');
  circle(R_HOLE + 0.004, 'rgba(255,255,255,.7)', 0.008);      // hole edge
  ridge(0.215, 0.01, 0.22);
  ring(0.29, 0.335, 'rgba(255,255,255,.07)');                 // stacking ring band
  ridge(0.29, 0.01, 0.45);
  ridge(0.335, 0.01, 0.4);
  circle(R_PRINT, 'rgba(255,255,255,.45)', 0.006);           // where the print starts

  // pressed grooves across the printed area (what makes it read as a disc, not a sticker)
  for (let r = R_PRINT + 0.012; r < R_EDGE; r += 0.0105) circle(r, 'rgba(255,255,255,.045)', 0.0025);
  [0.5, 0.63, 0.74, 0.86, 0.93].forEach((r) => circle(r, 'rgba(255,255,255,.12)', 0.003));

  // clear rim and edge
  ring(R_EDGE, 1, 'rgba(255,255,255,.18)');
  circle(R_EDGE, 'rgba(255,255,255,.35)', 0.004);
  circle(0.995, 'rgba(255,255,255,.7)', 0.008);

  // soft lamp reflection and falloff, clipped to the disc
  g.save();
  g.beginPath(); g.arc(c, c, R, 0, Math.PI * 2); g.arc(c, c, R_HOLE * R, 0, Math.PI * 2, true); g.clip('evenodd');
  const hl = g.createRadialGradient(c - R * 0.35, c - R * 0.45, 0, c - R * 0.35, c - R * 0.45, R * 1.05);
  hl.addColorStop(0, 'rgba(255,255,255,.22)'); hl.addColorStop(0.5, 'rgba(255,255,255,.06)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = hl; g.fillRect(0, 0, size, size);
  const sh = g.createLinearGradient(c - R, c - R, c + R, c + R);
  sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(0.6, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.18)');
  g.fillStyle = sh; g.fillRect(0, 0, size, size);
  // small bright glints on the hub ridges, upper left, like the photos
  g.lineCap = 'round';
  [[0.29, 0.5], [0.335, 0.4]].forEach(([r, a]) => {
    g.beginPath(); g.arc(c, c, r * R, Math.PI * 1.12, Math.PI * 1.38);
    g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = Math.max(1.5, 0.012 * R); g.stroke();
  });
  g.restore();

  const url = cv.toDataURL('image/png');
  lightCache.set(size, url);
  return url;
}

/** Markup for one CD. The print spins underneath; the light stays still, like a real disc under a lamp. */
export function cdMarkup(id, size) {
  const art = discArt(id, size);
  const d = DISCS.find((x) => x.id === id);
  if (d?.full) return `<div class="cd full"><div class="cd-spin"><div class="cd-print" style="background-image:url('${art}')"></div></div></div>`;
  const light = lightArt(size <= 256 ? 320 : 720);
  return `<div class="cd"><div class="cd-spin"><div class="cd-print" style="background-image:url('${art}')"></div></div><div class="cd-light" style="background-image:url('${light}')"></div></div>`;
}

/** The still lamp-light overlay (a transparent PNG data URL), for drawing a disc elsewhere. */
export function discLight(size = 720) { return lightArt(size); }

/** A square picture of the chosen disc on a pink card, for the phone's media notification and lock screen.
 *  With card: false it is just the disc on a transparent background (for the Android widget). */
export async function discCover(id, S = 512, angle = 0, { card = true } = {}) {
  const src = discArt(id, 640);
  const img = await new Promise((ok, bad) => { const i = new Image(); if (/^https?:/.test(src)) i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = bad; i.src = src; });
  const light = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = lightArt(720); });
  const cs = getComputedStyle(document.documentElement);
  const v = (n, d) => cs.getPropertyValue(n).trim() || d;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  // card in the theme's own colours (the phone tints the notification from this picture)
  const bg = g.createLinearGradient(0, 0, S, S);
  bg.addColorStop(0, v('--desk', '#b89ba1')); bg.addColorStop(1, v('--desk-2', '#8f7479'));
  if (card) {
    g.fillStyle = bg; g.fillRect(0, 0, S, S);
    const glow = g.createRadialGradient(S / 2, S / 2, S * 0.05, S / 2, S / 2, S * 0.6);
    glow.addColorStop(0, v('--accent', '#e0788e')); glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 0.45; g.fillStyle = glow; g.fillRect(0, 0, S, S);
    g.globalAlpha = 1;
  }
  const c = S / 2, R = card ? S * 0.17 : S / 2;
  // shadow
  if (card) {
    g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = S * 0.04; g.shadowOffsetY = S * 0.012;
    g.beginPath(); g.arc(c, c, R, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,.35)'; g.fill(); g.restore();
  }
  const full = DISCS.find((x) => x.id === id)?.full;
  if (full) {
    g.save(); g.translate(c, c); g.rotate(angle); g.drawImage(img, -R, -R, R * 2, R * 2); g.restore();
    return cv.toDataURL('image/png');
  }
  // printed ring
  g.save();
  g.beginPath(); g.arc(c, c, R * R_EDGE, 0, Math.PI * 2); g.arc(c, c, R * R_PRINT, 0, Math.PI * 2, true); g.clip('evenodd');
  const s = Math.min(img.width, img.height);
  g.translate(c, c); g.rotate(angle); g.translate(-c, -c);
  g.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, c - R, c - R, R * 2, R * 2);
  // a printed label arc that turns with the disc, so each frame reads as a step of the spin
  const label = '\u2740 ROSE PLAYER \u2740';
  const rr = R * (R_PRINT + R_EDGE) / 2;
  g.font = `700 ${Math.round(R * 0.1)}px "Archivo Black", Tahoma, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = R * 0.03;
  const span = 2.3, chars = [...label];
  chars.forEach((ch, i) => {
    const a = -Math.PI / 2 - span / 2 + (span * (i + 0.5)) / chars.length;
    g.save(); g.translate(c + Math.cos(a) * rr, c + Math.sin(a) * rr); g.rotate(a + Math.PI / 2); g.fillText(ch, 0, 0); g.restore();
  });
  g.restore();
  // clear hub: let the card show through, slightly frosted
  g.beginPath(); g.arc(c, c, R * R_PRINT, 0, Math.PI * 2); g.arc(c, c, R * R_HOLE, 0, Math.PI * 2, true);
  g.fillStyle = 'rgba(255,255,255,.28)'; g.fill('evenodd');
  // punch the hole back to the card
  g.save(); g.beginPath(); g.arc(c, c, R * R_HOLE, 0, Math.PI * 2); g.clip();
  if (card) { g.fillStyle = bg; g.fillRect(0, 0, S, S); } else g.clearRect(0, 0, S, S);
  g.restore();
  // lamp light, rim and grooves
  g.drawImage(light, c - R, c - R, R * 2, R * 2);
  return cv.toDataURL('image/png');
}
