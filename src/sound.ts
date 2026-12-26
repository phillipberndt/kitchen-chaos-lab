// Cartoon sound effects, all synthesized with Web Audio (oscillators, filtered noise, envelopes):
// no audio files. sfx(name, { x, y, strength }) plays a one-shot; hum(key, name, opts), called every
// step while something runs (a fan, a fire), keeps a loop going and lets it fade once the calls stop.
// Sounds are panned by where they are on screen and quieter off screen or zoomed out. A voice cap,
// a per-name cooldown and a compressor on the master keep 50 falling dominoes from clipping.
// Silent until unlock() (the first pointerdown: browsers' autoplay rule); without an AudioContext,
// or while it is suspended or muted, everything is a no-op. Loud sounds (LOUD) are reported to the
// room either way (onNoise): the clapper hears them, even with the sound off.

/** strength: 0..1 (a bit more is allowed), scales loudness. pitch: multiplier, default 1. */
export interface SoundOpts { x?: number; y?: number; strength?: number; pitch?: number }
/** Where the camera looks: center, half the visible width and height in world units, zoom. */
export interface Listener { x: number; y: number; halfW: number; halfH: number; zoom: number }

type Ctx = BaseAudioContext;
/** Schedules one sound into `out` at time t; returns how long it lasts. s: strength 0..1, p: pitch. */
type Recipe = (c: Ctx, out: AudioNode, t: number, s: number, p: number) => number;
/** Starts a loop into `out` at pitch p (multiplies its frequencies); returns a function that stops it at a time. */
type LoopRecipe = (c: Ctx, out: AudioNode, t: number, p: number) => (at: number) => void;

export const MAX_VOICES = 14;
/**
 * At most PER_NAME starts of one sound within WINDOW seconds (50 dominoes landing at once: a clatter
 * of three). At most MAX_LOOPS loops; a new one louder than the quietest by LOUDER takes its place.
 */
const LOUDER = 1.5;
export const MAX_LOOPS = 6;
const PER_NAME = 3, WINDOW = 0.06, LOOP_IDLE_MS = 250;

// --- building blocks -----------------------------------------------------------------------------

const noiseBuffers = new WeakMap<Ctx, AudioBuffer>();
function noiseBuffer(c: Ctx) {
  let b = noiseBuffers.get(c);
  if (!b) {
    b = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseBuffers.set(c, b);
  }
  return b;
}

/** Gain node with a fast attack and an exponential decay, starting at t. */
function envelope(c: Ctx, out: AudioNode, t: number, peak: number, attack: number, decay: number) {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(out);
  return g;
}

interface ToneOpts { type?: OscillatorType; f0: number; f1?: number; dur: number; gain: number; attack?: number; at?: number }
/** An oscillator sweeping from f0 to f1 (exponentially) over dur, with a decaying envelope. */
function tone(c: Ctx, out: AudioNode, t: number, o: ToneOpts) {
  const t0 = t + (o.at ?? 0), a = o.attack ?? 0.003;
  const osc = c.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.f0, t0);
  if (o.f1 && o.f1 !== o.f0) osc.frequency.exponentialRampToValueAtTime(o.f1, t0 + a + o.dur);
  osc.connect(envelope(c, out, t0, o.gain, a, o.dur));
  osc.start(t0);
  osc.stop(t0 + a + o.dur + 0.02);
  return (o.at ?? 0) + a + o.dur;
}

interface NoiseOpts { filter?: BiquadFilterType; f0: number; f1?: number; q?: number; dur: number; gain: number; attack?: number; at?: number }
/** Filtered white noise, the filter sweeping from f0 to f1, with a decaying envelope. */
function noise(c: Ctx, out: AudioNode, t: number, o: NoiseOpts) {
  const t0 = t + (o.at ?? 0), a = o.attack ?? 0.002;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  const f = c.createBiquadFilter();
  f.type = o.filter ?? 'bandpass';
  f.frequency.setValueAtTime(o.f0, t0);
  if (o.f1 && o.f1 !== o.f0) f.frequency.exponentialRampToValueAtTime(o.f1, t0 + a + o.dur);
  f.Q.value = o.q ?? 1;
  src.connect(f).connect(envelope(c, out, t0, o.gain, a, o.dur));
  src.start(t0, Math.random() * 0.5);
  src.stop(t0 + a + o.dur + 0.02);
  return (o.at ?? 0) + a + o.dur;
}

const jitter = (k = 0.08) => 1 + (Math.random() * 2 - 1) * k;

// --- one-shots -----------------------------------------------------------------------------------

const click: Recipe = (c, o, t, _s, p) => Math.max(
  noise(c, o, t, { filter: 'highpass', f0: 3000 * p, dur: 0.015, gain: 0.5 }),
  tone(c, o, t, { type: 'triangle', f0: 1900 * p, f1: 1000 * p, dur: 0.025, gain: 0.35 }));

const bang: Recipe = (c, o, t, s, p) => Math.max(
  noise(c, o, t, { filter: 'lowpass', f0: 4000 * p, f1: 120, q: 0.7, dur: 0.35, gain: 0.9 }),
  tone(c, o, t, { f0: 110 * p, f1: 35, dur: 0.3, gain: 0.7 + 0.2 * s }));

/** One popcorn kernel popping. */
const popcorn: Recipe = (c, o, t, _s, p) => Math.max(
  tone(c, o, t, { f0: 1100 * p * jitter(0.25), f1: 350, dur: 0.03, gain: 0.5 }),
  noise(c, o, t, { filter: 'highpass', f0: 3000, dur: 0.008, gain: 0.4 }));

