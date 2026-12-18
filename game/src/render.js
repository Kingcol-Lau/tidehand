// Frame painter for TIDEHAND. A single glance should answer: whose turn,
// what is coming, can I counter it, and what does the tide favour now.
// Everything animates off elapsed time, never off frame counts.
import { SUITS, suitById, TABLES, RIVALS, counters, suitThatBeats, tableRule } from './cards.js';
import { cardCost, cardPower } from './state.js';
import { rr, text, drawCardFace, drawCardBackArt, drawPortrait, drawRoom } from './art.js';

export const W = 1280, H = 720;

// Three flavours of motion: settle, overshoot, and flip.
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeOutBack = (t) => {
  const overshoot = 1.70158;
  const shifted = t - 1;
  return 1 + (overshoot + 1) * Math.pow(shifted, 3) + overshoot * Math.pow(shifted, 2);
};
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const unit = (t) => Math.max(0, Math.min(1, t));
export { drawCardFace as drawCard };

function capsule(c, left, top, width, height, fill, rim) {
  c.fillStyle = fill;
  rr(c, left, top, width, height, height / 2);
  c.fill();
  if (rim) {
    c.strokeStyle = rim;
    c.lineWidth = 2.5;
    rr(c, left, top, width, height, height / 2);
    c.stroke();
  }
}

// The ladder runs twelve deep unless state says otherwise.
function ladderSize(game) {
  if (typeof game.totalBouts === 'number' && game.totalBouts > 0) return game.totalBouts;
  if (typeof game.ladderLength === 'number' && game.ladderLength > 0) return game.ladderLength;
  return 12;
}

// Footer that advertises the game's full size without covering play.
function footerStrip(c) {
  capsule(c, 150, 686, 980, 27, 'rgba(23,50,74,0.88)', 'rgba(255,230,109,0.55)');
  text(c, '288 CARD FORMS · 12 RIVALS · 24 RELICS · 12 TABLES · 12 COMBOS · 18 MEDALS · 365 DAILY TIDES', 640, 700, 15.5, '#ffe66d');
}

// Combo records arrive in several shapes; normalise to one shouty line.
function comboWording(raw) {
  if (!raw) return '';
  if (typeof raw === 'string') return raw.toUpperCase();
  const title = raw.name || raw.title || '';
  const detail = raw.text || raw.label || (raw.bonus !== undefined ? `+${raw.bonus}` : '');
  const alreadyNamed = detail && title
    && String(detail).toUpperCase().includes(String(title).toUpperCase());
  const merged = detail && title && !alreadyNamed
    ? `${title} ${detail}`
    : (detail || title || 'COMBO!');
  return String(merged).toUpperCase();
}

function comboSecondsAgo(game, raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.at !== 'number') return 0.4;
  if (raw.at > 1e11) return Math.max(0, (Date.now() - raw.at) / 1000);
  if (typeof game.time !== 'number') return 0.4;
  const elapsed = game.time - raw.at;
  return elapsed < 0 ? 0.4 : elapsed;
}

function comboBanner(c, game) {
  const wording = comboWording(game.lastCombo);
  if (!wording) return;
  const elapsed = comboSecondsAgo(game, game.lastCombo);
  if (elapsed > 3.2) return;
  const popScale = Math.max(0.2, easeOutBack(unit(elapsed / 0.35)));
  const fade = elapsed > 2.6 ? Math.max(0, 1 - (elapsed - 2.6) / 0.6) : 1;
  const fontPx = Math.max(19, Math.min(30, 330 / (wording.length * 0.66)));
  c.save();
  c.globalAlpha = fade;
  c.translate(1012, 372);
  c.rotate(-0.045);
  c.scale(popScale, popScale);
  capsule(c, -176, -27, 352, 54, 'rgba(122,36,8,0.96)', '#ffe600');
  text(c, `⚡ ${wording}`, 0, 1, fontPx, '#ffe66d');
  c.restore();
}

// Medals hide under a few possible keys; collect display names only.
function medalWording(game) {
  const stored = game.medals || game.earnedMedals || (game.stats && game.stats.medals) || [];
  if (!Array.isArray(stored)) return [];
  const names = [];
  for (const entry of stored) {
    const label = typeof entry === 'string'
      ? entry
      : (entry && (entry.name || entry.label || entry.id)) || '';
    if (label) names.push(String(label).toUpperCase());
  }
  return names;
}

function healthBar(c, left, top, width, hp, maxHp, caption, colour, ghostHp) {
  c.fillStyle = 'rgba(10,30,26,0.72)';
  rr(c, left - 8, top - 26, width + 16, 58, 15);
  c.fill();
  text(c, caption, left + 2, top - 8, 19, '#ffffff', 'left');
  text(c, `${Math.max(0, hp)} / ${maxHp} LIFE`, left + width - 2, top - 8, 19, '#ffe66d', 'right');
  c.fillStyle = '#263238';
  rr(c, left, top + 9, width, 15, 7);
  c.fill();
  const portion = unit(hp / maxHp);
  if (ghostHp !== undefined && ghostHp > hp) {
    // Pale trailing segment shows damage that just landed.
    const ghostPortion = unit(ghostHp / maxHp);
    c.fillStyle = 'rgba(255,240,200,0.85)';
    rr(c, left, top + 9, Math.max(14, width * ghostPortion), 15, 7);
    c.fill();
  }
  c.fillStyle = portion < 0.28 ? '#ff3b30' : colour;
  if (portion > 0) {
    rr(c, left, top + 9, Math.max(14, width * portion), 15, 7);
    c.fill();
  }
  c.strokeStyle = 'rgba(255,255,255,0.35)';
  c.lineWidth = 1.5;
  rr(c, left, top + 9, width, 15, 7);
  c.stroke();
}

