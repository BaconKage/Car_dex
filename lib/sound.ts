"use client";

import type { Car, Layout } from "./dex";
import { garage } from "./store";

/**
 * Every sound is synthesised: no samples to download or license.
 *
 * An engine note is mostly its firing pattern. We render one four-stroke cycle
 * (two crank turns) with a pulse for each cylinder, spaced and weighted the way
 * that layout really fires, loop it, and change the playback rate with the revs.
 */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

/** Call from a tap: browsers won't start audio otherwise. */
export function unlockAudio(): AudioContext | null {
  if (!garage().profile.sound) return null;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      const limiter = ctx.createDynamicsCompressor();
      master = ctx.createGain();
      master.gain.value = 0.7;
      master.connect(limiter).connect(ctx.destination);
    }
    if (ctx.state !== "running") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------- Engines */

interface Voice {
  /** Pulse positions in the cycle, 0–1, with loudness. */
  fire: [number, number][];
  idle: number;
  redline: number;
  /** Resonance of the pulse, Hz at 1500 rpm. */
  tone: number;
  /** Seconds for a pulse to die away at 1500 rpm. Short is raspy, long is boomy. */
  decay: number;
  rough: number;
}

const even = (n: number, loud: (i: number) => number = () => 1): [number, number][] =>
  Array.from({ length: n }, (_, i) => [i / n, loud(i)]);

const VOICES: Record<Exclude<Layout, "EV">, Voice> = {
  S1: { fire: [[0, 1]], idle: 1300, redline: 5500, tone: 170, decay: 0.028, rough: 0.5 },
  I2: { fire: even(2), idle: 900, redline: 5000, tone: 130, decay: 0.03, rough: 0.45 },
  F2: { fire: even(2, (i) => (i ? 0.8 : 1)), idle: 850, redline: 5500, tone: 150, decay: 0.026, rough: 0.5 },
  I3: { fire: even(3, (i) => [1, 0.85, 0.9][i]), idle: 900, redline: 6500, tone: 110, decay: 0.024, rough: 0.3 },
  I4: { fire: even(4, (i) => [1, 0.92, 0.96, 0.9][i]), idle: 850, redline: 7000, tone: 105, decay: 0.02, rough: 0.25 },
  I6: { fire: even(6), idle: 750, redline: 7200, tone: 120, decay: 0.017, rough: 0.14 },
  // Unequal exhaust lengths: the boxer burble.
  F4: { fire: [[0, 1], [0.235, 0.5], [0.5, 0.92], [0.765, 0.42]], idle: 750, redline: 7000, tone: 88, decay: 0.03, rough: 0.35 },
  F6: { fire: even(6, (i) => (i % 2 ? 0.8 : 1)), idle: 850, redline: 8500, tone: 150, decay: 0.014, rough: 0.28 },
  F12: { fire: even(12, (i) => (i % 2 ? 0.85 : 1)), idle: 900, redline: 7500, tone: 170, decay: 0.01, rough: 0.14 },
  V6: { fire: even(6, (i) => [1, 0.75, 0.95, 0.7, 1, 0.8][i]), idle: 700, redline: 7000, tone: 105, decay: 0.018, rough: 0.24 },
  // Cross-plane: the two banks never quite take turns, hence the woofle.
  V8: { fire: even(8, (i) => [1, 0.45, 1, 0.95, 0.4, 0.95, 0.45, 0.5][i]), idle: 650, redline: 6500, tone: 72, decay: 0.026, rough: 0.34 },
  V8F: { fire: even(8, (i) => (i % 2 ? 0.82 : 1)), idle: 1000, redline: 9000, tone: 150, decay: 0.011, rough: 0.2 },
  V10: { fire: even(10, (i) => (i % 2 ? 0.7 : 1)), idle: 1000, redline: 8700, tone: 160, decay: 0.011, rough: 0.2 },
  V12: { fire: even(12), idle: 900, redline: 8500, tone: 180, decay: 0.009, rough: 0.1 },
  W12: { fire: even(12, (i) => (i % 3 ? 0.8 : 1)), idle: 650, redline: 6200, tone: 100, decay: 0.014, rough: 0.2 },
  W16: { fire: even(16, (i) => (i % 4 ? 0.8 : 1)), idle: 750, redline: 6600, tone: 90, decay: 0.014, rough: 0.28 },
  R2: { fire: even(4, (i) => [1, 0.7, 1, 0.75][i]), idle: 900, redline: 9000, tone: 240, decay: 0.011, rough: 0.55 },
};

