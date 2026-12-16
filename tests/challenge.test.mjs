// Mode défi : les mêmes cartes pour tous, chacun à son rythme, classement au score puis au chrono.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createMemoryServer } from '../site/js/memory-db.js';
import { createGameStore, hostReactions, effectiveChallengeCount, gameMode, ROOT } from '../site/js/game-store.js';
import {
  deckStats, challengeBounds, clampChallengeCount, drawChallengeDeck, challengeRanking, challengePodium,
  challengeTeamScore, challengeCardStats, challengeAllFinished, challengeResults, formatDuration, CHALLENGE_MIN, asList,
} from '../site/js/game-core.js';

const deck = JSON.parse(await readFile(new URL('../site/data/cards.json', import.meta.url), 'utf8'));
const cards = deck.cards;
const cardsById = Object.fromEntries(cards.map((c) => [c.id, c]));
const isTrap = (id) => cardsById[id].answer === 'trap';
const wrongRegion = (card) => (card.answer === 'po' ? 'sm' : 'po');

function setup() {
  let clock = 1_000_000;
  const server = createMemoryServer({ now: () => clock });
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const make = (uid) => createGameStore(server.client(uid), { random });
  return { server, make, tick: (ms) => { clock += ms; }, room: (code) => server.read(`${ROOT}/rooms/${code}`) };
}

const settle = () => new Promise((r) => setImmediate(r));

/** Répond à toutes les cartes restantes : `good` premières justes, les autres fausses, `step` ms entre deux réponses. */
async function answerAll(t, code, store, { good = Infinity, step = 1000 } = {}) {
  let index = 0;
  for (;;) {
    const room = t.room(code);
    const ids = room.meta.challengeCards;
    const done = asList(room.answers?.[store.uid]).length;
    if (done >= ids.length) return;
    const card = cardsById[ids[done]];
    t.tick(step);
    assert.ok(await store.answerChallenge(code, room, done, index < good ? card.answer : wrongRegion(card)));
    index += 1;
  }
}

test('bornes : de 5 cartes à tout le paquet, 10 par défaut', () => {
  const stats = deckStats(cards);
  assert.deepEqual(challengeBounds(stats), { min: CHALLENGE_MIN, max: cards.length });
  assert.equal(clampChallengeCount(null, challengeBounds(stats)), 10);
  assert.equal(clampChallengeCount(2, challengeBounds(stats)), 5);
  assert.equal(clampChallengeCount(999, challengeBounds(stats)), cards.length);
  assert.deepEqual(challengeBounds({ total: 10, traps: 0 }), { min: 0, max: 0 });
});

test('tirage du défi : au moins un piège, jamais en premier ni deux de suite, cartes différentes', () => {
  for (let run = 0; run < 300; run += 1) {
    const n = 5 + (run % 20);
    const ids = drawChallengeDeck(cards, n);
    assert.equal(ids.length, n);
    assert.equal(new Set(ids).size, n);
    assert.ok(ids.some(isTrap), 'au moins un piège');
    assert.ok(!isTrap(ids[0]), 'jamais en premier');
    for (let i = 1; i < ids.length; i += 1) assert.ok(!(isTrap(ids[i]) && isTrap(ids[i - 1])), 'jamais deux de suite');
  }
  assert.equal(drawChallengeDeck(cards, 3).length, 5, 'ramené au minimum');
});

test('classement : le score d\'abord, le chrono départage les ex aequo', () => {
  const meta = { startedAt: 0, challengeCards: ['a', 'b'] };
  const byId = { a: { id: 'a', answer: 'po' }, b: { id: 'b', answer: 'team' } };
  const players = { u1: { name: 'A', quota: 2, joinedAt: 0 }, u2: { name: 'B', quota: 2, joinedAt: 0 }, u3: { name: 'C', quota: 2, joinedAt: 0 }, u4: { name: 'D', quota: 2, joinedAt: 500 } };
  const answers = {
    u1: [{ region: 'po', at: 1000 }, { region: 'po', at: 9000 }],   // 1,5 point, 9 s
    u2: [{ region: 'po', at: 1000 }, { region: 'team', at: 20000 }], // 2 points, 20 s
    u3: [{ region: 'po', at: 1000 }, { region: 'po', at: 7000 }],    // 1,5 point, 7 s : devant A
    u4: [{ region: 'po', at: 1000 }],                                // pas terminé
  };
  const ranking = challengeRanking({ meta, players, answers, cardsById: byId });
  assert.deepEqual(ranking.map((r) => [r.uid, r.rank]), [['u2', 1], ['u3', 2], ['u1', 3], ['u4', 4]]);
  assert.equal(ranking[1].elapsed, 7000);
  assert.equal(ranking[3].wrong, 1, 'carte sans réponse comptée fausse');
  assert.equal(ranking[3].percent, 50);
  const steps = challengePodium(ranking);
  assert.deepEqual(steps.map((s) => s.rows.map((r) => r.uid)), [['u2'], ['u3'], ['u1']]);
  assert.equal(challengeTeamScore(ranking).count, 8);
});

test('ex aequo parfait (même score, même temps) : même marche', () => {
  const meta = { startedAt: 0, challengeCards: ['a'] };
  const byId = { a: { id: 'a', answer: 'po' } };
  const players = { u1: { name: 'A', quota: 1 }, u2: { name: 'B', quota: 1 } };
  const answers = { u1: [{ region: 'po', at: 3000 }], u2: [{ region: 'po', at: 3000 }] };
  const steps = challengePodium(challengeRanking({ meta, players, answers, cardsById: byId }));
  assert.equal(steps.length, 1);
  assert.equal(steps[0].rows.length, 2);
});