const RECIPES = {
  /** Generic impact: a low bump, brighter when harder. */
  thud: (c, o, t, s, p) => Math.max(
    tone(c, o, t, { f0: 150 * p, f1: 55 * p, dur: 0.12, gain: 0.8 }),
    noise(c, o, t, { filter: 'lowpass', f0: (500 + 1200 * s) * p, f1: 150, dur: 0.06, gain: 0.35 })),
  /** Wood knock: dominoes, books, the mousetrap board. */
  wood: (c, o, t, _s, p) => Math.max(
    tone(c, o, t, { type: 'triangle', f0: 620 * p, f1: 420 * p, dur: 0.06, gain: 0.6 }),
    tone(c, o, t, { f0: 1030 * p, f1: 800 * p, dur: 0.035, gain: 0.25 }),
    noise(c, o, t, { f0: 1600 * p, q: 3, dur: 0.025, gain: 0.4 })),
  /** Metal clink: inharmonic partials ringing out. */
  metal: (c, o, t, s, p) => Math.max(
    ...[1, 1.51, 2.02, 2.76].map((k, i) => tone(c, o, t, { f0: 1500 * k * p * jitter(0.02), dur: 0.22 - i * 0.04 + 0.1 * s, gain: 0.3 / (1 + i * 0.6) })),
    noise(c, o, t, { filter: 'highpass', f0: 5000, dur: 0.012, gain: 0.3 })),
  /** Glassy clink (ice). */
  glass: (c, o, t, _s, p) => Math.max(
    tone(c, o, t, { f0: 2600 * p, dur: 0.09, gain: 0.35 }), tone(c, o, t, { f0: 4100 * p, dur: 0.06, gain: 0.2 }),
    noise(c, o, t, { filter: 'highpass', f0: 6000, dur: 0.01, gain: 0.3 })),
  /** Soft landing: bread, balloons, popcorn. */
  soft: (c, o, t, _s, p) => Math.max(
    noise(c, o, t, { filter: 'lowpass', f0: 700 * p, f1: 150, dur: 0.07, gain: 0.6 }),
    tone(c, o, t, { f0: 110 * p, f1: 70 * p, dur: 0.05, gain: 0.3 })),
  click,
  /** Toaster pop: a click and a springy rising boing. */
  pop: (c, o, t, _s, p) => Math.max(click(c, o, t, 1, 0.8 * p),
    tone(c, o, t, { type: 'triangle', f0: 200 * p, f1: 900 * p, dur: 0.14, gain: 0.6, at: 0.01 })),
  /** Rocker switch, the toaster's or the lamp's (pitch > 1: on, < 1: off). */
  switch: (c, o, t, _s, p) => Math.max(
    tone(c, o, t, { type: 'square', f0: 700 * p, f1: 500 * p, dur: 0.02, gain: 0.25 }),
    noise(c, o, t, { filter: 'highpass', f0: 2500, dur: 0.012, gain: 0.5 }),
    noise(c, o, t, { filter: 'highpass', f0: 2000, dur: 0.012, gain: 0.35, at: 0.03 })),
  /** Short circuit: a crackling zap, then a bang. */
  short: (c, o, t, s, p) => {
    const osc = c.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(90, t);
    const f = c.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(3000, t);
    f.frequency.exponentialRampToValueAtTime(600, t + 0.2);
    osc.connect(f).connect(envelope(c, o, t, 0.6, 0.005, 0.2));
    osc.start(t); osc.stop(t + 0.25);
    for (let i = 0; i < 5; i++) noise(c, o, t, { filter: 'highpass', f0: 4000, dur: 0.01, gain: 0.5, at: Math.random() * 0.18 });
    return Math.max(0.25, 0.15 + bang(c, o, t + 0.15, s, p));
  },
  bang,
  /** Balloon pop: a sharp bright crack with a dropping tail. */
  balloon: (c, o, t, _s, p) => Math.max(
    noise(c, o, t, { filter: 'highpass', f0: 1500 * p, dur: 0.08, gain: 1 }),
    tone(c, o, t, { f0: 700 * p, f1: 90, dur: 0.07, gain: 0.6 })),
  /** Lighting a flame: a rising whoosh. */
  whoosh: (c, o, t, _s, p) => noise(c, o, t, { f0: 300 * p, f1: 2400 * p, q: 1.5, dur: 0.35, gain: 0.7, attack: 0.04 }),
  /** Striking a match: scratch, then whoosh. */
  strike: (c, o, t, _s, p) => {
    for (let i = 0; i < 3; i++) noise(c, o, t, { f0: 3500 * p, q: 2, dur: 0.03, gain: 0.6, at: i * 0.035 });
    return 0.09 + noise(c, o, t + 0.09, { f0: 400 * p, f1: 2500 * p, q: 1.5, dur: 0.3, gain: 0.6, attack: 0.03 });
  },
  /** A ball dropping through a net: a soft airy rustle, falling. */
  swish: (c, o, t, _s, p) => Math.max(
    noise(c, o, t, { filter: 'highpass', f0: 5000 * p, f1: 2500 * p, dur: 0.3, gain: 0.5, attack: 0.03 }),
    noise(c, o, t, { f0: 2800 * p, f1: 1200 * p, q: 1.2, dur: 0.35, gain: 0.5, attack: 0.04 })),
  /** A flame blown out. */
  puff: (c, o, t, _s, p) => noise(c, o, t, { filter: 'lowpass', f0: 900 * p, f1: 200, dur: 0.15, gain: 0.5, attack: 0.01 }),
  /** Mousetrap snapping shut: a crack and a wooden clack. */
  snap: (c, o, t, _s, p) => Math.max(
    noise(c, o, t, { filter: 'highpass', f0: 2500 * p, dur: 0.03, gain: 1 }),
    tone(c, o, t, { type: 'triangle', f0: 380 * p, f1: 160 * p, dur: 0.08, gain: 0.7 }),
    tone(c, o, t, { type: 'triangle', f0: 700 * p, f1: 500 * p, dur: 0.04, gain: 0.4, at: 0.05 })),
  /** Egg splat: a wet slap and a falling blorp. */
  splat: (c, o, t, _s, p) => Math.max(
    noise(c, o, t, { filter: 'lowpass', f0: 2000 * p, f1: 250, q: 2, dur: 0.15, gain: 0.8 }),
    tone(c, o, t, { f0: 520 * p, f1: 110 * p, dur: 0.12, gain: 0.5, at: 0.01 })),
  popcorn,
  /** Popcorn bag bursting: a bang and a flurry of pops. */
  burst: (c, o, t, s, p) => {
    let d = bang(c, o, t, s, 1.4 * p);
    for (let i = 0; i < 9; i++) d = Math.max(d, popcorn(c, o, t + 0.05 + Math.random() * 0.5, s, p));
    return d;
  },
  /** Porcelain shattering: a crack and a shower of high clinks. */
  shatter: (c, o, t, _s, p) => {
    let d = noise(c, o, t, { filter: 'highpass', f0: 2500 * p, dur: 0.12, gain: 0.9 });
    for (let i = 0; i < 7; i++) d = Math.max(d, tone(c, o, t, { f0: (2400 + Math.random() * 2600) * p, dur: 0.06, gain: 0.25, at: 0.02 + Math.random() * 0.3 }));
    return d;
  },
  /** Soda cap off: pssht. */
  pssht: (c, o, t, _s, p) => Math.max(tone(c, o, t, { f0: 500 * p, f1: 1200 * p, dur: 0.03, gain: 0.4 }),
    noise(c, o, t, { filter: 'highpass', f0: 3000 * p, dur: 0.4, gain: 0.6, attack: 0.01 })),
  /** Scissors: two quick metallic snips. */
  snip: (c, o, t, _s, p) => Math.max(
    noise(c, o, t, { f0: 6000 * p, q: 4, dur: 0.035, gain: 0.8 }), tone(c, o, t, { f0: 3200 * p, dur: 0.03, gain: 0.2 }),
    noise(c, o, t, { f0: 5000 * p, q: 4, dur: 0.04, gain: 0.7, at: 0.06 })),
  /** Water on fire: a hiss. */
  sizzle: (c, o, t, _s, p) => {
    for (let i = 0; i < 4; i++) noise(c, o, t, { filter: 'highpass', f0: 5000, dur: 0.008, gain: 0.4, at: Math.random() * 0.25 });
    return noise(c, o, t, { filter: 'highpass', f0: 3500 * p, dur: 0.4, gain: 0.5, attack: 0.01 });
  },
  /** Magnet catching metal: a hard clack. */
  clack: (c, o, t, _s, p) => Math.max(
    tone(c, o, t, { type: 'square', f0: 900 * p, f1: 600 * p, dur: 0.03, gain: 0.25 }),
    tone(c, o, t, { f0: 1700 * p, dur: 0.07, gain: 0.25 }),
    noise(c, o, t, { filter: 'highpass', f0: 3000, dur: 0.015, gain: 0.6 })),
  /** Trampoline: boing, a rising wobbly twang. */
  boing: (c, o, t, s, p) => {
    const osc = c.createOscillator(), lfo = c.createOscillator(), depth = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140 * p, t);
    osc.frequency.exponentialRampToValueAtTime(330 * p, t + 0.35);
    lfo.frequency.value = 16;
    depth.gain.setValueAtTime(70 * p, t);
    depth.gain.exponentialRampToValueAtTime(5, t + 0.4);
    lfo.connect(depth).connect(osc.frequency);
    osc.connect(envelope(c, o, t, 0.7, 0.005, 0.4));
    osc.start(t); lfo.start(t); osc.stop(t + 0.45); lfo.stop(t + 0.45);
    void s;
    return 0.45;
  },
  /** Ruler twanged over a table edge: a buzzing low note that flaps as it rings out. */
  twang: (c, o, t, _s, p) => {
    const osc = c.createOscillator(), f = c.createBiquadFilter(), am = c.createGain(), lfo = c.createOscillator(), depth = c.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120 * p, t);
    osc.frequency.exponentialRampToValueAtTime(150 * p, t + 0.6);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(2400 * p, t);
    f.frequency.exponentialRampToValueAtTime(500 * p, t + 0.6);
    am.gain.value = 0.55;
    lfo.frequency.setValueAtTime(26, t);
    lfo.frequency.linearRampToValueAtTime(14, t + 0.6);
    depth.gain.value = 0.45;
    lfo.connect(depth).connect(am.gain);
    osc.connect(f).connect(am).connect(envelope(c, o, t, 0.8, 0.004, 0.65));
    osc.start(t); lfo.start(t); osc.stop(t + 0.7); lfo.stop(t + 0.7);
    return 0.7;
  },
  /** Book slam: a heavy whump and a slap. */
  slam: (c, o, t, _s, p) => Math.max(
    tone(c, o, t, { f0: 120 * p, f1: 40, dur: 0.25, gain: 0.9 }),
    noise(c, o, t, { filter: 'lowpass', f0: 2500 * p, f1: 100, dur: 0.25, gain: 0.7 }),
    noise(c, o, t, { filter: 'highpass', f0: 2000, dur: 0.02, gain: 0.6 })),
  /** The big red button: a fat boop. */
  button: (c, o, t, _s, p) => Math.max(
    tone(c, o, t, { type: 'square', f0: 260 * p, f1: 180 * p, dur: 0.07, gain: 0.25 }),
    tone(c, o, t, { f0: 520 * p, f1: 360 * p, dur: 0.07, gain: 0.3 })),
  /** No: a short low double blip (a bell already pressed). */
  nope: (c, o, t, _s, p) => Math.max(tone(c, o, t, { type: 'triangle', f0: 200 * p, dur: 0.05, gain: 0.4 }),
    tone(c, o, t, { type: 'triangle', f0: 160 * p, dur: 0.06, gain: 0.4, at: 0.08 })),
  /** Rumble and knocks (the reroll button). */
  rumble: (c, o, t, _s, p) => {
    for (let i = 0; i < 5; i++) tone(c, o, t, { f0: 90 * p * jitter(0.2), f1: 50, dur: 0.08, gain: 0.5, at: i * 0.14 + Math.random() * 0.05 });
    return noise(c, o, t, { filter: 'lowpass', f0: 300 * p, f1: 120, dur: 0.75, gain: 0.5, attack: 0.05 });
  },
  /** Camera shutter: click-clack. */
  shutter: (c, o, t, _s, p) => Math.max(
    noise(c, o, t, { filter: 'highpass', f0: 2500 * p, dur: 0.02, gain: 0.6 }), tone(c, o, t, { type: 'square', f0: 900 * p, dur: 0.015, gain: 0.15 }),
    noise(c, o, t, { filter: 'bandpass', f0: 1800 * p, q: 2, dur: 0.03, gain: 0.6, at: 0.07 })),
  /** A UI tap. */
  tap: (c, o, t, _s, p) => tone(c, o, t, { f0: 1200 * p, f1: 800 * p, dur: 0.03, gain: 0.35 }),
  /** Seesaw slamming down: a hard wooden thwack. */
  thwack: (c, o, t, _s, p) => Math.max(
    noise(c, o, t, { filter: 'highpass', f0: 1800 * p, dur: 0.025, gain: 0.8 }),
    tone(c, o, t, { type: 'triangle', f0: 330 * p, f1: 160 * p, dur: 0.12, gain: 0.8 }),
    tone(c, o, t, { f0: 110 * p, f1: 50, dur: 0.15, gain: 0.6 })),
  /** Cloth tearing (a sandbag slit open): a ragged noisy rip. */
  rip: (c, o, t, _s, p) => {
    let d = 0;
    for (let i = 0; i < 6; i++) d = Math.max(d, noise(c, o, t, { f0: (900 + 250 * i) * p, q: 2.5, dur: 0.04, gain: 0.6, at: i * 0.03 + Math.random() * 0.01 }));
    return Math.max(d, noise(c, o, t, { f0: 1200 * p, f1: 2800 * p, q: 1, dur: 0.18, gain: 0.35 }));
  },
  /** Alarm clock counting down: one tick (pitch < 1 for the tock). */
  tick: (c, o, t, _s, p) => Math.max(
    noise(c, o, t, { f0: 4500 * p, q: 3, dur: 0.012, gain: 0.6 }),
    tone(c, o, t, { type: 'triangle', f0: 2400 * p, dur: 0.015, gain: 0.25 })),
  /** Pot lid struck hard: a low clanging gong, its partials beating as they ring out. */
  gong: (c, o, t, s, p) => Math.max(
    ...[1, 1.07, 1.52, 2.17, 2.9].map((k, i) => tone(c, o, t, { type: i ? 'sine' : 'triangle', f0: 240 * k * p * jitter(0.01), f1: 236 * k * p, dur: 0.85 - i * 0.12, gain: 0.32 / (1 + i * 0.5), attack: 0.004 })),
    noise(c, o, t, { f0: 2500 * p, q: 2, dur: 0.03, gain: 0.3 + 0.2 * s })),
  /** Jack-in-the-box crank: one music-box note (pitch picks the note). */
  plink: (c, o, t, _s, p) => Math.max(
    tone(c, o, t, { type: 'triangle', f0: 1047 * p, dur: 0.22, gain: 0.5 }),
    tone(c, o, t, { f0: 2094 * p, dur: 0.1, gain: 0.15 })),
  /** Desk bell: a bright ding, its partials ringing out over a second. */
  ding: (c, o, t, _s, p) => Math.max(
    ...[1, 2.32, 4.08].map((k, i) => tone(c, o, t, { f0: 1760 * k * p, dur: 1.1 - i * 0.3, gain: 0.4 / (1 + i), attack: 0.002 })),
    noise(c, o, t, { f0: 5000 * p, q: 2, dur: 0.015, gain: 0.25 })),
  /** Doorbell: ding-dong, two bell notes falling a third. */
  dingdong: (c, o, t, _s, p) => Math.max(
    ...[[659, 0], [523, 0.32]].flatMap(([f, at]) => [1, 2.76].map((k, i) => tone(c, o, t, { f0: f * k * p, dur: 0.45 - i * 0.2, gain: 0.45 / (1 + 2 * i), attack: 0.003, at })))),
  /** Bowling strike: a quick rising ta-da arpeggio. */
  tada: (c, o, t, _s, p) => Math.max(
    ...[523, 659, 784].map((f, i) => tone(c, o, t, { type: 'triangle', f0: f * p, dur: 0.1, gain: 0.45, at: i * 0.08 })),
    tone(c, o, t, { type: 'triangle', f0: 1047 * p, dur: 0.4, gain: 0.5, at: 0.24 }),
    tone(c, o, t, { f0: 2094 * p, dur: 0.25, gain: 0.12, at: 0.24 })),
  /** Whoopee cushion: a long flapping raspberry, sagging in pitch. */
  raspberry: (c, o, t, s, p) => {
    const d = 0.35 + 0.25 * Math.min(1, s), osc = c.createOscillator(), flap = c.createOscillator(), depth = c.createGain(), amp = c.createGain(), f = c.createBiquadFilter();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120 * p * jitter(0.1), t);
    osc.frequency.exponentialRampToValueAtTime(70 * p, t + d);
    flap.type = 'square';
    flap.frequency.setValueAtTime(34 * jitter(0.1), t);
    flap.frequency.linearRampToValueAtTime(22, t + d);
    depth.gain.value = 0.45;
    amp.gain.value = 0.55;
    flap.connect(depth).connect(amp.gain);
    f.type = 'lowpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(1600 * p, t);
    f.frequency.exponentialRampToValueAtTime(450 * p, t + d);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.8, t + 0.02);
    g.gain.setValueAtTime(0.8, t + d * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    g.connect(o);
    osc.connect(amp).connect(f).connect(g);
    osc.start(t); flap.start(t); osc.stop(t + d + 0.02); flap.stop(t + d + 0.02);
    noise(c, o, t, { filter: 'lowpass', f0: 900 * p, f1: 300, dur: d * 0.8, gain: 0.25, attack: 0.02 });
    return d;
  },
  /** Teddy bear's tummy growler: a soft, low, wobbly grumble, sagging in pitch. */
  growl: (c, o, t, _s, p) => {
    const d = 0.5, osc = c.createOscillator(), wob = c.createOscillator(), depth = c.createGain(), f = c.createBiquadFilter(), g = c.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(170 * p * jitter(0.08), t);
    osc.frequency.exponentialRampToValueAtTime(105 * p, t + d);
    wob.frequency.value = 11;
    depth.gain.value = 14 * p;
    wob.connect(depth).connect(osc.frequency);
    f.type = 'lowpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(1100 * p, t);
    f.frequency.exponentialRampToValueAtTime(450 * p, t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.7, t + 0.06);
    g.gain.setValueAtTime(0.7, t + d * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    g.connect(o);
    osc.connect(f).connect(g);
    osc.start(t); wob.start(t); osc.stop(t + d + 0.02); wob.stop(t + d + 0.02);
    return d;
  },
  /** Banana peel: a squishy squeak, up and down. */
  squeak: (c, o, t, _s, p) => Math.max(
    tone(c, o, t, { type: 'triangle', f0: 900 * p, f1: 1800 * p, dur: 0.07, gain: 0.4 }),
    tone(c, o, t, { type: 'triangle', f0: 1700 * p, f1: 1100 * p, dur: 0.09, gain: 0.35, at: 0.07 }),
    noise(c, o, t, { filter: 'lowpass', f0: 700 * p, f1: 300, dur: 0.1, gain: 0.25 })),
  /** One bubble of bubble wrap popping: a dry snap. */
  bubble: (c, o, t, _s, p) => Math.max(
    noise(c, o, t, { filter: 'highpass', f0: 2200 * p * jitter(0.2), dur: 0.02, gain: 0.8 }),
    tone(c, o, t, { f0: 1500 * p * jitter(0.2), f1: 600, dur: 0.02, gain: 0.3 })),
  /** A row of bubbles popping at once (squashed under something): a crackling volley. */
  bubbles: (c, o, t, s, p) => {
    let d = 0;
    for (let i = 0; i < 7; i++) d = Math.max(d, noise(c, o, t, { filter: 'highpass', f0: 2000 * p * jitter(0.25), dur: 0.02, gain: 0.8, at: i * 0.025 + Math.random() * 0.02 }));
    void s;
    return d;
  },
  /** Kettle switching itself off. */
  clickOff: (c, o, t, _s, p) => Math.max(click(c, o, t, 1, 0.6 * p), tone(c, o, t, { f0: 300 * p, dur: 0.04, gain: 0.3 })),
} satisfies Record<string, Recipe>;

