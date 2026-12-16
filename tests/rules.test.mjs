// Cohérence entre les règles de sécurité Firebase et la logique du jeu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { REGIONS, CODE_ALPHABET, TIMER_CHOICES } from '../site/js/game-core.js';

const rules = JSON.parse(await readFile(new URL('../database.rules.json', import.meta.url), 'utf8')).rules;
const game = rules.rolesGame;
const room = game.rooms.$code;

test('projet dédié : le fichier ne contient que la branche rolesGame, tout le reste est fermé', () => {
  assert.deepEqual(Object.keys(rules).sort(), ['.read', '.write', 'rolesGame']);
  assert.equal(rules['.read'], false);
  assert.equal(rules['.write'], false);
});

test('firebase.json déploie ce fichier de règles', async () => {
  const config = JSON.parse(await readFile(new URL('../firebase.json', import.meta.url), 'utf8'));
  assert.deepEqual(config, { database: { rules: 'database.rules.json' } });
});

test('les régions acceptées par les règles sont celles du jeu', () => {
  const pattern = /\^\(([a-z|-]+)\)\$/;
  for (const node of [room.turn.selection, room.turn.placement, room.results.$seq.region]) {
    const regions = node['.validate'].match(pattern)[1].split('|');
    assert.deepEqual([...regions].sort(), [...REGIONS].sort());
  }
});

test('le code de salle des règles correspond à l\'alphabet du jeu', () => {
  const rule = game.expiry.$code['.validate'].match(/\[([A-Z-]+)\]\{4\}/)[1];
  const allowed = rule.replace(/([A-Z])-([A-Z])/g, (_, a, b) => {
    let out = '';
    for (let c = a.charCodeAt(0); c <= b.charCodeAt(0); c += 1) out += String.fromCharCode(c);
    return out;
  });
  assert.equal(allowed, CODE_ALPHABET);
});

test('les durées de chrono acceptées par les règles sont celles du jeu', () => {
  const values = [...room.meta.timerSeconds['.validate'].matchAll(/=== (\d+)/g)].map((m) => Number(m[1]));
  assert.deepEqual(values.sort((a, b) => a - b), [...TIMER_CHOICES].sort((a, b) => a - b));
});

test('suppression au-delà de 24 heures seulement (hors formateur)', () => {
  assert.match(room['.write'], /now - 86400000/);
  assert.match(game.expiry.$code['.write'], /now - 86400000/);
});

test('la pioche est vérifiée contre la main du joueur actif', () => {
  assert.ok(room.meta.hands.$uid.$i, 'mains par participant');
  assert.equal(room.meta.deckOrder, undefined, 'plus de paquet commun');
  assert.match(room.turn.cardId['.validate'], /meta\/hands'\)\.child\(data\.parent\(\)\.child\('playerUid'\)/);
});

test('défi : chaque participant écrit ses propres réponses, une seule fois, pendant un défi en cours', () => {
  const answer = room.answers.$uid.$i;
  assert.match(answer['.write'], /auth\.uid === \$uid/);
  assert.match(answer['.write'], /!data\.exists\(\)/);
  assert.match(answer['.write'], /meta\/mode'\)\.val\(\) === 'challenge'/);
  assert.match(answer['.write'], /meta\/challengeCards\/' \+ \$i\)\.exists\(\)/);
  assert.match(answer.at['.validate'], /=== now/);
  const regions = answer.region['.validate'].match(/\^\(([a-z|-]+)\)\$/)[1].split('|');
  assert.deepEqual([...regions].sort(), [...REGIONS].sort());
  assert.match(room.meta.mode['.validate'], /turns\|challenge/);
  assert.match(room.meta.challengeCount['.validate'], />= 5/);
});