test('retardataire : son chrono part de son arrivée', () => {
  const meta = { startedAt: 1000, challengeCards: ['a'] };
  const byId = { a: { id: 'a', answer: 'po' } };
  const players = { late: { name: 'L', quota: 1, joinedAt: 61000 } };
  const ranking = challengeRanking({ meta, players, answers: { late: [{ region: 'po', at: 71000 }] }, cardsById: byId });
  assert.equal(ranking[0].elapsed, 10000);
});

test('bilan par carte : les moins réussies d\'abord', () => {
  const meta = { challengeCards: ['a', 'b'] };
  const byId = { a: { id: 'a', answer: 'po' }, b: { id: 'b', answer: 'sm' } };
  const answers = { u1: [{ region: 'po' }, { region: 'dev' }], u2: [{ region: 'po' }, { region: 'sm' }] };
  const stats = challengeCardStats({ meta, answers, cardsById: byId });
  assert.deepEqual(stats.map((s) => [s.cardId, s.right, s.answered]), [['b', 1, 2], ['a', 2, 2]]);
  assert.deepEqual(stats[0].regions, { dev: 1, sm: 1 });
});

test('durées en français', () => {
  assert.equal(formatDuration(48300, { tenths: true }), '48,3 s');
  assert.equal(formatDuration(125000), '2 min 05 s');
  assert.equal(formatDuration(null), '–');
});

test('parcours complet : mêmes cartes, réponses à son rythme, fin automatique, classement au chrono', async () => {
  const t = setup();
  const host = t.make('host');
  const code = await host.createRoom();
  const players = {};
  for (const name of ['julie', 'marc', 'ines']) {
    players[name] = t.make(name);
    await players[name].join(code, name);
  }
  await host.setMode(code, 'challenge');
  await host.setChallengeCount(code, 6);
  assert.equal(gameMode(t.room(code)), 'challenge');
  assert.equal(effectiveChallengeCount(t.room(code), deckStats(cards)), 6);
  assert.ok(await host.launch(code, t.room(code), cards));
  let room = t.room(code);
  assert.equal(room.meta.status, 'playing');
  assert.equal(room.meta.challengeCards.length, 6);
  assert.equal(room.turn, undefined, 'pas de tour par tour');
  for (const name of Object.keys(players)) assert.equal(room.players[name].quota, 6);

  // On ne peut pas sauter une carte ni répondre deux fois.
  assert.equal(await players.julie.answerChallenge(code, room, 1, 'po'), false);

  await answerAll(t, code, players.julie, { good: 5, step: 2000 });   // 5/6 en 12 s
  await answerAll(t, code, players.marc, { good: 5, step: 1000 });    // 5/6 en 18 s (parti après Julie)
  hostReactions(host, code, t.room(code), cardsById);
  await settle();
  assert.equal(t.room(code).meta.status, 'playing', 'Inès n\'a pas fini');
  assert.equal(challengeAllFinished(t.room(code)), false);

  await answerAll(t, code, players.ines, { good: 6, step: 3000 });
  assert.equal(await players.ines.answerChallenge(code, t.room(code), 6, 'po'), false, 'plus de carte');
  hostReactions(host, code, t.room(code), cardsById);
  await settle();
  room = t.room(code);
  assert.equal(room.meta.status, 'finished', 'résultats affichés quand tout le monde a fini');

  const ranking = challengeRanking({ meta: room.meta, players: room.players, answers: room.answers, cardsById });
  assert.equal(ranking[0].uid, 'ines');
  assert.equal(ranking[1].uid, 'julie', 'à score égal, Julie plus rapide que Marc');
  assert.equal(ranking[2].uid, 'marc');
  assert.ok(ranking[1].elapsed < ranking[2].elapsed);
  assert.equal(Object.keys(challengeResults({ cardIds: room.meta.challengeCards, answers: room.answers, cardsById })).length, 18);
});

test('retardataire en plein défi : mêmes cartes ; un participant retiré ne bloque pas la fin', async () => {
  const t = setup();
  const host = t.make('host');
  const code = await host.createRoom();
  const julie = t.make('julie');
  const absent = t.make('absent');
  await julie.join(code, 'Julie');
  await absent.join(code, 'Absent');
  await host.setMode(code, 'challenge');
  await host.setChallengeCount(code, 5);
  await host.launch(code, t.room(code), cards);
  t.tick(30000);
  const marc = t.make('marc');
  assert.equal(await marc.join(code, 'Marc'), null);
  hostReactions(host, code, t.room(code), cardsById);
  await settle();
  assert.equal(t.room(code).players.marc.quota, 5);
  await answerAll(t, code, julie);
  await answerAll(t, code, marc);
  hostReactions(host, code, t.room(code), cardsById);
  await settle();
  assert.equal(t.room(code).meta.status, 'playing', 'Absent n\'a pas joué');
  await host.removePlayer(code, 'absent');
  hostReactions(host, code, t.room(code), cardsById);
  await settle();
  assert.equal(t.room(code).meta.status, 'finished');
  const room = t.room(code);
  const ranking = challengeRanking({ meta: room.meta, players: room.players, answers: room.answers, cardsById });
  assert.deepEqual(ranking.map((r) => r.uid).sort(), ['julie', 'marc']);
  assert.equal(ranking.find((r) => r.uid === 'marc').elapsed, 10000, 'chrono de Marc depuis son arrivée (Julie a joué 5 s, puis lui 5 s)');
});

test('le mode tour par tour reste le mode par défaut', async () => {
  const t = setup();
  const host = t.make('host');
  const code = await host.createRoom();
  await t.make('julie').join(code, 'Julie');
  assert.equal(gameMode(t.room(code)), 'turns');
  await host.launch(code, t.room(code), cards);
  assert.ok(t.room(code).turn);
  assert.equal(t.room(code).meta.challengeCards, undefined);
});
