// Tiny WebAudio chime for new orders — no audio files, no external requests.
// Browsers require a user gesture before audio can play; we unlock on first interaction.

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  try {
    if (!ctx) ctx = new AC();
    return ctx;
  } catch {
    return null;
  }
}

export function unlockAudio(): void {
  const c = getCtx();
  if (!c) return;
  if (c.state === 'suspended') c.resume().catch(() => {});
}

export function playOrderChime(): void {
  const c = getCtx();
  if (!c) return;
  try {
    if (c.state === 'suspended') c.resume().catch(() => {});
    const now = c.currentTime;
    const notes = [
      { f: 880, t: 0, d: 0.16 },
      { f: 1174.66, t: 0.14, d: 0.28 },
    ];
    for (const note of notes) {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.value = note.f;
      gain.gain.setValueAtTime(0.0001, now + note.t);
      gain.gain.exponentialRampToValueAtTime(0.14, now + note.t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.t + note.d);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now + note.t);
      osc.stop(now + note.t + note.d + 0.02);
    }
  } catch {
    // Audio is a nice-to-have; never break the page for it.
  }
}
