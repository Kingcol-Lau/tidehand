// The duel itself, as a plain mutable state object plus the moves
// that advance it. Rendering and sound only read this state (and the
// animation stamps left inside it); every rule — dealing, countering,
// the tide shifting after each play, combos, relic drafts, medals,
// the championship and the longer ladder behind it — resolves here.
import {
  buildDeck,
  suitThatBeats,
  counters,
  tideCost,
  RELICS,
  RIVALS,
  MEDALS,
  comboById,
  tableRule,
  finishById,
} from './cards.js';
import { chooseIntent } from './ai.js';

export const LADDER_LENGTH = RIVALS.length;
export const CHAMPION_BOUT = 5;

// The calendar date doubles as the seed, so everyone who opens the
// daily tide on the same day is dealt the same ladder.
export function dailySeed(date = new Date()) {
  const yearPart = date.getFullYear() * 10000;
  const monthPart = (date.getMonth() + 1) * 100;
  return yearPart + monthPart + date.getDate();
}

// Small deterministic generator: a seed fully decides a run, which is
// what makes replays and balance simulations reproducible.
export function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let scramble = Math.imul(state ^ (state >>> 15), 1 | state);
    scramble = (scramble + Math.imul(scramble ^ (scramble >>> 7), 61 | scramble)) ^ scramble;
    return ((scramble ^ (scramble >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(deck, rng) {
  const pile = deck.slice();
  for (let slot = pile.length - 1; slot > 0; slot -= 1) {
    const swapWith = Math.floor(rng() * (slot + 1));
    const held = pile[slot];
    pile[slot] = pile[swapWith];
    pile[swapWith] = held;
  }
  return pile;
}

const blankStats = () => ({
  played: 0,
  counters: 0,
  tidePlays: 0,
  damage: 0,
  boutsWon: 0,
  combos: 0,
  flawlessBouts: 0,
  crowns: 0,
  aces: 0,
  maxTurnDamage: 0,
});

export function newGame(seed = 20261218) {
  const g = {};
  g.screen = 'title';
  g.seed = seed;
  g.rng = mulberry32(seed);
  g.bout = 0;
  g.score = 0;
  g.turn = 1;
  g.player = { hp: 30, maxHp: 30, block: 0, energy: 3, hand: [], deck: [], discard: [] };
  g.rival = null;
  g.tide = 'ember';
  g.intent = null;
  g.countered = false;
  g.relics = [];
  g.draft = [];
  g.log = [];
  g.floaters = [];
  g.particles = [];
  g.cardsPlayedThisTurn = 0;
  g.kettleUsed = false;
  g.tutorialStep = 0;
  g.message = '';
  g.shake = 0;
  g.time = 0;
  g.muted = false;
  g.anims = [];
  g.tideAnim = null;
  g.hitFlash = { rival: 0, player: 0 };
  g.bannerPulse = 0;
  g.intentAnim = 0;
  g.turnAnim = 0;
  g.dealAnim = 0;
  g.screenAnim = 0;
  g.energyPulse = 0;
  g.hpGhost = { rival: 0, player: 30 };
  g.shakeX = 0;
  g.shakeY = 0;
  // Per-turn combo bookkeeping; lastCombo is the renderer's banner cue.
  g.lastCombo = null;
  g.comboLog = [];
  g.suitsPlayedThisTurn = [];
  g.countersThisTurn = 0;
  g.tidePlaysThisTurn = 0;
  g.combosThisTurn = [];
  g.turnDamage = 0;
  g.tookDamageThisBout = false;
  g.boutStartHp = 30;
  g.lanternUsed = false;
  g.champion = false;
  g.continuedLadder = false;
  g.trueEnding = false;
  g.stats = blankStats();
  return g;
}

export function hasRelic(g, id) {
  return g.relics.some((relic) => relic.id === id);
}

// Effect budgets. Chained plays spawn plenty of decoration; trimming
// the oldest entries keeps the frame cost flat no matter what.
export const FX_CAPS = { particles: 220, floaters: 14, anims: 8 };

function trimTo(list, cap) {
  if (list.length > cap) list.splice(0, list.length - cap);
}

export function addFloater(g, floater) {
  g.floaters.push({ age: 0, delay: 0, ...floater });
  trimTo(g.floaters, FX_CAPS.floaters);
}

// Medals come from tracked statistics only — the interface never
// grants one directly.
export function earnedMedals(g) {
  const tally = g.stats;
  const qualified = {
    firstblood: tally.boutsWon >= 1,
    champion: g.champion || tally.boutsWon >= 6,
    trueladder: g.trueEnding,
    counter10: tally.counters >= 10,
    counter25: tally.counters >= 25,
    tide20: tally.tidePlays >= 20,
    tide50: tally.tidePlays >= 50,
    flawless: tally.flawlessBouts >= 1,
    combo5: tally.combos >= 5,
    combo15: tally.combos >= 15,
    damage300: tally.damage >= 300,
    crown3: tally.crowns >= 3,
    ace5: tally.aces >= 5,
    damage500: tally.damage >= 500,
    combo25: tally.combos >= 25,
    counter40: tally.counters >= 40,
    tide80: tally.tidePlays >= 80,
    heavy40: tally.maxTurnDamage >= 40,
  };
  return MEDALS.filter((medal) => qualified[medal.id]);
}

// Credit a combo, remember it for the banner and float its name.
// Patterns flagged oncePerTurn cannot pay out twice in one turn.
function announceCombo(g, id, opts = {}) {
  const combo = comboById(id);
  if (!combo) return false;
  if (opts.oncePerTurn && g.combosThisTurn.includes(id)) return false;
  g.combosThisTurn.push(id);
  g.stats.combos += 1;
  g.lastCombo = { name: combo.name, text: combo.text, at: g.time || 0 };
  g.comboLog.push(combo.name);
  const anchorX = opts.x ?? 640;
  const anchorY = opts.y ?? 300;
  const tint = opts.color || '#ffe66d';
  addFloater(g, {
    text: `${combo.name}!`,
    x: anchorX,
    y: anchorY,
    life: 1.7,
    color: tint,
    big: true,
    delay: opts.delay ?? 0.34,
  });
  burst(g, anchorX, anchorY + 30, tint, 18);
  return true;
}

// A visible current under the banner whenever the tide changes hands.
function tideCurrent(g, tint) {
  for (let i = 0; i < 16; i += 1) {
    g.particles.push({
      x: 360 + g.rng() * 120,
      y: 84 + g.rng() * 22,
      vx: 420 + g.rng() * 260,
      vy: (g.rng() - 0.5) * 40,
      life: 0.55 + g.rng() * 0.3,
      color: tint,
      r: 2 + g.rng() * 3,
      grav: 0,
    });
  }
  trimTo(g.particles, FX_CAPS.particles);
}

function dealInto(g, who, count) {
  for (let i = 0; i < count; i += 1) {
    if (who.deck.length === 0) {
      who.deck = shuffle(who.discard, g.rng);
      who.discard = [];
    }
    if (who.deck.length) who.hand.push(who.deck.pop());
  }
}

const mend = (g, amount) => {
  g.player.hp = Math.min(g.player.maxHp, g.player.hp + amount);
};

export function startBout(g) {
  const spec = RIVALS[Math.min(g.bout, RIVALS.length - 1)];
  g.rival = {
    ...spec,
    maxHp: spec.hp,
    block: 0,
    energy: 3,
    hand: [],
    deck: shuffle(buildDeck(), g.rng),
    discard: [],
  };
  g.player.deck = shuffle(buildDeck(), g.rng);
  // Rarer finishes are shuffled into the player's deck as the ladder
  // climbs: gilded copies early on, prismatic ones near the top.
  for (const card of g.player.deck) {
    const roll = g.rng();
    if (g.bout >= 9 && roll < 0.02) card.finish = 'voidtide';
    else if (g.bout >= 7 && roll < 0.05) card.finish = 'solar';
    else if (g.bout >= 6 && roll < 0.08) card.finish = 'abyssal';
    else if (g.bout >= 5 && roll < 0.12) card.finish = 'prismatic';
    else if (g.bout >= 2 && roll < 0.30) card.finish = 'gilded';
    else card.finish = 'plain';
  }
  g.player.discard = [];
  g.player.hand = [];
  g.player.block = (hasRelic(g, 'emberward') ? 8 : 0) + (hasRelic(g, 'kelpwrap') ? 12 : 0);
  if (hasRelic(g, 'harborbell')) mend(g, 4);
  if (hasRelic(g, 'moonmilk')) mend(g, 6);
  g.tookDamageThisBout = false;
  g.boutStartHp = g.player.hp;
  g.tide = ['ember', 'wave', 'leaf', 'star'][g.bout % 4];
  g.turn = 1;
  g.screen = 'battle';
  g.screenAnim = 0;
  g.hpGhost.rival = spec.hp;
  g.hpGhost.player = g.player.hp;
  dealInto(g, g.rival, 5);
  startPlayerTurn(g, true);
  g.message = `${spec.name} — ${spec.title}. Read the intent card, then counter its suit!`;
  return g;
}

export function startPlayerTurn(g, first = false) {
  const hero = g.player;
  hero.discard.push(...hero.hand);
  hero.hand = [];
  hero.energy = 3 + (hasRelic(g, 'secondwind') ? 1 : 0) + (first && hasRelic(g, 'brasslung') ? 2 : 0);
  hero.block = first ? hero.block : 0;
  g.cardsPlayedThisTurn = 0;
  g.countered = false;
  g.kettleUsed = false;
  g.suitsPlayedThisTurn = [];
  g.countersThisTurn = 0;
  g.tidePlaysThisTurn = 0;
  g.combosThisTurn = [];
  g.turnDamage = 0;
  g.lastSuitThisTurn = null;
  if (!first && hasRelic(g, 'saltward')) hero.block += 3;
  dealInto(g, hero, (hasRelic(g, 'deeppocket') ? 6 : 5) + (hasRelic(g, 'seconddeal') ? 1 : 0));
  g.intent = chooseIntent(g);
  g.intentAnim = 0;
  g.dealAnim = 0;
  g.turnAnim = 0;
  g.energyPulse = 1;
}

export function cardCost(g, card) {
  const freeOpener = hasRelic(g, 'goldenhand') && g.cardsPlayedThisTurn === 0;
  if (freeOpener) return 0;
  const light = hasRelic(g, 'lightfingers') && card.rank <= 3 ? 1 : 0;
  return Math.max(0, tideCost(card, g.tide) - light);
}

export function tideBonus(g) {
  const houseBonus = tableRule(g.bout).tideBonus;
  return hasRelic(g, 'tideglass') ? houseBonus + 3 : houseBonus;
}

export function cardPower(g, card) {
  let strength = card.power + finishById(card.finish).bonus;
  if (hasRelic(g, 'stormdeck')) strength += 1;
  if (card.suit === g.tide) {
    strength += tideBonus(g);
    if (hasRelic(g, 'tideforge')) strength += 2;
    if (hasRelic(g, 'stormkettle') && !g.kettleUsed) strength += 3;
  }
  return strength;
}

// Block absorbs first; whatever leaks through moves the life total
// and leaves a floating number over whoever was hit.
function applyHit(g, target, amount, label) {
  const absorbed = Math.min(target.block, amount);
  target.block -= absorbed;
  const through = amount - absorbed;
  target.hp -= through;
  if (target === g.player && through > 0) g.tookDamageThisBout = true;
  const rivalSide = target === g.rival;
  addFloater(g, {
    text: label || `-${through}`,
    x: rivalSide ? 330 : 300,
    y: rivalSide ? 235 : 420,
    life: 1.4,
    color: rivalSide ? '#ffe66d' : '#ff5d5d',
    big: true,
  });
  if (absorbed > 0) {
    addFloater(g, {
      text: `⛨ -${absorbed}`,
      x: rivalSide ? 470 : 430,
      y: rivalSide ? 205 : 392,
      life: 1.1,
      color: '#bfe9ff',
      delay: 0.08,
    });
  }
  return through;
}

// Hand the tide to whichever suit beats the one just played, with the
// banner animation and particle current to show the handover.
function shiftTide(g, playedSuit, tint) {
  const incoming = suitThatBeats(playedSuit);
  g.tideAnim = { from: g.tide, to: incoming, t: 0, dur: 0.8 };
  g.tide = incoming;
  g.bannerPulse = 1;
  tideCurrent(g, tint);
}

export function playCard(g, index) {
  if (g.screen !== 'battle') return { ok: false, reason: 'not-battle' };
  const hero = g.player;
  const card = hero.hand[index];
  if (!card) return { ok: false, reason: 'no-card' };
  const cost = cardCost(g, card);
  if (cost > hero.energy) {
    g.message = 'Not enough energy — end the turn (E).';
    return { ok: false, reason: 'energy' };
  }

  hero.energy -= cost;
  hero.hand.splice(index, 1);
  hero.discard.push(card);
  g.cardsPlayedThisTurn += 1;
  g.stats.played += 1;
  if (card.rank === 12) g.stats.crowns += 1;
  if (card.rank === 1) g.stats.aces += 1;

  const rodeTide = card.suit === g.tide;
  const answersIntent = !!(g.intent && counters(card.suit, g.intent.suit));
  const countersBefore = g.stats.counters;
  if (rodeTide && hasRelic(g, 'stormkettle')) g.kettleUsed = true;
  if (rodeTide) {
    g.stats.tidePlays += 1;
    g.tidePlaysThisTurn += 1;
  }
  if (answersIntent) g.countersThisTurn += 1;
  const sameSuitStreak = g.lastSuitThisTurn === card.suit;
  g.lastSuitThisTurn = card.suit;
  if (!g.suitsPlayedThisTurn.includes(card.suit)) {
    g.suitsPlayedThisTurn.push(card.suit);
  }

  // A card that rides the tide and answers the intent at once breaks
  // the table open; the bonus folds into the hit so every readout
  // (damage, score, floater) tells the same story.
  const brokeTide = rodeTide && answersIntent;
  const power = cardPower(g, card) + (brokeTide ? comboById('tidebreak').bonus : 0);
  const dealt = applyHit(g, g.rival, power, `-${power}`);
  g.stats.damage += dealt;
  g.score += dealt * 10;
  g.turnDamage += dealt;
  g.stats.maxTurnDamage = Math.max(g.stats.maxTurnDamage, g.turnDamage);

  if (answersIntent && !g.countered) {
    g.countered = true;
    g.stats.counters += 1;
    g.score += 150;
    addFloater(g, {
      text: 'COUNTERED!',
      x: 640,
      y: 368,
      life: 1.6,
      color: '#7CFC98',
      big: true,
      delay: 0.18,
    });
    if (hasRelic(g, 'bloodtide')) mend(g, 2);
    if (hasRelic(g, 'glasscompass')) dealInto(g, hero, 1);
    if (hasRelic(g, 'counterbell')) g.score += 150;
  }
  const counteredNow = g.stats.counters > countersBefore;

  switch (card.effect.kind) {
    case 'draw':
      dealInto(g, hero, 1);
      addFloater(g, { text: '+1 CARD', x: 250, y: 470, life: 1.0, color: '#bfe9ff', delay: 0.25 });
      break;
    case 'block':
      hero.block += card.rank;
      addFloater(g, { text: `⛨ +${card.rank}`, x: 389, y: 360, life: 1.0, color: '#bfe9ff', delay: 0.25 });
      break;
    case 'heal':
      mend(g, 6);
      addFloater(g, { text: '+6 ♥', x: 250, y: 300, life: 1.1, color: '#7CFC98', delay: 0.25 });
      burst(g, 250, 330, '#7CFC98', 10);
      break;
    case 'energy':
      hero.energy += 1;
      g.energyPulse = 1;
      addFloater(g, { text: '+1 ⚡', x: 250, y: 368, life: 1.0, color: '#ffe66d', delay: 0.25 });
      break;
    default:
      break;
  }

  // Ordered-play patterns, checked in a fixed order so simultaneous
  // payoffs stack their banners predictably.
  const combos = [];
  const rivalStanding = g.rival.hp > 0;
  if (brokeTide && announceCombo(g, 'tidebreak', { x: 640, y: 285, color: '#ffe66d' })) {
    combos.push('TIDEBREAK');
  }
  if (answersIntent && card.rank <= 3 &&
      announceCombo(g, 'perfectread', { x: 900, y: 300, color: '#7CFC98', delay: 0.42 })) {
    g.score += comboById('perfectread').score;
    combos.push('PERFECT READ');
  }
  if (rivalStanding && rodeTide && card.rank === 1 &&
      announceCombo(g, 'aceundertow', { x: 380, y: 300, color: '#bfe9ff', delay: 0.42 })) {
    dealInto(g, hero, comboById('aceundertow').draw);
    combos.push('ACE UNDERTOW');
  }
  if (rivalStanding && g.countersThisTurn >= 2 &&
      announceCombo(g, 'counterchain', { x: 640, y: 330, color: '#7CFC98', delay: 0.5, oncePerTurn: true })) {
    hero.block += comboById('counterchain').block;
    mend(g, comboById('counterchain').heal);
    combos.push('COUNTER CHAIN');
  }
  if (rivalStanding && g.tidePlaysThisTurn >= 3 &&
      announceCombo(g, 'tripletide', { x: 640, y: 255, color: '#35b6ff', delay: 0.5, oncePerTurn: true })) {
    hero.block += comboById('tripletide').block;
    combos.push('TRIPLE TIDE');
  }
  if (rivalStanding && g.suitsPlayedThisTurn.length === 3 &&
      announceCombo(g, 'fullcycle', { x: 640, y: 300, color: '#b78cff', delay: 0.58, oncePerTurn: true })) {
    dealInto(g, hero, comboById('fullcycle').draw);
    combos.push('FULL CYCLE');
  }
  if (rivalStanding && g.suitsPlayedThisTurn.length >= 4 &&
      announceCombo(g, 'fourwinds', { x: 640, y: 270, color: '#ffd166', delay: 0.66, oncePerTurn: true })) {
    dealInto(g, hero, comboById('fourwinds').draw);
    g.score += comboById('fourwinds').score;
    combos.push('FOUR WINDS');
  }
  if (rivalStanding && g.turnDamage >= 30 &&
      announceCombo(g, 'heavyturn', { x: 640, y: 225, color: '#ff9f1c', delay: 0.7, oncePerTurn: true })) {
    g.score += comboById('heavyturn').score;
    combos.push('HEAVY TURN');
  }
  if (rivalStanding && g.cardsPlayedThisTurn >= 4 &&
      announceCombo(g, 'longhand', { x: 380, y: 255, color: '#bfe9ff', delay: 0.74, oncePerTurn: true })) {
    dealInto(g, hero, comboById('longhand').draw);
    combos.push('LONG HAND');
  }
  if (answersIntent && card.rank === 12 &&
      announceCombo(g, 'crowncounter', { x: 900, y: 255, color: '#ffd700', delay: 0.78 })) {
    mend(g, comboById('crowncounter').heal);
    combos.push('CROWN COUNTER');
  }
  if (rivalStanding && sameSuitStreak &&
      announceCombo(g, 'samewave', { x: 640, y: 330, color: '#35b6ff', delay: 0.82, oncePerTurn: true })) {
    hero.block += comboById('samewave').block;
    combos.push('SAME WAVE');
  }
  if (!rivalStanding && card.rank === 12 &&
      announceCombo(g, 'crownfall', { x: 640, y: 240, color: '#ffd700', delay: 0.4 })) {
    g.score += comboById('crownfall').score;
    combos.push('CROWN FALL');
  }

  g.anims.push({
    kind: 'play',
    card,
    power,
    t: 0,
    delay: 0,
    dur: 0.5,
    fromX: 300 + index * 160,
    fromY: 560,
    toX: 360,
    toY: 215,
  });
  trimTo(g.anims, FX_CAPS.anims);
  g.hitFlash.rival = 0.55;

  // The tide always feeds the suit that beats yours — unless an
  // anchor relic holds it in place for a tide play.
  if (!(rodeTide && hasRelic(g, 'tideanchor'))) {
    shiftTide(g, card.suit, card.color);
  }
  g.message = `${card.name} hits for ${power}. Tide now feeds ${g.tide.toUpperCase()}.`;
  g.shake = Math.min(11, 3 + power / 3);
  g.shakeX = 1;
  g.shakeY = 0.35;
  burst(g, 360, 215, card.color, counteredNow ? 34 : 20);
  if (g.rival.hp <= 0) winBout(g);

  return {
    ok: true,
    power,
    dealt,
    suit: card.suit,
    effect: card.effect.kind,
    countered: counteredNow,
    wasTide: rodeTide,
    combos,
  };
}

export function endTurn(g) {
  if (g.screen !== 'battle') return { ok: false };
  const intent = g.intent;
  if (intent) {
    let power = intent.power + g.bout * 2;
    if (intent.suit === g.tide) power += tableRule(g.bout).tideBonus;
    if (g.countered) {
      const cut = hasRelic(g, 'sharpeye') ? 0.25 : tableRule(g.bout).counterCut;
      power = Math.ceil(power * cut);
    }
    const slot = g.rival.hand.indexOf(intent);
    if (slot >= 0) {
      g.rival.hand.splice(slot, 1);
      g.rival.discard.push(intent);
    }
    g.anims.push({
      kind: 'intent', card: intent, power, t: 0, delay: 0.12, dur: 0.55,
      fromX: 640, fromY: 250, toX: 280, toY: 350,
    });
    g.hitFlash.player = 0.55;
    g.shake = Math.min(10, 3 + power / 3);
    g.shakeX = 0.4;
    g.shakeY = 1;
    applyHit(g, g.player, power, `-${power}`);
    g.message = `${g.rival.name} plays ${intent.name} for ${power}${g.countered ? ' (countered!)' : ''}.`;
    shiftTide(g, intent.suit, intent.color);
    burst(g, 280, 350, intent.color, 16);

    // Past the first table the rival chains a second, weaker card —
    // a visible skill gradient rather than a hidden stat bump.
    if (g.bout >= 1 && g.rival.hand.length > 0 && g.player.hp > 0) {
      const followUp = g.rival.hand.reduce(
        (best, candidate) => (candidate.power > best.power ? candidate : best),
      );
      g.rival.hand.splice(g.rival.hand.indexOf(followUp), 1);
      g.rival.discard.push(followUp);
      const followPower =
        Math.ceil(followUp.power * 0.6) + (followUp.suit === g.tide ? 2 : 0);
      g.anims.push({
        kind: 'intent', card: followUp, power: followPower, t: 0, delay: 0.55,
        dur: 0.5, fromX: 1030, fromY: 190, toX: 280, toY: 350,
      });
      applyHit(g, g.player, followPower, `-${followPower}`);
      burst(g, 280, 350, followUp.color, 12);
      const incoming = suitThatBeats(followUp.suit);
      g.tideAnim = { from: g.tide, to: incoming, t: 0, dur: 0.8 };
      g.tide = incoming;
      g.bannerPulse = 1;
    }
  }

  if (g.player.hp <= 0) {
    if (hasRelic(g, 'lastlantern') && !g.lanternUsed) {
      g.lanternUsed = true;
      g.player.hp = 1;
      addFloater(g, {
        text: 'LAST LANTERN!', x: 640, y: 360, life: 1.8, color: '#ffe66d', big: true,
      });
    } else {
      g.screen = 'loss';
      g.screenAnim = 0;
      g.medals = earnedMedals(g);
      g.score += g.stats.boutsWon * 500;
      return { ok: true, loss: true, intentPower: intent ? intent.power : 0 };
    }
  }

  dealInto(g, g.rival, 1);
  g.turn += 1;
  startPlayerTurn(g);
  return { ok: true, intentPower: intent ? intent.power : 0 };
}

function celebrate(g) {
  const tints = ['#ffe66d', '#7CFC98', '#35b6ff'];
  tints.forEach((tint, i) => burst(g, 340 + i * 300, 200, tint, 36));
}

function offerDraft(g) {
  const unowned = RELICS.filter((relic) => !hasRelic(g, relic.id));
  g.draft = shuffle(unowned, g.rng).slice(0, 3);
  g.screen = 'draft';
}

export function winBout(g) {
  g.stats.boutsWon += 1;
  if (!g.tookDamageThisBout) g.stats.flawlessBouts += 1;
  g.score += 500 + g.player.hp * 20;
  g.screenAnim = 0;

  if (g.bout >= LADDER_LENGTH - 1) {
    // The last name on the ladder: the run's true ending.
    g.trueEnding = true;
    g.score += 1000;
    g.screen = 'win';
    g.medals = earnedMedals(g);
    celebrate(g);
    return;
  }
  if (g.bout >= CHAMPION_BOUT && !g.continuedLadder) {
    // Title taken. The win screen comes first; climbing further is
    // an explicit choice that reopens the draft flow.
    g.champion = true;
    g.screen = 'win';
    g.medals = earnedMedals(g);
    celebrate(g);
    return;
  }
  offerDraft(g);
  burst(g, 640, 180, '#ffe66d', 28);
}

// Keep climbing past the championship: same draft, then bout six.
export function continueLadder(g) {
  if (g.screen !== 'win' || g.trueEnding || g.bout !== CHAMPION_BOUT) {
    return { ok: false };
  }
  g.continuedLadder = true;
  offerDraft(g);
  g.screenAnim = 0;
  g.message = 'The ladder continues — Vex Marlowe is waiting.';
  burst(g, 640, 180, '#ffe66d', 28);
  return { ok: true, nextBout: g.bout + 1, nextRival: RIVALS[g.bout + 1].name };
}

export function pickRelic(g, index) {
  const relic = g.draft[index];
  if (!relic) return { ok: false };
  g.relics.push(relic);
  if (relic.id === 'giantheart') {
    g.player.maxHp += 12;
    mend(g, 12);
  }
  if (relic.id === 'ironheart') {
    g.player.maxHp += 8;
    mend(g, 8);
  }
  g.bout += 1;
  mend(g, tableRule(g.bout).healBetween);
  startBout(g);
  return { ok: true, relic };
}

export function burst(g, x, y, color, n) {
  for (let i = 0; i < n; i += 1) {
    const angle = g.rng() * Math.PI * 2;
    const speed = 60 + g.rng() * 220;
    g.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      life: 0.7 + g.rng() * 0.5,
      color,
      r: 2 + g.rng() * 4,
      grav: 320,
    });
  }
  trimTo(g.particles, FX_CAPS.particles);
}

const approach = (value, step) => Math.min(1, (value || 0) + step);
const decay = (value, step) => Math.max(0, (value || 0) - step);

// Advance every cosmetic clock: card flights, banner pulses, ghost
// life bars trailing the real totals, floaters and particles.
export function tick(g, dt) {
  g.time += dt;

  for (const anim of g.anims) anim.t += dt;
  g.anims = g.anims.filter((anim) => anim.t < (anim.delay || 0) + anim.dur);

  if (g.tideAnim) {
    g.tideAnim.t += dt;
    if (g.tideAnim.t >= g.tideAnim.dur) g.tideAnim = null;
  }

  g.intentAnim = approach(g.intentAnim, dt / 0.45);
  g.turnAnim = approach(g.turnAnim, dt / 0.9);
  g.dealAnim = approach(g.dealAnim, dt / 0.55);
  g.screenAnim = approach(g.screenAnim, dt / 0.8);
  g.energyPulse = decay(g.energyPulse, dt * 2.2);
  g.hitFlash.rival = decay(g.hitFlash.rival, dt);
  g.hitFlash.player = decay(g.hitFlash.player, dt);
  g.bannerPulse = decay(g.bannerPulse, dt * 1.6);

  g.shake *= Math.exp(-dt * 7);
  if (g.shake < 0.05) g.shake = 0;

  const ghostStep = Math.min(1, dt * 3.2);
  if (g.rival) {
    g.hpGhost.rival += (Math.max(0, g.rival.hp) - g.hpGhost.rival) * ghostStep;
  }
  g.hpGhost.player += (Math.max(0, g.player.hp) - g.hpGhost.player) * ghostStep;

  for (const floater of g.floaters) {
    let remaining = dt;
    if (floater.delay > 0) {
      const consumed = Math.min(floater.delay, dt);
      floater.delay -= consumed;
      remaining -= consumed;
    }
    if (remaining <= 0) continue;
    floater.age = (floater.age || 0) + remaining;
    floater.life -= remaining;
    floater.y -= remaining * (floater.big ? 34 : 46);
  }
  g.floaters = g.floaters.filter((floater) => floater.life > 0);

  for (const mote of g.particles) {
    mote.life -= dt;
    mote.x += mote.vx * dt;
    mote.y += mote.vy * dt;
    mote.vy += (mote.grav === undefined ? 320 : mote.grav) * dt;
    mote.vx *= Math.exp(-dt * 1.4);
  }
  g.particles = g.particles.filter((mote) => mote.life > 0);
}