function suitWheel(c, game, cx, cy) {
  SUITS.forEach((suit, idx) => {
    const spotX = cx + (idx - 1.5) * 56;
    const favoured = suit.id === game.tide;
    c.fillStyle = favoured ? '#ffe600' : 'rgba(255,250,240,0.88)';
    c.beginPath();
    c.arc(spotX, cy, favoured ? 25 : 21, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = suit.dark;
    c.lineWidth = favoured ? 4 : 2.5;
    c.stroke();
    text(c, suit.glyph, spotX, cy + 1, 24, suit.dark);
    if (idx < 3) text(c, '›', spotX + 28, cy, 24, '#7a3b12');
  });
  text(c, 'beats →', cx, cy + 38, 14, '#7a3b12');
}

function tideHeader(c, game) {
  const suit = suitById(game.tide);
  const pulse = game.bannerPulse || 0;
  const bannerW = 646 + pulse * 18;
  const bannerX = 640 - bannerW / 2;
  c.fillStyle = 'rgba(40,16,0,0.30)';
  rr(c, bannerX + 3, 16, bannerW, 58, 18);
  c.fill();
  c.fillStyle = suit.dark;
  rr(c, bannerX, 12, bannerW, 58, 18);
  c.fill();
  c.strokeStyle = pulse > 0.15 ? '#ffe600' : suit.color;
  c.lineWidth = 4 + pulse * 3;
  rr(c, bannerX, 12, bannerW, 58, 18);
  c.stroke();
  text(c, `${suit.glyph} TIDE FEEDS ${suit.name}: cost -1, +4 POWER ${suit.glyph}`, 640, 42, 26, '#ffffff');
  if (game.tideAnim) {
    const leaving = suitById(game.tideAnim.from);
    const arriving = suitById(game.tideAnim.to);
    const progress = Math.min(1, game.tideAnim.t / game.tideAnim.dur);
    const markerX = 470 + progress * 340;
    capsule(c, markerX - 92, 76, 184, 30, 'rgba(23,50,74,0.92)', '#ffe600');
    text(c, `TIDE ${leaving.glyph} → ${arriving.glyph} ${arriving.name}`, markerX, 92, 16, '#ffe66d');
  }
}

function scoreBox(c, game) {
  capsule(c, 972, 12, 272, 58, 'rgba(23,50,74,0.92)', 'rgba(255,230,109,0.7)');
  text(c, `SCORE ${game.score}`, 1108, 32, 24, '#ffe66d');
  text(c, `BOUT ${game.bout + 1}/${ladderSize(game)} · TURN ${game.turn}`, 1108, 56, 15, '#ffffff');
}

export function renderBattle(c, game, ui = {}) {
  drawRoom(c, '', suitById(game.tide).color);
  tideHeader(c, game);
  suitWheel(c, game, 150, 40);
  scoreBox(c, game);
  const rival = game.rival;
  const hero = game.player;

  // Opponent corner: face, name, health, shield, face-down hand.
  drawPortrait(c, rival, game.bout, 148, 192, 52, game.hitFlash ? game.hitFlash.rival : 0);
  text(c, rival.title.toUpperCase(), 148, 262, 14, 'rgba(255,255,255,0.85)');
  healthBar(c, 228, 162, 322, rival.hp, rival.maxHp, rival.name, '#ff5d5d',
    game.hpGhost ? game.hpGhost.rival : undefined);
  if (rival.block > 0) {
    capsule(c, 228, 200, 118, 30, '#0a4d7a', '#bfe9ff');
    text(c, `⛨ BLOCK ${rival.block}`, 287, 216, 16, '#ffffff');
  }
  rival.hand.forEach((held, idx) => {
    c.save();
    c.translate(928 + idx * 68, 172);
    c.rotate((idx - (rival.hand.length - 1) / 2) * 0.045);
    drawCardBackArt(c, -29, -42, 58, 84, suitById(held.suit).dark);
    c.restore();
  });
  capsule(c, 958, 224, 148, 28, 'rgba(10,30,26,0.72)');
  text(c, "RIVAL'S HAND", 1032, 239, 15, '#ffffff');
  text(c, `DECK ${rival.deck.length}`, 1032, 268, 14, 'rgba(255,255,255,0.75)');

  // The telegraphed attack, front and centre, with its landing arrow.
  if (game.intent) {
    capsule(c, 462, 112, 356, 32, game.countered ? '#0d7a3a' : '#b3001b', '#ffffff');
    text(c, game.countered ? 'INTENT — COUNTERED -50%!' : 'RIVAL INTENT — counter its suit!',
      640, 129, 19, '#ffffff');
    const bobY = Math.sin((game.time || 0) * 2.2) * 3;
    const rawHit = game.intent.power + (game.intent.suit === game.tide ? 4 : 0) + game.bout * 2;
    const reveal = easeInOut(unit(game.intentAnim === undefined ? 1 : game.intentAnim));
    const squeeze = Math.abs(Math.cos((1 - reveal) * Math.PI / 2));
    c.save();
    c.translate(640, 257 + bobY);
    c.scale(Math.max(0.06, squeeze), 1);
    if (reveal < 0.5) {
      drawCardBackArt(c, -75, -105, 150, 210, suitById(game.intent.suit).dark);
    } else {
      drawCardFace(c, game.intent, -75, -105, 150, 210, {
        highlight: true,
        power: game.countered ? Math.ceil(rawHit / 2) : rawHit,
      });
    }
    c.restore();
    c.strokeStyle = game.countered ? '#3ecf6e' : '#ff5d5d';
    c.lineWidth = 4;
    c.setLineDash([9, 8]);
    c.beginPath();
    c.moveTo(640, 368);
    c.lineTo(640, 398);
    c.stroke();
    c.setLineDash([]);
    text(c, '▼', 640, 402, 24, game.countered ? '#3ecf6e' : '#ff5d5d');
    const incoming = game.countered
      ? Math.ceil(rawHit * (game.relics.some((relic) => relic.id === 'sharpeye')
        ? 0.25
        : tableRule(game.bout).counterCut))
      : rawHit;
    capsule(c, 730, 286, 168, 30,
      game.countered ? 'rgba(13,122,58,0.95)' : 'rgba(179,0,27,0.95)', '#ffffff');
    text(c, `INCOMING ${incoming}`, 814, 302, 16, '#ffffff');
  }

  // Player corner: health, shield, energy pips, relic row, table rule.
  healthBar(c, 92, 330, 322, hero.hp, hero.maxHp, 'YOU · Tidehand', '#3ecf6e',
    game.hpGhost ? game.hpGhost.player : undefined);
  if (hero.block > 0) {
    capsule(c, 330, 368, 118, 30, '#0a4d7a', '#bfe9ff');
    text(c, `⛨ BLOCK ${hero.block}`, 389, 384, 16, '#ffffff');
  }
  text(c, 'ENERGY', 92, 392, 17, '#ffffff', 'left');
  for (let pip = 0; pip < 5; pip++) {
    const pipX = 196 + pip * 40;
    const lit = pip < hero.energy;
    c.fillStyle = lit ? '#ffe600' : 'rgba(10,30,26,0.55)';
    const pipR = 16 + (lit ? (game.energyPulse || 0) * 3.5 : 0);
    c.beginPath();
    c.arc(pipX, 392, pipR, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.6)';
    c.lineWidth = 2;
    c.stroke();
    text(c, '⚡', pipX, 393, 17, lit ? '#7a3b12' : 'rgba(255,255,255,0.5)');
  }
  if (game.relics.length) {
    text(c, 'RELICS', 92, 432, 14, 'rgba(255,255,255,0.85)', 'left');
    game.relics.forEach((relic, idx) => {
      const spotX = 168 + idx * 36;
      c.fillStyle = '#4b2382';
      c.beginPath();
      c.arc(spotX, 432, 15, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#b78cff';
      c.lineWidth = 2;
      c.stroke();
      text(c, RELIC_GLYPHS[relic.id] || '✦', spotX, 433, 16, '#ffffff');
    });
  }
  text(c, 'TABLE', 92, 466, 12, 'rgba(255,230,109,0.85)', 'left');
  tableRule(game.bout).name.toUpperCase().split(' ').forEach((word, idx) => {
    text(c, word, 92, 486 + idx * 18, 15, 'rgba(255,255,255,0.92)', 'left');
  });
  text(c, 'Click / 1–5: play', 92, 588, 14, 'rgba(255,255,255,0.80)', 'left');
  text(c, 'E end · M mute', 92, 612, 14, 'rgba(255,255,255,0.80)', 'left');

  // Message strip doubles as a hover preview with real numbers.
  const hovered = ui.hover >= 0 ? hero.hand[ui.hover] : null;
  if (hovered) {
    const hoverCost = cardCost(game, hovered);
    const hoverPower = cardPower(game, hovered);
    const fragments = [`${hovered.name}: ${hoverPower} damage`, `cost ${hoverCost}`];
    if (game.intent && counters(hovered.suit, game.intent.suit) && !game.countered) {
      fragments.push('COUNTERS intent -50%');
    }
    if (hovered.effect.text) fragments.push(hovered.effect.text);
    fragments.push(`tide → ${suitById(suitThatBeats(hovered.suit)).name}`);
    capsule(c, 300, 414, 680, 36,
      hoverCost <= hero.energy ? 'rgba(122,36,8,0.96)' : 'rgba(60,60,60,0.96)', '#ffe600');
    text(c, fragments.join('  ·  '), 640, 433, 17, '#ffffff');
  } else {
    capsule(c, 330, 414, 620, 36, 'rgba(23,50,74,0.94)', 'rgba(255,255,255,0.35)');
    text(c, game.message, 640, 433, 17, '#ffffff');
  }

  // The hand itself: oversized cards, staggered deal-in, tide tags.
  const handCards = hero.hand;
  const cardW = 150;
  const cardH = 210;
  const spacing = 14;
  const rowWidth = handCards.length * cardW + Math.max(0, handCards.length - 1) * spacing;
  const rowLeft = (W - rowWidth) / 2;
  const rowTop = 470;
  game._cardRects = [];
  handCards.forEach((card, idx) => {
    const cardX = rowLeft + idx * (cardW + spacing);
    const dealt = unit(((game.dealAnim === undefined ? 1 : game.dealAnim) - idx * 0.09) / 0.55);
    const sink = (1 - easeOutBack(dealt)) * 64;
    const raised = (ui.lifts && ui.lifts[idx] ? ui.lifts[idx] : (ui.hover === idx ? 16 : 0)) - sink;
    const payable = cardCost(game, card) <= hero.energy;
    if (card.suit === game.tide) {
      capsule(c, cardX + 18, rowTop - 34 - raised, cardW - 36, 26, '#ffe600', '#7a3b12');
      text(c, 'TIDE -1 · +4', cardX + cardW / 2, rowTop - 20 - raised, 15, '#7a3b12');
    }
    const countersIntent = game.intent
      && counters(card.suit, game.intent.suit) && !game.countered && payable;
    drawCardFace(c, card, cardX, rowTop, cardW, cardH, {
      cost: cardCost(game, card),
      power: cardPower(game, card),
      dim: !payable,
      lift: raised,
      highlight: ui.hover === idx || countersIntent,
    });
    if (countersIntent) {
      capsule(c, cardX + cardW / 2 - 52, rowTop + cardH - 30 - raised, 104, 24, '#0d7a3a', '#ffffff');
      text(c, '⚔ COUNTER', cardX + cardW / 2, rowTop + cardH - 17 - raised, 14, '#ffffff');
    }
    c.fillStyle = '#17324a';
    c.beginPath();
    c.arc(cardX + 17, rowTop + cardH - 17 - raised, 13, 0, Math.PI * 2);
    c.fill();
    text(c, `${idx + 1}`, cardX + 17, rowTop + cardH - 16 - raised, 16, '#ffffff');
    game._cardRects.push({ x: cardX, y: rowTop - raised, w: cardW, h: cardH, index: idx });
  });

  // End-turn button and pile counts, bottom right.
  c.fillStyle = 'rgba(40,16,0,0.30)';
  rr(c, 1076, 492, 156, 70, 18);
  c.fill();
  c.fillStyle = '#b3001b';
  rr(c, 1072, 486, 156, 70, 18);
  c.fill();
  c.strokeStyle = '#ffffff';
  c.lineWidth = 4;
  rr(c, 1072, 486, 156, 70, 18);
  c.stroke();
  text(c, 'END TURN', 1150, 512, 23, '#ffffff');
  text(c, 'press E', 1150, 538, 15, '#ffd9d9');
  game._endRect = { x: 1072, y: 486, w: 156, h: 70 };
  capsule(c, 1072, 572, 156, 32, 'rgba(10,30,26,0.72)');
  text(c, `DECK ${hero.deck.length} · DISC ${hero.discard.length}`, 1150, 589, 14, '#ffffff');

  // Opening-bout coaching, one hint at a time, then gone for good.
  if (game.bout === 0 && game.turn <= 2 && !ui.hoverCard) {
    let hint;
    if (game.countered) hint = 'Countered! Spend your energy, then END TURN (E).';
    else if (game.cardsPlayedThisTurn === 0) hint = 'Coach: beat the INTENT suit to halve its hit.';
    else hint = 'Coach: tide = cost -1, +4 — then it arms your rival.';
    capsule(c, 330, 368, 500, 30, 'rgba(255,250,240,0.96)', '#7a3b12');
    text(c, hint, 580, 384, 14, '#5c2e0e');
  }

  // Turn banner sweeps through without ever eating a click.
  if ((game.turnAnim || 1) < 1) {
    const phase = game.turnAnim;
    const fade = phase < 0.15 ? phase / 0.15 : Math.max(0, 1 - (phase - 0.55) / 0.45);
    c.globalAlpha = fade * 0.95;
    capsule(c, 490, 452 - easeOutCubic(phase) * 10, 300, 40, 'rgba(13,122,58,0.95)', '#ffe600');
    text(c, `▶ YOUR TURN ${game.turn}`, 640, 473 - easeOutCubic(phase) * 10, 22, '#ffffff');
    c.globalAlpha = 1;
  }

  flyingCards(c, game);
  particlesAndFloaters(c, game);
  footerStrip(c);
  comboBanner(c, game);
}

function flyingCards(c, game) {
  for (const flight of game.anims || []) {
    if (flight.t < (flight.delay || 0)) continue;
    const progress = Math.min(1, (flight.t - (flight.delay || 0)) / flight.dur);
    const eased = easeOutCubic(progress);
    const posX = flight.fromX + (flight.toX - flight.fromX) * eased;
    const posY = flight.fromY + (flight.toY - flight.fromY) * eased
      - Math.sin(progress * Math.PI) * 70;
    const scale = 0.62 + Math.sin(progress * Math.PI) * 0.30;
    const drawW = 150 * scale;
    const drawH = 210 * scale;
    // Three fading ghosts trail behind the travelling card.
    for (let ghost = 1; ghost <= 3; ghost++) {
      const ghostT = Math.max(0, progress - ghost * 0.07);
      const ghostEase = easeOutCubic(ghostT);
      c.globalAlpha = 0.16 - ghost * 0.04;
      c.fillStyle = flight.card.color;
      rr(c,
        flight.fromX + (flight.toX - flight.fromX) * ghostEase - drawW / 2,
        flight.fromY + (flight.toY - flight.fromY) * ghostEase
          - Math.sin(ghostT * Math.PI) * 70 - drawH / 2,
        drawW, drawH, 14);
      c.fill();
    }
    c.globalAlpha = 1;
    c.save();
    c.translate(posX, posY);
    c.rotate((flight.kind === 'play' ? -1 : 1) * Math.sin(progress * Math.PI) * 0.16);
    drawCardFace(c, flight.card, -drawW / 2, -drawH / 2, drawW, drawH,
      { power: flight.power, highlight: true });
    c.restore();
    if (progress > 0.78) {
      // Arrival burst: bright disc plus an expanding ring.
      const burst = (progress - 0.78) / 0.22;
      c.globalAlpha = (1 - burst) * 0.55;
      c.fillStyle = '#fff6d8';
      c.beginPath();
      c.arc(flight.toX, flight.toY, 26 + burst * 46, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = (1 - burst) * 0.9;
      c.strokeStyle = '#ffe66d';
      c.lineWidth = 5 - burst * 3;
      c.beginPath();
      c.arc(flight.toX, flight.toY, 30 + burst * 90, 0, Math.PI * 2);
      c.stroke();
      c.globalAlpha = 1;
    }
  }
}

function particlesAndFloaters(c, game) {
  for (const mote of game.particles) {
    c.globalAlpha = unit(mote.life);
    c.fillStyle = mote.color;
    if (mote.r > 4.5) {
      c.save();
      c.translate(mote.x, mote.y);
      c.rotate(mote.x * 0.05);
      c.fillRect(-mote.r, -mote.r * 0.35, mote.r * 2, mote.r * 0.7);
      c.restore();
    } else {
      c.beginPath();
      c.arc(mote.x, mote.y, mote.r, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.globalAlpha = 1;
  for (const floater of game.floaters) {
    if (floater.delay > 0) continue;
    c.globalAlpha = unit(floater.life / 0.45);
    const age = floater.age === undefined ? 0.3 : floater.age;
    const popScale = age < 0.2
      ? 0.55 + easeOutBack(age / 0.2) * 0.6
      : Math.max(1, 1.15 - (age - 0.2) * 0.35);
    const fontPx = (floater.big ? 52 : 30) * popScale;
    text(c, floater.text, floater.x + 3, floater.y + 3, fontPx, 'rgba(10,30,26,0.85)');
    text(c, floater.text, floater.x, floater.y, fontPx, floater.color);
  }
  c.globalAlpha = 1;
}

export const RELIC_GLYPHS = {
  tideglass: '◉', deeppocket: '▣', ironheart: '♥', secondwind: '≋', sharpeye: '◎',
  emberward: '♜', goldenhand: '☀', bloodtide: '♦', stormdeck: '⚡', mirrorcoin: '◐',
  tideanchor: '⚓', lastlantern: '✦', harborbell: '♩', saltward: '✚',
  glasscompass: '✜', stormkettle: '♨', brasslung: '♫', kelpwrap: '♣',
  moonmilk: '☾', counterbell: '♪', tideforge: '⚒', lightfingers: '☞',
  giantheart: '♡', seconddeal: '♠',
};

export function renderTitle(c, game) {
  drawRoom(c, 'Sunlit Pier', '#ff7a2f');
  suitWheel(c, game, 150, 40);
  capsule(c, 748, 12, 496, 58, 'rgba(23,50,74,0.92)', 'rgba(255,230,109,0.7)');
  text(c, '288 CARD FORMS · 12 RIVALS · 24 RELICS', 996, 32, 18, '#ffe66d');
  text(c, '12 TABLES · 12 COMBOS · 18 MEDALS · 365 DAILY TIDES', 996, 56, 15.5, '#ffffff');

  // Wordmark with an offset shadow and a hand-drawn wave beneath.
  text(c, 'TIDEHAND', 644, 178, 116, 'rgba(10,30,26,0.55)');
  text(c, 'TIDEHAND', 640, 172, 116, '#fffaf0');
  c.strokeStyle = '#35b6ff';
  c.lineWidth = 7;
  c.beginPath();
  for (let px = 0; px <= 560; px += 8) {
    const py = 238 + Math.sin(px / 560 * Math.PI * 4) * 7;
    if (px === 0) c.moveTo(360 + px, py);
    else c.lineTo(360 + px, py);
  }
  c.stroke();

  capsule(c, 182, 258, 916, 44, 'rgba(23,50,74,0.94)', '#ffe600');
  text(c, 'Every card you play feeds the tide to the suit that beats yours.', 640, 281, 23, '#ffffff');

  // Four hero cards fanned out, one per suit, gently bobbing.
  const showcase = [
    { suit: 'wave', rank: 12, name: 'Moonsea', cost: 3, power: 14, effect: { text: 'HEAL 6' } },
    { suit: 'ember', rank: 11, name: 'Ashlord', cost: 3, power: 13, effect: { text: '' } },
    { suit: 'leaf', rank: 12, name: 'Worldtree', cost: 3, power: 14, effect: { text: 'HEAL 6' } },
    { suit: 'star', rank: 10, name: 'Voidlight', cost: 3, power: 12, effect: { text: '+1 ENERGY' } },
  ];
  showcase.forEach((card, idx) => {
    c.save();
    const bobY = Math.sin((game.time || 0) * 1.7 + idx * 0.9) * 5;
    c.translate(408 + idx * 156, 460 + bobY);
    c.rotate((idx - 1.5) * 0.085 + Math.sin((game.time || 0) * 1.3 + idx) * 0.012);
    drawCardFace(c, card, -75, -105, 150, 210, {
      highlight: idx === 1,
      power: idx === 1 ? 17 : card.power,
      cost: idx === 1 ? 2 : card.cost,
    });
    c.restore();
  });
  capsule(c, 478, 318, 324, 30, '#ffe600', '#7a3b12');
  text(c, '▲ TIDE FEEDS EMBER: cost -1, +4', 640, 334, 16, '#7a3b12');

  c.fillStyle = 'rgba(40,16,0,0.30)';
  rr(c, 494, 592, 300, 62, 20);
  c.fill();
  c.fillStyle = '#b3001b';
  rr(c, 490, 586, 300, 62, 20);
  c.fill();
  const glow = 0.5 + 0.5 * Math.sin((game.time || 0) * 3.2);
  c.strokeStyle = glow > 0.5 ? '#ffe600' : '#ffffff';
  c.lineWidth = 4 + glow * 2;
  rr(c, 490, 586, 300, 62, 20);
  c.stroke();
  text(c, '▶  PLAY  (Enter)', 640, 618, 32, '#ffffff');
  game._playRect = { x: 490, y: 586, w: 300, h: 62 };

  capsule(c, 240, 654, 800, 28, 'rgba(23,50,74,0.92)', '#35b6ff');
  text(c, 'ENTER — 12-RIVAL LADDER   ·   D — DAILY TIDE (same ladder for everyone today)', 640, 669, 16, '#bfe9ff');
  game._dailyRect = { x: 240, y: 654, w: 800, h: 28 };
  text(c, '① Read the intent   ② Counter its suit   ③ Ride the tide — then hand it to your enemy', 640, 700, 16.5, '#5c2e0e');
}

export function renderDraft(c, game) {
  drawRoom(c, TABLES[(game.bout + 1) % TABLES.length], '#b78cff');
  text(c, 'BOUT WON!', 644, 138, 78, 'rgba(10,30,26,0.5)');
  text(c, 'BOUT WON!', 640, 132, 78, '#ffe66d');
  capsule(c, 372, 182, 536, 42, 'rgba(23,50,74,0.94)', '#b78cff');
  text(c, `Score ${game.score} · Life ${Math.max(0, game.player.hp)}/${game.player.maxHp} · Choose a relic (1–3)`,
    640, 204, 21, '#ffffff');
  game._draftRects = [];
  game.draft.forEach((relic, idx) => {
    const arrived = unit(((game.screenAnim === undefined ? 1 : game.screenAnim) - idx * 0.12) / 0.6);
    const panelX = 190 + idx * 320;
    const panelY = 252 + (1 - easeOutBack(arrived)) * 90;
    c.globalAlpha = Math.max(0.15, arrived);
    c.fillStyle = 'rgba(20,10,0,0.35)';
    rr(c, panelX + 5, panelY + 8, 280, 302, 22);
    c.fill();
    c.fillStyle = '#fffaf0';
    rr(c, panelX, panelY, 280, 302, 22);
    c.fill();
    c.strokeStyle = '#8b5cf6';
    c.lineWidth = 6;
    rr(c, panelX, panelY, 280, 302, 22);
    c.stroke();
    c.strokeStyle = '#4b2382';
    c.lineWidth = 2;
    rr(c, panelX + 8, panelY + 8, 264, 286, 17);
    c.stroke();
    c.fillStyle = '#efe7ff';
    c.beginPath();
    c.arc(panelX + 140, panelY + 76, 46, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#b78cff';
    c.lineWidth = 3;
    c.stroke();
    text(c, RELIC_GLYPHS[relic.id] || '✦', panelX + 140, panelY + 78, 52, '#4b2382');
    text(c, relic.name.toUpperCase(), panelX + 140, panelY + 152, 29, '#17324a');
    // Greedy word wrap for the relic description.
    let pendingLine = '';
    let lineY = panelY + 196;
    for (const word of relic.text.split(' ')) {
      if ((pendingLine + ' ' + word).length > 17) {
        text(c, pendingLine, panelX + 140, lineY, 22, '#0e6e5c');
        lineY += 32;
        pendingLine = word;
      } else {
        pendingLine = pendingLine ? pendingLine + ' ' + word : word;
      }
    }
    if (pendingLine) text(c, pendingLine, panelX + 140, lineY, 22, '#0e6e5c');
    c.fillStyle = '#b3001b';
    c.beginPath();
    c.arc(panelX + 140, panelY + 272, 17, 0, Math.PI * 2);
    c.fill();
    text(c, `${idx + 1}`, panelX + 140, panelY + 273, 20, '#ffffff');
    game._draftRects.push({ x: panelX, y: 252, w: 280, h: 302, index: idx });
    c.globalAlpha = 1;
  });
  const upcoming = RIVALS[Math.min(game.bout + 1, RIVALS.length - 1)];
  text(c, `Next: ${upcoming.name} — ${upcoming.title} (${upcoming.style}) · Bout ${game.bout + 2} of ${ladderSize(game)}`,
    640, 600, 24, '#fffaf0');
  capsule(c, 390, 618, 500, 32, 'rgba(23,50,74,0.92)', '#ffe600');
  text(c, `${tableRule(game.bout + 1).name}: ${tableRule(game.bout + 1).text}`, 640, 635, 16, '#ffe66d');
  // Twelve-rival ladder progress: gold = beaten, ring = next up.
  capsule(c, 340, 656, 600, 28, 'rgba(23,50,74,0.92)', 'rgba(255,230,109,0.55)');
  text(c, 'LADDER', 364, 671, 14, '#ffe66d', 'left');
  for (let rung = 0; rung < ladderSize(game); rung++) {
    const rungX = 472 + rung * 38;
    c.fillStyle = rung <= game.bout ? '#f5b921' : 'rgba(255,250,240,0.25)';
    c.beginPath();
    c.arc(rungX, 670, 9, 0, Math.PI * 2);
    c.fill();
    if (rung === game.bout + 1) {
      c.strokeStyle = '#ffe600';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(rungX, 670, 13, 0, Math.PI * 2);
      c.stroke();
    }
  }
}

export function renderEnd(c, game, won) {
  drawRoom(c, TABLES[game.bout % TABLES.length], won ? '#f5b921' : '#35b6ff');
  const trueEnd = won && (game.trueEnding || game.ending === 'true' || game.bout >= 11);
  if (won) {
    const bobY = Math.sin((game.time || 0) * 2.4) * 6;
    c.fillStyle = '#f5b921';
    c.beginPath();
    c.arc(640, 118 + bobY, 42, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(255,230,109,0.8)';
    c.lineWidth = 3;
    c.setLineDash([6, 10]);
    c.beginPath();
    c.arc(640, 118 + bobY, 54, (game.time || 0) * 0.7, (game.time || 0) * 0.7 + Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
    text(c, '♛', 640, 120 + bobY, 52, '#7a3b12');
  }
  text(c, won ? 'CHAMPION OF THE TIDE!' : 'THE TIDE TAKES YOU',
    644, won ? 196 : 172, won ? 66 : 78, 'rgba(10,30,26,0.5)');
  text(c, won ? 'CHAMPION OF THE TIDE!' : 'THE TIDE TAKES YOU',
    640, won ? 190 : 166, won ? 66 : 78, won ? '#ffe66d' : '#ff8a8a');
  capsule(c, 252, won ? 226 : 206, 776, 42, 'rgba(23,50,74,0.94)', won ? '#f5b921' : '#35b6ff');
  let verdict;
  if (won && trueEnd) verdict = 'TRUE ENDING — all 12 rivals beaten. The tide is yours.';
  else if (won && game.bout <= 5) verdict = 'First 6 tables beaten. The house pays out — or climb on.';
  else if (won) verdict = 'Another rival falls. The ladder keeps rising.';
  else verdict = `${game.rival ? game.rival.name : 'The rival'} wins this bout. Shuffle up and ride again.`;
  text(c, verdict, 640, won ? 248 : 228, 21, '#ffffff');

  const panelTop = won ? 292 : 272;
  c.fillStyle = 'rgba(23,50,74,0.95)';
  rr(c, 350, panelTop, 580, 252, 24);
  c.fill();
  c.strokeStyle = 'rgba(255,230,109,0.6)';
  c.lineWidth = 2.5;
  rr(c, 350, panelTop, 580, 252, 24);
  c.stroke();
  let rankTitle = 'Deckhand';
  if (won && game.score >= 9000) rankTitle = 'Tide Sovereign';
  else if (won && game.score >= 7500) rankTitle = 'Harbor Legend';
  else if (won) rankTitle = 'Table Champion';
  text(c, `RANK — ${rankTitle.toUpperCase()}`, 640, panelTop - 14, 17, '#ffe66d');

  const statRows = [
    ['FINAL SCORE', `${game.score}`],
    ['Bouts won', `${game.stats.boutsWon} / ${ladderSize(game)}`],
    ['Cards played', `${game.stats.played}`],
    ['Counters landed', `${game.stats.counters}`],
    ['Tide cards played', `${game.stats.tidePlays}`],
    ['Damage dealt', `${game.stats.damage}`],
  ];
  statRows.forEach(([caption, value], idx) => {
    const arrived = unit(((game.screenAnim === undefined ? 1 : game.screenAnim) - idx * 0.07) / 0.5);
    c.globalAlpha = arrived;
    const rowY = panelTop + 36 + idx * 32 + (1 - easeOutCubic(arrived)) * 14;
    if (idx % 2 === 0) {
      c.fillStyle = 'rgba(255,255,255,0.07)';
      rr(c, 368, rowY - 16, 544, 32, 9);
      c.fill();
    }
    text(c, caption, 392, rowY, idx === 0 ? 26 : 23, idx === 0 ? '#ffe66d' : '#bfe9ff', 'left');
    text(c, value, 888, rowY, idx === 0 ? 30 : 25, '#ffe66d', 'right');
    c.globalAlpha = 1;
  });

  if (game.relics.length) {
    text(c, 'RELICS', 470, panelTop + 230, 15, '#bfe9ff', 'left');
    game.relics.forEach((relic, idx) => {
      const spotX = 560 + idx * 38;
      c.fillStyle = '#4b2382';
      c.beginPath();
      c.arc(spotX, panelTop + 230, 15, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#b78cff';
      c.lineWidth = 2;
      c.stroke();
      text(c, RELIC_GLYPHS[relic.id] || '✦', spotX, panelTop + 231, 16, '#ffffff');
    });
  }

  const buttonY = panelTop + 272;
  const mayClimb = won && !trueEnd && (typeof game.bout !== 'number' || game.bout < 11);
  if (mayClimb) {
    const remaining = Math.max(1, 11 - (typeof game.bout === 'number' ? game.bout : 5));
    c.fillStyle = 'rgba(40,16,0,0.30)';
    rr(c, 286, buttonY + 5, 352, 62, 18);
    c.fill();
    c.fillStyle = '#b3001b';
    rr(c, 282, buttonY, 352, 62, 18);
    c.fill();
    c.strokeStyle = '#ffe600';
    c.lineWidth = 4;
    rr(c, 282, buttonY, 352, 62, 18);
    c.stroke();
    text(c, '▶ C — KEEP CLIMBING', 458, buttonY + 24, 24, '#ffffff');
    text(c, `${remaining} MORE RIVALS AWAIT`, 458, buttonY + 48, 14.5, '#ffd9d9');
    game._climbRect = { x: 282, y: buttonY, w: 352, h: 62 };
    c.fillStyle = 'rgba(40,16,0,0.30)';
    rr(c, 650, buttonY + 5, 352, 62, 18);
    c.fill();
    c.fillStyle = '#0e6e5c';
    rr(c, 646, buttonY, 352, 62, 18);
    c.fill();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 4;
    rr(c, 646, buttonY, 352, 62, 18);
    c.stroke();
    text(c, '↻  PLAY AGAIN  (R)', 822, buttonY + 32, 28, '#ffffff');
    game._playRect = { x: 646, y: buttonY, w: 352, h: 62 };
  } else {
    c.fillStyle = 'rgba(40,16,0,0.30)';
    rr(c, 474, buttonY + 5, 340, 62, 18);
    c.fill();
    c.fillStyle = '#0e6e5c';
    rr(c, 470, buttonY, 340, 62, 18);
    c.fill();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 4;
    rr(c, 470, buttonY, 340, 62, 18);
    c.stroke();
    text(c, '↻  PLAY AGAIN  (R)', 640, buttonY + 32, 28, '#ffffff');
    game._playRect = { x: 470, y: buttonY, w: 340, h: 62 };
    game._climbRect = null;
  }

  const medals = won ? medalWording(game) : [];
  if (medals.length) {
    const medalLine = `★ MEDALS: ${medals.join(' · ')}`;
    const fontPx = Math.max(11.5, Math.min(16, 760 / (medalLine.length * 0.58)));
    capsule(c, 240, buttonY + 74, 800, 28, 'rgba(23,50,74,0.88)', 'rgba(245,185,33,0.7)');
    text(c, medalLine, 640, buttonY + 89, fontPx, '#ffe66d');
  }
  particlesAndFloaters(c, game);
}

export function render(c, game, ui = {}) {
  c.save();
  if (game.shake > 0) {
    const jitterPhase = (game.time || 0) * 72;
    const shakeX = game.shakeX === undefined ? 0.6 : game.shakeX;
    const shakeY = game.shakeY === undefined ? 0.6 : game.shakeY;
    c.translate(
      Math.sin(jitterPhase) * game.shake * shakeX,
      Math.cos(jitterPhase * 1.31) * game.shake * shakeY,
    );
  }
  switch (game.screen) {
    case 'title': renderTitle(c, game); break;
    case 'battle': renderBattle(c, game, ui); break;
    case 'draft': renderDraft(c, game); break;
    case 'win': renderEnd(c, game, true); break;
    case 'loss': renderEnd(c, game, false); break;
    default: break;
  }
  c.restore();
}
