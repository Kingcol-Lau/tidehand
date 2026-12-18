// Static content for the tide-table duel. Everything a match can
// reference lives here as plain data: the four suits and who trumps
// whom, the named combo payoffs, medal definitions, card finishes,
// relics, the rival ladder and the house rule attached to each table.
// state.js supplies the behaviour; this module only describes pieces.

const suitRow = ([id, label, bright, shade, mark, prey]) => ({
  id,
  name: label,
  color: bright,
  dark: shade,
  glyph: mark,
  beats: prey,
});

export const SUITS = [
  ['ember', 'EMBER', '#ff7a2f', '#8a2d08', '▲', 'leaf'],
  ['leaf', 'LEAF', '#3ecf6e', '#0d5c2a', '●', 'star'],
  ['star', 'STAR', '#b78cff', '#4b2382', '★', 'wave'],
  ['wave', 'WAVE', '#35b6ff', '#0a4d7a', '◆', 'ember'],
].map(suitRow);

const comboRow = ([id, label, blurb, payoff]) => ({ id, name: label, text: blurb, ...payoff });

// Ordered-play rewards. state.js watches for each pattern while a card
// resolves, credits stats.combos and hands the renderer a banner entry.
export const COMBOS = [
  ['tidebreak', 'TIDEBREAK', 'A tide card that also counters hits for +3', { bonus: 3 }],
  ['fullcycle', 'FULL CYCLE', 'Play 3 different suits in one turn: draw 1', { draw: 1 }],
  ['counterchain', 'COUNTER CHAIN', 'Counter twice in one turn: +2 block, heal 2', { block: 2, heal: 2 }],
  ['crownfall', 'CROWN FALL', 'Finish a rival with a CROWN: +250 score', { score: 250 }],
  ['perfectread', 'PERFECT READ', 'Counter with rank 3 or lower: +100 score', { score: 100 }],
  ['tripletide', 'TRIPLE TIDE', 'Play 3 tide cards in one turn: +3 block', { block: 3 }],
  ['fourwinds', 'FOUR WINDS', 'Play all 4 suits in one turn: draw 1, +150 score', { draw: 1, score: 150 }],
  ['aceundertow', 'ACE UNDERTOW', 'Play a tide ACE: draw 1 extra card', { draw: 1 }],
  ['heavyturn', 'HEAVY TURN', 'Deal 30+ damage in one turn: +200 score', { score: 200 }],
  ['longhand', 'LONG HAND', 'Play 4 cards in one turn: draw 1', { draw: 1 }],
  ['crowncounter', 'CROWN COUNTER', 'Counter with a CROWN: heal 4', { heal: 4 }],
  ['samewave', 'SAME WAVE', 'Play 2 cards of one suit in a row: +2 block', { block: 2 }],
].map(comboRow);

export const comboById = (wanted) => COMBOS.find((entry) => entry.id === wanted);

const medalRow = ([id, label, blurb]) => ({ id, name: label, text: blurb });

// Achievements, evaluated against tracked run statistics in state.js.
export const MEDALS = [
  ['firstblood', 'First Blood', 'Win your first bout'],
  ['champion', 'Table Champion', 'Beat Captain Undertow (bout 6)'],
  ['trueladder', 'First Dealer Falls', 'Clear the full 12-rival ladder'],
  ['counter10', 'Read Them Cold', 'Counter 10 intents in one run'],
  ['counter25', 'Open Book', 'Counter 25 intents in one run'],
  ['tide20', 'Ride the Tide', 'Play 20 tide cards in one run'],
  ['tide50', 'Moonsea Native', 'Play 50 tide cards in one run'],
  ['flawless', 'Untouched', 'Win a bout without taking damage'],
  ['combo5', 'Combo Hand', 'Trigger 5 combos in one run'],
  ['combo15', 'Combo Artist', 'Trigger 15 combos in one run'],
  ['damage300', 'Heavy Table', 'Deal 300 damage in one run'],
  ['crown3', 'Crown Collector', 'Play 3 CROWN cards in one run'],
  ['ace5', 'Ace Hunter', 'Play 5 ACEs in one run'],
  ['damage500', 'Table Breaker', 'Deal 500 damage in one run'],
  ['combo25', 'Combo Sovereign', 'Trigger 25 combos in one run'],
  ['counter40', 'Mind Reader', 'Counter 40 intents in one run'],
  ['tide80', 'Living Current', 'Play 80 tide cards in one run'],
  ['heavy40', 'One-Turn Storm', 'Deal 40 damage in a single turn'],
].map(medalRow);

export const medalById = (wanted) => MEDALS.find((entry) => entry.id === wanted);

// One ladder per calendar day: the date becomes a YYYYMMDD seed, which
// gives a full year of distinct daily tides.
export const DAILY_TIDES = 365;