const BASE_RPM = 1500;
const buffers = new Map<Layout, AudioBuffer>();

function engineBuffer(ac: AudioContext, layout: Exclude<Layout, "EV">): AudioBuffer {
  const hit = buffers.get(layout);
  if (hit) return hit;
  const v = VOICES[layout], sr = ac.sampleRate;
  const cycle = Math.round((sr * 120) / BASE_RPM);
  const cycles = 6;
  const n = cycle * cycles;
  const out = new Float32Array(n);
  for (let c = 0; c < cycles; c++) {
    for (const [at, loud] of v.fire) {
      const t0 = Math.round((c + at) * cycle + (Math.random() - 0.5) * cycle * 0.006 * v.rough);
      const amp = loud * (1 - Math.random() * 0.25 * v.rough);
      const f = v.tone * (1 + (Math.random() - 0.5) * 0.06);
      const len = Math.min(n, Math.round(sr * v.decay * 6));
      let hiss = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const env = Math.exp(-t / v.decay) * Math.min(1, i / 12);
        hiss = hiss * 0.72 + (Math.random() * 2 - 1) * 0.28;
        const w = 2 * Math.PI * f * t;
        out[(((t0 + i) % n) + n) % n] += amp * env * (Math.sin(w) + 0.45 * Math.sin(w * 2.02) + 0.2 * Math.sin(w * 3.98) + hiss * (0.5 + v.rough * 1.6));
      }
    }
  }
  let peak = 0;
  for (const s of out) peak = Math.max(peak, Math.abs(s));
  const buf = ac.createBuffer(1, n, sr);
  buf.copyToChannel(out.map((s) => s / peak), 0);
  buffers.set(layout, buf);
  return buf;
}

export interface Engine {
  throttle: (on: boolean) => void;
  stop: () => void;
}

/** Start an engine. onRev gets revs as a 0–1 fraction of the redline, every frame. */
export function startEngine(car: Pick<Car, "engine">, onRev?: (r: number) => void): Engine | null {
  const ac = unlockAudio();
  const { layout, boost } = car.engine;
  const ev = layout === "EV";
  const diesel = boost === "diesel";
  const voice = ev ? null : VOICES[layout];
  const idle = voice ? voice.idle : 0;
  const redline = voice ? (diesel ? 4600 : voice.redline) : 14000;

  let rpm = idle, on = false, raf = 0, last = performance.now(), dead = false, limiter = 0;

  let apply = (_: number, __: boolean) => {};
  let kill = () => {};

  if (ac && master) {
    const gain = ac.createGain();
    gain.gain.value = 0;
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 500;
    lp.Q.value = 0.8;
    lp.connect(gain).connect(master);
    if (voice) {
      const src = ac.createBufferSource();
      src.buffer = engineBuffer(ac, layout as Exclude<Layout, "EV">);
      src.loop = true;
      const grit = ac.createWaveShaper();
      grit.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.4));
      src.connect(grit).connect(lp);
      src.start();
      apply = (r, open) => {
        const t = ac.currentTime, k = r / redline;
        src.playbackRate.setTargetAtTime(r / BASE_RPM, t, 0.02);
        lp.frequency.setTargetAtTime((open ? 1400 : 500) + k * (open ? 6500 : 2200), t, 0.04);
        gain.gain.setTargetAtTime((open ? 0.5 : 0.26) + k * 0.28, t, 0.05);
      };
      kill = () => { gain.gain.setTargetAtTime(0, ac.currentTime, 0.09); src.stop(ac.currentTime + 0.6); };
    } else {
      const a = ac.createOscillator(), b = ac.createOscillator(), ag = ac.createGain(), bg = ac.createGain();
      a.type = "sine"; b.type = "triangle";
      ag.gain.value = 0.5; bg.gain.value = 0.16;
      a.connect(ag).connect(lp); b.connect(bg).connect(lp);
      a.start(); b.start();
      apply = (r, open) => {
        const t = ac.currentTime, k = r / redline;
        a.frequency.setTargetAtTime(90 + k * 900, t, 0.03);
        b.frequency.setTargetAtTime(271 + k * 2750, t, 0.03);
        lp.frequency.setTargetAtTime(900 + k * 7000, t, 0.05);
        gain.gain.setTargetAtTime(k * (open ? 0.34 : 0.2), t, 0.06);
      };
      kill = () => { gain.gain.setTargetAtTime(0, ac.currentTime, 0.09); a.stop(ac.currentTime + 0.6); b.stop(ac.currentTime + 0.6); };
    }
  }

  const tick = (now: number) => {
    if (dead) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (limiter > 0) limiter -= dt;
    const open = on && limiter <= 0;
    const target = open ? redline * 1.04 : idle;
    rpm += (target - rpm) * (1 - Math.exp(-dt / (open ? (diesel ? 0.5 : 0.36) : 0.42)));
    if (rpm >= redline) { rpm = redline; if (!ev) limiter = 0.07; }
    apply(rpm, open);
    onRev?.(rpm / redline);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return {
    throttle: (v) => { on = v; },
    stop: () => { if (dead) return; dead = true; cancelAnimationFrame(raf); kill(); },
  };
}

