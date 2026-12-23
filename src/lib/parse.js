// Lecture de tableaux : texte délimité, encodages, nombres écrits par des humains.

export const fold = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s\u00a0\u202f]+/g, ' ')
    .trim()
    .toLowerCase();

export function decode(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    // Excel sous Windows enregistre encore souvent le CSV en Windows-1252.
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

function splitRows(text, delimiter) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === delimiter) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

export function parseDelimited(input) {
  const text = input.replace(/^\ufeff/, '');
  const head = text.slice(0, 20000);
  let best = { score: -1, delimiter: ';' };
  // À score égal, l'ordre favorise la tabulation (copier-coller Excel) puis le point-virgule.
  for (const delimiter of ['\t', ';', '|', ',']) {
    const widths = splitRows(head, delimiter).slice(0, 20).map((r) => r.length);
    const counts = new Map();
    for (const w of widths) if (w > 1) counts.set(w, (counts.get(w) ?? 0) + 1);
    const score = Math.max(0, ...counts.values());
    if (score > best.score) best = { score, delimiter };
  }
  return splitRows(text, best.delimiter);
}

const strip = (raw) =>
  String(raw)
    .replace(/[\s\u00a0\u202f'’]/g, '')
    .replace(/€|\$|£|EUR|USD|GBP|CHF/gi, '')
    .replace(/[\u2212\u2013]/g, '-');

/** Séparateur décimal dominant d'une colonne, déduit des valeurs non ambiguës. */
export function inferDecimal(values) {
  let comma = 0;
  let dot = 0;
  for (const v of values) {
    if (typeof v !== 'string') continue;
    const m = strip(v).match(/([.,])(\d+)\)?-?$/);
    if (!m) continue;
    const other = m[1] === ',' ? '.' : ',';
    if (m[2].length !== 3 || strip(v).includes(other)) m[1] === ',' ? comma++ : dot++;
  }
  if (comma === dot) return null;
  return comma > dot ? ',' : '.';
}

/** Renvoie un nombre, ou null si la cellule n'en contient pas un. */
export function parseNumber(raw, decimal = null) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  let s = strip(raw ?? '');
  let sign = 1;
  if (/^\(.*\)$/.test(s)) {
    sign = -1;
    s = s.slice(1, -1);
  }
  if (/^-|-$/.test(s)) {
    sign *= -1;
    s = s.replace(/^-|-$/, '');
  }
  s = s.replace(/^\+/, '');
  if (!/^\d[\d.,]*(e[+-]?\d+)?$/i.test(s)) return null;

  const [mantissa, exponent] = s.split(/e/i);
  const lastComma = mantissa.lastIndexOf(',');
  const lastDot = mantissa.lastIndexOf('.');
  let sep = null;
  if (lastComma >= 0 && lastDot >= 0) sep = lastComma > lastDot ? ',' : '.';
  else if (lastComma >= 0 || lastDot >= 0) {
    const candidate = lastComma >= 0 ? ',' : '.';
    const parts = mantissa.split(candidate);
    const thousands = parts.length > 2 || (parts[1].length === 3 && parts[0] !== '0' && parts[0].length <= 3);
    // "1,234" est ambigu : la colonne tranche, et à défaut on lit un millier.
    if (!thousands || (parts.length === 2 && decimal === candidate)) sep = candidate;
  }
  const at = sep ? mantissa.lastIndexOf(sep) : mantissa.length;
  const whole = mantissa.slice(0, at).replace(/[.,]/g, '');
  const n = Number(`${whole}.${mantissa.slice(at + 1) || 0}${exponent ? `e${exponent}` : ''}`);
  return Number.isFinite(n) ? sign * n : null;
}
