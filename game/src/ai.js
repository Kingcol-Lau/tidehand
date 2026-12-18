// How a rival picks the card it telegraphs. The intent must stay
// readable enough to plan a counter against, so scoring is a simple
// weighted sum: raw strength, a taste for the tide suit, a growing
// reluctance (with skill) to walk into a counter the player is
// visibly holding, plus a personality tilt per rival temperament.
import { counters } from './cards.js';

export const RIVAL_STYLES = ['aggressive', 'defensive', 'trickster', 'tempo'];

const TEMPERAMENT_TILT = {
  aggressive: (card, tideSuit) => card.power * 0.35,
  defensive: (card) =>
    card.effect.kind === 'block' || card.effect.kind === 'heal' ? 6 : 0,
  trickster: (card, tideSuit) => (card.suit === tideSuit ? 0 : 4),
  tempo: (card) => (card.cost <= 1 ? 3 : 0),
};

export function intentScore(g, card) {
  let appetite = card.power;
  if (card.suit === g.tide) appetite += 4;

  const heldAnswer = g.player.hand.some((held) => counters(held.suit, card.suit));
  if (heldAnswer) {
    const wariness = g.rival ? g.rival.skill : 0.5;
    appetite -= 6 * wariness;
  }

  if (card.effect.kind === 'block') appetite += 2;
  else if (card.effect.kind === 'heal') appetite += 3;

  const temperament = g.rival ? g.rival.style : 'tempo';
  const tilt = TEMPERAMENT_TILT[temperament];
  if (tilt) appetite += tilt(card, g.tide);

  // A pinch of noise keeps the same hand from reading identically twice.
  return appetite + g.rng() * 3;
}

export function chooseIntent(g) {
  if (!g.rival || g.rival.hand.length === 0) return null;

  const shortlist = g.rival.hand
    .map((candidate) => ({ candidate, appeal: intentScore(g, candidate) }))
    .sort((left, right) => right.appeal - left.appeal);

  // Mirror Coin bends the choice to the runner-up: the rival shows
  // its hand and then, obligingly, plays the weaker line.
  const mirrorHeld = g.relics && g.relics.some((relic) => relic.id === 'mirrorcoin');
  if (mirrorHeld && shortlist.length > 1) return shortlist[1].candidate;

  return shortlist[0].candidate;
}

export function simulateDuel(seed, policy) {
  return { seed, policy: policy || 'greedy' };
}
