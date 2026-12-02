// A pretend spectrum analyzer. Spotify doesn't let apps read its audio, so this is
// generated motion: a smoothed random walk per band with a soft "beat" pulse and
// falling peak caps, shaped like a real music spectrum (more energy in the lows).
import { cssVar } from './themes.js?v=5';

export function createVisualizer(canvas) {
  const ctx = canvas.getContext('2d');
  const BANDS = 19;
  const levels = new Float32Array(BANDS);
  const targets = new Float32Array(BANDS);
  const peaks = new Float32Array(BANDS);
  const peakHold = new Float32Array(BANDS);
  let playing = false;
  let bpm = 112;
  let beatPhase = 0;
  let last = performance.now();
  let colors = readColors();
  let raf = 0;

  function readColors() {
    return { lo: cssVar('--spec-lo'), hi: cssVar('--spec-hi'), dim: cssVar('--lcd-dim'), fg: cssVar('--lcd-fg') };
  }
  document.addEventListener('themechange', () => { colors = readColors(); });

  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
  }
  fit();
  window.addEventListener('resize', fit);

  function step(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    beatPhase = (beatPhase + dt * (bpm / 60)) % 1;
    const pulse = playing ? Math.pow(1 - beatPhase, 3) : 0;

    for (let i = 0; i < BANDS; i++) {
      const pos = i / (BANDS - 1);
      if (playing) {
        if (Math.random() < 0.18) {
          const tilt = 0.85 - pos * 0.45;                // lows sit higher
          targets[i] = Math.min(1, tilt * (0.35 + Math.random() * 0.65));
        }
        const kick = pos < 0.3 ? pulse * 0.45 : pos > 0.7 ? pulse * 0.15 : pulse * 0.25;
        const goal = Math.min(1, targets[i] + kick);
        levels[i] += (goal - levels[i]) * Math.min(1, dt * (goal > levels[i] ? 26 : 9));
      } else {
        levels[i] = Math.max(0, levels[i] - dt * 1.6);
      }
      if (levels[i] >= peaks[i]) { peaks[i] = levels[i]; peakHold[i] = 0.35; }
      else if ((peakHold[i] -= dt) <= 0) peaks[i] = Math.max(0, peaks[i] - dt * 0.9);
    }
    draw();
    raf = requestAnimationFrame(step);
  }

  function draw() {
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    const pad = Math.round(H * 0.06);
    const gap = Math.max(1, Math.round(W / 110));
    const bw = (W - pad * 2 - gap * (BANDS - 1)) / BANDS;
    const seg = Math.max(2, Math.round(H / 26));     // LCD-style segments
    const segGap = Math.max(1, Math.round(seg / 2.5));
    const usable = H - pad * 2;
    const grad = ctx.createLinearGradient(0, H - pad, 0, pad);
    grad.addColorStop(0, colors.lo);
    grad.addColorStop(1, colors.hi);

    for (let i = 0; i < BANDS; i++) {
      const x = pad + i * (bw + gap);
      // unlit segments
      ctx.fillStyle = colors.dim;
      ctx.globalAlpha = 0.35;
      for (let y = H - pad - seg; y >= pad; y -= seg + segGap) ctx.fillRect(x, y, bw, seg);
      // lit segments
      ctx.globalAlpha = 1;
      ctx.fillStyle = grad;
      const h = levels[i] * usable;
      for (let y = H - pad - seg; y >= H - pad - h; y -= seg + segGap) ctx.fillRect(x, y, bw, seg);
      // peak cap
      if (peaks[i] > 0.02) {
        ctx.fillStyle = colors.fg;
        ctx.fillRect(x, H - pad - peaks[i] * usable - seg, bw, Math.max(1, seg * 0.6));
      }
    }
  }

  raf = requestAnimationFrame(step);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else { last = performance.now(); raf = requestAnimationFrame(step); }
  });

  return {
    setPlaying(p) { playing = p; },
    /** Vary the fake tempo per track so songs don't all pulse the same. */
    seedFrom(str) {
      let h = 0;
      for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) | 0;
      bpm = 84 + (Math.abs(h) % 60);
    },
  };
}