// --- loops ---------------------------------------------------------------------------------------

function loopNoise(c: Ctx, out: AudioNode, t: number, filter: BiquadFilterType, f: number, q: number, gain: number) {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  src.loop = true;
  const bq = c.createBiquadFilter();
  bq.type = filter; bq.frequency.value = f; bq.Q.value = q;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(bq).connect(g).connect(out);
  src.start(t, Math.random() * 0.5);
  return src;
}

function loopTone(c: Ctx, out: AudioNode, t: number, type: OscillatorType, f: number, gain: number, lowpass?: number) {
  const osc = c.createOscillator();
  osc.type = type; osc.frequency.value = f;
  const g = c.createGain();
  g.gain.value = gain;
  if (lowpass) { const bq = c.createBiquadFilter(); bq.type = 'lowpass'; bq.frequency.value = lowpass; osc.connect(bq).connect(g); } else osc.connect(g);
  g.connect(out);
  osc.start(t);
  return osc;
}

/** An LFO wobbling `param` by ±depth. */
function wobble(c: Ctx, t: number, param: AudioParam, rate: number, depth: number, type: OscillatorType = 'sine') {
  const lfo = c.createOscillator(), g = c.createGain();
  lfo.type = type; lfo.frequency.value = rate; g.gain.value = depth;
  lfo.connect(g).connect(param);
  lfo.start(t);
  return lfo;
}

