// Disc prints. Every design is drawn in code on a canvas (no copied artwork),
// then used as the printed face of the CD. Users can also print their own picture.

const KEY = 'rp.disc';
const CUSTOM_KEY = 'rp.discCustom';

// ---------- tiny helpers ----------
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function star(ctx, x, y, r, points = 5, inner = 0.45, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rr = i % 2 ? r * inner : r;
    const a = rot + (i * Math.PI) / points;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}
function flower(ctx, x, y, r, petals, rot, fill, center) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.fillStyle = fill;
  for (let i = 0; i < petals; i++) {
    ctx.rotate((Math.PI * 2) / petals);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.55, r * 0.32, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (center) { ctx.fillStyle = center; ctx.beginPath(); ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}
function heart(ctx, x, y, s, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s / 20, s / 20);
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.bezierCurveTo(-14, -4, -8, -16, 0, -8);
  ctx.bezierCurveTo(8, -16, 14, -4, 0, 6);
  ctx.fill(); ctx.restore();
}
function linear(ctx, S, stops, angle = 135) {
  const a = (angle * Math.PI) / 180;
  const dx = Math.cos(a) * S / 2, dy = Math.sin(a) * S / 2;
  const g = ctx.createLinearGradient(S / 2 - dx, S / 2 - dy, S / 2 + dx, S / 2 + dy);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}
function pixels(ctx, S, fn) {
  const img = ctx.createImageData(S, S);
  const d = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const [r, g, b] = fn(x / S, y / S);
    const i = (y * S + x) * 4;
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
function glitter(ctx, S, n, colors, seed, maxR = 2.2) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = colors[Math.floor(r() * colors.length)];
    ctx.globalAlpha = 0.5 + r() * 0.5;
    const s = (0.6 + r() * maxR) * S / 512;
    ctx.fillRect(r() * S, r() * S, s, s);
  }
  ctx.globalAlpha = 1;
}

