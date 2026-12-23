import test from 'node:test';
import assert from 'node:assert/strict';
import { outcomes, scores } from '../src/data/scores.js';

test('scoring : chaque dossier tombe dans une seule décision', () => {
  assert.equal(scores.length, 1000);
  for (const [a, d] of [[0.01, 0.01], [0.14, 0.365], [0.4, 0.4], [0.8, 0.8]]) {
    assert.equal(outcomes(a, d).reduce((n, o) => n + o.count, 0), 1000);
  }
});

test('scoring : aux seuils publiés, le risque réel croît d’une décision à l’autre', () => {
  const [ok, review, no] = outcomes(0.14, 0.365);
  assert.deepEqual([ok.count, review.count, no.count], [447, 383, 170]);
  assert.ok(ok.rate < review.rate && review.rate < no.rate);
});

test('scoring : une décision vide n’annonce aucun taux', () => {
  assert.deepEqual(outcomes(0.3, 0.3)[1], { count: 0, rate: null });
});