const stopAll = (nodes: AudioScheduledSourceNode[]) => (at: number) => { for (const n of nodes) n.stop(at); };

const crackleBuffers = new WeakMap<Ctx, AudioBuffer>();
/** Two seconds of sparse random crackles, looped. */
function crackleBuffer(c: Ctx) {
  let b = crackleBuffers.get(c);
  if (!b) {
    b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = b.getChannelData(0);
    for (let n = 0; n < 70; n++) {
      const at = Math.floor(Math.random() * (d.length - 400)), amp = 0.2 + Math.random() * 0.6, len = 40 + Math.random() * 300;
      for (let i = 0; i < len; i++) d[at + i] += (Math.random() * 2 - 1) * amp * Math.exp(-i / (len / 4));
    }
    crackleBuffers.set(c, b);
  }
  return b;
}

const LOOPS = {
  /** Desk fan: motor buzz and moving air. */
  fan: (c, o, t, p) => {
    const g = c.createGain();
    g.connect(o);
    const nodes = [loopTone(c, g, t, 'sawtooth', 98 * p, 0.12, 400 * p), loopNoise(c, g, t, 'bandpass', 700 * p, 0.7, 0.35)];
    g.gain.value = 0.8;
    nodes.push(wobble(c, t, g.gain, 7 * p, 0.15));
    return stopAll(nodes);
  },
  /** Hair dryer: a loud rush of air and a whine. */
  dryer: (c, o, t, p) => stopAll([loopNoise(c, o, t, 'bandpass', 2200 * p, 0.6, 0.6), loopTone(c, o, t, 'sawtooth', 230 * p, 0.1, 1400 * p), loopTone(c, o, t, 'sine', 1150 * p, 0.03)]),
  /** Fire: crackles over a soft roar. */
  fire: (c, o, t, p) => {
    const src = c.createBufferSource();
    src.buffer = crackleBuffer(c); src.loop = true;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900 * p;
    src.connect(hp).connect(o);
    src.start(t, Math.random() * 2);
    return stopAll([src, loopNoise(c, o, t, 'lowpass', 300 * p, 0.7, 0.25)]);
  },
  /** Kettle whistle: a breathy warbling tone. */
  whistle: (c, o, t, p) => {
    const a = loopTone(c, o, t, 'sine', 1750 * p, 0.25), b = loopTone(c, o, t, 'sine', 3500 * p, 0.05);
    return stopAll([a, b, wobble(c, t, a.frequency, 6, 35 * p), wobble(c, t, b.frequency, 6, 70 * p), loopNoise(c, o, t, 'bandpass', 1750 * p, 6, 0.3)]);
  },
  /** Alarm clock bell: a fast hammered ring. */
  ring: (c, o, t, p) => {
    const g = c.createGain();
    g.gain.value = 0.5;
    g.connect(o);
    const nodes = [loopTone(c, g, t, 'square', 1250 * p, 0.12, 4000 * p), loopTone(c, g, t, 'sine', 2600 * p, 0.2)];
    nodes.push(wobble(c, t, g.gain, 22, 0.5, 'square'));
    return stopAll(nodes);
  },
  /** Smoke detector: a piercing high beep, three times a second. */
  beep: (c, o, t, p) => {
    const g = c.createGain();
    g.gain.value = 0.5;
    g.connect(o);
    return stopAll([loopTone(c, g, t, 'square', 3150 * p, 0.1, 6000 * p), loopTone(c, g, t, 'sine', 3150 * p, 0.25), wobble(c, t, g.gain, 3, 0.5, 'square')]);
  },
  /** Soda jet: fizzing foam. */
  fizz: (c, o, t, p) => {
    const g = c.createGain();
    g.gain.value = 0.7;
    g.connect(o);
    const n = loopNoise(c, g, t, 'highpass', 2500 * p, 0.7, 0.6);
    return stopAll([n, loopNoise(c, g, t, 'bandpass', 600 * p, 1, 0.3), wobble(c, t, g.gain, 13, 0.2)]);
  },
  /** Sand running out of a sack: a soft, grainy hiss. */
  trickle: (c, o, t, p) => {
    const g = c.createGain();
    g.gain.value = 0.6;
    g.connect(o);
    const src = c.createBufferSource();
    src.buffer = crackleBuffer(c); src.loop = true; src.playbackRate.value = 1.6;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3500 * p; bp.Q.value = 0.8;
    src.connect(bp).connect(g);
    src.start(t, Math.random() * 2);
    return stopAll([src, loopNoise(c, g, t, 'bandpass', 5000 * p, 0.7, 0.35), wobble(c, t, g.gain, 9, 0.15)]);
  },
  /** A bowling ball rolling: a low rumbling roar. */
  roll: (c, o, t, p) => {
    const g = c.createGain();
    g.gain.value = 0.7;
    g.connect(o);
    return stopAll([loopNoise(c, g, t, 'lowpass', 220 * p, 0.8, 1), loopTone(c, g, t, 'triangle', 60 * p, 0.25, 200), wobble(c, t, g.gain, 7 * p, 0.2)]);
  },
  /** Pinwheel spinning: a fluttering whirr. */
  whirr: (c, o, t, p) => {
    const g = c.createGain();
    g.gain.value = 0.6;
    g.connect(o);
    return stopAll([loopNoise(c, g, t, 'bandpass', 1400 * p, 1.2, 0.8), wobble(c, t, g.gain, 18 * p, 0.45, 'triangle')]);
  },
} satisfies Record<string, LoopRecipe>;

