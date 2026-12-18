// Painted layer for TIDEHAND. Everything on screen that is not text layout
// starts here: four miniature landscapes, the card chassis, rival faces,
// and the sunset pier the table sits on. Pure canvas, no image assets.
import { suitById, finishById } from './cards.js';

export const RARITY_TIERS = ['common', 'rare', 'epic', 'crown'];

// Rank decides how dressed-up a card looks. The thresholds deliberately
// make high cards feel like prizes before you even read their numbers.
export function rarityOf(rank) {
  const table = [
    [12, { id: 'crown', label: 'CROWN', frame: '#f5b921', inner: '#fff3c4', gem: '#ffcf3f' }],
    [10, { id: 'epic', label: 'EPIC', frame: '#8b5cf6', inner: '#efe7ff', gem: '#b78cff' }],
    [6, { id: 'rare', label: 'RARE', frame: '#2e7fc2', inner: '#e3f2ff', gem: '#35b6ff' }],
  ];
  for (const [floor, tier] of table) {
    if (rank >= floor) return tier;
  }
  return { id: 'common', label: '', frame: '#8a6d4b', inner: '#fffaf0', gem: '#c9b18c' };
}

// Rounded-rectangle path; callers decide fill versus stroke afterwards.
export function rr(c, left, top, width, height, radius) {
  const right = left + width;
  const bottom = top + height;
  c.beginPath();
  c.moveTo(left + radius, top);
  c.arcTo(right, top, right, bottom, radius);
  c.arcTo(right, bottom, left, bottom, radius);
  c.arcTo(left, bottom, left, top, radius);
  c.arcTo(left, top, right, top, radius);
  c.closePath();
}

// One-call label painter so every caption shares baseline behaviour.
export function text(c, words, cx, cy, px, colour, align = 'center', weight = 'bold') {
  c.fillStyle = colour;
  c.font = `${weight} ${px}px Verdana, sans-serif`;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(words, cx, cy);
}

