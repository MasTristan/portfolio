// Les six formes que prennent les mêmes cellules. Chaque forme écrit x, y, z et une taille.
const TAU = Math.PI * 2;

/** Générateur pseudo-aléatoire à graine : la scène est identique à chaque visite. */
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Barres de marge : hauteur proportionnelle aux valeurs, pertes sous le niveau zéro. */
export function bars(out, flags, count, values) {
  const list = values.slice(0, 14);
  const max = Math.max(...list.map(Math.abs)) || 1;
  const total = list.reduce((n, v) => n + Math.abs(v) / max, 0);
  const pitch = 0.18;
  const levels = 20;
  // Section des barres : la plus large possible avec les cellules disponibles.
  const side = Math.max(2, Math.min(5, Math.floor(Math.sqrt((count * 0.72) / (total * levels)))));
  const step = Math.min(1.02, 9.2 / list.length);
  const floor = list.length * step + 0.6;
  let i = 0;
  list.forEach((v, b) => {
    const height = Math.max(1, Math.round((Math.abs(v) / max) * levels));
    const x0 = (b - (list.length - 1) / 2) * step;
    for (let y = 0; y < height; y++)
      for (let k = 0; k < side * side && i < count; k++, i++) {
        const sign = v < 0 ? -1 : 1;
        out.set([x0 + ((k % side) - (side - 1) / 2) * pitch, sign * (y + 0.9) * pitch, (Math.floor(k / side) - (side - 1) / 2) * pitch, 0.076], i * 4);
        flags[i * 4] = v < 0 ? 1 : 0;
      }
  });
  // Le reste dessine le plan zéro.
  const rest = count - i;
  const columns = Math.ceil(Math.sqrt(rest * 2.6));
  for (let k = 0; i < count; k++, i++) {
    out.set([((k % columns) / columns - 0.5) * floor, 0, -0.6 - (Math.floor(k / columns) / (rest / columns)) * 5, 0.017], i * 4);
    flags[i * 4] = 0;
  }
}

/** Bâle III : un cube par contrat, cinq piles dont le volume est proportionnel à l'exposition. */
export function portfolio(shape, tags, segments) {
  const plan = { corporate: [10, 0], smeRetail: [13, 1], retail: [15, 2], defaulted: [6, 3], smeCorp: [3, 4] };
  const place = [[-2.9, -0.4], [0.75, -0.9], [3.5, -0.6], [0.3, 1.9], [2.3, 2.0]];
  let i = 0;
  shape.fill(0);
  for (const s of segments) {
    const [side, index] = plan[s.id];
    const size = Math.cbrt(s.ead / s.contracts) * 0.2; // demi-arête : le volume suit le montant moyen
    const pitch = size * 2.06;
    for (let k = 0; k < s.contracts; k++, i++) {
      const [x, z, y] = [k % side, Math.floor(k / side) % side, Math.floor(k / (side * side))];
      shape.set([place[index][0] + (x - (side - 1) / 2) * pitch, -2 + (y + 0.5) * pitch, place[index][1] + (z - (side - 1) / 2) * pitch, size], i * 4);
      tags.set([index, s.weight, 0, 0], i * 4);
    }
  }
}

/** Scoring : un cube par dossier, sa probabilité de défaut décide de sa voie. */
export function applicants(shape, tags, scores) {
  const rnd = random(11);
  shape.fill(0);
  scores.forEach((s, i) => {
    const a = rnd() * TAU;
    const r = Math.sqrt(rnd());
    shape.set([0, Math.cos(a) * r * 2.3, Math.sin(a) * r * 2, 0.07 + rnd() * 0.035], i * 4);
    tags.set([s.pd, (i * 0.618034) % 1, 0.045, 0], i * 4);
  });
}