// ---------- designs ----------
export const DISCS = [
  { id: 'stars', name: 'Superstar', draw(ctx, S) {
    ctx.fillStyle = linear(ctx, S, ['#8e1f55', '#c03a7a', '#7a1748']); ctx.fillRect(0, 0, S, S);
    const r = rng(7);
    ctx.lineWidth = S / 110; ctx.strokeStyle = 'rgba(255,214,232,.85)'; ctx.fillStyle = 'rgba(255,170,210,.35)';
    for (let i = 0; i < 9; i++) { star(ctx, r() * S, r() * S, S * (0.08 + r() * 0.12), 5, 0.42, r() * 6); ctx.fill(); ctx.stroke(); }
  } },
  { id: 'glitter', name: 'Glitter Bomb', draw(ctx, S) {
    ctx.fillStyle = linear(ctx, S, ['#d9418a', '#f28cc0', '#b02a6e', '#ee7db5']); ctx.fillRect(0, 0, S, S);
    glitter(ctx, S, 9000, ['#fff', '#ffd6ec', '#ff9bd0', '#c2185b', '#fce4ff'], 3, 2.8);
  } },
  { id: 'holo', name: 'Hologram', draw(ctx, S) {
    pixels(ctx, S, (x, y) => {
      const a = Math.atan2(y - 0.5, x - 0.5), d = Math.hypot(x - 0.5, y - 0.5);
      const t = a * 2 + d * 9 + Math.sin(x * 14) * 0.6;
      return [200 + 55 * Math.sin(t), 200 + 55 * Math.sin(t + 2.1), 215 + 40 * Math.sin(t + 4.2)];
    });
    glitter(ctx, S, 1400, ['#fff'], 11, 1.6);
  } },
  { id: 'hibiscus', name: 'Hibiscus', draw(ctx, S) {
    ctx.fillStyle = '#ef8fb7'; ctx.fillRect(0, 0, S, S);
    const r = rng(21);
    for (let i = 0; i < 16; i++) flower(ctx, r() * S, r() * S, S * (0.07 + r() * 0.08), 5, r() * 6, i % 3 ? 'rgba(255,205,225,.75)' : 'rgba(214,74,140,.7)', '#fff3a8');
  } },
  { id: 'leopard', name: 'Pink Leopard', draw(ctx, S) {
    ctx.fillStyle = '#f4b6cf'; ctx.fillRect(0, 0, S, S);
    const r = rng(5);
    for (let i = 0; i < 110; i++) {
      const x = r() * S, y = r() * S, w = S * (0.018 + r() * 0.02), h = w * (0.7 + r() * 0.5), rot = r() * 3;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
      ctx.fillStyle = '#c55b8b'; ctx.beginPath(); ctx.ellipse(0, 0, w * 0.75, h * 0.7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3a1526'; ctx.lineWidth = w * 0.42; ctx.lineCap = 'round';
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(0, 0, w, k * 2.1 + r(), k * 2.1 + 1.3 + r() * 0.4); ctx.stroke(); }
      ctx.restore();
    }
  } },
  { id: 'bubblegum', name: 'Bubblegum', draw(ctx, S) {
    ctx.fillStyle = linear(ctx, S, ['#e56f96', '#f59ab8', '#d8577f'], 100); ctx.fillRect(0, 0, S, S);
  } },
  { id: 'silver', name: 'Silver Sparkle', draw(ctx, S) {
    ctx.fillStyle = linear(ctx, S, ['#cfd2d8', '#f6f6f8', '#b9bcc4', '#eceef2']); ctx.fillRect(0, 0, S, S);
    glitter(ctx, S, 5000, ['#fff', '#9aa0aa', '#e6e8ee'], 9, 2);
    const r = rng(4); ctx.fillStyle = '#fff';
    for (let i = 0; i < 40; i++) { star(ctx, r() * S, r() * S, S * (0.008 + r() * 0.02), 4, 0.25, 0); ctx.fill(); }
  } },
  { id: 'disco', name: 'Disco Ball', draw(ctx, S) {
    ctx.fillStyle = '#555'; ctx.fillRect(0, 0, S, S);
    const n = 26, c = S / n, r = rng(13);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = 120 + r() * 135, pink = r() < 0.18;
      ctx.fillStyle = pink ? `rgb(${v},${v * 0.6},${v * 0.8})` : `rgb(${v},${v},${v + 8})`;
      ctx.fillRect(x * c + 1, y * c + 1, c - 2, c - 2);
    }
    glitter(ctx, S, 300, ['#fff'], 2, 2.5);
  } },
  { id: 'swirl', name: 'Magenta Swirl', draw(ctx, S) {
    pixels(ctx, S, (x, y) => {
      const v = Math.sin(x * 9 + Math.sin(y * 7) * 2.2) + Math.sin(y * 11 + Math.sin(x * 5) * 2.5);
      const t = (v + 2) / 4, sh = Math.pow(Math.abs(Math.sin(v * 3)), 8) * 70;
      return [150 + t * 90 + sh, 30 + t * 50 + sh, 90 + t * 70 + sh];
    });
  } },
  { id: 'sakura', name: 'Sakura', draw(ctx, S) {
    ctx.fillStyle = '#f9d3e0'; ctx.fillRect(0, 0, S, S);
    const r = rng(31);
    for (let i = 0; i < 26; i++) flower(ctx, r() * S, r() * S, S * (0.04 + r() * 0.06), 5, r() * 6, r() < 0.5 ? '#6b2a3e' : '#e889aa', '#fff');
  } },
  { id: 'hearts', name: 'Love Letter', draw(ctx, S) {
    ctx.fillStyle = linear(ctx, S, ['#ffd1e1', '#ffb3cc']); ctx.fillRect(0, 0, S, S);
    const r = rng(17);
    for (let i = 0; i < 40; i++) { ctx.fillStyle = ['#e8306f', '#ff7aa8', '#c2185b', '#fff'][i % 4]; heart(ctx, r() * S, r() * S, S * (0.03 + r() * 0.05), r() - 0.5); }
  } },
  { id: 'night', name: 'Midnight Tide', draw(ctx, S) {
    ctx.fillStyle = linear(ctx, S, ['#050b2e', '#173a7a', '#0a1a4a'], 90); ctx.fillRect(0, 0, S, S);
    glitter(ctx, S, 900, ['#fff', '#cfe2ff'], 8, 1.8);
    ctx.strokeStyle = 'rgba(150,220,255,.55)'; ctx.lineWidth = S / 120;
    for (let k = 0; k < 6; k++) {
      ctx.beginPath();
      for (let x = 0; x <= S; x += 4) ctx.lineTo(x, S * (0.6 + k * 0.06) + Math.sin(x / S * 9 + k) * S * 0.02);
      ctx.stroke();
    }
  } },
  { id: 'smiley', name: 'Have a Nice Day', draw(ctx, S) {
    ctx.fillStyle = '#f7d33b'; ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#2b2208';
    ctx.beginPath(); ctx.ellipse(S * 0.36, S * 0.2, S * 0.035, S * 0.07, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(S * 0.64, S * 0.2, S * 0.035, S * 0.07, 0, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = S * 0.04; ctx.lineCap = 'round'; ctx.strokeStyle = '#2b2208';
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.4, 0.35, Math.PI - 0.35); ctx.stroke();
  } },
  { id: 'butterfly', name: 'Butterfly Kisses', draw(ctx, S) {
    ctx.fillStyle = linear(ctx, S, ['#b9e3ff', '#f7c6ec']); ctx.fillRect(0, 0, S, S);
    const r = rng(41);
    for (let i = 0; i < 12; i++) {
      const x = r() * S, y = r() * S, s = S * (0.04 + r() * 0.05);
      ctx.save(); ctx.translate(x, y); ctx.rotate(r() - 0.5);
      ctx.fillStyle = ['#ff6fb5', '#9b6bff', '#58b7ff'][i % 3];
      [[-1, -1], [1, -1]].forEach(([sx]) => { ctx.beginPath(); ctx.ellipse(sx * s * 0.55, -s * 0.2, s * 0.55, s * 0.7, sx * 0.5, 0, Math.PI * 2); ctx.fill(); });
      ctx.globalAlpha = 0.8;
      [[-1], [1]].forEach(([sx]) => { ctx.beginPath(); ctx.ellipse(sx * s * 0.4, s * 0.45, s * 0.35, s * 0.42, -sx * 0.4, 0, Math.PI * 2); ctx.fill(); });
      ctx.globalAlpha = 1; ctx.fillStyle = '#2b1730'; ctx.fillRect(-s * 0.06, -s * 0.6, s * 0.12, s * 1.3);
      ctx.restore();
    }
  } },
  { id: 'clear', name: 'Crystal Clear', clear: true, draw() {} },
  { id: 'custom', name: 'My Picture', custom: true, draw(ctx, S) {
    ctx.fillStyle = '#d9c3c8'; ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#7c6368'; ctx.font = `${S * 0.09}px Tahoma, sans-serif`; ctx.textAlign = 'center';
    ctx.fillText('+ YOUR PICTURE', S / 2, S * 0.16);
  } },
];

const cache = new Map();
/** The print artwork as a data URL ('' for the clear disc). */
export function discArt(id, size = 512) {
  const d = DISCS.find((x) => x.id === id) || DISCS[0];
  if (d.clear) return '';
  if (d.custom) { const c = customArt(); if (c) return c; }
  const key = `${d.id}@${size}`;
  if (!cache.has(key)) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    d.draw(cv.getContext('2d'), size);
    cache.set(key, cv.toDataURL('image/jpeg', 0.9));
  }
  return cache.get(key);
}

export function savedDisc() { try { return localStorage.getItem(KEY) || 'stars'; } catch { return 'stars'; } }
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
  return `<div class="cd${clear ? ' clear' : ''}"><div class="cd-spin"><div class="cd-base"></div>${art ? `<div class="cd-print" style="background-image:url(${art})"></div>` : ''}<div class="cd-grooves"></div><div class="cd-hub"></div></div><div class="cd-sheen"></div></div>`;
}
