// TIDEHAND tests + balance simulation. Run: node tests/run.mjs
// Covers: catalogue, tide/counter rules, combos, medals, daily seed,
// the full 12-rival ladder, FX caps/timing, audio peaks, and a
// five-policy balance simulation (decisions matter, nothing dominates).
import { buildDeck, SUITS, counters, suitThatBeats, makeCard, RELICS, RIVALS, COMBOS, MEDALS, TABLE_RULES, tableRule } from '../game/src/cards.js';
import { newGame, startBout, playCard, endTurn, pickRelic, cardCost, cardPower, tick, FX_CAPS, burst, addFloater, continueLadder, earnedMedals, dailySeed } from '../game/src/state.js';
import { rarityOf } from '../game/src/art.js';
import { SFX_PEAK, SUIT_PITCH, sfx } from '../game/src/audio.js';
import { easeOutCubic, easeOutBack, easeInOut } from '../game/src/render.js';

let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; } else { fail++; console.log('FAIL', name); } }

// --- catalogue: 48 cards, 4 suits in a cycle, 16 relics, 12 rivals ---
const deck = buildDeck();
ok(deck.length === 48, '48 cards');
ok(new Set(deck.map((c) => c.id)).size === 48, 'unique cards');
ok(SUITS.length === 4 && RELICS.length === 24 && RIVALS.length === 12, '4 suits 24 relics 12 rivals');
for (const s of SUITS) ok(counters(suitThatBeats(s.id), s.id), `cycle beats ${s.id}`);
ok(COMBOS.length === 12, '12 named combos');
ok(MEDALS.length === 18, '18 medals');
ok(TABLE_RULES.length === 12 && tableRule(1).tideBonus === 6 && tableRule(3).counterCut < 0.5, 'table rules bend tide/counter');
ok(RIVALS.every((r) => r.style), 'every rival has a play style');

// --- deal + readable intent ---
let g = newGame(42); startBout(g);
ok(g.screen === 'battle' && g.player.hand.length === 5 && g.rival.hand.length === 5, 'hands dealt');
ok(g.intent && g.rival.hand.includes(g.intent), 'intent from rival hand');
ok(g.player.hp === 30 && g.rival.hp === RIVALS[0].hp, 'life totals');

// --- tide: cheaper + stronger, then feeds the suit that beats yours ---
g = newGame(7); startBout(g);
g.tide = 'ember'; g.player.energy = 3; g.intent = makeCard('star', 5);
g.player.hand = [makeCard('ember', 11)];
ok(cardCost(g, g.player.hand[0]) === 2, 'tide cost -1');
ok(cardPower(g, g.player.hand[0]) === 17, 'tide power +4');
const hpBefore = g.rival.hp;
const res = playCard(g, 0);
ok(res.ok && g.rival.hp === hpBefore - 17, 'damage dealt');
ok(g.tide === 'wave', 'tide feeds suit that beats yours (ember->wave)');

// --- counter halves the intent ---
g = newGame(9); startBout(g);
g.intent = makeCard('leaf', 10); // power 12, ember counters leaf
g.player.hand = [makeCard('ember', 2)]; g.player.energy = 3; g.tide = 'star';
playCard(g, 0);
ok(g.countered === true, 'counter flagged');
const php = g.player.hp;
endTurn(g);
ok(php - g.player.hp === 6, `countered intent halved (took ${php - g.player.hp})`);

// --- energy gate ---
g = newGame(11); startBout(g);
g.player.energy = 0; g.player.hand = [makeCard('star', 12)]; g.tide = 'ember';
ok(playCard(g, 0).ok === false, 'cannot play without energy');

// --- TIDEBREAK combo: tide card that also counters hits +3 harder ---
g = newGame(19); startBout(g);
g.tide = 'ember'; g.intent = makeCard('leaf', 10); // ember is tide AND counters leaf
g.player.hand = [makeCard('ember', 11)]; g.player.energy = 3;
const tbHp = g.rival.hp;
playCard(g, 0);
ok(tbHp - g.rival.hp === 20, `tidebreak +3 (17+3, dealt ${tbHp - g.rival.hp})`);
ok(g.stats.combos >= 1 && g.lastCombo, 'combo counted and named');

// --- win bout -> draft -> next bout; champion; loss ---
g = newGame(13); startBout(g);
g.rival.hp = 3; g.player.hand = [makeCard('ember', 12)]; g.player.energy = 3;
playCard(g, 0);
ok(g.screen === 'draft' && g.draft.length === 3, 'win -> draft 3 relics');
pickRelic(g, 0);
ok(g.screen === 'battle' && g.bout === 1 && g.relics.length === 1, 'relic picked, bout 2');
g.bout = 5; startBout(g); g.rival.hp = 2;
g.player.hand = [makeCard('wave', 9)]; g.player.energy = 3;
playCard(g, 0);
ok(g.screen === 'win', 'bout 6 win -> champion screen');