const finishRow = ([id, label, extra, rim]) => ({ id, name: label, bonus: extra, frame: rim });

// Every printed card also exists in five rarer finishes, so the 48 base
// cards become 288 forms. Upgraded copies enter the player's deck as
// the ladder climbs; the rim colour is what the face renderer paints.
export const FINISHES = [
  ['plain', 'Plain', 0, null],
  ['gilded', 'Gilded', 1, '#ffd700'],
  ['prismatic', 'Prismatic', 3, '#c77dff'],
  ['abyssal', 'Abyssal', 3, '#118ab2'],
  ['solar', 'Solar', 4, '#ff9f1c'],
  ['voidtide', 'Voidtide', 5, '#7209b7'],
].map(finishRow);

export const finishById = (wanted) =>
  FINISHES.find((entry) => entry.id === wanted) || FINISHES[0];

export const CARD_FORMS = 288;

export const suitById = (wanted) => SUITS.find((entry) => entry.id === wanted);

export const suitThatBeats = (victim) =>
  SUITS.find((entry) => entry.beats === victim).id;

export const RANK_NAMES = 'ACE 2 3 4 5 6 7 8 9 10 JACK CROWN'.split(' ');

const titleRun = (words) => words.split(' ');

export const CARD_TITLES = {
  ember: titleRun('Cinder Flint Ember Forge Blaze Pyre Torch Kiln Wildfire Magma Ashlord Sunheart'),
  leaf: titleRun('Seed Sprout Fern Briar Grove Thicket Canopy Rootwall Bloom Elderwood Thornqueen Worldtree'),
  star: titleRun('Spark Comet Meteor Nova Quasar Nebula Eclipse Zenith Supernova Voidlight Starforge Firstlight'),
  wave: titleRun('Droplet Ripple Current Tidepool Breaker Undertow Maelstrom Bastion Tsunami Deepcurrent Tidecaller Moonsea'),
};

// Riders printed on particular ranks; everything else is a plain hit.
export function cardEffect(rank) {
  switch (rank) {
    case 1:
      return { kind: 'draw', text: 'DRAW 1' };
    case 4:
    case 8:
      return { kind: 'block', text: `BLOCK ${rank}` };
    case 6:
    case 10:
      return { kind: 'energy', text: '+1 ENERGY' };
    case 12:
      return { kind: 'heal', text: 'HEAL 6' };
    default:
      return { kind: 'none', text: '' };
  }
}

export function makeCard(suitId, rank) {
  const family = suitById(suitId);
  const card = {};
  card.id = `${suitId}-${rank}`;
  card.suit = suitId;
  card.rank = rank;
  card.name = CARD_TITLES[suitId][rank - 1];
  card.cost = Math.max(1, Math.ceil(rank / 4));
  card.power = rank + 2;
  card.effect = cardEffect(rank);
  card.color = family.color;
  card.glyph = family.glyph;
  return card;
}

export function buildDeck() {
  const pile = [];
  for (const family of SUITS) {
    for (let rank = 1; rank <= 12; rank += 1) pile.push(makeCard(family.id, rank));
  }
  return pile;
}

// Playing with the tide shaves one energy off, never below free.
export function tideCost(card, tideSuit) {
  if (card.suit !== tideSuit) return card.cost;
  return Math.max(0, card.cost - 1);
}

export function tidePower(card, tideSuit) {
  const surge = card.suit === tideSuit ? 4 : 0;
  return card.power + surge;
}

export function counters(playedSuit, intentSuit) {
  return suitById(playedSuit).beats === intentSuit;
}

const relicRow = ([id, label, blurb]) => ({ id, name: label, text: blurb });

// Draft pool offered between bouts; each entry is checked by id in
// state.js wherever its rule bends a number.
export const RELICS = [
  ['tideglass', 'Tideglass', 'Tide bonus +3 more power'],
  ['deeppocket', 'Deep Pocket', 'Draw 6 cards each turn'],
  ['ironheart', 'Iron Heart', '+8 max life, heal 8'],
  ['secondwind', 'Second Wind', '+1 energy every turn'],
  ['sharpeye', 'Sharp Eye', 'Countering halves → quarters intent'],
  ['emberward', 'Ember Ward', 'Start each bout with 8 block'],
  ['goldenhand', 'Golden Hand', 'First card each turn costs 0'],
  ['bloodtide', 'Blood Tide', 'Heal 2 whenever you counter'],
  ['stormdeck', 'Storm Deck', 'All cards +1 power'],
  ['mirrorcoin', 'Mirror Coin', 'Rival intent shows 2 cards, plays weaker'],
  ['tideanchor', 'Tide Anchor', 'Tide stays when you play its suit'],
  ['lastlantern', 'Last Lantern', 'Survive lethal once at 1 life'],
  ['harborbell', 'Harbor Bell', 'Heal 4 at each bout start'],
  ['saltward', 'Salt Ward', 'Gain 3 block each turn'],
  ['glasscompass', 'Glass Compass', 'Countering also draws 1 card'],
  ['stormkettle', 'Storm Kettle', 'First tide card each turn +3 power'],
  ['brasslung', 'Brass Lung', '+2 energy on the first turn of each bout'],
  ['kelpwrap', 'Kelp Wrap', 'Start each bout with 12 block'],
  ['moonmilk', 'Moon Milk', 'Heal 6 at each bout start'],
  ['counterbell', 'Counter Bell', 'Countering scores +150 more'],
  ['tideforge', 'Tide Forge', 'Tide cards +2 power'],
  ['lightfingers', 'Light Fingers', 'Cards rank 3 or lower cost 1 less'],
  ['giantheart', 'Giant Heart', '+12 max life, heal 12'],
  ['seconddeal', 'Second Deal', 'Draw 1 extra card each turn'],
].map(relicRow);