function shape(c, corners, colour) {
  c.fillStyle = colour;
  c.beginPath();
  corners.forEach(([px, py], idx) => {
    if (idx === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  });
  c.closePath();
  c.fill();
}

function disc(c, cx, cy, radius, colour) {
  c.fillStyle = colour;
  c.beginPath();
  c.arc(cx, cy, radius, 0, Math.PI * 2);
  c.fill();
}

// A tiny linear congruential generator: identical seed, identical specks,
// so a given card never changes its painting between frames.
function specks(seed, count) {
  let state = (seed * 2654435761) >>> 0;
  const pairs = [];
  const next = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  while (pairs.length < count) pairs.push([next(), next()]);
  return pairs;
}

function skyWash(c, top, height, stops) {
  const grad = c.createLinearGradient(0, top, 0, top + height);
  for (const [at, colour] of stops) grad.addColorStop(at, colour);
  return grad;
}

// ---- the four suit landscapes; each grows a little with rank ----

function paintEmber(c, left, top, width, height, rank) {
  c.fillStyle = skyWash(c, top, height, [[0, '#ffd98a'], [0.55, '#ff8a3d'], [1, '#c23c12']]);
  c.fillRect(left, top, width, height);
  disc(c, left + width * 0.72, top + height * 0.30, height * 0.20, '#fff3c4');
  shape(c, [[left, top + height], [left + width * 0.34, top + height * 0.38], [left + width * 0.62, top + height]], '#7a2408');
  shape(c, [[left + width * 0.42, top + height], [left + width * 0.78, top + height * 0.52], [left + width, top + height]], '#93300d');
  shape(c, [
    [left + width * 0.285, top + height * 0.50],
    [left + width * 0.34, top + height * 0.38],
    [left + width * 0.40, top + height * 0.50],
    [left + width * 0.36, top + height * 0.62],
    [left + width * 0.325, top + height * 0.55],
  ], '#ffb03a');
  const flameH = height * (0.30 + rank * 0.012);
  const midX = left + width * 0.5;
  const baseY = top + height * 0.86;
  shape(c, [
    [midX, baseY - flameH],
    [midX + flameH * 0.42, baseY - flameH * 0.25],
    [midX + flameH * 0.30, baseY],
    [midX - flameH * 0.30, baseY],
    [midX - flameH * 0.42, baseY - flameH * 0.25],
  ], '#ff5a1f');
  shape(c, [
    [midX, baseY - flameH * 0.62],
    [midX + flameH * 0.22, baseY - flameH * 0.18],
    [midX + flameH * 0.14, baseY],
    [midX - flameH * 0.14, baseY],
    [midX - flameH * 0.22, baseY - flameH * 0.18],
  ], '#ffd23f');
  for (const [u, v] of specks(rank * 7 + 1, 7)) {
    disc(c, left + u * width, top + v * height * 0.6, 2.2, '#ffe9a8');
  }
}

function paintLeaf(c, left, top, width, height, rank) {
  c.fillStyle = skyWash(c, top, height, [[0, '#d8f7c8'], [0.6, '#7ed492'], [1, '#1e7a45']]);
  c.fillRect(left, top, width, height);
  disc(c, left + width * 0.24, top + height * 0.26, height * 0.15, '#fffbe0');
  shape(c, [
    [left, top + height],
    [left, top + height * 0.72],
    [left + width * 0.5, top + height * 0.60],
    [left + width, top + height * 0.74],
    [left + width, top + height],
  ], '#14663a');
  const trunkX = left + width * 0.52;
  const groundY = top + height * 0.98;
  const trunkH = height * (0.30 + rank * 0.012);
  shape(c, [
    [trunkX - width * 0.045, groundY],
    [trunkX - width * 0.02, groundY - trunkH],
    [trunkX + width * 0.02, groundY - trunkH],
    [trunkX + width * 0.045, groundY],
  ], '#6b4226');
  const canopy = height * (0.17 + rank * 0.008);
  const canopyY = groundY - trunkH;
  disc(c, trunkX, canopyY - canopy * 0.35, canopy, '#1e9e57');
  disc(c, trunkX - canopy * 0.75, canopyY - canopy * 0.05, canopy * 0.68, '#27b364');
  disc(c, trunkX + canopy * 0.75, canopyY - canopy * 0.05, canopy * 0.68, '#178a49');
  disc(c, trunkX, canopyY - canopy * 0.85, canopy * 0.62, '#3ecf6e');
  for (const [u, v] of specks(rank * 11 + 3, 9)) {
    disc(c, left + u * width, top + height * 0.55 + v * height * 0.4, 2.4, '#ffe66d');
  }
}

function paintStar(c, left, top, width, height, rank) {
  c.fillStyle = skyWash(c, top, height, [[0, '#241047'], [0.65, '#4b2382'], [1, '#7a4fd0']]);
  c.fillRect(left, top, width, height);
  for (const [u, v] of specks(rank * 13 + 5, 26)) {
    disc(c, left + u * width, top + v * height, 1.6, '#ffffff');
  }
  const midX = left + width * 0.5;
  const midY = top + height * 0.46;
  const outer = height * (0.20 + rank * 0.012);
  const points = [];
  for (let step = 0; step < 10; step++) {
    const angle = -Math.PI / 2 + step * Math.PI / 5;
    const reach = step % 2 ? outer * 0.45 : outer;
    points.push([midX + Math.cos(angle) * reach, midY + Math.sin(angle) * reach]);
  }
  shape(c, points, '#ffd23f');
  disc(c, midX, midY, outer * 0.20, '#fff3c4');
  shape(c, [
    [left, top + height],
    [left + width * 0.3, top + height * 0.78],
    [left + width * 0.62, top + height * 0.88],
    [left + width, top + height * 0.74],
    [left + width, top + height],
  ], '#1a0b38');
  c.strokeStyle = 'rgba(255,255,255,0.75)';
  c.lineWidth = 2.5;
  c.beginPath();
  c.moveTo(left + width * 0.12, top + height * 0.22);
  c.lineTo(left + width * 0.34, top + height * 0.40);
  c.stroke();
  disc(c, left + width * 0.12, top + height * 0.22, 3.4, '#ffffff');
}

function paintWave(c, left, top, width, height, rank) {
  c.fillStyle = skyWash(c, top, height, [[0, '#bfe9ff'], [0.5, '#35b6ff'], [1, '#0a4d7a']]);
  c.fillRect(left, top, width, height);
  disc(c, left + width * 0.80, top + height * 0.24, height * 0.14, '#fffbe0');
  const curl = height * (0.34 + rank * 0.016);
  const curlX = left + width * 0.44;
  const curlY = top + height * 0.62;
  const rings = [[1, '#0e7fc2'], [0.72, '#35b6ff'], [0.44, '#bfe9ff']];
  for (const [scale, colour] of rings) {
    c.fillStyle = colour;
    c.beginPath();
    c.arc(curlX, curlY, curl * scale, Math.PI * 0.95, Math.PI * 2.05);
    c.fill();
  }
  for (let band = 0; band < 4; band++) {
    const waveY = top + height * (0.72 + band * 0.08);
    c.strokeStyle = band % 2 ? 'rgba(255,255,255,0.85)' : 'rgba(10,77,122,0.55)';
    c.lineWidth = 3.5;
    c.beginPath();
    for (let px = 0; px <= width; px += 8) {
      const py = waveY + Math.sin((px / width) * Math.PI * 3 + band * 1.7) * 3.5;
      if (px === 0) c.moveTo(left + px, py);
      else c.lineTo(left + px, py);
    }
    c.stroke();
  }
  for (const [u, v] of specks(rank * 17 + 9, 6)) {
    disc(c, left + width * 0.2 + u * width * 0.55, top + height * 0.18 + v * height * 0.3, 2.6, '#ffffff');
  }
}

export const SUIT_SCENES = { ember: paintEmber, leaf: paintLeaf, star: paintStar, wave: paintWave };

// Three stagings rotate by rank so a full deck never looks like four
// paintings photocopied twelve times each.
function staging(c, card, left, top, width, height) {
  const variant = card.rank % 3;
  if (variant === 0) {
    // Dark wedges lean in from both edges, framing the subject.
    shape(c, [[left, top + height], [left, top + height * 0.45], [left + width * 0.20, top + height]], 'rgba(10,20,30,0.38)');
    shape(c, [[left + width, top + height], [left + width, top + height * 0.45], [left + width * 0.80, top + height]], 'rgba(10,20,30,0.38)');
  } else if (variant === 1) {
    // Slanted light shafts dropping from the top edge.
    for (let shaft = 0; shaft < 3; shaft++) {
      shape(c, [
        [left + width * (0.55 + shaft * 0.16), top],
        [left + width * (0.66 + shaft * 0.16), top],
        [left + width * (0.30 + shaft * 0.20), top + height],
        [left + width * (0.14 + shaft * 0.20), top + height],
      ], 'rgba(255,250,210,0.20)');
    }
  } else {
    // A horizon strip with dust motes drifting above it.
    c.fillStyle = 'rgba(10,20,30,0.14)';
    c.fillRect(left, top + height * 0.86, width, height * 0.14);
    for (const [u, v] of specks(card.rank * 23 + 4, 8)) {
      disc(c, left + u * width, top + v * height * 0.7, 2.0, 'rgba(255,255,255,0.75)');
    }
  }
  // Every variant gets the same soft shadow along its foot.
  c.fillStyle = 'rgba(0,0,0,0.16)';
  c.fillRect(left, top + height * 0.82, width, height * 0.18);
}

// ---- card face: frame, painting, badges, name, attack, effect ----
export function drawCardFace(c, card, left, top, width, height, opts = {}) {
  const suit = suitById(card.suit);
  const tier = rarityOf(card.rank);
  c.save();
  if (opts.lift) top -= opts.lift;
  if (opts.alpha !== undefined) c.globalAlpha = opts.alpha;

  // Drop shadow, body fill, then the rarity-coloured rim.
  c.fillStyle = 'rgba(20,10,0,0.35)';
  rr(c, left + 4, top + 7, width, height, 15);
  c.fill();
  c.fillStyle = opts.dim ? '#cfc8b8' : tier.inner;
  rr(c, left, top, width, height, 15);
  c.fill();
  c.strokeStyle = opts.highlight ? '#ffe600' : tier.frame;
  c.lineWidth = opts.highlight ? 7 : (tier.id === 'common' ? 4 : 6);
  rr(c, left, top, width, height, 15);
  c.stroke();
  c.strokeStyle = suit.dark;
  c.lineWidth = 2;
  rr(c, left + 6, top + 6, width - 12, height - 12, 11);
  c.stroke();

  // Gilded and prismatic finishes announce themselves with a second rim
  // plus a tag along the bottom edge.
  const finish = finishById(card.finish);
  if (finish.frame) {
    c.strokeStyle = finish.frame;
    c.lineWidth = 3.5;
    rr(c, left + 3, top + 3, width - 6, height - 6, 13);
    c.stroke();
    c.fillStyle = finish.frame;
    rr(c, left + width / 2 - 34, top + height - 17, 68, 15, 7);
    c.fill();
    text(c, `${finish.name.toUpperCase()} +${finish.bonus}`, left + width / 2, top + height - 9, 10.5, '#2b1608');
  }

  // The painted window and its border.
  const winX = left + 11;
  const winY = top + 11;
  const winW = width - 22;
  const winH = height * 0.44;
  SUIT_SCENES[card.suit](c, winX, winY, winW, winH, card.rank);
  staging(c, card, winX, winY, winW, winH);
  c.strokeStyle = suit.dark;
  c.lineWidth = 2.5;
  rr(c, winX, winY, winW, winH, 8);
  c.stroke();

  // Rank medallion top-left, cost diamond top-right.
  const badgeR = Math.max(13, width * 0.115);
  disc(c, left + badgeR + 4, top + badgeR + 4, badgeR, suit.dark);
  c.strokeStyle = '#ffffff';
  c.lineWidth = 2.5;
  c.beginPath();
  c.arc(left + badgeR + 4, top + badgeR + 4, badgeR, 0, Math.PI * 2);
  c.stroke();
  let rankMark;
  if (card.rank === 1) rankMark = 'A';
  else if (card.rank === 11) rankMark = 'J';
  else if (card.rank === 12) rankMark = '♛';
  else rankMark = `${card.rank}`;
  text(c, rankMark, left + badgeR + 4, top + badgeR + 5, badgeR * 1.05, '#ffffff');
  const shownCost = opts.cost !== undefined ? opts.cost : card.cost;
  shape(c, [
    [left + width - badgeR - 4, top + 4],
    [left + width - 4, top + badgeR + 4],
    [left + width - badgeR - 4, top + badgeR * 2 + 4],
    [left + width - badgeR * 2 - 4, top + badgeR + 4],
  ], '#17324a');
  text(c, `${shownCost}`, left + width - badgeR - 4, top + badgeR + 5, badgeR * 1.15, '#ffe66d');

  // Rarity ribbon straddles the bottom edge of the painting.
  if (tier.label) {
    c.fillStyle = tier.frame;
    rr(c, left + width / 2 - 34, winY + winH - 11, 68, 21, 10);
    c.fill();
    text(c, tier.label, left + width / 2, winY + winH, 12.5, '#ffffff');
  }

  // Name shrinks to fit long titles; suit line sits beneath it.
  const namePx = Math.max(12, Math.min(width * 0.14, (width - 20) / (card.name.length * 0.82)));
  text(c, card.name.toUpperCase(), left + width / 2, top + height * 0.575, namePx, '#17324a');
  text(c, `${suit.glyph} ${suit.name} ${suit.glyph}`, left + width / 2, top + height * 0.655, Math.max(11, width * 0.105), suit.dark);

  // Attack slab turns brighter red when something boosted the number.
  const shownPower = opts.power !== undefined ? opts.power : card.power;
  const boosted = opts.power !== undefined && opts.power > card.power;
  c.fillStyle = boosted ? '#c22f2f' : '#8a2d08';
  rr(c, left + width / 2 - width * 0.37, top + height * 0.705, width * 0.74, height * 0.135, 12);
  c.fill();
  text(c, `ATK ${shownPower}`, left + width / 2, top + height * 0.775, Math.max(15, width * 0.175), '#ffffff');

  if (card.effect.text) {
    c.fillStyle = '#0e6e5c';
    rr(c, left + width / 2 - width * 0.37, top + height * 0.865, width * 0.74, height * 0.105, 10);
    c.fill();
    text(c, card.effect.text, left + width / 2, top + height * 0.92, Math.max(11, width * 0.11), '#ffffff');
  } else {
    text(c, '· · ·', left + width / 2, top + height * 0.92, 14, '#b8a888');
  }

  // Foil sheen for the two top tiers, clipped by construction.
  if (tier.id === 'epic' || tier.id === 'crown') {
    shape(c, [
      [left + width * 0.18, top + 8],
      [left + width * 0.42, top + 8],
      [left + width * 0.20, top + height - 8],
      [left + 8, top + height - 8],
    ], tier.id === 'crown' ? 'rgba(255,215,80,0.20)' : 'rgba(200,170,255,0.20)');
    for (const [u, v] of specks(card.rank * 31 + 2, 5)) {
      text(c, '✦', left + 20 + u * (width - 40), top + 20 + v * height * 0.36, 12, 'rgba(255,255,255,0.9)');
    }
  }

  if (opts.dim) {
    c.fillStyle = 'rgba(60,50,40,0.28)';
    rr(c, left, top, width, height, 15);
    c.fill();
  }
  c.restore();
}

export function drawCardBackArt(c, left, top, width, height, colour) {
  c.fillStyle = 'rgba(20,10,0,0.32)';
  rr(c, left + 3, top + 5, width, height, 12);
  c.fill();
  c.fillStyle = colour;
  rr(c, left, top, width, height, 12);
  c.fill();
  const rims = [
    [7, 'rgba(255,255,255,0.9)', 3, 9],
    [13, 'rgba(255,255,255,0.55)', 2, 7],
  ];
  for (const [inset, rimColour, rimWidth, corner] of rims) {
    c.strokeStyle = rimColour;
    c.lineWidth = rimWidth;
    rr(c, left + inset, top + inset, width - inset * 2, height - inset * 2, corner);
    c.stroke();
  }
  text(c, '≋', left + width / 2, top + height / 2, height * 0.40, '#ffffff');
}

// ---- rival faces: hat, temper and accessories escalate up the ladder ----
const SKIN_TONES = ['#f2c79b', '#e0a878', '#c98a5a', '#f7d7b5', '#a96b42', '#eec39f'];

export function drawPortrait(c, rival, bout, cx, cy, radius, flash = 0) {
  disc(c, cx, cy, radius + 5, '#17324a');
  disc(c, cx, cy, radius, rival.hue);
  disc(c, cx, cy + radius * 0.08, radius * 0.62, SKIN_TONES[bout % SKIN_TONES.length]);

  // Brim first, then the crown of the hat, taller for later rivals.
  c.fillStyle = '#17324a';
  c.beginPath();
  c.ellipse(cx, cy - radius * 0.42, radius * 0.78, radius * 0.20, 0, 0, Math.PI * 2);
  c.fill();
  rr(c, cx - radius * 0.42, cy - radius * (0.78 + Math.min(0.22, bout * 0.03)), radius * 0.84, radius * 0.42, 8);
  c.fill();
  c.fillStyle = rival.hue;
  c.fillRect(cx - radius * 0.42, cy - radius * 0.50, radius * 0.84, radius * 0.12);
  if (bout >= 5) text(c, '♛', cx, cy - radius * 0.66, radius * 0.42, '#ffd23f');

  const eyeY = cy + radius * 0.02;
  const eyeGap = radius * 0.26;
  disc(c, cx - eyeGap, eyeY, radius * 0.075, '#17324a');
  disc(c, cx + eyeGap, eyeY, radius * 0.075, '#17324a');

  // Brows slant inward once the ladder gets serious.
  c.strokeStyle = '#17324a';
  c.lineWidth = Math.max(2, radius * 0.055);
  c.beginPath();
  if (bout >= 3) {
    c.moveTo(cx - eyeGap - radius * 0.14, eyeY - radius * 0.20);
    c.lineTo(cx - eyeGap + radius * 0.12, eyeY - radius * 0.11);
    c.moveTo(cx + eyeGap + radius * 0.14, eyeY - radius * 0.20);
    c.lineTo(cx + eyeGap - radius * 0.12, eyeY - radius * 0.11);
  } else {
    c.moveTo(cx - eyeGap - radius * 0.13, eyeY - radius * 0.16);
    c.lineTo(cx - eyeGap + radius * 0.13, eyeY - radius * 0.16);
    c.moveTo(cx + eyeGap - radius * 0.13, eyeY - radius * 0.16);
    c.lineTo(cx + eyeGap + radius * 0.13, eyeY - radius * 0.16);
  }
  c.stroke();

  c.beginPath();
  if (bout >= 3) c.arc(cx, cy + radius * 0.52, radius * 0.22, Math.PI * 1.15, Math.PI * 1.85);
  else c.arc(cx, cy + radius * 0.28, radius * 0.24, Math.PI * 0.15, Math.PI * 0.85);
  c.stroke();

  if (bout % 3 === 2) {
    c.beginPath();
    c.ellipse(cx, cy + radius * 0.34, radius * 0.30, radius * 0.09, 0, 0, Math.PI * 2);
    c.fillStyle = '#4a3220';
    c.fill();
  }

  // One signature accessory per rival, rotating through six looks.
  const accessory = bout % 6;
  if (accessory === 1) {
    c.strokeStyle = '#17324a';
    c.lineWidth = 2.5;
    for (const side of [-1, 1]) {
      c.beginPath();
      c.arc(cx + side * eyeGap, eyeY, radius * 0.17, 0, Math.PI * 2);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(cx - eyeGap + radius * 0.17, eyeY);
    c.lineTo(cx + eyeGap - radius * 0.17, eyeY);
    c.stroke();
  } else if (accessory === 2) {
    disc(c, cx - radius * 0.58, cy + radius * 0.30, radius * 0.07, '#ffd23f');
    c.strokeStyle = 'rgba(150,60,40,0.85)';
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(cx + eyeGap + radius * 0.16, eyeY - radius * 0.22);
    c.lineTo(cx + eyeGap + radius * 0.05, eyeY + radius * 0.20);
    c.stroke();
  } else if (accessory === 3) {
    c.fillStyle = 'rgba(20,40,30,0.35)';
    c.beginPath();
    c.ellipse(cx, cy - radius * 0.30, radius * 0.66, radius * 0.34, 0, Math.PI, Math.PI * 2);
    c.fill();
  } else if (accessory === 4) {
    text(c, '★', cx + radius * 0.44, cy - radius * 0.34, radius * 0.34, '#ffd23f');
    disc(c, cx - radius * 0.40, cy + radius * 0.30, radius * 0.10, 'rgba(255,120,120,0.55)');
    disc(c, cx + radius * 0.40, cy + radius * 0.30, radius * 0.10, 'rgba(255,120,120,0.55)');
  } else if (accessory === 5) {
    c.fillStyle = 'rgba(23,50,74,0.88)';
    c.beginPath();
    c.ellipse(cx + radius * 0.28, cy - radius * 0.02, radius * 0.34, radius * 0.30, 0, -Math.PI / 2, Math.PI / 2);
    c.fill();
    disc(c, cx + eyeGap, eyeY, radius * 0.075, '#ffe66d');
  }

  if (bout >= 8) {
    c.strokeStyle = 'rgba(255,210,63,0.85)';
    c.lineWidth = 3;
    c.setLineDash([8, 7]);
    c.beginPath();
    c.arc(cx, cy, radius + 10, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
  }

  if (flash > 0) {
    c.globalAlpha = Math.min(0.38, flash);
    disc(c, cx, cy, radius, '#ff3b30');
    c.globalAlpha = 1;
    c.strokeStyle = '#ff3b30';
    c.lineWidth = 5;
    c.beginPath();
    c.arc(cx, cy, radius + 3, 0, Math.PI * 2);
    c.stroke();
  }
}

// ---- the room itself: pier, sunset, wooden rim, green felt ----
export function drawRoom(c, tableName, tideColour) {
  const stageW = 1280;
  const stageH = 720;
  const dusk = c.createLinearGradient(0, 0, 0, stageH);
  dusk.addColorStop(0, '#ffe9b8');
  dusk.addColorStop(0.42, '#ffb26b');
  dusk.addColorStop(1, '#b34a20');
  c.fillStyle = dusk;
  c.fillRect(0, 0, stageW, stageH);
  disc(c, 1168, 84, 46, '#fff3d6');
  disc(c, 1168, 84, 62, 'rgba(255,243,214,0.35)');

  // Headland silhouette, pier posts, and a few glints on the water.
  shape(c, [[0, 150], [190, 96], [360, 150], [360, 190], [0, 190]], 'rgba(122,59,18,0.45)');
  c.fillStyle = 'rgba(90,44,14,0.55)';
  for (let post = 0; post < 7; post++) c.fillRect(24 + post * 34, 150, 7, 58);
  c.fillRect(16, 146, 240, 8);
  c.strokeStyle = 'rgba(255,255,255,0.5)';
  c.lineWidth = 2.5;
  for (const [glintX, glintY, glintW] of [[60, 226, 90], [150, 252, 60], [1080, 220, 110], [1150, 254, 70]]) {
    c.beginPath();
    c.moveTo(glintX, glintY);
    c.lineTo(glintX + glintW, glintY);
    c.stroke();
  }

  // Table stack: shadow, dark wood, lighter wood, felt.
  const layers = [
    [44, 96, 1192, 584, 48, 'rgba(40,16,0,0.35)'],
    [36, 86, 1208, 584, 48, '#7a3b12'],
    [48, 96, 1184, 564, 42, '#96501e'],
  ];
  for (const [lx, ly, lw, lh, corner, fill] of layers) {
    c.fillStyle = fill;
    rr(c, lx, ly, lw, lh, corner);
    c.fill();
  }
  const felt = c.createLinearGradient(0, 110, 0, 650);
  felt.addColorStop(0, '#12836e');
  felt.addColorStop(1, '#0a5c4c');
  c.fillStyle = felt;
  rr(c, 64, 110, 1152, 536, 36);
  c.fill();
  c.strokeStyle = tideColour;
  c.lineWidth = 3;
  rr(c, 64, 110, 1152, 536, 36);
  c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.20)';
  c.lineWidth = 2.5;
  c.beginPath();
  c.ellipse(640, 378, 300, 104, 0, 0, Math.PI * 2);
  c.stroke();

  // Compass rose engraved where the tide cycle lives.
  c.strokeStyle = 'rgba(255,230,109,0.28)';
  c.lineWidth = 2;
  c.beginPath();
  c.arc(640, 378, 46, 0, Math.PI * 2);
  c.stroke();
  for (let point = 0; point < 4; point++) {
    const heading = point * Math.PI / 2 - Math.PI / 2;
    shape(c, [
      [640 + Math.cos(heading) * 44, 378 + Math.sin(heading) * 44],
      [640 + Math.cos(heading + 0.32) * 14, 378 + Math.sin(heading + 0.32) * 14],
      [640 + Math.cos(heading - 0.32) * 14, 378 + Math.sin(heading - 0.32) * 14],
    ], 'rgba(255,230,109,0.30)');
  }

  // Felt speckle and wood grain keep big flat areas from looking empty.
  for (const [u, v] of specks(99, 60)) {
    disc(c, 90 + u * 1100, 130 + v * 500, 1.6, 'rgba(255,255,255,0.07)');
  }
  c.strokeStyle = 'rgba(60,28,6,0.35)';
  c.lineWidth = 2;
  for (let grain = 0; grain < 5; grain++) {
    c.beginPath();
    c.moveTo(70 + grain * 8, 640 + grain * 5);
    c.lineTo(1210 - grain * 8, 640 + grain * 5);
    c.stroke();
  }

  // Paper lanterns hang at both ends of the table.
  for (const lampX of [86, 1194]) {
    c.strokeStyle = 'rgba(60,28,6,0.8)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(lampX, 96);
    c.lineTo(lampX, 128);
    c.stroke();
    c.fillStyle = '#ffdf8a';
    c.beginPath();
    c.ellipse(lampX, 152, 20, 25, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#c23c12';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(lampX, 152, 20, 25, 0, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.ellipse(lampX, 152, 10, 25, 0, 0, Math.PI * 2);
    c.stroke();
    disc(c, lampX, 152, 30, 'rgba(255,220,130,0.20)');
  }

  // Chip stacks parked on the near rim.
  const chipColours = ['#b3001b', '#0a4d7a', '#0d7a3a', '#f5b921'];
  chipColours.forEach((chipColour, stackIdx) => {
    for (let chip = 0; chip < 3 - (stackIdx % 2); chip++) {
      c.fillStyle = chipColour;
      c.beginPath();
      c.ellipse(118 + stackIdx * 26, 640 - chip * 7, 12, 5, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.8)';
      c.lineWidth = 1.5;
      c.stroke();
    }
  });

  if (tableName) {
    text(c, tableName.toUpperCase(), 1188, 634, 15, 'rgba(255,255,255,0.40)', 'right');
  }
}
