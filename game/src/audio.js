// Every sound in the game is synthesised on the fly — no samples to
// ship. Short oscillator voices cover chimes and thuds, one looping
// noise buffer covers card whooshes, and a compressor sits behind the
// master gain so a fast chain of plays stays punchy instead of harsh.

let bus = null;
let masterGain = null;
let hissBuffer = null;

export function ensureAudio() {
  const factory =
    typeof window !== 'undefined' &&
    (window.AudioContext || window.webkitAudioContext);
  if (!bus && factory) {
    bus = new factory();
    masterGain = bus.createGain();
    masterGain.gain.value = 0.55;

    const limiter = bus.createDynamicsCompressor();
    limiter.threshold.value = -18;
    limiter.knee.value = 24;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.18;
    masterGain.connect(limiter).connect(bus.destination);

    hissBuffer = bus.createBuffer(1, bus.sampleRate * 0.5, bus.sampleRate);
    const samples = hissBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) {
      samples[i] = Math.random() * 2 - 1;
    }
  }
  if (bus && bus.state === 'suspended') bus.resume();
  return bus;
}

// One pitched voice: near-instant attack to avoid clicks, exponential
// tail, and an optional glide for sweeps that rise or fall.
function voice(hertz, seconds, shape, level, delay = 0, glideTo = 0) {
  if (!bus) return;
  const startAt = bus.currentTime + delay;
  const oscillator = bus.createOscillator();
  const envelope = bus.createGain();
  oscillator.type = shape;
  oscillator.frequency.setValueAtTime(hertz, startAt);
  if (glideTo) {
    oscillator.frequency.exponentialRampToValueAtTime(glideTo, startAt + seconds);
  }
  envelope.gain.setValueAtTime(0.0001, startAt);
  envelope.gain.exponentialRampToValueAtTime(level, startAt + 0.006);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startAt + seconds);
  oscillator.connect(envelope).connect(masterGain);
  oscillator.start(startAt);
  oscillator.stop(startAt + seconds + 0.03);
}

// Filtered noise: a band sweep reads as a card sliding, a low thump
// as the impact when it lands.
function hiss(seconds, level, delay = 0, fromHz = 900, toHz = 2400, shape = 'bandpass') {
  if (!bus || !hissBuffer) return;
  const startAt = bus.currentTime + delay;
  const source = bus.createBufferSource();
  source.buffer = hissBuffer;
  source.loop = true;
  const filter = bus.createBiquadFilter();
  filter.type = shape;
  filter.Q.value = 1.1;
  filter.frequency.setValueAtTime(fromHz, startAt);
  filter.frequency.exponentialRampToValueAtTime(toHz, startAt + seconds);
  const envelope = bus.createGain();
  envelope.gain.setValueAtTime(0.0001, startAt);
  envelope.gain.exponentialRampToValueAtTime(level, startAt + seconds * 0.35);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startAt + seconds);
  source.connect(filter).connect(envelope).connect(masterGain);
  source.start(startAt);
  source.stop(startAt + seconds + 0.03);
}

const arpeggio = (notes, step, seconds, shape, level) => {
  notes.forEach((hertz, index) => voice(hertz, seconds, shape, level, index * step));
};

// Each suit owns a pitch, so a play announces its family by ear.
export const SUIT_PITCH = { ember: 523, leaf: 587, star: 784, wave: 659 };

// Loudest single voice per event, before the master gain. Exported so
// the balance can be asserted: nothing peaks above 0.18, and the
// hover tick stays a whisper beside an attack.
export const SFX_PEAK = Object.fromEntries([
  ['hover', 0.025],
  ['click', 0.07],
  ['draw', 0.07],
  ['play', 0.16],
  ['suit', 0.12],
  ['attack', 0.18],
  ['block', 0.10],
  ['heal', 0.11],
  ['energy', 0.10],
  ['counter', 0.14],
  ['tide', 0.13],
  ['endturn', 0.10],
  ['intent', 0.09],
  ['hurt', 0.13],
  ['deny', 0.08],
  ['draft', 0.12],
  ['win', 0.16],
  ['loss', 0.14],
  ['turn', 0.08],
  ['combo', 0.14],
]);

