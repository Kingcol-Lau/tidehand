// Browser shell around the duel: owns the canvas, translates pointer
// and keyboard input into state moves, schedules each sound effect
// against the animation it belongs to, and drives the frame loop.
// Screenshot poses arrive through the query string for the dossier.
import { newGame, startBout, playCard, endTurn, pickRelic, tick } from './state.js';
import * as stateApi from './state.js';
import { render, W, H } from './render.js';
import { sfx, ensureAudio } from './audio.js';
import { applyPose } from './shots.js';

const surface = document.getElementById('game');
const brush = surface.getContext('2d');
const query = new URLSearchParams(location.search);

let g = newGame(Number(query.get('seed') || 20261218));
const ui = { hover: -1, lifts: [] };

if (query.get('shot')) applyPose(g, query.get('shot'));
else if (query.get('play')) startBout(g);

// The canvas scales to its container; input maps back into the fixed
// logical stage the renderer draws in.
function stagePoint(event) {
  const box = surface.getBoundingClientRect();
  return {
    x: ((event.clientX - box.left) * W) / box.width,
    y: ((event.clientY - box.top) * H) / box.height,
  };
}

function inside(rect, point) {
  return Boolean(
    rect &&
      point.x >= rect.x &&
      point.x <= rect.x + rect.w &&
      point.y >= rect.y &&
      point.y <= rect.y + rect.h,
  );
}

const cueLater = (delayMs, name, suit) =>
  setTimeout(() => sfx(name, g.muted, suit), delayMs);

// Combos are stamped onto the state as they pay out. Watching that
// stamp (rather than each call site) catches every route to a combo
// and fires the fanfare exactly once per new stamp.
let announcedCombo = null;

function comboStamp() {
  const stamp = g && g.lastCombo;
  if (!stamp) return null;
  return typeof stamp === 'object' ? JSON.stringify(stamp) : String(stamp);
}

function announceCombo(delayMs = 0) {
  const stamp = comboStamp();
  if (stamp && stamp !== announcedCombo) {
    announcedCombo = stamp;
    if (delayMs > 0) cueLater(delayMs, 'combo');
    else sfx('combo', g.muted);
  } else if (!stamp) {
    announcedCombo = null;
  }
}

const EFFECT_CUES = { block: 'block', heal: 'heal', draw: 'draw', energy: 'energy' };

function attemptPlay(index) {
  const outcome = playCard(g, index);
  if (!outcome.ok) {
    sfx('deny', g.muted);
    return;
  }
  // Sound follows the picture: whoosh and suit pitch at launch, the
  // thud as the card lands, then bell, fanfare and tide sweep.
  sfx('play', g.muted);
  sfx('suit', g.muted, outcome.suit);
  cueLater(340, 'attack');
  if (outcome.countered) cueLater(200, 'counter');
  announceCombo(260);
  cueLater(430, 'tide');
  const riderCue = EFFECT_CUES[outcome.effect];
  if (riderCue) cueLater(480, riderCue);
  if (g.screen === 'draft' || g.screen === 'win') cueLater(520, 'win');
}

function attemptEndTurn() {
  const lifeBefore = g.player.hp;
  sfx('endturn', g.muted);
  endTurn(g);
  announceCombo(300);
  cueLater(520, g.player.hp < lifeBefore ? 'hurt' : 'block');
  if (g.screen === 'loss') {
    cueLater(650, 'loss');
  } else if (g.screen === 'battle') {
    cueLater(900, 'intent');
    cueLater(1150, 'turn');
  }
}

function freshRun(seed) {
  const wasMuted = g.muted;
  g = newGame(seed);
  g.muted = wasMuted;
  announcedCombo = null;
}

function restartRun() {
  freshRun(Math.floor(Math.random() * 1e9));
  startBout(g);
}

// One shared ladder per calendar day. The state module owns the seed
// rule; the inline fallback keeps the button working regardless.
function dailyRun() {
  let seed;
  if (typeof stateApi.dailySeed === 'function') {
    seed = stateApi.dailySeed();
  } else {
    const today = new Date();
    seed = today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate();
  }
  freshRun(seed);
  sfx('tide', g.muted);
  startBout(g);
  cueLater(150, 'intent');
  cueLater(350, 'draw');
}

