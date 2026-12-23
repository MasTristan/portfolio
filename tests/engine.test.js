import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { decode, inferDecimal, parseDelimited, parseNumber } from '../src/lib/parse.js';
import { analyse, guessMapping, splitHeader } from '../src/lib/margin.js';
import { readXlsx } from '../src/lib/xlsx.js';
import { yearlyCost } from '../src/lib/reporting-cost.js';

test('nombres tels que les écrivent les humains', () => {
  const cases = [
    ['1 234,50 €', 1234.5], ['1\u202f234,50', 1234.5], ['1,234.50', 1234.5], ['1.234,50', 1234.5],
    ['(12 400)', -12400], ['12,5-', -12.5], ['\u2212 8', -8], ['0,125', 0.125], ['1.234.567', 1234567],
    ['1,84E5', 184000], ['1234.567', 1234.567], [42.5, 42.5], ['12,', 12],
    ['n/a', null], ['', null], ['12/03/2026', null], ['12 %', null], [undefined, null], ['LOT-12', null],
  ];
  for (const [raw, expected] of cases) assert.equal(parseNumber(raw), expected, String(raw));
});

test('la colonne tranche les séparateurs ambigus', () => {
  assert.equal(parseNumber('1,234'), 1234);
  assert.equal(parseNumber('1,234', ','), 1.234);
  assert.equal(parseNumber('1.234', ','), 1234);
  assert.equal(inferDecimal(['1,234', '12,5', '3,25']), ',');
  assert.equal(inferDecimal(['1,234', '1,234.5']), '.');
  assert.equal(inferDecimal(['1,234']), null);
});

test('délimiteurs, guillemets et encodage', () => {
  assert.deepEqual(parseDelimited('a;b\r\n"x;""y""";1,5\r\n\r\n'), [['a', 'b'], ['x;"y"', '1,5']]);
  assert.deepEqual(parseDelimited('a\tb\n1,5\t2,5'), [['a', 'b'], ['1,5', '2,5']]);
  assert.deepEqual(parseDelimited('\ufeffa,b\n1,2'), [['a', 'b'], ['1', '2']]);
  assert.equal(decode(new Uint8Array([0x43, 0x6f, 0xfb, 0x74])), 'Coût');
  assert.equal(decode(new TextEncoder().encode('Coût')), 'Coût');
});

const run = (csv, options) => {
  const { headers, rows } = splitHeader(parseDelimited(csv));
  return analyse(rows, guessMapping(headers, rows), options);
};

test('doublons, totaux, manquants et orthographes', () => {
  const csv = 'Affaire;CA HT;Coût\nPompe;1 000,00 €;600\nPOMPE ;1000;600,00\npompe;500;700\nVanne;300;n/a\nLevage;100;250\nTotal;2900;2150';
  const r = run(csv);
  assert.deepEqual(r.detail.map((d) => d.status), ['ok', 'duplicate', 'ok', 'missing', 'ok', 'total']);
  assert.equal(r.revenue, 1600);
  assert.equal(r.margin, 50);
  assert.equal(r.loss, -150);
  assert.deepEqual(r.losers.map((l) => l.label), ['Levage']);
  assert.equal(r.quality.merged, 1);
  assert.equal(run(csv, { dropDuplicates: false }).margin, 450);
});

test('colonnes : marge directe, taux ignoré, CA distinct de catégorie', () => {
  const { headers, rows } = splitHeader(parseDelimited('Catégorie;Client;Taux de marge;Marge;CA\nA;X;0,1;10;100\nB;Y;0,2;-5;50'));
  const map = guessMapping(headers, rows);
  assert.deepEqual(map, { label: 1, revenue: 4, second: 3, secondIs: 'margin' });
  assert.equal(analyse(rows, map).margin, 5);
});

test('concentration : nombre de lignes qui portent 80 % de la marge gagnée', () => {
  assert.equal(run('Projet;CA;Coût\nA;100;10\nB;20;10\nC;10;5').carriers, 1);
  assert.equal(run('Projet;CA;Coût\nA;10;20').carriers, 0);
});

test('xlsx : feuille masquée ignorée, titre sauté, nombres intacts', async () => {
  const file = await readFile(new URL('./fixtures/affaires.xlsx', import.meta.url));
  const table = await readXlsx(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  const { headers, rows } = splitHeader(table);
  assert.deepEqual(headers, ['Affaire', 'CA HT', '', 'Coût complet']);
  const r = analyse(rows, guessMapping(headers, rows));
  assert.equal(r.items[0].label, 'Vis & écrous');
  assert.equal(r.items[0].revenue, 1234.567);
  assert.equal(r.losers[0].margin, -499.5);
  assert.equal(r.quality.totals, 1);
  await assert.rejects(readXlsx(new ArrayBuffer(40)), /not-xlsx/);
});

test('coût du reporting', () => {
  assert.equal(yearlyCost({ people: 2, hours: 12, rate: 45 }), 12960);
  assert.equal(yearlyCost({ people: 'x', hours: 12, rate: 45 }), null);
});
