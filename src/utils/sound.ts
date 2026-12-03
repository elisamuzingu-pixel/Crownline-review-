// Synthesized Web Audio API chess sound effects (zero external audio dependencies)

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export type ChessSoundType = 'move' | 'capture' | 'check' | 'castle' | 'promote' | 'correct' | 'error';

export function playChessSound(type: ChessSoundType, enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const playTone = (
    freqStart: number,
    freqEnd: number,
    duration: number,
    oscType: OscillatorType,
    gainLevel: number,
    delay = 0
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = oscType;
    osc.frequency.setValueAtTime(freqStart, now + delay);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + delay + duration);

    gain.gain.setValueAtTime(0.001, now + delay);
    gain.gain.linearRampToValueAtTime(gainLevel, now + delay + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + delay + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + delay);
    osc.stop(now + delay + duration + 0.01);
  };

  switch (type) {
    case 'move':
      playTone(210, 120, 0.065, 'triangle', 0.14);
      break;
    case 'capture':
      playTone(170, 75, 0.09, 'sawtooth', 0.14);
      playTone(320, 140, 0.05, 'triangle', 0.09, 0.01);
      break;
    case 'castle':
      playTone(200, 120, 0.055, 'triangle', 0.12, 0);
      playTone(240, 140, 0.06, 'triangle', 0.12, 0.075);
      break;
    case 'check':
      playTone(540, 390, 0.13, 'sine', 0.14);
      playTone(260, 180, 0.08, 'triangle', 0.1);
      break;
    case 'promote':
      playTone(440, 660, 0.12, 'sine', 0.12);
      playTone(660, 880, 0.14, 'sine', 0.1, 0.06);
      break;
    case 'correct':
      playTone(523.25, 523.25, 0.09, 'sine', 0.12, 0);
      playTone(659.25, 659.25, 0.14, 'sine', 0.14, 0.08);
      break;
    case 'error':
      playTone(220, 165, 0.16, 'sawtooth', 0.09, 0);
      break;
  }
}
