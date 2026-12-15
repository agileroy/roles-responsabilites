import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dealHands, drawTrainingDeck, trapQuota, orderWithTraps } from '../site/js/game-core.js';

// Paquet très riche en pièges (près de la moitié), comme celui des événements Scrum : le tirage doit les doser.
const make = (i, trap) => ({ id: (trap ? 'trap' : 'c') + i, answer: trap ? 'trap' : 'po' });
const deck = [...Array.from({ length: 20 }, (_, i) => make(i, false)), ...Array.from({ length: 18 }, (_, i) => make(i, true))];
const isTrap = (id) => id.startsWith('trap');
const noTwoInARow = (ids) => ids.every((id, i) => i === 0 || !(isTrap(id) && isTrap(ids[i - 1])));

test('environ 20 % de pièges, au moins 1 dès 3 cartes', () => {
  assert.deepEqual([1, 2, 3, 5, 10, 20].map((n) => trapQuota(n, 99)), [0, 0, 1, 1, 2, 4]);
  assert.equal(trapQuota(10, 1), 1);
});

test('placement : jamais en premier, jamais deux de suite', () => {
  for (let k = 0; k < 200; k += 1) {
    const ids = orderWithTraps(['a', 'b', 'c', 'd'], ['trap1', 'trap2'], Math.random);
    assert.equal(ids.length, 6);
    assert.ok(!isTrap(ids[0]));
    assert.ok(noTwoInARow(ids), ids.join());
  }
});

test("entraînement : la première carte n'est jamais un piège, et les pièges restent rares", () => {
  for (let k = 0; k < 300; k += 1) {
    const ids = drawTrainingDeck(deck, 10);
    assert.equal(new Set(ids).size, 10);
    assert.ok(!isTrap(ids[0]));
    assert.ok(noTwoInARow(ids));
    assert.equal(ids.filter(isTrap).length, 2);
  }
});

test('partie en salle : le premier tour de table ne contient aucun piège', () => {
  for (let k = 0; k < 200; k += 1) {
    const hands = dealHands(deck, ['a', 'b', 'c', 'd'], 5);
    for (const hand of Object.values(hands)) { assert.ok(!isTrap(hand[0])); assert.ok(hand.filter(isTrap).length <= 1); }
    assert.equal(Object.values(hands).flat().filter(isTrap).length, 4);
  }
});

test('une carte chacun : le premier à jouer n\'a jamais de piège, 1 piège sur 5 environ', () => {
  for (let k = 0; k < 200; k += 1) {
    const hands = dealHands(deck, ['a', 'b', 'c', 'd', 'e'], 1);
    assert.ok(!isTrap(hands.a[0]));
    assert.equal(Object.values(hands).flat().filter(isTrap).length, 1);
  }
});
