// Frozen moments for the contact sheet. Each pose builds a believable
// mid-game state from scratch so screenshots never depend on luck.
import { startBout, playCard } from './state.js';
import { makeCard, RELICS } from './cards.js';

// The cover shot: a counter just landed, the tide has swung, and the
// combo banner is still warm. Everything is placed by hand.
export function poseCover(game) {
  game.bout = 2;
  game.score = 2840;
  startBout(game);
  game.player.hp = 24;
  game.rival.hp = 19;
  game.turn = 4;
  game.tide = 'ember';
  game.intent = makeCard('leaf', 10);
  game.rival.hand = [
    makeCard('wave', 5),
    makeCard('star', 8),
    makeCard('leaf', 3),
    makeCard('ember', 7),
  ];
  game.player.hand = [
    makeCard('ember', 7),
    makeCard('wave', 8),
    makeCard('leaf', 12),
    makeCard('star', 6),
    makeCard('ember', 4),
  ];
  game.player.energy = 2;
  game.countered = true;
  game.floaters = [
    { text: '-17', x: 398, y: 242, life: 1.4, age: 0.3, delay: 0, color: '#ffe66d', big: true },
    { text: 'COUNTERED!', x: 612, y: 388, life: 1.6, age: 0.3, delay: 0, color: '#7CFC98', big: true },
  ];
  // Timestamped slightly in the past so the banner is mid-pop, not born.
  const clockNow = typeof game.time === 'number' ? game.time : 0;
  game.lastCombo = { name: 'TIDEBREAK', text: '+3', at: clockNow - 0.4 };
  // No travelling cards on the cover; sparks and labels tell the story.
  game.anims = [];
  game.tideAnim = { from: 'ember', to: 'wave', t: 0.45, dur: 0.8 };
  game.tide = 'wave';
  game.bannerPulse = 0.7;
  game.hitFlash.rival = 0.35;
  // A golden-angle spray of sparks around the rival portrait.
  game.particles = [];
  for (let spark = 0; spark < 26; spark++) {
    const heading = spark * 2.399;
    const reach = 26 + (spark % 7) * 17;
    game.particles.push({
      x: 360 + Math.cos(heading) * reach,
      y: 215 + Math.sin(heading) * reach * 0.7,
      vx: 0,
      vy: 0,
      life: 0.95,
      color: spark % 3 ? '#ffb03a' : '#ffe66d',
      r: 3 + (spark % 4),
    });
  }
  game.message = 'Ashlord hits for 17. Tide now feeds WAVE!';
  return game;
}

export function poseTitle(game) {
  game.screen = 'title';
  return game;
}

// First-ladder champion frame: medals showing, climb option offered.
export function poseWin(game) {
  game.bout = 5;
  startBout(game);
  game.screen = 'win';
  game.score = 9640;
  game.trueEnding = false;
  game.stats = { played: 41, counters: 9, tidePlays: 14, damage: 238, boutsWon: 6 };
  game.relics = RELICS.slice(0, 5);
  game.medals = ['Counter Master', 'Tide Rider', 'Table Champion'];
  game.floaters = [];
  return game;
}

export function poseLoss(game) {
  game.bout = 4;
  startBout(game);
  game.screen = 'loss';
  game.score = 4210;
  game.player.hp = 0;
  game.stats = { played: 33, counters: 5, tidePlays: 9, damage: 171, boutsWon: 4 };
  game.relics = RELICS.slice(0, 4);
  return game;
}

export function poseDraft(game) {
  startBout(game);
  game.screen = 'draft';
  game.score = 3120;
  game.bout = 1;
  game.draft = [RELICS[0], RELICS[6], RELICS[10]]; // Tideglass, Golden Hand, Tide Anchor
  return game;
}

// Poses are settled frames: every entrance animation already finished,
// ghost health bars caught up with reality.
function freeze(game) {
  game.intentAnim = 1;
  game.turnAnim = 1;
  game.dealAnim = 1;
  game.screenAnim = 1;
  game.energyPulse = 0;
  if (game.rival) game.hpGhost.rival = game.rival.hp;
  game.hpGhost.player = game.player.hp;
  return game;
}

export function applyPose(game, name) {
  switch (name) {
    case 'cover': return freeze(poseCover(game));
    case 'title': return freeze(poseTitle(game));
    case 'win': return freeze(poseWin(game));
    case 'loss': return freeze(poseLoss(game));
    case 'draft': return freeze(poseDraft(game));
    case 'battle': {
      startBout(game);
      playCard(game, 0);
      return game;
    }
    default: return game;
  }
}
