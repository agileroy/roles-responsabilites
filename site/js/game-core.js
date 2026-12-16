// Logique métier pure du jeu « Rôles et responsabilités » : aucun accès au DOM ni à Firebase.
// Tout ce qui se calcule (verdict, explication, tirage, joueur suivant, scores) est ici et testé avec Node.js.

export const MAX_PLAYERS = 10;
export const ROOM_TTL_MS = 24 * 60 * 60 * 1000;
export const TIMER_CHOICES = [0, 30, 45, 60];
export const DEFAULT_CARDS_PER_PLAYER = 5;
export const NAME_MAX = 20;
export const CODE_LENGTH = 4;
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
/** Marge accordée par les règles de sécurité après la fin du chrono (latence réseau). */
export const TIMER_GRACE_MS = 2000;

/** Régions du Venn et ensembles d'accountabilities correspondants. */
export const REGIONS = ['po', 'sm', 'dev', 'po-sm', 'po-dev', 'sm-dev', 'team', 'trap'];
export const REGION_SETS = {
  po: ['po'],
  sm: ['sm'],
  dev: ['dev'],
  'po-sm': ['po', 'sm'],
  'po-dev': ['po', 'dev'],
  'sm-dev': ['sm', 'dev'],
  team: ['po', 'sm', 'dev'],
  trap: [],
};
export const REGION_LABELS = {
  po: 'Product Owner',
  sm: 'Scrum Master',
  dev: 'Developers',
  'po-sm': 'Product Owner + Scrum Master',
  'po-dev': 'Product Owner + Developers',
  'sm-dev': 'Scrum Master + Developers',
  team: 'Scrum Team',
  trap: 'Piège',
};

export const VERDICT_LABELS = { right: 'Juste', partial: 'Partiel', wrong: 'Faux' };
export const VERDICT_POINTS = { right: 1, partial: 0.5, wrong: 0 };

export function isRegion(value) {
  return REGIONS.includes(value);
}

/**
 * Verdict d'un placement : région exacte → juste ; choix incomplet (rôles tous dans la bonne réponse,
 * mais pas tous) → partiel ; sinon faux. Un rôle en trop est donc toujours faux : tout placer au centre
 * ne rapporte rien.
 */
export function verdict(chosen, answer) {
  if (!isRegion(chosen) || !isRegion(answer)) return 'wrong';
  if (chosen === answer) return 'right';
  const answerSet = REGION_SETS[answer];
  const chosenSet = REGION_SETS[chosen];
  const incomplete = chosenSet.length > 0 && chosenSet.length < answerSet.length
    && chosenSet.every((role) => answerSet.includes(role));
  return incomplete ? 'partial' : 'wrong';
}

/** Explication à afficher : ciblée pour la région choisie si elle existe, toujours accompagnée de l'explication générale. */
export function explanationFor(card, chosen) {
  const targeted = chosen && chosen !== card.answer ? card.errors?.[chosen] ?? null : null;
  return { targeted, general: card.explanation, reference: card.reference };
}

/** Espaces insécables de la typographie française (avant : ; ! ? et à l'intérieur des guillemets). */
export function frenchTypography(text) {
  return String(text)
    .replace(/ ([:;!?])/g, ' $1')
    .replace(/« /g, '« ')
    .replace(/ »/g, ' »');
}

