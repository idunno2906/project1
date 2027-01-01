// Synthesized tactile sound effects using the Web Audio API (no external audio files needed)

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) return null;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  frequency: number,
  duration: number,
  type: OscillatorType = 'sine',
  volume = 0.08,
  delay = 0,
  endFrequency?: number
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const startTime = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, startTime);
  if (endFrequency !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(endFrequency, startTime + duration);
  }

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(startTime);
  osc.stop(startTime + duration + 0.02);
}

export const soundFX = {
  place() {
    playTone(480, 0.085, 'triangle', 0.075, 0, 560);
  },
  note() {
    playTone(760, 0.045, 'sine', 0.035, 0, 700);
  },
  erase() {
    playTone(280, 0.065, 'sine', 0.04, 0, 210);
  },
  error() {
    playTone(190, 0.14, 'sawtooth', 0.04, 0, 150);
    playTone(160, 0.16, 'triangle', 0.05, 0.04, 130);
  },
  hint() {
    playTone(587.33, 0.14, 'sine', 0.065, 0);
    playTone(880, 0.22, 'sine', 0.06, 0.07);
  },
  unitComplete() {
    playTone(523.25, 0.15, 'triangle', 0.06, 0);
    playTone(659.25, 0.18, 'triangle', 0.06, 0.06);
    playTone(783.99, 0.28, 'sine', 0.065, 0.12);
  },
  victory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      playTone(freq, 0.42, 'triangle', 0.07, idx * 0.09);
    });
  },
  hideSwap() {
    playTone(390, 0.07, 'sine', 0.032, 0, 310);
    playTone(310, 0.09, 'sine', 0.025, 0.045, 250);
  },
};
