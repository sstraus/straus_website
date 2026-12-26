/**
 * Sound: recordings of real dice (audio/CREDITS.md), one hit for each contact of the simulation.
 * Nothing plays before the first gesture. The mute switch is remembered.
 */
const SLOT = 0.25; // seconds per hit in dice.wav
const CLICK = [0, 1, 2, 3, 4]; // a plastic die
const KNOCK = [5, 6, 7, 8]; // wood on wood
const GRAB = [9];
const FULL_SPEED = 17; // impact speed that gives full loudness
const STORE = 'battle-dice.muted';
const CLOCK_CHECK = 500; // ms in which the clock of a healthy context must have moved

/** What each kind of contact plays: [slots, gain, low-pass in Hz, playback rate]. Felt is soft. */
const VOICES = {
  felt: [[CLICK, 0.75, 2400, 0.86], [KNOCK, 0.35, 900, 0.7]],
  wood: [[KNOCK, 0.6, 7000, 1], [CLICK, 0.25, 9000, 1]],
  die: [[CLICK, 0.6, 14000, 1.12]],
  blow: [[CLICK, 0.9, 12000, 0.95], [KNOCK, 0.9, 1600, 0.55]],
  grab: [[GRAB, 0.35, 9000, 1]],
};

/** Loudness 0..1 of a contact at `speed`. Quiet taps stay audible, but well below a real hit. */
export const loudness = (speed) => Math.min(1, Math.max(0, speed) / FULL_SPEED) ** 1.4;

let clockCheck;
/**
 * Bring a context back after iOS took the audio away (screen lock, another app). It is left either
 * 'interrupted', and resume() is enough, or 'running' with a stopped clock (WebKit bug 263627):
 * there resume() does nothing, and only suspend() then resume() restarts the output.
 */
export function wake(context) {
  if (context.state !== 'running') context.resume();
  const before = context.currentTime;
  clearTimeout(clockCheck);
  clockCheck = setTimeout(() => {
    if (context.state === 'running' && context.currentTime === before) context.suspend().then(() => context.resume());
  }, CLOCK_CHECK);
}

function readMuted() {
  try { return localStorage.getItem(STORE) === '1'; } catch { return false; } // private mode
}

export function createSound() {
  let muted = readMuted();
  let context = null;
  let buffer = null;
  let master = null;
  const bytes = fetch(new URL('audio/dice.wav', import.meta.url)).then((response) => {
    if (!response.ok) throw new Error(`dice.wav: HTTP ${response.status}`);
    return response.arrayBuffer();
  });
  bytes.catch((error) => console.warn('[battle-dice] no sound:', error.message));

  return {
    get muted() { return muted; },
    /** Call it inside a user gesture: browsers keep audio locked until then. */
    unlock() {
      if (!context) {
        context = new AudioContext({ latencyHint: 'interactive' });
        const limiter = new DynamicsCompressorNode(context, { threshold: -10, ratio: 8, attack: 0.002, release: 0.12 });
        master = new GainNode(context, { gain: muted ? 0 : 0.9 });
        master.connect(limiter).connect(context.destination);
        bytes.then((data) => context.decodeAudioData(data)).then((decoded) => { buffer = decoded; }, () => {});
      }
      wake(context);
    },
    /** The page is visible again. No gesture needed: the first one has already unlocked the context. */
    wake() { if (context) wake(context); },
    /** `kind` is a key of VOICES, `level` 0..1, `pan` -1..1. */
    play(kind, level, pan = 0) {
      if (!buffer || muted || document.hidden || level < 0.012) return;
      for (const [slots, gain, cutoff, rate] of VOICES[kind]) {
        const source = new AudioBufferSourceNode(context, { buffer, playbackRate: rate * (0.93 + Math.random() * 0.14) });
        const filter = new BiquadFilterNode(context, { type: 'lowpass', frequency: cutoff * (0.55 + 0.45 * level), Q: 0.5 });
        const volume = new GainNode(context, { gain: gain * level });
        source.connect(filter).connect(volume).connect(new StereoPannerNode(context, { pan })).connect(master);
        source.start(0, slots[Math.floor(Math.random() * slots.length)] * SLOT, SLOT - 0.005);
      }
    },
    toggle() {
      muted = !muted;
      try { localStorage.setItem(STORE, muted ? '1' : '0'); } catch { /* private mode */ }
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.9, context.currentTime, 0.02);
      return muted;
    },
  };
}