/** Contrôle du paquet de cartes. Renvoie la liste des problèmes (vide si le paquet est valide). */
export function validateDeck(deck) {
  const problems = [];
  if (!deck || !Array.isArray(deck.cards)) return ['Le paquet doit contenir une liste « cards ».'];
  const ids = new Set();
  for (const card of deck.cards) {
    const id = card?.id;
    if (typeof id !== 'string' || !/^[a-z0-9-]{1,20}$/.test(id)) problems.push(`Identifiant invalide : ${JSON.stringify(id)}`);
    else if (ids.has(id)) problems.push(`Identifiant en double : ${id}`);
    ids.add(id);
    if (!isRegion(card?.answer)) problems.push(`${id} : région inconnue ${JSON.stringify(card?.answer)}`);
    for (const field of ['text', 'explanation', 'reference']) {
      if (typeof card?.[field] !== 'string' || !card[field].trim()) problems.push(`${id} : champ « ${field} » vide`);
    }
    for (const [region, text] of Object.entries(card?.errors ?? {})) {
      if (!isRegion(region)) problems.push(`${id} : explication ciblée pour une région inconnue (${region})`);
      else if (region === card.answer) problems.push(`${id} : explication ciblée pour sa propre bonne région`);
      if (typeof text !== 'string' || !text.trim()) problems.push(`${id} : explication ciblée vide (${region})`);
    }
  }
  return problems;
}

// ---------------------------------------------------------------- Prénom et code de salle

export function normalizeName(name) {
  return String(name ?? '').trim().replace(/\s+/g, ' ');
}

/** Message d'erreur, ou null si le prénom est valide. */
export function validateName(name) {
  const value = normalizeName(name);
  if (!value) return 'Saisissez votre prénom.';
  if ([...value].length > NAME_MAX) return `Votre prénom doit faire ${NAME_MAX} caractères au plus.`;
  return null;
}