/**
 * Per-sound loudness, evened out from offline renders (tests/sound.mjs): one-shots peak at about
 * 0.2 to 0.4, bangs louder; loops sit underneath at an RMS of about 0.05.
 */
const LEVEL: Partial<Record<SfxName | HumName, number>> = {
  thud: 2.5, wood: 2.4, metal: 2.3, glass: 2.9, soft: 3.8, click: 3.6, pop: 2.5, switch: 3.4,
  short: 1.1, bang: 2.3, balloon: 3, whoosh: 4.3, swish: 1.5, strike: 2.9, puff: 4.9, snap: 2.5, splat: 3, popcorn: 3.3, burst: 1.3, shatter: 1.5,
  pssht: 1.9, snip: 2.1, clack: 3.6, boing: 2.5, twang: 1.6, slam: 2.9, button: 4.8, rumble: 1.15, shutter: 3.5, tap: 3.8, clickOff: 3,
  thwack: 2, rip: 2.2, tick: 5, tada: 1.5, gong: 1.7, plink: 2, ding: 1.6, dingdong: 1, raspberry: 0.7, growl: 0.5, squeak: 3, bubble: 2.5, bubbles: 0.6,
  fan: 0.85, dryer: 0.5, whistle: 0.53, ring: 0.83, beep: 0.55, fizz: 0.42, trickle: 1, whirr: 0.85, roll: 1,
};

