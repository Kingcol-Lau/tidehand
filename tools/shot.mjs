// Records canvas draw ops for a screenshot pose as JSON (rasterized by
// tools/raster.py). Usage: node tools/shot.mjs cover > /tmp/cover.json
// The pose is a real game state rendered by the real render() code.
import { newGame } from '../game/src/state.js';
import { render } from '../game/src/render.js';
import { applyPose } from '../game/src/shots.js';

const ops = [];
let state = { fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: 'bold 20px Verdana', textAlign: 'center', textBaseline: 'middle', globalAlpha: 1, dash: [] };
const stack = [];
let path = [];
let transform = [1, 0, 0, 1, 0, 0];
function ser(style) {
  if (style && typeof style === 'object' && style.__grad) return { grad: style.__grad, stops: style.stops };
  return style;
}
const ctx = {
  save() { stack.push({ state: { ...state }, transform: transform.slice() }); },
  restore() { const s = stack.pop(); if (s) { state = s.state; transform = s.transform; } },
  translate(x, y) { transform[4] += transform[0] * x + transform[2] * y; transform[5] += transform[1] * x + transform[3] * y; },
  rotate(a) { const c = Math.cos(a), s = Math.sin(a); transform = [transform[0] * c + transform[2] * s, transform[1] * c + transform[3] * s, -transform[0] * s + transform[2] * c, -transform[1] * s + transform[3] * c, transform[4], transform[5]]; },
  scale(x, y) { transform = [transform[0] * x, transform[1] * x, transform[2] * y, transform[3] * y, transform[4], transform[5]]; },
  beginPath() { path = []; },
  moveTo(x, y) { path.push(['M', x, y]); },
  lineTo(x, y) { path.push(['L', x, y]); },
  arcTo(x1, y1, x2, y2, r) { path.push(['A2', x1, y1, x2, y2, r]); },
  arc(x, y, r, a0, a1) { path.push(['ARC', x, y, r, a0, a1]); },
  ellipse(x, y, rx, ry, rot, a0, a1) { path.push(['ELL', x, y, rx, ry, a0, a1]); },
  closePath() { path.push(['Z']); },
  setLineDash(d) { state.dash = d; },
  createLinearGradient(x0, y0, x1, y1) {
    const stops = [];
    return { __grad: [x0, y0, x1, y1], stops, addColorStop(o, c) { stops.push([o, c]); } };
  },
  fill() { ops.push({ op: 'fill', path: path.slice(), style: ser(state.fillStyle), alpha: state.globalAlpha, t: transform.slice() }); },
  stroke() { ops.push({ op: 'stroke', path: path.slice(), style: ser(state.strokeStyle), width: state.lineWidth, alpha: state.globalAlpha, dash: state.dash, t: transform.slice() }); },
  fillRect(x, y, w, h) { ops.push({ op: 'rect', x, y, w, h, style: ser(state.fillStyle), alpha: state.globalAlpha, t: transform.slice() }); },
  fillText(s, x, y) { ops.push({ op: 'text', s: String(s), x, y, font: state.font, style: ser(state.fillStyle), align: state.textAlign, alpha: state.globalAlpha, t: transform.slice() }); },
};
for (const prop of ['fillStyle', 'strokeStyle', 'lineWidth', 'font', 'textAlign', 'textBaseline', 'globalAlpha']) {
  Object.defineProperty(ctx, prop, {
    get() { return state[prop]; },
    set(v) { state[prop] = v; },
  });
}
const pose = process.argv[2] || 'cover';
const g = newGame(20261218);
applyPose(g, pose);
g.shake = 0;
render(ctx, g, { hover: pose === 'cover' ? 0 : -1 });
process.stdout.write(JSON.stringify(ops));