export function buildShapes(count, values) {
  const rnd = random(7);
  const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) / 1.1;
  const shapes = Array.from({ length: 6 }, () => new Float32Array(count * 4));
  const flags = new Float32Array(count * 4); // perte, futur, éclat, anomalie
  const seeds = new Float32Array(count * 4);

  const columns = Math.round(Math.sqrt(count * 1.7));
  const rows = Math.ceil(count / columns);
  const lanes = Math.round(Math.sqrt(count / 3.4));
  const steps = Math.ceil(count / lanes);

  for (let i = 0; i < count; i++) {
    const at = i * 4;
    seeds.set([rnd(), rnd(), rnd(), rnd()], at);

    // 0. L'export brut : un tourbillon.
    const a = rnd() * TAU;
    const radius = 3.4 + gauss() * 2.1 + (rnd() < 0.12 ? rnd() * 5 : 0);
    shapes[0].set([Math.cos(a) * radius, gauss() * (0.55 + radius * 0.16) + Math.sin(a * 2) * 0.5, Math.sin(a) * radius, 0.028 + rnd() ** 3 * 0.13], at);

    // 1. Le tableau : chaque cellule trouve sa ligne et sa colonne.
    const c = i % columns;
    const r = Math.floor(i / columns);
    shapes[1].set([(c / (columns - 1) - 0.5) * 11.5, 0, (r / (rows - 1) - 0.5) * 8, (11.5 / columns) * 0.4], at);

    // 3. La prévision : le passé est net, l'avenir s'ouvre en éventail.
    const t = Math.floor(i / lanes) / (steps - 1);
    const lane = ((i % lanes) / (lanes - 1) - 0.5) * 2;
    const future = Math.max(0, (t - 0.58) / 0.42);
    const season = Math.sin(t * 17) * 0.55 + Math.sin(t * 41 + 1) * 0.16;
    shapes[3].set([(t - 0.5) * 13, season + t * 1.6 - 0.8 + lane * future * 2.1 + (future ? gauss() * 0.12 * future : 0), lane * (2.4 - future * 0.6), 0.05 - future * 0.022], at);
    flags[at + 1] = future > 0 ? 1 : 0;

    // 4. Plein jour : une étendue calme.
    shapes[4].set([(rnd() - 0.5) * 26, -2.4, (rnd() - 0.5) * 14, 0.035 + rnd() * 0.05], at);

    // 5. Le soleil : une sphère, et son anneau.
    if (i % 6) {
      const y = 1 - (2 * (i + 0.5)) / count;
      const ring = Math.sqrt(1 - y * y);
      const phi = i * 2.399963;
      shapes[5].set([Math.cos(phi) * ring * 2.5, y * 2.5, Math.sin(phi) * ring * 2.5, 0.062], at);
    } else {
      const d = 3.5 + rnd() ** 2 * 3.2;
      shapes[5].set([Math.cos(a) * d, gauss() * 0.05, Math.sin(a) * d, 0.018 + rnd() * 0.03], at);
    }
    flags[at + 2] = rnd();
    flags[at + 3] = rnd() < 0.09 ? 1 : 0;
  }
  bars(shapes[2], flags, count, values);
  return { shapes, flags, seeds, tags: new Float32Array(count * 4) };
}

/** Cube aux arêtes biseautées : ce sont les biseaux qui accrochent la lumière. */
export function chamferedCube(bevel = 0.16) {
  const position = [];
  const normal = [];
  const inner = 1 - bevel;
  const triangle = (a, b, c, n) => {
    const u = b.map((v, i) => v - a[i]);
    const w = c.map((v, i) => v - a[i]);
    const cross = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const facing = cross[0] * n[0] + cross[1] * n[1] + cross[2] * n[2] > 0;
    for (const p of facing ? [a, b, c] : [a, c, b]) {
      position.push(...p);
      normal.push(...n);
    }
  };
  const quad = (a, b, c, d, n) => { triangle(a, b, c, n); triangle(a, c, d, n); };
  const point = (axis, v, others) => { const p = [0, 0, 0]; p[axis] = v; p[(axis + 1) % 3] = others[0]; p[(axis + 2) % 3] = others[1]; return p; };
  const S = [-1, 1];
  for (let axis = 0; axis < 3; axis++) {
    for (const s of S) {
      const n = [0, 0, 0];
      n[axis] = s;
      quad(...[[-inner, -inner], [inner, -inner], [inner, inner], [-inner, inner]].map((o) => point(axis, s, o)), n);
    }
    for (const s of S)
      for (const t of S) {
        const n = [0, 0, 0];
        n[(axis + 1) % 3] = s * Math.SQRT1_2;
        n[(axis + 2) % 3] = t * Math.SQRT1_2;
        quad(point(axis, -inner, [s, t * inner]), point(axis, inner, [s, t * inner]), point(axis, inner, [s * inner, t]), point(axis, -inner, [s * inner, t]), n);
      }
  }
  for (const x of S) for (const y of S) for (const z of S)
    triangle([x, y * inner, z * inner], [x * inner, y, z * inner], [x * inner, y * inner, z], [x, y, z].map((v) => v * 0.57735));
  return { position: new Float32Array(position), normal: new Float32Array(normal) };
}
