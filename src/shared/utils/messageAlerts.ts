import logo from "../../assets/img/logo2.png.png";

// A chime and the system's own notification for a message that arrives while
// the person isn't looking: another tab, another app, or the window minimised.
// Browsers allow both only after the person has interacted with the page, so
// the first click or key press unlocks the sound and asks for permission.

const APP_NAME = "Krew";
// Several messages at once chime once.
const CHIME_GAP_MS = 1500;

let audio: AudioContext | null = null;
let lastChime = 0;
let armed = false;

const canNotify = () => typeof window !== "undefined" && "Notification" in window;

/** Not looking at the site: hidden tab, minimised, or another window in front. */
export const awayFromSite = () => document.visibilityState !== "visible" || !document.hasFocus();

const context = () => {
  if (audio) return audio;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  audio = Ctor ? new Ctor() : null;
  return audio;
};

/**
 * Once per page: on the first click or key press, wake the sound and ask for
 * notification permission (only if never asked). Call when someone logs in.
 */
export const armMessageAlerts = () => {
  if (armed || typeof window === "undefined") return;
  armed = true;
  const unlock = () => {
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
    void context()?.resume().catch(() => undefined);
    if (canNotify() && Notification.permission === "default") void Notification.requestPermission();
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
};

/** A short two-note chime, made in the browser (no sound file). */
export const playMessageChime = () => {
  const now = Date.now();
  if (now - lastChime < CHIME_GAP_MS) return;
  lastChime = now;
  const ctx = context();
  if (!ctx || ctx.state !== "running") return;
  const start = ctx.currentTime;
  [
    { freq: 880, at: 0 },
    { freq: 1320, at: 0.12 },
  ].forEach(({ freq, at }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, start + at);
    gain.gain.exponentialRampToValueAtTime(0.18, start + at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + at + 0.35);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start + at);
    osc.stop(start + at + 0.4);
  });
};

type Alert = {
  title: string;
  body: string;
  // Same tag: a newer notification replaces the older one.
  tag: string;
  onClick?: () => void;
};

/**
 * A message the person isn't looking at: always the chime; and, when they're
 * away from the site and have allowed it, a system notification from Krew.
 */
export const alertMessage = ({ title, body, tag, onClick }: Alert) => {
  playMessageChime();
  if (!awayFromSite() || !canNotify() || Notification.permission !== "granted") return;
  try {
    const note = new Notification(`${APP_NAME} · ${title}`, { body, tag, icon: logo, badge: logo });
    note.onclick = () => {
      window.focus();
      onClick?.();
      note.close();
    };
  } catch {
    // Some browsers (Android Chrome) only allow notifications from a service worker.
  }
};
