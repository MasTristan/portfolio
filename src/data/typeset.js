// Typographie française : espaces insécables et apostrophes, posées une fois pour toutes.
const polish = (s) =>
  s
    .replace(/ ([:;?!»%€])/g, '\u00a0$1')
    .replace(/« /g, '«\u00a0')
    .replace(/(\d) (\d{3})/g, '$1\u00a0$2')
    .replace(/'/g, '’');

export const typeset = (v, key) => {
  if (key === 'sample' || key === 'exampleText') return v;
  if (typeof v === 'string') return polish(v);
  if (typeof v === 'function') return (...args) => polish(v(...args));
  if (Array.isArray(v)) return v.map((x) => typeset(x));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeset(x, k)]));
  return v;
};
