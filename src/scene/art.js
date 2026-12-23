// Vignettes des deux projets publics, dessinées à partir de leurs vrais chiffres.
import { baselSegments } from '../data/profile.js';

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const COLORS = { corporate: '#ffd49a', smeRetail: '#7fd0d6', retail: '#e9f6f8', defaulted: '#ff5a36', smeCorp: '#ff9d6b' };

/** Un point par contrat : 4 820 points, rangés par segment en spirale de tournesol. */
function basel() {
  const order = ['defaulted', 'smeCorp', 'corporate', 'smeRetail', 'retail'];
  const dots = order.flatMap((id) => Array(baselSegments.find((s) => s.id === id).contracts).fill(COLORS[id]));
  return (g, w, h, t) => {
    const scale = (Math.min(w, h) * 0.47) / Math.sqrt(dots.length);
    const size = scale * 0.62;
    dots.forEach((color, i) => {
      const r = Math.sqrt(i + 0.5) * scale;
      const a = i * GOLDEN + t * 0.05;
      const pulse = 1 + 0.35 * Math.sin(r * 0.045 - t * 1.4);
      g.fillStyle = color;
      g.beginPath();
      g.arc(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, size * pulse, 0, 7);
      g.fill();
    });
  };
}

/** Des dossiers arrivent, trois issues les attendent : accord, examen, refus. */
function scoring() {
  const files = Array.from({ length: 1100 }, (_, i) => {
    const r = (k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
    const pd = r(1) ** 2.1;
    return { start: r(2), speed: 0.035 + r(3) * 0.03, from: r(4) - 0.5, spread: r(5) - 0.5, size: 0.8 + r(6) * 2, way: pd < 0.14 ? 0 : pd < 0.365 ? 1 : 2 };
  });
  const tint = ['#7fd0d6', '#ffd49a', '#ff5a36'];
  return (g, w, h, t) => {
    for (const f of files) {
      const p = (f.start + t * f.speed) % 1;
      const k = Math.min(1, Math.max(0, (p - 0.3) / 0.4));
      const e = k * k * (3 - 2 * k);
      const y0 = 0.5 + f.from * 0.62 * (1 - p * 1.4 * (1 - e)) + Math.sin(p * 9 + f.from * 12) * 0.012;
      const y1 = [0.2, 0.5, 0.8][f.way] + f.spread * 0.13;
      g.globalAlpha = Math.min(1, p * 9, (1 - p) * 9);
      g.fillStyle = p < 0.4 ? '#e9f6f8' : tint[f.way];
      g.beginPath();
      g.arc(p * w, (y0 + (y1 - y0) * e) * h, f.size * Math.min(1.4, w / 420), 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
  };
}

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
for (const canvas of document.querySelectorAll('[data-art]')) {
  const paint = { basel, scoring }[canvas.dataset.art]();
  const g = canvas.getContext('2d');
  let running = false;
  let t = 6;
  let last = 0;
  const frame = (now) => {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    t += Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, w, h);
    paint(g, w, h, t);
    if (running && !still) requestAnimationFrame(frame);
  };
  new IntersectionObserver(([e]) => {
    const start = e.isIntersecting && !running;
    running = e.isIntersecting;
    if (start) requestAnimationFrame(frame);
  }).observe(canvas);
  if (still) new ResizeObserver(() => requestAnimationFrame(frame)).observe(canvas);
}
