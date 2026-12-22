/**
 * Zero-dependency Web Audio API notification chimes for SentinelAI.
 * Generates subtle, hardware-style tones without bundling MP3 assets.
 */

export type NotificationTone = 'ask' | 'block' | 'allow';

const STORAGE_KEY = 'sentinel_sound_enabled';

export function isSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, String(enabled));
  } catch {}
}

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playNote(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = 'sine',
  peakGain = 0.08
): void {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playNotificationTone(tone: NotificationTone, force = false): void {
  if (!force && !isSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (tone === 'ask') {
      // Crisp two-tone attention chime (calm, instrument-grade)
      playNote(ctx, 660, 0.0, 0.16, 'triangle', 0.075);
      playNote(ctx, 880, 0.11, 0.24, 'sine', 0.065);
    } else if (tone === 'block') {
      // Low muted halt thud
      playNote(ctx, 240, 0.0, 0.14, 'triangle', 0.08);
      playNote(ctx, 180, 0.09, 0.20, 'sine', 0.06);
    } else {
      // Subtle high allow tick
      playNote(ctx, 740, 0.0, 0.09, 'sine', 0.045);
    }
  } catch {
    // Browser autoplay policy or unavailable audio device — fail silently
  }
}