// Past the championship, keep climbing instead of starting over.
function keepClimbing() {
  if (typeof stateApi.continueLadder !== 'function') return false;
  stateApi.continueLadder(g);
  announcedCombo = null;
  sfx('draft', g.muted);
  cueLater(250, 'draw');
  cueLater(450, 'intent');
  return true;
}

function openBoutWithCues() {
  sfx('click', g.muted);
  startBout(g);
  cueLater(150, 'intent');
  cueLater(350, 'draw');
}

let lastHoverCueAt = 0;

surface.addEventListener('pointerdown', () => ensureAudio());

surface.addEventListener('mousemove', (event) => {
  const point = stagePoint(event);
  const previousHover = ui.hover;
  ui.hover = -1;
  if (g._cardRects) {
    for (const rect of g._cardRects) {
      if (inside(rect, point)) ui.hover = rect.index;
    }
  }
  const hoverChanged = ui.hover >= 0 && ui.hover !== previousHover;
  if (hoverChanged && performance.now() - lastHoverCueAt > 90) {
    lastHoverCueAt = performance.now();
    sfx('hover', g.muted);
  }
  const overButton =
    ui.hover >= 0 ||
    inside(g._endRect, point) ||
    inside(g._playRect, point) ||
    inside(g._climbRect, point) ||
    inside(g._dailyRect, point);
  surface.style.cursor = overButton ? 'pointer' : 'default';
});

surface.addEventListener('click', (event) => {
  ensureAudio();
  const point = stagePoint(event);

  if (g.screen === 'title' && inside(g._dailyRect, point)) {
    sfx('click', g.muted);
    dailyRun();
    return;
  }
  if (g.screen === 'title' && inside(g._playRect, point)) {
    openBoutWithCues();
    return;
  }
  if (g.screen === 'win' && inside(g._climbRect, point) && keepClimbing()) return;
  if ((g.screen === 'win' || g.screen === 'loss') && inside(g._playRect, point)) {
    sfx('click', g.muted);
    restartRun();
    cueLater(150, 'draw');
    return;
  }
  if (g.screen === 'draft' && g._draftRects) {
    for (const rect of g._draftRects) {
      if (!inside(rect, point)) continue;
      pickRelic(g, rect.index);
      sfx('draft', g.muted);
      cueLater(250, 'draw');
      return;
    }
  }
  if (g.screen === 'battle') {
    if (inside(g._endRect, point)) {
      attemptEndTurn();
      return;
    }
    if (g._cardRects) {
      for (const rect of g._cardRects) {
        if (!inside(rect, point)) continue;
        attemptPlay(rect.index);
        return;
      }
    }
  }
});

// Keys mirror the buttons: digits play or draft, E ends the turn,
// D opens the daily tide, C climbs on, M toggles sound.
window.addEventListener('keydown', (event) => {
  ensureAudio();
  const key = event.key.toLowerCase();

  if (key === 'm') {
    g.muted = !g.muted;
    if (!g.muted) sfx('click', false);
    return;
  }
  if (g.screen === 'title' && key === 'd') {
    sfx('click', g.muted);
    dailyRun();
    return;
  }
  if (g.screen === 'title' && (key === 'enter' || key === ' ')) {
    sfx('click', g.muted);
    startBout(g);
    cueLater(150, 'intent');
    return;
  }
  if (g.screen === 'win' && key === 'c' && keepClimbing()) return;
  if ((g.screen === 'win' || g.screen === 'loss') && (key === 'r' || key === 'enter')) {
    restartRun();
    return;
  }
  if (g.screen === 'draft' && ['1', '2', '3'].includes(key)) {
    pickRelic(g, Number(key) - 1);
    sfx('draft', g.muted);
    cueLater(250, 'draw');
    return;
  }
  if (g.screen === 'battle') {
    if (key === 'e' || key === 'enter') attemptEndTurn();
    else if (/^[1-9]$/.test(key)) attemptPlay(Number(key) - 1);
  }
});

let previousFrameAt = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - previousFrameAt) / 1000);
  previousFrameAt = now;
  tick(g, dt);
  announceCombo(0);

  // Hovered cards ease upward; the lift relaxes back when released.
  const handSize = g.player ? g.player.hand.length : 0;
  const slots = Math.max(handSize, ui.lifts.length);
  for (let i = 0; i < slots; i += 1) {
    const target = ui.hover === i ? 18 : 0;
    const current = ui.lifts[i] || 0;
    ui.lifts[i] = current + (target - current) * Math.min(1, dt * 14);
  }

  render(brush, g, ui);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
