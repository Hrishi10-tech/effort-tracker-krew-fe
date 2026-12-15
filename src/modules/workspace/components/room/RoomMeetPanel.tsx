import { useEffect, useState } from "react";
import dayjs from "dayjs";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { FiCalendar, FiCheck, FiExternalLink, FiSend, FiVideo, FiX } from "react-icons/fi";

import { meetLinkOf, openMeetWindow, parseMeetInvite } from "../../../../presentation/chat/chatUtils";
import MeetDateTimePicker from "./MeetDateTimePicker";

export type MeetSchedule = { at: string; title?: string };

type Props = {
  roomName: string;
  onClose: () => void;
  // Resolves to an error to show, or null once it's shared. A schedule makes it for later.
  onShare: (link: string, schedule?: MeetSchedule) => Promise<string | null>;
};

type Mode = "now" | "later";

/**
 * "Start a Google Meet", beside the room chat like Message info: Now or
 * Schedule, the meeting link, and for a schedule a name and a time.
 */
export default function RoomMeetPanel({ roomName, onClose, onShare }: Props) {
  const reduceMotion = useReducedMotion();
  const [mode, setMode] = useState<Mode>("now");
  const [link, setLink] = useState("");
  const [title, setTitle] = useState("");
  // To start from: the first half hour at least 30 minutes away.
  const [at, setAt] = useState(() => {
    const soon = dayjs().add(30, "minute").second(0).millisecond(0);
    return soon.minute() <= 30 ? soon.minute(30) : soon.add(1, "hour").minute(0);
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set when a pasted invite filled in the time: what it filled.
  const [filled, setFilled] = useState<string | null>(null);

  const later = mode === "later";
  const clean = meetLinkOf(link);
  const invalid = !!link.trim() && !clean;
  const whenError = later && at.isBefore(dayjs()) ? "Pick a time in the future" : null;
  const ready = !!clean && !whenError && !busy;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  // A pasted invite (Google Calendar's meeting details) carries the time and
  // name too: switch to Schedule and fill them in. A bare link is just the link.
  const takeInvite = (text: string) => {
    const invite = parseMeetInvite(text);
    if (!invite) return false;
    setLink(invite.link);
    setError(null);
    if (invite.at) {
      setMode("later");
      setAt(invite.at);
      if (invite.title && !title.trim()) setTitle(invite.title);
      setFilled(`${invite.at.format("ddd D MMM, h:mm A")}${invite.title ? ` · ${invite.title}` : ""}`);
    } else {
      setFilled(null);
    }
    return true;
  };

  const share = async () => {
    if (!ready || !clean) return;
    setBusy(true);
    setError(null);
    const failed = await onShare(
      clean,
      later ? { at: at.toISOString(), ...(title.trim() ? { title: title.trim() } : {}) } : undefined
    );
    setBusy(false);
    if (failed) setError(failed);
  };

  return (
    <aside className="room-info room-meet" aria-label={`Start a Google Meet in ${roomName}`}>
      <header className="room-info__head">
        <span className="room-meet__logo">
          <FiVideo />
        </span>
        <b>Google Meet</b>
        <button type="button" className="chat-icon-btn" onClick={onClose} disabled={busy} aria-label="Close">
          <FiX />
        </button>
      </header>

      <div className="room-info__body chat-scroll">
        <div className="room-meet__toggle" role="tablist" aria-label="When">
          {(
            [
              ["now", "Now", FiVideo],
              ["later", "Schedule", FiCalendar],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              className={mode === value ? "is-active" : undefined}
              onClick={() => {
                setMode(value);
                setError(null);
                if (value === "now") setFilled(null);
              }}
            >
              {mode === value && (
                <motion.span
                  layoutId="room-meet-toggle"
                  className="room-meet__toggle-pill"
                  transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 36 }}
                />
              )}
              <span className="room-meet__toggle-label">
                <Icon /> {label}
              </span>
            </button>
          ))}
        </div>

        <div className={`room-meet__link${invalid ? " is-invalid" : clean ? " is-valid" : ""}`}>
          <input
            type="url"
            value={link}
            onPaste={(e) => {
              // Read the clipboard ourselves: the input would flatten the invite's lines.
              if (takeInvite(e.clipboardData.getData("text"))) e.preventDefault();
            }}
            onChange={(e) => {
              setLink(e.target.value);
              setFilled(null);
              setError(null);
            }}
            onKeyDown={(e) => e.key === "Enter" && void share()}
            placeholder={later ? "Paste Meet link or invite" : "Paste Meet link"}
            aria-label="Meeting link"
            aria-invalid={invalid}
          />
          {clean ? (
            <FiCheck className="room-meet__link-ok" aria-label="Valid link" />
          ) : (
            <button
              type="button"
              className="room-meet__get"
              title="Open Google Meet to get a link"
              onClick={() => openMeetWindow(later ? "https://meet.google.com/" : "https://meet.google.com/new")}
            >
              Get link <FiExternalLink />
            </button>
          )}
        </div>
        {invalid && <p className="room-meet__error">That isn't a Google Meet link.</p>}

        <AnimatePresence initial={false}>
          {filled && (
            <motion.p
              key={filled}
              className="room-meet__filled"
              initial={reduceMotion ? false : { opacity: 0, y: -6, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.22 }}
            >
              <FiCalendar />
              <span>
                <b>Scheduled from the invite</b>
                {filled}
              </span>
            </motion.p>
          )}
        </AnimatePresence>

        <AnimatePresence initial={false}>
          {later && (
            <motion.div
              key="schedule"
              className="room-meet__schedule"
              initial={reduceMotion ? false : { opacity: 0, height: 0, y: -8 }}
              animate={{ opacity: 1, height: "auto", y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, height: 0, y: -8 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            >
              <input
                className="room-meet__input"
                type="text"
                value={title}
                maxLength={120}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Meeting name (optional)"
                aria-label="Meeting name"
              />
              <MeetDateTimePicker
                value={at}
                onChange={(next) => {
                  setAt(next);
                  setFilled(null);
                  setError(null);
                }}
              />
              {whenError && <p className="room-meet__error">{whenError}</p>}
            </motion.div>
          )}
        </AnimatePresence>

        {error && (
          <p className="room-meet__error" role="alert">
            {error}
          </p>
        )}

        <button type="button" className="room-meet__share" onClick={() => void share()} disabled={!ready}>
          {later ? <FiCalendar /> : <FiSend />}
          {busy ? "Sharing…" : later ? "Schedule" : "Share"}
        </button>
      </div>
    </aside>
  );
}
