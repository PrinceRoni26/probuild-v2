/** Browser only: chime, vibration and the per-device mute switch for live notifications. */

const MUTE_KEY = "probuild.notifyMuted";
let audio: AudioContext | null = null;

export function isMuted() {
  try {
    return window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setMuted(muted: boolean) {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    // Storage blocked: the setting lasts until the page closes.
  }
}

/** Browsers allow sound only after the user has tapped the page; call this on the first tap. */
export function unlockAudio() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
  } catch {
    // No Web Audio: alerts stay silent.
  }
}

/** Soft two-note "ding" made in code (no sound file to download). */
export function playChime() {
  if (isMuted() || !audio || audio.state !== "running") return;
  const now = audio.currentTime;
  [[880, 0], [1318.5, 0.12]].forEach(([freq, delay]) => {
    const osc = audio!.createOscillator();
    const gain = audio!.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, now + delay);
    gain.gain.exponentialRampToValueAtTime(0.18, now + delay + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.45);
    osc.connect(gain).connect(audio!.destination);
    osc.start(now + delay);
    osc.stop(now + delay + 0.5);
  });
}

export function vibrate() {
  try {
    if (!isMuted()) navigator.vibrate?.(120);
  } catch {
    // Not supported (iPhone): nothing to do.
  }
}