/** Clé d'unicité du prénom : insensible à la casse, caractères interdits par Firebase encodés. */
export function nameKey(name) {
  return normalizeName(name).toLocaleLowerCase('fr-FR')
    .replace(/[.#$[\]/%]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);
}

export function normalizeCode(code) {
  return String(code ?? '').trim().toUpperCase();
}

export function isValidCode(code) {
  return new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`).test(code);
}

/** Code de salle aléatoire ; `random` renvoie un nombre dans [0, 1[. */
export function generateCode(random = Math.random) {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) code += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)];
  return code;
}

// ---------------------------------------------------------------- Réglages et tirage

/** Taille du paquet et nombre de pièges. */
export function deckStats(cards) {
  return { total: cards.length, traps: cards.filter((card) => card.answer === 'trap').length };
}

/**
 * Nombre maximum de cartes par personne : le plus grand k tel que les mains puissent être distribuées,
 * avec exactement 1 piège par main dès 2 cartes (assez de pièges et assez de cartes non piège).
 */
export function maxCardsPerPlayer({ total, traps }, playerCount) {
  if (playerCount <= 0) return Math.max(0, total);
  let max = Math.floor(total / playerCount);
  if (max >= 2) {
    if (playerCount > traps) return 1;
    max = Math.min(max, 1 + Math.floor((total - traps) / playerCount));
  }
  return max;
}

/** Ramène un réglage dans les bornes [1, maximum] ; une valeur illisible donne la valeur par défaut. */
export function clampCardsPerPlayer(value, max) {
  if (max <= 0) return 0;
  const n = Math.floor(Number(value));
  if (value === null || value === undefined || value === '' || !Number.isFinite(n)) return Math.min(DEFAULT_CARDS_PER_PLAYER, max);
  return Math.min(Math.max(n, 1), max);
}

/** Mélange de Fisher-Yates (copie). */
export function shuffle(items, random = Math.random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Mains des participants, toutes de cartes différentes. Les pièges font environ 20 % des cartes distribuées
 * (au plus 1 par main), et ne sont jamais la première carte d'une main : le premier tour de table n'en a aucun,
 * donc la partie ne commence jamais par un piège. Les mains qui en ont un le jouent à des tours différents.
 * Avec 1 carte chacun, le premier à jouer n'a jamais de piège. Si les autres cartes manquent (retardataire en
 * fin de paquet), la main est complétée avec les pièges restants. Renvoie { uid: [identifiants] }.
 */
export function dealHands(cards, uids, perPlayer, random = Math.random) {
  const hands = {};
  if (perPlayer <= 0) { for (const uid of uids) hands[uid] = []; return hands; }
  const trapTest = (card) => card.answer === 'trap';
  const traps = shuffle(cards.filter(trapTest).map((card) => card.id), random);
  const others = shuffle(cards.filter((card) => !trapTest(card)).map((card) => card.id), random);
  if (perPlayer === 1) {
    const quota = trapQuota(uids.length, traps.length);
    const withTrap = new Set(shuffle(uids.slice(1), random).slice(0, quota));
    for (const uid of uids) {
      const pool = withTrap.has(uid) || !others.length ? traps : others;
      hands[uid] = pool.length ? [pool.pop()] : [];
    }
    return hands;
  }
  const quota = Math.min(uids.length, trapQuota(perPlayer * uids.length, traps.length));
  const holders = shuffle(uids, random).slice(0, quota);
  holders.forEach((uid, i) => { hands[uid] = { trap: traps.pop(), at: 1 + (i % (perPlayer - 1)) }; });
  for (const uid of uids) {
    const trap = hands[uid]?.trap ?? null;
    const at = hands[uid]?.at ?? 1;
    const hand = [];
    while (hand.length < perPlayer - (trap ? 1 : 0) && others.length) hand.push(others.pop());
    if (trap) hand.splice(Math.min(at, hand.length), 0, trap);
    while (hand.length < perPlayer && traps.length) hand.push(traps.pop());
    hands[uid] = hand;
  }
  return hands;
}

/** Nombre de cartes par défaut d'un entraînement seul. */
export const TRAINING_DEFAULT_COUNT = 10;

/**
 * Cartes d'un entraînement seul : `count` cartes différentes (ramené dans [1, taille du paquet]), dont environ
 * 20 % de pièges (au moins 1 dès 3 cartes), jamais en premier ni deux de suite. Renvoie les identifiants dans l'ordre de jeu.
 */
export function drawTrainingDeck(cards, count, random = Math.random) {
  const raw = String(count ?? '').trim();
  const parsed = Math.floor(Number(raw));
  const wanted = raw === '' || !Number.isFinite(parsed) ? TRAINING_DEFAULT_COUNT : parsed;
  const n = Math.min(Math.max(wanted, 1), cards.length);
  const trapTest = (card) => card.answer === 'trap';
  const trapIds = shuffle(cards.filter(trapTest).map((card) => card.id), random);
  const otherIds = shuffle(cards.filter((card) => !trapTest(card)).map((card) => card.id), random);
  const t = Math.max(trapQuota(n, trapIds.length), n - otherIds.length);
  return orderWithTraps(otherIds.slice(0, n - t), trapIds.slice(0, t), random);
}

/* ---------- Dosage et place des pièges ---------- */

/** Part visée de cartes pièges dans un tirage : environ 1 sur 5. */
export const TRAP_SHARE = 0.2;

/** Nombre de pièges pour `n` cartes : environ 20 %, au moins 1 dès 3 cartes, jamais plus que `available`. */
export function trapQuota(n, available) {
  return Math.max(0, Math.min(available, n >= 3 ? Math.max(1, Math.round(n * TRAP_SHARE)) : 0));
}

/**
 * Ordre de jeu d'une suite de cartes : les autres cartes mélangées, et les pièges glissés entre elles,
 * jamais en premier et jamais deux de suite (s'il y a assez d'autres cartes pour les séparer).
 */
export function orderWithTraps(otherIds, trapIds, random = Math.random) {
  const out = shuffle(otherIds, random);
  const traps = shuffle(trapIds, random);
  // Emplacements possibles : après chaque autre carte (1 = après la première), un piège au plus par emplacement.
  const slots = shuffle(Array.from({ length: out.length }, (_, i) => i + 1), random).slice(0, traps.length).sort((a, b) => b - a);
  slots.forEach((slot, k) => out.splice(slot, 0, traps[k]));
  return [...out, ...traps.slice(slots.length)];
}

/** Cartes qui ne sont dans aucune main. */
export function undealtCards(cards, hands) {
  const dealt = new Set(Object.values(hands ?? {}).flatMap((hand) => asList(hand)));
  return cards.filter((card) => !dealt.has(card.id));
}

/** Firebase stocke les listes comme des objets à clés numériques : on les remet en tableau. */
export function asList(value) {
  if (Array.isArray(value)) return value.filter((item) => item !== null && item !== undefined);
  if (value && typeof value === 'object') {
    return Object.keys(value).sort((a, b) => Number(a) - Number(b)).map((key) => value[key]).filter((item) => item != null);
  }
  return [];
}

/** Résultats triés par numéro de tour. */
export function resultList(results) {
  return Object.entries(results ?? {})
    .map(([seq, result]) => ({ ...result, seq: Number(seq) }))
    .filter((result) => Number.isFinite(result.seq))
    .sort((a, b) => a.seq - b.seq);
}

/** Nombre de cartes jouées par participant. */
export function playedCounts(results) {
  const counts = {};
  for (const result of resultList(results)) counts[result.playerUid] = (counts[result.playerUid] ?? 0) + 1;
  return counts;
}

/** Un participant qui doit encore jouer (non retiré, quota non atteint). */
function stillPlaying(uid, players, played) {
  const player = players?.[uid];
  return Boolean(player) && !player.removed && (played[uid] ?? 0) < (player.quota ?? 0);
}

/** Cartes encore dues aux participants. */
export function remainingCards(players, played) {
  let total = 0;
  for (const [uid, player] of Object.entries(players ?? {})) {
    if (!player || player.removed) continue;
    total += Math.max(0, (player.quota ?? 0) - (played[uid] ?? 0));
  }
  return total;
}

/**
 * Joueur suivant dans l'ordre de passage, en partant après `currentUid` (ou du début),
 * en sautant les retirés et ceux qui ont joué toutes leurs cartes. null : partie terminée.
 */
export function nextPlayer({ order, players, results, currentUid = null }) {
  const list = asList(order);
  if (!list.length) return null;
  const played = playedCounts(results);
  const start = currentUid === null ? 0 : list.indexOf(currentUid) + 1;
  for (let step = 0; step < list.length; step += 1) {
    const uid = list[(start + step) % list.length];
    if (stillPlaying(uid, players, played)) return uid;
  }
  return null;
}

/**
 * Nombre de cartes d'un retardataire : ce qu'il reste à jouer au participant le moins avancé
 * (réglage moins les tours complets déjà joués), limité par les cartes encore non distribuées (`available`).
 */
export function lateQuota({ players, results, available, cardsPerPlayer }) {
  const played = playedCounts(results);
  let remainingOthers = 0;
  for (const [uid, player] of Object.entries(players ?? {})) {
    if (!player || player.removed || player.quota == null) continue;
    remainingOthers = Math.max(remainingOthers, (player.quota ?? 0) - (played[uid] ?? 0));
  }
  remainingOthers = Math.min(remainingOthers, cardsPerPlayer);
  return Math.max(0, Math.min(remainingOthers, available));
}

/** Temps restant du chrono, en secondes entières (null sans chrono ou avant la pioche). */
export function secondsLeft(drawnAt, timerSeconds, now) {
  if (!timerSeconds || typeof drawnAt !== 'number') return null;
  return Math.max(0, Math.ceil((drawnAt + timerSeconds * 1000 - now) / 1000));
}

// ---------------------------------------------------------------- Scores et résultats

function emptyScore() {
  return { count: 0, points: 0, right: 0, partial: 0, wrong: 0, percent: null };
}

function addResult(score, result) {
  const v = VERDICT_POINTS[result.verdict] === undefined ? 'wrong' : result.verdict;
  score.count += 1;
  score.points += VERDICT_POINTS[v];
  score[v] += 1;
}

/** Pourcentage arrondi à une décimale au plus. */
function percentOf(score) {
  return score.count ? Math.round((score.points / score.count) * 1000) / 10 : null;
}

/** Score collectif : points sur cartes jouées, pourcentage arrondi à l'entier. */
export function teamScore(results) {
  const score = emptyScore();
  for (const result of resultList(results)) addResult(score, result);
  score.percent = score.count ? Math.round((score.points / score.count) * 100) : null;
  return score;
}

/** Score de chaque participant, pourcentage à une décimale près. */
export function playerScores(results) {
  const scores = {};
  for (const result of resultList(results)) {
    scores[result.playerUid] ??= emptyScore();
    addResult(scores[result.playerUid], result);
  }
  for (const score of Object.values(scores)) score.percent = percentOf(score);
  return scores;
}

/**
 * Podium des trois meilleurs pourcentages : les ex aequo partagent la même marche.
 * Renvoie [{ rank: 1, percent, uids: [...] }, …] (trois marches au plus).
 */
export function podium(results) {
  const byPercent = new Map();
  for (const [uid, score] of Object.entries(playerScores(results))) {
    if (!score.count) continue;
    if (!byPercent.has(score.percent)) byPercent.set(score.percent, []);
    byPercent.get(score.percent).push(uid);
  }
  return [...byPercent.entries()]
    .sort((a, b) => b[0] - a[0])
    .slice(0, 3)
    .map(([percent, uids], index) => ({ rank: index + 1, percent, uids }));
}

/** Cartes partielles et fausses, dans l'ordre où elles ont été jouées. */
export function mistakes(results, cardsById) {
  return resultList(results)
    .filter((result) => result.verdict !== 'right' && cardsById[result.cardId])
    .map((result) => {
      const card = cardsById[result.cardId];
      return { ...result, card, explanation: explanationFor(card, result.region ?? null) };
    });
}

/** Pourcentage formaté en français (« 62,5 % »). */
export function formatPercent(value) {
  if (value === null || value === undefined) return '–';
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(value)} %`;
}

/* ---------- Points forts et points à revoir (fin d'entraînement) ---------- */

export const BREAKDOWN_GROUPS = [['po', 'Product Owner'], ['sm', 'Scrum Master'], ['dev', 'Developers'], ['trap', 'Cartes pièges']];

/** Groupes d'une carte : les rôles de sa bonne réponse, ou « pièges ». */
function groupsOf(card) {
  return card.answer === 'trap' ? ['trap'] : REGION_SETS[card.answer] ?? [];
}

/**
 * Score par groupe sur les cartes jouées : une carte compte dans chacun de ses groupes.
 * Renvoie les groupes rencontrés, dans l'ordre de BREAKDOWN_GROUPS, avec leur pourcentage (une décimale).
 */
export function breakdown(results, cardsById) {
  const acc = {};
  for (const result of resultList(results)) {
    const card = cardsById[result.cardId];
    if (!card) continue;
    for (const group of groupsOf(card)) addResult(acc[group] ??= emptyScore(), result);
  }
  return BREAKDOWN_GROUPS.filter(([id]) => acc[id]).map(([id, label]) => ({ id, label, count: acc[id].count, percent: percentOf(acc[id]) }));
}

/** Le groupe le plus faible (à égalité, celui qui a le plus de cartes), s'il est sous 75 % : c'est lui qu'on conseille de revoir. Sinon null. */
export function weakestGroup(groups, threshold = 75) {
  const weak = groups.filter((group) => group.percent !== null && group.percent < threshold);
  return weak.length ? weak.reduce((a, b) => (b.percent < a.percent || (b.percent === a.percent && b.count > a.count) ? b : a)) : null;
}

/* ---------- Mode défi : les mêmes cartes pour tout le monde, classement au score puis au chrono ---------- */

export const GAME_MODES = ['turns', 'challenge'];
export const GAME_MODE_LABELS = { turns: 'Tour par tour', challenge: 'Défi' };
/** Nombre minimum de cartes d'un défi (dont au moins un piège). */
export const CHALLENGE_MIN = 5;
export const CHALLENGE_DEFAULT = 10;

/** Bornes du nombre de cartes d'un défi : de 5 à tout le paquet (au moins un piège et assez d'autres cartes). */
export function challengeBounds({ total, traps }) {
  const max = traps >= 1 && total >= CHALLENGE_MIN ? total : 0;
  return { min: max ? CHALLENGE_MIN : 0, max };
}

/** Ramène le nombre de cartes d'un défi dans ses bornes ; une valeur illisible donne 10 (ou le maximum). */
export function clampChallengeCount(value, { min, max }) {
  if (max <= 0) return 0;
  const n = Math.floor(Number(value));
  if (value === null || value === undefined || value === '' || !Number.isFinite(n)) return Math.min(CHALLENGE_DEFAULT, max);
  return Math.min(Math.max(n, min), max);
}

/**
 * Cartes d'un défi, identiques pour tous : `count` cartes différentes (au moins 5), dont environ 20 % de pièges
 * et au moins 1, jamais en premier ni deux de suite. Renvoie les identifiants dans l'ordre de jeu.
 */
export function drawChallengeDeck(cards, count, random = Math.random) {
  const bounds = challengeBounds(deckStats(cards));
  const n = clampChallengeCount(count, bounds);
  if (!n) return [];
  return drawTrainingDeck(cards, n, random);
}

/** Réponses d'un participant, dans l'ordre des cartes du défi. */
export function challengeAnswers(answers, uid) {
  return asList(answers?.[uid]);
}

/**
 * Résultats d'un défi, au format des résultats de la partie tour par tour (une entrée par carte répondue),
 * pour réutiliser scores, erreurs et points forts. `onlyUid` limite aux réponses d'un participant.
 */
export function challengeResults({ cardIds, answers, cardsById, onlyUid = null }) {
  const ids = asList(cardIds);
  const results = {};
  let seq = 0;
  const uids = onlyUid ? [onlyUid] : Object.keys(answers ?? {});
  for (const uid of uids) {
    challengeAnswers(answers, uid).forEach((answer, index) => {
      const cardId = ids[index];
      const card = cardsById[cardId];
      if (!card || !answer) return;
      results[seq] = { playerUid: uid, cardId, region: answer.region, verdict: verdict(answer.region, card.answer), timedOut: false };
      seq += 1;
    });
  }
  return results;
}

/** Début du chrono d'un participant : le lancement, ou son arrivée s'il est arrivé après. */
export function challengeStart(meta, player) {
  const started = meta?.startedAt ?? 0;
  const joined = player?.joinedAt ?? 0;
  return Math.max(started, joined);
}

/** Avancement d'un participant : cartes répondues, terminé ou non, temps (ms) à sa dernière réponse. */
export function challengeProgress({ meta, player, answers, uid }) {
  const total = asList(meta?.challengeCards).length;
  const list = challengeAnswers(answers, uid);
  const answered = Math.min(list.length, total);
  const last = list[answered - 1];
  const elapsed = last && typeof last.at === 'number' ? Math.max(0, last.at - challengeStart(meta, player)) : null;
  return { answered, total, finished: total > 0 && answered >= total, elapsed };
}

/** Tout le monde a-t-il terminé ? (participants non retirés qui jouent le défi ; au moins un). */
export function challengeAllFinished({ meta, players, answers }) {
  const playing = Object.entries(players ?? {}).filter(([, p]) => p?.name && !p.removed && (p.quota ?? 0) > 0);
  return playing.length > 0 && playing.every(([uid, player]) => challengeProgress({ meta, player, answers, uid }).finished);
}

/**
 * Classement d'un défi : points décroissants, puis cartes répondues décroissantes, puis temps croissant
 * (le chrono départage les ex aequo). Seuls des participants à égalité parfaite partagent un rang.
 * Une carte sans réponse (partie terminée avant la fin) compte comme fausse.
 * Renvoie [{ uid, rank, points, percent, right, partial, wrong, answered, total, elapsed, finished }].
 */
export function challengeRanking({ meta, players, answers, cardsById }) {
  const total = asList(meta?.challengeCards).length;
  const rows = [];
  for (const [uid, player] of Object.entries(players ?? {})) {
    if (!player?.name || !(player.quota > 0)) continue;
    const progress = challengeProgress({ meta, player, answers, uid });
    if (player.removed && !progress.answered) continue;
    const score = playerScores(challengeResults({ cardIds: meta.challengeCards, answers, cardsById, onlyUid: uid }))[uid]
      ?? { points: 0, right: 0, partial: 0, wrong: 0 };
    const unanswered = Math.max(0, total - progress.answered);
    rows.push({
      uid,
      points: score.points,
      percent: total ? Math.round((score.points / total) * 1000) / 10 : null,
      right: score.right,
      partial: score.partial,
      wrong: score.wrong + unanswered,
      answered: progress.answered,
      total,
      elapsed: progress.elapsed,
      finished: progress.finished,
    });
  }
  const time = (row) => (row.elapsed === null ? Infinity : row.elapsed);
  rows.sort((a, b) => b.points - a.points || b.answered - a.answered || time(a) - time(b));
  rows.forEach((row, index) => {
    const previous = rows[index - 1];
    row.rank = previous && previous.points === row.points && previous.answered === row.answered && time(previous) === time(row)
      ? previous.rank : index + 1;
  });
  return rows;
}

/** Podium d'un défi : les trois premiers rangs du classement ; ex aequo parfaits sur la même marche. */
export function challengePodium(ranking) {
  const steps = [];
  for (const row of ranking) {
    if (row.rank > 3) break;
    const step = steps.find((s) => s.rank === row.rank);
    if (step) step.rows.push(row); else steps.push({ rank: row.rank, rows: [row] });
  }
  return steps;
}

/** Score d'équipe d'un défi : points de tous sur toutes les cartes dues (les cartes sans réponse comptent zéro). */
export function challengeTeamScore(ranking) {
  const points = ranking.reduce((sum, row) => sum + row.points, 0);
  const count = ranking.reduce((sum, row) => sum + row.total, 0);
  const sum = (key) => ranking.reduce((acc, row) => acc + row[key], 0);
  return {
    count, points, right: sum('right'), partial: sum('partial'), wrong: sum('wrong'),
    percent: count ? Math.round((points / count) * 100) : null,
  };
}

/**
 * Bilan carte par carte d'un défi : pour chaque carte, combien l'ont réussie parmi ceux qui ont répondu, et les
 * réponses données. Les cartes les moins réussies d'abord (à égalité, dans l'ordre du défi).
 */
export function challengeCardStats({ meta, answers, cardsById }) {
  const ids = asList(meta?.challengeCards);
  const stats = ids.map((cardId, index) => ({ cardId, index, card: cardsById[cardId], answered: 0, points: 0, right: 0, regions: {} }));
  for (const uid of Object.keys(answers ?? {})) {
    challengeAnswers(answers, uid).forEach((answer, index) => {
      const stat = stats[index];
      if (!stat?.card || !answer?.region) return;
      const v = verdict(answer.region, stat.card.answer);
      stat.answered += 1;
      stat.points += VERDICT_POINTS[v];
      if (v === 'right') stat.right += 1;
      stat.regions[answer.region] = (stat.regions[answer.region] ?? 0) + 1;
    });
  }
  return stats
    .filter((stat) => stat.card)
    .map((stat) => ({ ...stat, percent: stat.answered ? Math.round((stat.points / stat.answered) * 100) : null }))
    .sort((a, b) => (a.percent ?? 101) - (b.percent ?? 101) || a.index - b.index);
}

/** Durée lisible : « 2 min 05 s », « 48 s », « 48,3 s » sous la minute si `tenths`. */
export function formatDuration(ms, { tenths = false } = {}) {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '–';
  if (ms < 60000) {
    const s = tenths ? Math.floor(ms / 100) / 10 : Math.floor(ms / 1000);
    return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(s)} s`;
  }
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)} min ${String(total % 60).padStart(2, '0')} s`;
}