const RECIPES = {
  hover() {
    voice(1180, 0.035, 'sine', 0.025);
  },
  click() {
    voice(660, 0.05, 'sine', 0.07);
    voice(990, 0.04, 'sine', 0.04, 0.02);
  },
  draw() {
    hiss(0.10, 0.05, 0, 1600, 3200);
    voice(440, 0.07, 'triangle', 0.06, 0.02);
    voice(587, 0.07, 'triangle', 0.06, 0.07);
  },
  play() {
    hiss(0.16, 0.10, 0, 700, 2600);
    voice(520, 0.09, 'triangle', 0.13, 0.05);
    voice(780, 0.08, 'sine', 0.09, 0.09);
  },
  attack() {
    hiss(0.13, 0.16, 0, 500, 140, 'lowpass');
    voice(150, 0.18, 'sine', 0.18, 0, 70);
  },
  block() {
    voice(220, 0.13, 'square', 0.05);
    voice(1244, 0.16, 'sine', 0.06, 0.01);
    voice(1866, 0.10, 'sine', 0.03, 0.03);
  },
  heal() {
    arpeggio([659, 880, 1108], 0.09, 0.26, 'sine', 0.10);
  },
  energy() {
    voice(880, 0.10, 'triangle', 0.09, 0, 1318);
    voice(1318, 0.14, 'sine', 0.07, 0.07);
  },
  counter() {
    voice(1046, 0.28, 'triangle', 0.12);
    voice(1568, 0.34, 'sine', 0.11, 0.06);
    voice(2093, 0.30, 'sine', 0.06, 0.13);
    hiss(0.10, 0.05, 0, 3000, 5200);
  },
  tide() {
    voice(587, 0.34, 'sine', 0.11, 0, 1174);
    hiss(0.30, 0.06, 0, 500, 1800);
    voice(1174, 0.22, 'sine', 0.08, 0.20);
  },
  combo() {
    // Ordered play pays out as a rising figure, bright rather than loud.
    arpeggio([659, 784, 988, 1318], 0.06, 0.30, 'triangle', 0.13);
    voice(1975, 0.24, 'sine', 0.05, 0.24);
    hiss(0.22, 0.04, 0, 2800, 5600);
  },
  endturn() {
    hiss(0.20, 0.08, 0, 2200, 600);
    voice(392, 0.14, 'triangle', 0.08, 0.06);
  },
  intent() {
    voice(330, 0.16, 'triangle', 0.09);
    voice(466, 0.20, 'triangle', 0.08, 0.10);
  },
  turn() {
    voice(523, 0.12, 'triangle', 0.08);
    voice(784, 0.16, 'triangle', 0.08, 0.09);
  },
  hurt() {
    hiss(0.14, 0.12, 0, 600, 160, 'lowpass');
    voice(174, 0.24, 'sawtooth', 0.07, 0, 98);
    voice(87, 0.26, 'sine', 0.13, 0, 55);
  },
  deny() {
    voice(196, 0.15, 'sawtooth', 0.06);
    voice(185, 0.18, 'sawtooth', 0.06, 0.09);
  },
  draft() {
    arpeggio([784, 988, 1175, 1568], 0.08, 0.28, 'triangle', 0.11);
    hiss(0.24, 0.04, 0, 2400, 4800);
  },
  win() {
    arpeggio([523, 659, 784, 1046, 1318], 0.11, 0.40, 'triangle', 0.15);
    arpeggio([262, 330, 392, 523], 0.11, 0.44, 'sine', 0.07);
  },
  loss() {
    arpeggio([392, 330, 262, 196], 0.15, 0.42, 'triangle', 0.13);
    voice(98, 0.70, 'sine', 0.10, 0.45, 65);
  },
};

export function sfx(name, muted, suit) {
  if (muted || !ensureAudio()) return;
  if (name === 'suit' && suit && SUIT_PITCH[suit]) {
    const root = SUIT_PITCH[suit];
    voice(root, 0.20, 'sine', 0.12);
    voice(root * 1.5, 0.24, 'sine', 0.07, 0.055);
    voice(root * 2, 0.16, 'sine', 0.035, 0.11);
    return;
  }
  const recipe = RECIPES[name];
  if (recipe) recipe();
}