// --- keep climbing: all 12 rivals are real bouts, true ending at 12 ---
ok(continueLadder(g).ok && g.screen === 'draft', 'continueLadder opens relic draft');
pickRelic(g, 0);
ok(g.screen === 'battle' && g.bout === 6, 'draft leads to bout 7 vs Vex Marlowe');
ok(g.rival.hp === RIVALS[6].hp, 'bout 7 rival life from table');
g.bout = 11; startBout(g); g.rival.hp = 2;
g.player.hand = [makeCard('wave', 9)]; g.player.energy = 3;
playCard(g, 0);
ok(g.screen === 'win' && g.trueEnding === true, 'beating First Dealer -> true ending');

g = newGame(17); startBout(g);
g.player.hp = 2; g.intent = makeCard('ember', 12); g.countered = false;
endTurn(g);
ok(g.screen === 'loss', 'lethal intent -> loss screen');

// --- medals + daily seed ---
g = newGame(29); startBout(g);
g.stats.counters = 12; g.stats.tidePlays = 25; g.stats.combos = 6; g.stats.damage = 320;
const medals = earnedMedals(g);
ok(Array.isArray(medals) && medals.length >= 3, `medals earned from stats (${medals.length})`);
ok(dailySeed(new Date(2026, 11, 18)) === 20261218, 'daily seed is YYYYMMDD');
ok(dailySeed(new Date(2026, 11, 18)) === dailySeed(new Date(2026, 11, 18, 23, 59)), 'daily seed stable all day');
ok(dailySeed(new Date(2026, 11, 19)) !== dailySeed(new Date(2026, 11, 18)), 'daily seed rolls tomorrow');

// --- relic + table wiring ---
g = newGame(31); startBout(g);
g.relics.push(RELICS.find((r) => r.id === 'saltward'));
endTurn(g);
ok(g.player.block >= 3, 'salt ward grants block each turn');
g = newGame(37); g.bout = 1; startBout(g);
g.tide = 'ember'; g.player.hand = [makeCard('ember', 11)]; g.player.energy = 3;
ok(cardPower(g, g.player.hand[0]) === 19, 'Ember Hall tide bonus +6 (13+6)');

// --- animation storytelling hooks ---
ok(rarityOf(12).id === 'crown' && rarityOf(10).id === 'epic' && rarityOf(6).id === 'rare' && rarityOf(3).id === 'common', 'rarity tiers');
g = newGame(23); startBout(g);
g.player.hand = [makeCard('ember', 9)]; g.player.energy = 3; g.tide = 'ember';
playCard(g, 0);
ok(g.anims.length === 1 && g.anims[0].kind === 'play', 'play ghost animation queued');
ok(g.tideAnim && g.tideAnim.from === 'ember' && g.tideAnim.to === 'wave', 'tide shift animation queued');
ok(g.hitFlash.rival > 0, 'rival hit flash');
tick(g, 1.0);
ok(g.anims.length === 0 && g.tideAnim === null, 'animations expire on tick');

// --- FX timing + caps (dt-driven, 60/120Hz identical feel) ---
g = newGame(41); startBout(g);
ok(g.intentAnim === 0 && g.dealAnim === 0 && g.turnAnim === 0, 'intent/deal/turn anims arm on turn start');
for (let i = 0; i < 30; i++) tick(g, 1 / 60); // 0.5s at 60fps
ok(g.intentAnim >= 1 && g.dealAnim > 0.8 && g.turnAnim > 0.4, 'anim timers advance by dt (0.5s)');
for (let i = 0; i < 40; i++) burst(g, 640, 360, '#fff', 40);
ok(g.particles.length <= FX_CAPS.particles, `particle cap ${FX_CAPS.particles} holds under chain bursts`);
for (let i = 0; i < 30; i++) addFloater(g, { text: 'x', x: 0, y: 0, life: 1, color: '#fff' });
ok(g.floaters.length <= FX_CAPS.floaters, 'floater cap holds');
g.floaters = []; addFloater(g, { text: 'later', x: 0, y: 100, life: 1, color: '#fff', delay: 0.3 });
tick(g, 0.1);
ok(g.floaters[0].age === 0 && g.floaters[0].y === 100, 'delayed floater waits, does not drift early');
tick(g, 0.5);
ok(g.floaters[0].age > 0 && g.floaters[0].y < 100, 'floater rises after delay');
g.hpGhost.rival = g.rival.hp; g.rival.hp -= 10; tick(g, 0.016);
ok(g.hpGhost.rival > g.rival.hp, 'ghost HP trails real HP after hit');
for (let i = 0; i < 180; i++) tick(g, 1 / 60);
ok(Math.abs(g.hpGhost.rival - g.rival.hp) < 0.5, 'ghost HP converges in ~3s');
g.shake = 10; tick(g, 0.5);
ok(g.shake < 0.5, 'shake decays exponentially');
ok(easeOutCubic(0) === 0 && easeOutCubic(1) === 1 && easeOutCubic(0.5) > 0.5, 'easeOutCubic endpoints/fast start');
ok(easeOutBack(1) === 1 && easeOutBack(0.8) > 1, 'easeOutBack overshoots then settles');
ok(easeInOut(0) === 0 && easeInOut(1) === 1 && easeInOut(0.5) === 0.5, 'easeInOut symmetric');
g = newGame(43); g.bout = 2; startBout(g); endTurn(g);
ok(g.anims.some((a) => (a.delay || 0) > 0.3), 'rival second card flies in delayed, not instant');
ok(g.intentAnim === 0, 'new intent re-arms flip reveal after end turn');

