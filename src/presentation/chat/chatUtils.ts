import dayjs from "dayjs";

export const initialsOf = (name: string | null | undefined) =>
  (name ?? "")
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

// A Google Meet link, as the server accepts it (docs/room-chat-api.md).
const MEET_LINK = /^(?:https?:\/\/)?meet\.google\.com\/([a-z]{3}-[a-z]{4}-[a-z]{3})\/?(?:\?\S*)?$/i;

/** The clean https link when the text is a Google Meet link and nothing else, otherwise null. */
export const meetLinkOf = (text: string) => {
  const match = MEET_LINK.exec(text.trim());
  return match ? `https://meet.google.com/${match[1].toLowerCase()}` : null;
};

/**
 * Google Meet in its own small window beside the app rather than a new tab:
 * Google doesn't allow Meet inside another site's page. A blocked popup falls
 * back to a tab.
 */
export const openMeetWindow = (url: string): Window | null => {
  const width = Math.min(1000, Math.round(window.screen.availWidth * 0.6));
  const height = Math.min(700, Math.round(window.screen.availHeight * 0.75));
  const left = Math.max(0, window.screen.availWidth - width - 40);
  const top = Math.max(0, Math.round((window.screen.availHeight - height) / 2));
  // Blank first, so the link back to the app can be cut before Google loads;
  // one window, reused for the next meeting.
  const opened = window.open(
    "",
    "krew-google-meet",
    `popup=yes,width=${width},height=${height},left=${left},top=${top}`
  );
  if (!opened) {
    window.open(url, "_blank", "noopener,noreferrer");
    return null;
  }
  try {
    opened.opener = null;
  } catch {
    // Already showing a meeting (Google's page): it was cut when that opened.
  }
  opened.location.href = url;
  opened.focus();
  meetWindow = opened;
  return opened;
};

// Meetings this person has gone into as host: their card then offers only End.
// Kept in this browser; storage can be missing (private mode), so it never throws.
const ENTERED_KEY = "chat-meetings-entered";
const ENTERED_MAX = 200;

const enteredIds = (): string[] => {
  try {
    const list = JSON.parse(localStorage.getItem(ENTERED_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
};

export const hasEnteredMeeting = (id: string) => enteredIds().includes(id);

export const markMeetingEntered = (id: string) => {
  try {
    const list = enteredIds().filter((x) => x !== id);
    localStorage.setItem(ENTERED_KEY, JSON.stringify([...list, id].slice(-ENTERED_MAX)));
  } catch {
    // Not kept: the card offers Open again next time.
  }
};

// The Meet window this tab opened last, while it's still open.
let meetWindow: Window | null = null;
export const currentMeetWindow = () => (meetWindow && !meetWindow.closed ? meetWindow : null);

// How often to check whether a watched Meet window has been closed.
const MEET_WATCH_MS = 2000;
const watching = new Set<string>();

/**
 * Calls onClosed once the Meet window is closed: how the host's leaving ends
 * a shared meeting. Module-level, so it carries on across pages of the app.
 * One watch per key; a closed or missing window calls nothing.
 */
export const watchMeetWindow = (key: string, win: Window | null, onClosed: () => void) => {
  if (!win || win.closed || watching.has(key)) return;
  watching.add(key);
  const timer = setInterval(() => {
    if (!win.closed) return;
    clearInterval(timer);
    watching.delete(key);
    onClosed();
  }, MEET_WATCH_MS);
};

/** "10:42" today, "Mon" this week, "12 Dec" before that. */
export const shortTime = (iso: string) => {
  const d = dayjs(iso);
  if (d.isSame(dayjs(), "day")) return d.format("HH:mm");
  if (d.isAfter(dayjs().subtract(6, "day"), "day")) return d.format("ddd");
  return d.format("D MMM");
};

export const dayLabel = (iso: string) => {
  const d = dayjs(iso);
  if (d.isSame(dayjs(), "day")) return "Today";
  if (d.isSame(dayjs().subtract(1, "day"), "day")) return "Yesterday";
  return d.format("dddd, D MMM YYYY");
};

export const ROLE_NAMES: Record<string, string> = {
  SP: "Super Admin",
  AM: "Account Manager",
  USER: "Team Member",
  DEVLOPER: "Developer",
};
