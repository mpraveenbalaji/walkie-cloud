// Web Audio API synthesizer for radio effects and soundboard clips (zero external assets required)

let audioCtx = null;

function getCtx() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

// Call synchronously inside a user gesture (click/tap) so iOS Safari unlocks Web Audio.
export function unlockAudioContext() {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    // Play a tiny silent buffer to force iOS Safari to unlock audio playback
    const buffer = ctx.createBuffer(1, 1, ctx.sampleRate || 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // Ignore errors on restricted browsers
  }
}

function playTone(ctx, freq, startOffset, duration, volume = 0.15, type = 'sine', slideTo = null) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function playNoise(ctx, startOffset, duration, volume = 0.08, centerFreq = 1800) {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = centerFreq;
  filter.Q.value = 1.4;

  const gain = ctx.createGain();
  const now = ctx.currentTime + startOffset;
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);
  src.stop(now + duration + 0.02);
}

export function playPttStart(volumeScale = 1) {
  const ctx = getCtx();
  if (!ctx) return;
  const v = 0.14 * volumeScale;
  playNoise(ctx, 0, 0.045, v * 0.5, 2200);
  playTone(ctx, 980, 0, 0.055, v, 'triangle', 1240);
}

export function playRogerBeep(volumeScale = 1) {
  const ctx = getCtx();
  if (!ctx) return;
  const v = 0.16 * volumeScale;
  playTone(ctx, 1320, 0, 0.075, v, 'sine');
  playTone(ctx, 1760, 0.08, 0.09, v * 0.9, 'sine');
  playNoise(ctx, 0.16, 0.05, v * 0.35, 1600);
}

export const SOUNDBOARD_ITEMS = [
  {
    id: 'roger',
    label: 'Roger',
    emoji: '📡',
    play(v) {
      playRogerBeep(v);
    },
  },
  {
    id: 'chirp',
    label: 'Chirp',
    emoji: '🔊',
    play(v) {
      const ctx = getCtx();
      if (!ctx) return;
      playTone(ctx, 1800, 0, 0.05, 0.16 * v, 'square');
      playTone(ctx, 2200, 0.07, 0.05, 0.16 * v, 'square');
    },
  },
  {
    id: 'alert',
    label: 'Alert',
    emoji: '🚨',
    play(v) {
      const ctx = getCtx();
      if (!ctx) return;
      playTone(ctx, 880, 0, 0.16, 0.18 * v, 'sawtooth', 1180);
      playTone(ctx, 880, 0.19, 0.16, 0.18 * v, 'sawtooth', 1180);
    },
  },
  {
    id: 'chime',
    label: 'Chime',
    emoji: '🔔',
    play(v) {
      const ctx = getCtx();
      if (!ctx) return;
      playTone(ctx, 660, 0, 0.25, 0.18 * v, 'sine');
      playTone(ctx, 880, 0.15, 0.35, 0.16 * v, 'sine');
    },
  },
  {
    id: 'static',
    label: 'Static',
    emoji: '📻',
    play(v) {
      const ctx = getCtx();
      if (!ctx) return;
      playNoise(ctx, 0, 0.38, 0.14 * v, 1900);
    },
  },
  {
    id: 'horn',
    label: 'Horn',
    emoji: '📯',
    play(v) {
      const ctx = getCtx();
      if (!ctx) return;
      playTone(ctx, 320, 0, 0.45, 0.16 * v, 'sawtooth');
      playTone(ctx, 405, 0, 0.45, 0.14 * v, 'sawtooth');
      playTone(ctx, 482, 0, 0.45, 0.12 * v, 'sawtooth');
    },
  },
  {
    id: 'over',
    label: 'Over',
    emoji: '✅',
    play(v) {
      const ctx = getCtx();
      if (!ctx) return;
      playTone(ctx, 1046, 0, 0.08, 0.16 * v, 'triangle');
      playTone(ctx, 784, 0.09, 0.14, 0.14 * v, 'triangle');
    },
  },
  {
    id: 'radar',
    label: 'Radar',
    emoji: '🛰️',
    play(v) {
      const ctx = getCtx();
      if (!ctx) return;
      playTone(ctx, 1200, 0, 0.45, 0.15 * v, 'sine', 960);
    },
  },
];

export function playSoundById(soundId, volumeScale = 1) {
  const item = SOUNDBOARD_ITEMS.find((s) => s.id === soundId);
  if (item) item.play(volumeScale);
}
