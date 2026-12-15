import { test } from 'node:test';
import assert from 'node:assert/strict';
import { breakdown, weakestGroup } from '../site/js/game-core.js';

const cards = { c1: { id: 'c1', answer: 'po' }, c2: { id: 'c2', answer: 'po-sm' }, c3: { id: 'c3', answer: 'sm' }, c4: { id: 'c4', answer: 'trap' }, c5: { id: 'c5', answer: 'team' } };
const r = (cardId, verdict) => ({ playerUid: 'solo', cardId, verdict });

test('score par rôle : une carte compte pour chaque rôle de sa bonne réponse', () => {
  const groups = breakdown({ 0: r('c1', 'right'), 1: r('c2', 'partial'), 2: r('c3', 'wrong'), 3: r('c4', 'right'), 4: r('c5', 'right') }, cards);
  assert.deepEqual(groups.map((g) => [g.id, g.count, g.percent]), [['po', 3, 83.3], ['sm', 3, 50], ['dev', 1, 100], ['trap', 1, 100]]);
  assert.equal(weakestGroup(groups).label, 'Scrum Master');
});

test('aucun point faible au-dessus de 75 % ; cartes inconnues ignorées', () => {
  const groups = breakdown({ 0: r('c1', 'right'), 1: r('inconnue', 'wrong') }, cards);
  assert.deepEqual(groups.map((g) => g.id), ['po']);
  assert.equal(weakestGroup(groups), null);
  assert.deepEqual(breakdown({}, cards), []);
});