export type SfxName = keyof typeof RECIPES;
export type HumName = keyof typeof LOOPS;

/**
 * How loud a sound is to things in the room that listen (the clapper), at strength 1: 1 is a bang.
 * By ear, from the renders (tests/sound.mjs): what is both loud and sudden or ringing. Impacts,
 * clicks, hums and the UI's own sounds are not loud.
 */
export const LOUD: Partial<Record<SfxName | HumName, number>> = {
  bang: 1, burst: 1, short: 1, balloon: 0.9, gong: 0.9, ding: 0.8, dingdong: 0.8, ring: 0.8, beep: 0.8, slam: 0.7, snap: 0.5, shatter: 0.6, raspberry: 0.8, bubbles: 0.5,
};
/** A loud sound at (x, y): `loudness` is LOUD scaled by its strength. `loop`: the hum's key, for a loop. */
export interface Noise { name: SfxName | HumName; x: number; y: number; loudness: number; loop?: string }
let ear: ((n: Noise) => void) | null = null;
/** Who hears loud sounds (main.ts: the game). */
export function onNoise(fn: (n: Noise) => void) { ear = fn; }

function noticed(name: SfxName | HumName, o: SoundOpts, loop?: string) {
  const k = LOUD[name];
  if (!k || !ear || hushed || o.x === undefined || o.y === undefined) return;
  ear({ name, x: o.x, y: o.y, loudness: k * Math.min(1, o.strength ?? 1), loop });
}