const rivalRow = ([label, epithet, health, cunning, tint, temperament]) => ({
  name: label,
  title: epithet,
  hp: health,
  skill: cunning,
  hue: tint,
  style: temperament,
});

// The ladder: six championship tables, then six harder rematches for
// anyone who keeps climbing after taking the title.
export const RIVALS = [
  ['Pip the Dealer', 'First Table', 36, 0.2, '#ffd166', 'tempo'],
  ['Madame Ripple', 'Wave Reader', 44, 0.35, '#35b6ff', 'trickster'],
  ['Old Cinder', 'Forge Gambler', 52, 0.45, '#ff7a2f', 'aggressive'],
  ['Sister Fern', 'Grove Keeper', 58, 0.55, '#3ecf6e', 'defensive'],
  ['The Cartographer', 'Star Chartist', 68, 0.65, '#b78cff', 'trickster'],
  ['Captain Undertow', 'Deep Table', 78, 0.72, '#2ec4b6', 'aggressive'],
  ['Vex Marlowe', 'Mirror Shark', 54, 0.8, '#ef476f', 'trickster'],
  ['The Tide Widow', 'Final Table', 60, 0.9, '#f4f1de', 'defensive'],
  ['Grandmaster Sable', 'Champion', 67, 1.0, '#ffd700', 'aggressive'],
  ['Echo of Sable', 'Rematch', 74, 1.0, '#c0c0c0', 'trickster'],
  ['The House', 'House Rules', 81, 1.0, '#ffffff', 'defensive'],
  ['First Dealer', 'Origin', 90, 1.0, '#ffe29a', 'aggressive'],
].map(rivalRow);

export const TABLES = [
  'Sunlit Pier',
  'Ember Hall',
  'Fern Conservatory',
  'Star Observatory',
  'Moonsea Deck',
  'Golden Vault',
  'Brass Observatory',
  'Kelp Cathedral',
  'Ashen Casino',
  'Mirror Lagoon',
  'Storm Balcony',
  'Voidtide Vault',
];

const houseRow = ([label, blurb, surge, cut, mending]) => ({
  name: label,
  text: blurb,
  tideBonus: surge,
  counterCut: cut,
  healBetween: mending,
});

// One bent rule per table, printed on the felt so drafts can plan for it.
export const TABLE_RULES = [
  ['Sunlit Pier', 'Open table — no house rule', 4, 0.5, 6],
  ['Ember Hall', 'Hot felt: tide bonus +6', 6, 0.5, 6],
  ['Fern Conservatory', 'Soft moss: heal 10 between bouts', 4, 0.5, 10],
  ['Star Observatory', 'Clear sight: counters cut to 1/3', 4, 1 / 3, 6],
  ['Moonsea Deck', 'Spring tide: bonus +5, heal 4', 5, 0.5, 4],
  ['Golden Vault', 'House table: bonus +6, counters 1/3', 6, 1 / 3, 6],
  ['Brass Observatory', 'High lens: tide bonus +5, heal 8', 5, 0.5, 8],
  ['Kelp Cathedral', 'Still water: heal 12 between bouts', 4, 0.5, 12],
  ['Ashen Casino', 'Hot ash: tide bonus +7, heal 2', 7, 0.5, 2],
  ['Mirror Lagoon', 'Glass tide: counters cut to 1/4', 4, 0.25, 6],
  ['Storm Balcony', 'Crosswind: bonus +6, heal 8', 6, 0.5, 8],
  ['Voidtide Vault', 'Deep house: bonus +8, counters 1/3', 8, 1 / 3, 4],
].map(houseRow);

export function tableRule(bout) {
  const slot = ((bout % TABLE_RULES.length) + TABLE_RULES.length) % TABLE_RULES.length;
  return TABLE_RULES[slot];
}
