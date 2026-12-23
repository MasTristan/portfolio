export const euros = (locale) => {
  const f = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  // L'espace fine disparaît dans les grands corps à approche serrée.
  return (n) => f.format(Math.round(n) || 0).replace(/\u202f/g, '\u00a0');
};
export const percent = (locale) => {
  const f = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
  return (n) => (n === null ? '' : f.format(n));
};

/** Position d'une barre divergente autour de zéro, en pourcentage de la piste. */
export function barScale(values) {
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const span = max - min || 1;
  const zero = (-min / span) * 100;
  return (v) => {
    const width = (Math.abs(v) / span) * 100;
    return { '--zero': `${zero}%`, '--start': `${v < 0 ? zero - width : zero}%`, '--width': `${width}%` };
  };
}