// --- audio: peaks, pitches, safety without AudioContext ---
ok(Object.values(SFX_PEAK).every((v) => v <= 0.18), 'all sfx peaks <= 0.18 pre-master (no harsh stacking)');
ok(SFX_PEAK.hover <= 0.03 && SFX_PEAK.attack >= SFX_PEAK.hover * 4, 'hover tick far below impact thud');
ok(new Set(Object.values(SUIT_PITCH)).size === 4, 'four distinct suit pitches');
let audioSafe = true;
try { for (const n of Object.keys(SFX_PEAK)) { sfx(n, true); sfx(n, false); } sfx('suit', false, 'ember'); } catch (e) { audioSafe = false; }
ok(audioSafe, 'sfx() safe muted and without AudioContext (node)');

// --- balance: five policies, decisions matter, no dominant line ---
function policyTurn(g, policy, rng) {
  let guard = 0;
  while (g.screen === 'battle' && guard++ < 12) {
    let best = -1, bestScore = -1e9;
    g.player.hand.forEach((card, i) => {
      if (cardCost(g, card) > g.player.energy) return;
      let sc = cardPower(g, card);
      if (policy === 'random') sc = rng() * 20;
      if (policy === 'greedy') { if (g.intent && counters(card.suit, g.intent.suit) && !g.countered) sc += 8; if (card.suit === g.tide) sc += 3; }
      if (policy === 'counter' && g.intent && counters(card.suit, g.intent.suit) && !g.countered) sc += 14;
      if (policy === 'tide' && card.suit === g.tide) sc += 10;
      if (policy === 'defensive') sc += (card.effect.kind === 'block' ? 12 : 0) + (card.effect.kind === 'heal' ? 10 : 0) - cardPower(g, card) * 0.3;
      if (sc > bestScore) { bestScore = sc; best = i; }
    });
    if (best < 0) break;
    playCard(g, best);
  }
  if (g.screen === 'battle') endTurn(g);
}
// --- v2 catalogue: 288 forms, 24 relics, 12 tables/combos, 18 medals ---
ok(tableRule(12).name === tableRule(0).name && tableRule(11).tideBonus === 8, '12 tables cycle with deep-house rule');
{
  const g = newGame(777); g.relics = RELICS.filter((r) => ['kelpwrap','moonmilk','brasslung','seconddeal'].includes(r.id));
  g.player.hp = 20; startBout(g);
  ok(g.player.block === 12 && g.player.hp === 26 && g.player.energy === 5 && g.player.hand.length === 6, 'new relics bend bout start');
}
{
  const g = newGame(778); startBout(g);
  g.player.energy = 9; g.intent = makeCard('leaf', 5);
  g.player.hand = [makeCard('ember', 12), makeCard('ember', 2)];
  const hpBefore = g.player.hp; g.player.hp = 20;
  playCard(g, 0); playCard(g, 0);
  ok(g.comboLog.includes('CROWN COUNTER') && g.comboLog.includes('SAME WAVE') && g.player.hp === 30, 'new combos fire');
}
const policyRates = {};
for (const policy of ['random', 'greedy', 'counter', 'tide', 'defensive']) {
  let champ = 0, bouts = 0; const N = 400;
  for (let seed = 1; seed <= N; seed++) {
    const game = newGame(seed * 104729 + policy.length);
    startBout(game);
    let steps = 0, rs = seed * 31 + 7;
    const rng = () => { rs = (rs * 1103515245 + 12345) % 2147483648; return rs / 2147483648; };
    while (game.screen !== 'win' && game.screen !== 'loss' && steps++ < 400) {
      if (game.screen === 'draft') pickRelic(game, policy === 'greedy' ? 0 : Math.floor(rng() * 3));
      else policyTurn(game, policy, rng);
    }
    if (game.screen === 'win') champ++;
    bouts += game.stats.boutsWon;
  }
  policyRates[policy] = champ / N;
  console.log(`balance: ${policy} champion ${champ}/${N} (${(100 * champ / N).toFixed(1)}%), avg bouts ${(bouts / N).toFixed(2)}/6`);
}
ok(policyRates.random < 0.10, 'random play rarely champions (combos lift the floor, decisions still dominate)');
ok(policyRates.counter > policyRates.random + 0.15, 'counter-aware beats random clearly');
ok(Math.max(...Object.values(policyRates)) < 0.75, 'no policy dominates >75%');
ok(policyRates.greedy > 0.25 && policyRates.greedy < 0.65, 'greedy champion rate in tuned band');

console.log(`tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
