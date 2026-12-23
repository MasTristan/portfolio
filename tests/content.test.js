import test from 'node:test';
import assert from 'node:assert/strict';
import fr from '../src/data/fr.js';
import en from '../src/data/en.js';
import { content } from '../src/data/content.js';
import { matchBrief } from '../src/lib/match.js';
import { parseDelimited } from '../src/lib/parse.js';
import { analyse, guessMapping, splitHeader } from '../src/lib/margin.js';

const shape = (v) => Array.isArray(v) ? v.map(shape) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v;

test('les deux langues ont exactement la même structure', () => assert.deepEqual(shape(fr), shape(en)));

test('ni tiret cadratin ni tiret demi-cadratin dans les textes', () => {
  const walk = (v) => typeof v === 'string' || typeof v === 'function' ? assert.doesNotMatch(String(v), /[\u2013\u2014]/) : Object.values(v).forEach(walk);
  walk(fr); walk(en);
});

test('discrétion : aucune mention de disponibilité ou de statut', () => {
  const banned = /freelance|\btjm\b|disponib|available|day rate|open to (work|opportun)|à l'écoute|recherche active/i;
  for (const c of [fr, en]) assert.equal(JSON.stringify(c).match(banned)?.[0], undefined);
});

test("l'exemple donne le même résultat dans les deux langues, et la démonstration dit vrai", () => {
  const [a, b] = [content.fr, content.en].map((c) => {
    const { headers, rows } = splitHeader(parseDelimited(c.sample));
    return analyse(rows, guessMapping(headers, rows));
  });
  assert.equal(a.margin, b.margin);
  assert.deepEqual(a.detail.map((d) => d.status), b.detail.map((d) => d.status));
  assert.equal(a.losers.length, 3);
  assert.deepEqual([a.quality.duplicates, a.quality.missing, a.quality.totals], [1, 1, 1]);
});

test('chaque règle de comparaison renvoie à une preuve rédigée', () => {
  for (const c of [fr, en]) {
    const r = matchBrief(c.background.match.exampleText);
    for (const id of ['powerbi', 'margin', 'python', 'needs', 'workshops', 'finance']) assert.ok(r.covered.includes(id), `${c.lang} ${id}`);
    assert.deepEqual(r.declared, ['dax', 'sqlserver']);
    assert.deepEqual(r.gaps, ['Snowflake', 'dbt']);
    assert.equal(r.years, true);
    for (const id of [...r.covered, ...r.declared]) assert.ok(c.evidence[id]);
  }
});

test('pas de fausse détection', () => {
  assert.deepEqual(matchBrief('Tableau de bord RH, équipe R&D, une SAS de 40 personnes.').gaps, []);
  assert.deepEqual(matchBrief('Python, R, Tableau, Excel').gaps, ['Tableau', 'Excel', 'R']);
  assert.deepEqual(matchBrief('Bonjour'), { covered: [], declared: [], gaps: [], years: false });
});
