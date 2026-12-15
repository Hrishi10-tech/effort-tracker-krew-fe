import dayjs from "dayjs";

import { chatSocketId, joinedMeetingCall, leftMeetingCall } from "../../core/actions/chatAction";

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

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_NAME = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
// "December 15, 2026" or "15 December 2026"; the year is optional.
const DATE_MD = new RegExp(`\\b${MONTH_NAME}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?`, "i");
const DATE_DM = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH_NAME}(?:,?\\s+(\\d{4}))?`, "i");
// "3:30", "3:30pm", "15:30", "3pm".
const TIME = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/gi;
const MEET_IN_TEXT = /(?:https?:\/\/)?meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}/i;

export type MeetInvite = { link: string; at?: dayjs.Dayjs; title?: string };

/**
 * Reads what Google Calendar copies for an event ("Copy meeting details" or
 * the invite text): the Meet link anywhere in it, the start date and time from
 * a line like "Tuesday, December 15 · 3:30 – 4:30pm", and the title from the
 * first line. Null when there is no Meet link. A bare link gives just the link.
 */
export const parseMeetInvite = (text: string): MeetInvite | null => {
  const found = MEET_IN_TEXT.exec(text);
  const link = found && meetLinkOf(found[0]);
  if (!link) return null;

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let at: dayjs.Dayjs | undefined;
  let dateLine = -1;

  for (let i = 0; i < lines.length && !at; i++) {
    const md = DATE_MD.exec(lines[i]);
    const dm = md ? null : DATE_DM.exec(lines[i]);
    if (!md && !dm) continue;
    const month = MONTHS.indexOf((md ? md[1] : dm![2]).toLowerCase());
    const day = Number(md ? md[2] : dm![1]);
    const year = md?.[3] ?? dm?.[3];

    // The times come after the date: start, and the end that may carry the am/pm for both.
    const rest = lines[i].slice((md ?? dm)!.index + (md ?? dm)![0].length);
    const times = [...rest.matchAll(TIME)].filter((t) => t[2] || t[3]);
    if (!times.length) continue;
    const [start, end] = times;
    const meridiem = (start[3] ?? end?.[3])?.toLowerCase();
    let hour = Number(start[1]) % (meridiem ? 12 : 24);
    if (meridiem === "pm") hour += 12;

    let date = dayjs()
      .year(year ? Number(year) : dayjs().year())
      .month(month)
      .date(day)
      .hour(hour)
      .minute(Number(start[2] ?? 0))
      .second(0)
      .millisecond(0);
    // No year given and already past: it means next year.
    if (!year && date.isBefore(dayjs().subtract(1, "day"))) date = date.add(1, "year");
    if (date.isValid()) {
      at = date;
      dateLine = i;
    }
  }

  // The event's name heads the copied details, above the date line.
  const first = lines[0];
  const title =
    dateLine > 0 && !MEET_IN_TEXT.test(first) && !/join|google meet/i.test(first) ? first.slice(0, 120) : undefined;

  return { link, ...(at ? { at } : {}), ...(title ? { title } : {}) };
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
// The meeting whose call the Meet window shows now, and its watch.
let inCall: { id: string; win: Window; timer: ReturnType<typeof setInterval>; socketId?: string } | null = null;

const leaveCall = () => {
  if (!inCall) return;
  clearInterval(inCall.timer);
  leftMeetingCall(inCall.id);
  inCall = null;
};

/**
 * A meeting's call opened in the Meet window (by anyone: host or guest).
 * The server counts who's in; once everyone from the app has closed their
 * window the meeting is marked ended and its card stops offering Join. The
 * window is reused, so a new meeting in it leaves the previous one. A blocked
 * popup (a tab instead) can't be watched and isn't counted.
 */
export const trackMeetingCall = (id: string, win: Window | null) => {
  if (!win || win.closed) return;
  if (inCall?.id === id && inCall.win === win) return;
  leaveCall();
  const call: NonNullable<typeof inCall> = {
    id,
    win,
    timer: setInterval(() => {
      if (win.closed) return leaveCall();
      // Reconnected under a new socket: say so again, or the server ends it.
      const sid = chatSocketId();
      if (sid && sid !== call.socketId) {
        call.socketId = sid;
        void joinedMeetingCall(id);
      }
    }, MEET_WATCH_MS),
  };
  call.socketId = chatSocketId();
  inCall = call;
  void joinedMeetingCall(id);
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
