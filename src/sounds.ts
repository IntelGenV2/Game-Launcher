// Keep the existing mute preference when upgrading from Big Picture-only audio.
const MUTE_KEY = "intelgen.bpMute";
const VOLUME_KEY = "studio256.uiVolume";
export const DEFAULT_UI_VOLUME = 50;

let level = DEFAULT_UI_VOLUME;
let muted = false;
let preview: number | null = null;
try {
  muted = localStorage.getItem(MUTE_KEY) === "1";
  const saved = Number(localStorage.getItem(VOLUME_KEY));
  if (saved > 0 && saved <= 100) level = saved;
} catch { /* Session-only settings if storage is unavailable. */ }

export function getUiVolume() {
  return muted ? 0 : level;
}

let context: AudioContext | undefined;
let master: GainNode | undefined;
const gain = () => ((preview ?? getUiVolume()) / 100) ** 1.4;

export function previewUiVolume(value: number | null) {
  preview = value;
  if (master && context) master.gain.setTargetAtTime(gain(), context.currentTime, 0.004);
}

export function saveUiVolume(value: number) {
  muted = value === 0;
  if (!muted) level = value;
  previewUiVolume(null);
  try {
    localStorage.setItem(VOLUME_KEY, String(level));
    localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch { /* Keep the in-memory value. */ }
}

export function toggleUiMute() {
  saveUiVolume(muted ? level : 0);
  if (!muted) playConfirm();
  return muted;
}

// A short impact excites the keycap, spring and case at different frequencies.
// Each entry is [delay in ms, body frequency, decay in ms, peak amplitude].
type Impact = [number, number, number, number];
const cues = {
  move:    [[0, 580, 6, .135]],
  press:   [[0, 780, 6, .16], [12, 238, 11, .23], [57, 535, 7, .095]],
  confirm: [[0, 645, 7, .20], [18, 172, 16, .31], [77, 550, 10, .13]],
  back:    [[0, 225, 12, .24], [43, 715, 8, .125]],
  error:   [[0, 141, 15, .28], [112, 118, 17, .23]],
  boot:    [[0, 295, 11, .2], [44, 125, 22, .34], [115, 675, 8, .11]],
  ready:   [[0, 415, 9, .18], [14, 875, 5, .12]],
  power:   [[0, 340, 10, .21], [51, 102, 26, .36]],
} satisfies Record<string, Impact[]>;
type Cue = keyof typeof cues;
const cache = new Map<Cue, AudioBuffer>();

function renderCue(ctx: AudioContext, cue: Cue) {
  const impacts = cues[cue];
  const rate = ctx.sampleRate;
  const samples = (ms: number) => Math.ceil(rate * ms / 1000);
  const length = Math.max(...impacts.map(([at, , decay]) => samples(at) + samples(decay * 10)));
  const buffer = ctx.createBuffer(1, length, rate);
  const data = buffer.getChannelData(0);
  for (const [at, pitch, decay, peak] of impacts) {
    const offset = samples(at);
    const frames = samples(decay * 10);
    // A short dry impact, a quieter rebound and a little travel in the switch.
    const strike = new Float32Array(frames);
    for (let i = 0; i < frames; i++) {
      const ms = i * 1000 / rate;
      const snap = Math.exp(-ms / 1.6) + .42 * Math.exp(-Math.abs(ms - 4.2) / .9);
      const travel = .38 * Math.exp(-ms / (decay * 1.75)) + .12 * Math.exp(-Math.abs(ms - decay * 3) / 4);
      strike[i] = (Math.random() * 2 - 1) * (snap + travel);
    }
    // Damped resonators colour the contact noise without a pitched beep.
    const modes = [[1, .42, .66], [1.82, .37, .48], [3.7, .3, .29], [6.2, .39, .18], [10.7, .27, .18]];
    const impact = new Float32Array(frames);
    for (const [ratio, weight, sustain] of modes) {
      const frequency = pitch * ratio;
      if (frequency >= rate / 2) continue;
      const r = Math.exp(-1000 / (rate * decay * sustain));
      const a = 2 * r * Math.cos(2 * Math.PI * frequency / rate);
      const b = r * r;
      const gain = weight * Math.sqrt(1 - b);
      let y1 = 0, y2 = 0;
      for (let i = 0; i < frames; i++) {
        const y = a * y1 - b * y2 + strike[i] - (i < 2 ? 0 : strike[i - 2]);
        impact[i] += gain * y;
        y2 = y1;
        y1 = y;
      }
    }
    const max = impact.reduce((p, sample) => Math.max(p, Math.abs(sample)), .001);
    for (let i = 0; i < frames; i++) {
      const fade = Math.min(1, (frames - i) / (rate * .002));
      data[offset + i] += impact[i] * peak / max * fade;
    }
  }
  return buffer;
}

let lastCue: Cue | undefined;
let lastTime = -Infinity;
function play(cue: Cue) {
  if (gain() === 0 || typeof AudioContext === "undefined") return;
  const now = performance.now();
  // Keep held directions, key repeats and duplicate mounts from stacking sounds.
  if (cue === lastCue && now - lastTime < (cue === "move" ? 95 : 55)) return;
  lastCue = cue;
  lastTime = now;
  try {
    if (!context || context.state === "closed" || !master) {
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = gain();
      master.connect(context.destination);
      cache.clear();
    }
    if (context.state === "suspended") {
      if (!navigator.userActivation?.hasBeenActive) return;
      void context.resume().catch(() => {});
    }
    let buffer = cache.get(cue);
    if (!buffer) {
      buffer = renderCue(context, cue);
      cache.set(cue, buffer);
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = .98 + Math.random() * .04;
    source.connect(master);
    source.start();
  } catch { /* Controls still work when there is no audio device. */ }
}

export const playMove = () => play("move");
export const playConfirm = () => play("confirm");
export const playBack = () => play("back");
export const playError = () => play("error");
export const playBoot = () => play("boot");
export const playReady = () => play("ready");
export const playPower = () => play("power");

// Only deliberate desktop control activations. Big Picture handles its own input.
export function playDesktopAction(target: EventTarget) {
  if (!(target instanceof Element)) return;
  const control = target.closest('button, [role="button"], input[type="checkbox"], summary');
  if (!control || control.matches(":disabled") || control.closest(".titlebar-controls, [data-silent]")) return;
  if (control.matches(".back-btn, [data-dismiss]")) playBack();
  else if (control.matches(".btn-primary, .play-btn, .group-toggle, .tile")) playConfirm();
  else play("press");
}
