// Analyse de marge : même code pour la démonstration d'accueil et pour le fichier du visiteur.
import { fold, inferDecimal, parseNumber } from './parse.js';

const isBlank = (v) => String(v ?? '').trim() === '';

/** Beaucoup d'exports commencent par un titre ou une date d'édition. */
export function splitHeader(table) {
  const limit = Math.min(table.length, 15);
  for (let i = 0; i < limit; i++) {
    const filled = table[i].filter((c) => !isBlank(c));
    const next = table[i + 1] ?? [];
    if (
      filled.length >= 2 &&
      filled.every((c) => parseNumber(c) === null) &&
      next.some((c) => parseNumber(c) !== null)
    )
      return { headers: table[i].map((c) => String(c).trim()), rows: table.slice(i + 1) };
  }
  const width = Math.max(0, ...table.map((r) => r.length));
  return { headers: Array.from({ length: width }, (_, i) => `Col. ${i + 1}`), rows: table };
}

const HINTS = {
  label: /\b(libelle|designation|produits?|articles?|projets?|affaires?|chantiers?|clients?|nom|names?|products?|items?|projects?|customers?|jobs?)\b/,
  revenue: /\b(ca|chiffre|ventes?|revenus?|facture|montant ht|sales|revenues?|turnover|invoiced)\b/,
  cost: /\b(couts?|achats?|revient|depenses?|charges?|costs?|cogs|spend)\b/,
  margin: /\b(marges?|margins?|profits?)\b/,
};

export function guessMapping(headers, rows) {
  const sample = rows.slice(0, 200);
  const numeric = headers.map((_, i) => {
    const filled = sample.map((r) => r[i]).filter((v) => !isBlank(v));
    return filled.length > 0 && filled.filter((v) => parseNumber(v) !== null).length / filled.length >= 0.6;
  });
  const names = headers.map((h) => fold(h).replace(/[_\-./]+/g, ' '));
  const used = new Set();
  const take = (test) => {
    const i = headers.findIndex((_, k) => !used.has(k) && test(k));
    if (i >= 0) used.add(i);
    return i;
  };
  const amount = (re) => (k) => numeric[k] && re.test(names[k]) && !/%|taux|rate|pct/.test(names[k]);

  const cost = take(amount(HINTS.cost));
  const margin = cost < 0 ? take(amount(HINTS.margin)) : -1;
  const revenue = take(amount(HINTS.revenue));
  let label = take((k) => !numeric[k] && HINTS.label.test(names[k]));
  if (label < 0) label = take((k) => !numeric[k]);
  return { label, revenue, second: cost >= 0 ? cost : margin, secondIs: cost < 0 && margin >= 0 ? 'margin' : 'cost' };
}

export function analyse(rows, map, { dropDuplicates = true } = {}) {
  const amounts = [map.revenue, map.second];
  const decimals = new Map(amounts.map((c) => [c, inferDecimal(rows.map((r) => r[c]))]));
  const quality = { rows: rows.length, duplicates: 0, missing: 0, totals: 0, merged: 0, reread: 0 };
  const seen = new Set();
  const groups = new Map();

  const detail = rows.map((row) => {
    const label = String(row[map.label] ?? '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
    const [revenue, second] = amounts.map((c) => parseNumber(row[c], decimals.get(c)));
    const out = { label, revenue, cost: null, margin: null, status: 'ok' };

    // Une ligne de total comptée comme une affaire doublerait tout le résultat.
    if (/^(grand |sous[- ]?|sub[- ]?)?total\b/.test(fold(label))) {
      quality.totals++;
      return { ...out, status: 'total' };
    }
    const key = JSON.stringify(
      row.map((c, i) => (amounts.includes(i) ? (parseNumber(c, decimals.get(i)) ?? fold(c)) : fold(c)))
    );
    if (seen.has(key)) {
      quality.duplicates++;
      if (dropDuplicates) return { ...out, status: 'duplicate' };
    }
    seen.add(key);

    for (const c of amounts)
      if (typeof row[c] === 'string' && parseNumber(row[c], decimals.get(c)) !== null && !/^-?\d+(\.\d+)?$/.test(row[c]))
        quality.reread++;

    if (!label || revenue === null || second === null) {
      quality.missing++;
      return { ...out, status: 'missing' };
    }
    out.margin = map.secondIs === 'margin' ? second : revenue - second;
    out.cost = revenue - out.margin;

    const id = fold(label);
    const group = groups.get(id) ?? { label, spellings: new Set(), revenue: 0, cost: 0, margin: 0, rows: 0 };
    group.spellings.add(label);
    group.revenue += out.revenue;
    group.cost += out.cost;
    group.margin += out.margin;
    group.rows++;
    groups.set(id, group);
    return out;
  });

  const items = [...groups.values()]
    .map(({ spellings, ...g }) => {
      quality.merged += spellings.size - 1;
      return { ...g, rate: g.revenue > 0 ? g.margin / g.revenue : null };
    })
    .sort((a, b) => b.margin - a.margin);

  const sum = (list, key) => list.reduce((n, x) => n + x[key], 0);
  const losers = items.filter((i) => i.margin < 0).reverse();
  const winners = items.filter((i) => i.margin > 0);
  const gained = sum(winners, 'margin');
  let cumulated = 0;
  let carriers = 0;
  while (carriers < winners.length && cumulated < 0.8 * gained) cumulated += winners[carriers++].margin;

  const revenue = sum(items, 'revenue');
  const margin = sum(items, 'margin');
  return {
    detail,
    items,
    losers,
    carriers,
    quality,
    revenue,
    margin,
    rate: revenue > 0 ? margin / revenue : null,
    loss: sum(losers, 'margin'),
  };
}