/** The dex "cry": one confident blip of the throttle. */
export function blip(car: Pick<Car, "engine">) {
  const e = startEngine(car);
  if (!e) return;
  setTimeout(() => e.throttle(true), 180);
  setTimeout(() => e.throttle(false), 760);
  setTimeout(() => e.throttle(true), 1100);
  setTimeout(() => e.throttle(false), 1500);
  setTimeout(() => e.stop(), 2500);
}

/* -------------------------------------------------------------- Effects */

let noise: AudioBuffer | null = null;
function noiseBuffer(ac: AudioContext) {
  if (noise) return noise;
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noise;
}

export interface Spray { flow: (amount: number) => void; stop: () => void }

/** An aerosol hiss that follows the finger. */
export function startSpray(): Spray | null {
  const ac = unlockAudio();
  if (!ac || !master) return null;
  const src = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = noiseBuffer(ac);
  src.loop = true;
  bp.type = "bandpass";
  bp.frequency.value = 5200;
  bp.Q.value = 0.5;
  g.gain.value = 0;
  src.connect(bp).connect(g).connect(master);
  src.start();
  return {
    flow: (a) => {
      g.gain.setTargetAtTime(a * 0.32, ac.currentTime, 0.03);
      bp.frequency.setTargetAtTime(4300 + a * 2200, ac.currentTime, 0.05);
    },
    stop: () => { g.gain.setTargetAtTime(0, ac.currentTime, 0.05); src.stop(ac.currentTime + 0.4); },
  };
}

function ping(ac: AudioContext, f: number, at: number, len: number, vol: number, type: OscillatorType = "sine") {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.value = f;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(vol, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(master!);
  o.start(at);
  o.stop(at + len + 0.02);
}

function burst(ac: AudioContext, at: number, len: number, vol: number, f: number) {
  const s = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuffer(ac);
  bp.type = "bandpass";
  bp.frequency.value = f;
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  s.connect(bp).connect(g).connect(master!);
  s.start(at, Math.random() * 0.5, len);
}

const play = (fn: (ac: AudioContext, t: number) => void) => () => {
  const ac = unlockAudio();
  if (ac && master) fn(ac, ac.currentTime);
};

export const sfx = {
  shutter: play((ac, t) => { burst(ac, t, 0.03, 0.9, 2600); burst(ac, t + 0.055, 0.045, 0.7, 1500); }),
  /** The ball in a spray can. */
  rattle: play((ac, t) => { for (let i = 0; i < 6; i++) ping(ac, 1900 + Math.random() * 900, t + i * 0.075 + Math.random() * 0.02, 0.05, 0.16, "triangle"); }),
  lock: play((ac, t) => ping(ac, 1250, t, 0.05, 0.07)),
  tick: play((ac, t) => burst(ac, t, 0.02, 0.35, 3200)),
  done: play((ac, t) => { ping(ac, 392, t, 0.5, 0.16, "triangle"); ping(ac, 523, t + 0.09, 0.5, 0.16, "triangle"); ping(ac, 784, t + 0.18, 0.8, 0.18, "triangle"); }),
  win: play((ac, t) => { ping(ac, 523, t, 0.25, 0.15, "triangle"); ping(ac, 784, t + 0.1, 0.4, 0.17, "triangle"); }),
  lose: play((ac, t) => { ping(ac, 330, t, 0.25, 0.13, "triangle"); ping(ac, 233, t + 0.12, 0.45, 0.15, "triangle"); }),
};