// --- the mixer -----------------------------------------------------------------------------------

/** Volume of every voice before the compressor; leaves headroom for a crowd. */
const MASTER = 0.5;

function masterChain(c: Ctx) {
  const master = c.createGain();
  master.gain.value = MASTER;
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -14; comp.knee.value = 6; comp.ratio.value = 12; comp.attack.value = 0.002; comp.release.value = 0.15;
  master.connect(comp).connect(c.destination);
  return master;
}

function voiceChain(c: Ctx, master: AudioNode, gain: number, pan: number) {
  const g = c.createGain();
  g.gain.value = gain;
  const p = c.createStereoPanner();
  p.pan.value = pan;
  g.connect(p).connect(master);
  return { g, p };
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = typeof localStorage !== 'undefined' && localStorage.getItem('kcl-muted') === '1';
let hushed = 0;
let listener: (() => Listener) | null = null;
let voices: number[] = [];
const recent = new Map<string, number[]>();
/** gain: how loud the loop is placed (strength, distance, zoom), for choosing which to drop. */
const loops = new Map<string, { name: HumName; g: GainNode; p: StereoPannerNode; stop: (at: number) => void; seen: number; gain: number }>();

/** Counters for tests and tuning. requested counts calls while sound is on. */
export const stats = { requested: 0, started: 0, dropped: 0, peakVoices: 0, loops: 0, peakLoops: 0, names: {} as Record<string, number> };

const running = () => !!ctx && !!master && ctx.state === 'running' && !muted && !hushed;

export function setListener(fn: () => Listener) { listener = fn; }

/** Gain and pan for a sound at (x, y): quieter off screen and zoomed out, panned by screen position. */
function place(o: SoundOpts): { gain: number; pan: number } {
  const s = Math.min(1.5, Math.max(0, o.strength ?? 1));
  if (o.x === undefined || o.y === undefined || !listener) return { gain: s, pan: 0 };
  const l = listener();
  const dx = (o.x - l.x) / l.halfW, dy = (o.y - l.y) / l.halfH;
  const off = Math.max(0, Math.max(Math.abs(dx), Math.abs(dy)) - 1);
  const zoom = Math.min(1, Math.max(0.4, Math.sqrt(l.zoom / 0.9)));
  return { gain: s * zoom / ((1 + 1.5 * off) ** 2), pan: Math.max(-1, Math.min(1, dx)) * 0.7 };
}

/** Plays a one-shot sound. */
export function sfx(name: SfxName, o: SoundOpts = {}) {
  noticed(name, o);
  if (!running()) return;
  stats.requested++;
  const c = ctx!, now = c.currentTime;
  voices = voices.filter((end) => end > now);
  const mine = (recent.get(name) ?? []).filter((at) => at > now - WINDOW);
  recent.set(name, mine);
  if (voices.length >= MAX_VOICES || mine.length >= PER_NAME) { stats.dropped++; return; }
  const { gain, pan } = place(o);
  if (gain < 0.02) return;
  mine.push(now);
  const v = voiceChain(c, master!, gain * (LEVEL[name] ?? 1), pan);
  const s = Math.min(1, o.strength ?? 1);
  // A few ms of random delay, so sounds started in the same step don't stack in phase.
  const delay = 0.005 + Math.random() * 0.015;
  const dur = delay + RECIPES[name](c, v.g, now + delay, s, (o.pitch ?? 1) * jitter(0.04));
  voices.push(now + dur);
  stats.started++;
  stats.names[name] = (stats.names[name] ?? 0) + 1;
  stats.peakVoices = Math.max(stats.peakVoices, voices.length);
  setTimeout(() => v.p.disconnect(), (dur + 0.2) * 1000);
}

/**
 * Keeps loop `key` (one per running thing, e.g. `fan:12`) playing sound `name` while called; call
 * it every step. It fades out once the calls stop (see update()). `pitch` is taken when the loop
 * starts. When MAX_LOOPS are playing, a loop clearly louder than the quietest one replaces it.
 */
export function hum(key: string, name: HumName, o: SoundOpts = {}) {
  noticed(name, o, key);
  if (!running()) return;
  const c = ctx!, { gain, pan } = place(o), l = loops.get(key);
  if (l) {
    l.seen = performance.now();
    l.gain = gain;
    l.g.gain.setTargetAtTime(gain * (LEVEL[name] ?? 1), c.currentTime, 0.05);
    l.p.pan.setTargetAtTime(pan, c.currentTime, 0.05);
    return;
  }
  if (gain < 0.02) return;
  if (loops.size >= MAX_LOOPS) {
    let quiet: string | null = null;
    for (const [k, q] of loops) if (!quiet || q.gain < loops.get(quiet)!.gain) quiet = k;
    if (loops.get(quiet!)!.gain * LOUDER > gain) return;
    endLoop(quiet!);
  }
  const v = voiceChain(c, master!, 0, pan);
  v.g.gain.setTargetAtTime(gain * (LEVEL[name] ?? 1), c.currentTime, 0.05);
  loops.set(key, { name, ...v, stop: LOOPS[name](c, v.g, c.currentTime, o.pitch ?? 1), seen: performance.now(), gain });
  stats.loops++;
  stats.names[name] = (stats.names[name] ?? 0) + 1;
  stats.peakLoops = Math.max(stats.peakLoops, loops.size);
}

/** Called once per frame: fades out loops nobody keeps alive (a fan switched off, a paused game). */
export function update() {
  const now = performance.now();
  for (const [key, l] of loops) if (now - l.seen > LOOP_IDLE_MS || !running()) endLoop(key);
}

function endLoop(key: string) {
  const l = loops.get(key)!;
  loops.delete(key);
  if (!ctx) return;
  const t = ctx.currentTime;
  l.g.gain.cancelScheduledValues(t);
  l.g.gain.setTargetAtTime(0, t, 0.05);
  l.stop(t + 0.4);
  setTimeout(() => l.p.disconnect(), 600);
}

/** Runs fn without sounds (restoring a snapshot shouldn't clunk everything into place). */
export function quietly<T>(fn: () => T): T {
  hushed++;
  try { return fn(); } finally { hushed--; }
}

/** Creates and resumes the AudioContext; call from a user gesture. */
export function unlock() {
  if (!ctx) {
    const AC = (globalThis as any).AudioContext ?? (globalThis as any).webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC({ latencyHint: 'interactive' }) as AudioContext; } catch { return; }
    master = masterChain(ctx);
    // A context made in a gesture starts running: loaded muted, keep its clock (and the CPU) idle.
    if (muted) ctx.suspend().catch(() => {});
  }
  if (!muted && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

/** 'none' before unlock() or without Web Audio, else the AudioContext's state. */
export function contextState() { return ctx?.state ?? 'none'; }

export function isMuted() { return muted; }

export function setMuted(m: boolean) {
  muted = m;
  try { localStorage.setItem('kcl-muted', m ? '1' : '0'); } catch { /* private mode */ }
  for (const key of [...loops.keys()]) endLoop(key);
  if (!ctx) return;
  if (m) ctx.suspend().catch(() => {});
  else ctx.resume().catch(() => {});
}

/** Background tab: stop the audio clock (the frame loop that would fade loops out stops too). */
export function setHidden(hidden: boolean) {
  if (!ctx) return;
  if (hidden) { for (const key of [...loops.keys()]) endLoop(key); ctx.suspend().catch(() => {}); }
  else if (!muted) ctx.resume().catch(() => {});
}

export const SFX = Object.keys(RECIPES) as SfxName[];
export const HUMS = Object.keys(LOOPS) as HumName[];

/**
 * Renders a sound offline through the same mixer (for tests: check levels as data). A loop renders
 * `seconds` long. Returns both channels.
 */
export async function render(name: SfxName | HumName, strength = 1, seconds = 1.2, voicesAtOnce = 1) {
  const rate = 44100, c = new OfflineAudioContext(2, Math.round(rate * seconds), rate);
  const m = masterChain(c);
  for (let i = 0; i < voicesAtOnce; i++) {
    const v = voiceChain(c, m, Math.min(1.5, strength) * (LEVEL[name] ?? 1), 0);
    if (name in LOOPS) {
      const stop = LOOPS[name as HumName](c, v.g, 0, 1);
      stop(seconds);
    } else RECIPES[name as SfxName](c, v.g, 0.005 + i * 0.01, Math.min(1, strength), 1);
  }
  const b = await c.startRendering();
  return { rate, left: b.getChannelData(0), right: b.getChannelData(1) };
}
