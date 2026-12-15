import { useEffect, useState } from "react";
import dayjs from "dayjs";
import { FiCheck, FiExternalLink, FiX } from "react-icons/fi";

import { meetLinkOf, openMeetWindow } from "../../../../presentation/chat/chatUtils";

export type MeetSchedule = { at: string; title?: string };

type Props = {
  roomName: string;
  onClose: () => void;
  // Resolves to an error to show, or null once it's shared. A schedule makes it for later.
  onShare: (link: string, schedule?: MeetSchedule) => Promise<string | null>;
};

type Mode = "now" | "later";

// The datetime-local format, in this browser's time zone.
const LOCAL_INPUT = "YYYY-MM-DDTHH:mm";

/**
 * "Start a Google Meet", beside the room chat like Message info: start one
 * now or schedule it. Either way: make the meeting in Google's own window,
 * paste its link back, share it in the chat.
 */
export default function RoomMeetPanel({ roomName, onClose, onShare }: Props) {
  const [mode, setMode] = useState<Mode>("now");
  const [link, setLink] = useState("");
  const [title, setTitle] = useState("");
  // To start from: the first half hour at least 30 minutes away.
  const [when, setWhen] = useState(() => {
    const soon = dayjs().add(30, "minute");
    return (soon.minute() <= 30 ? soon.minute(30) : soon.add(1, "hour").minute(0)).format(LOCAL_INPUT);
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Step 1 done: the person has opened Google Meet.
  const [created, setCreated] = useState(false);

  const clean = meetLinkOf(link);
  const invalid = !!link.trim() && !clean;
  // dayjs reads the datetime-local value as local time.
  const at = dayjs(when);
  const whenError =
    mode !== "later"
      ? null
      : !when || !at.isValid()
        ? "Pick a date and time"
        : at.isBefore(dayjs())
          ? "Pick a time in the future"
          : null;
  const ready = !!clean && !whenError && !busy;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const share = async () => {
    if (!ready || !clean) return;
    setBusy(true);
    setError(null);
    const failed = await onShare(
      clean,
      mode === "later" ? { at: at.toISOString(), ...(title.trim() ? { title: title.trim() } : {}) } : undefined
    );
    setBusy(false);
    if (failed) setError(failed);
  };

  const later = mode === "later";

  return (
    <aside className="room-info room-meet" aria-label="Start a Google Meet">
      <header className="room-info__head">
        <b>Google Meet</b>
        <button type="button" className="chat-icon-btn" onClick={onClose} disabled={busy} aria-label="Close">
          <FiX />
        </button>
      </header>

      <div className="room-info__body chat-scroll">
        <div className="room-meet__tabs" role="tablist" aria-label="When">
          {(
            [
              ["now", "Start now"],
              ["later", "Schedule"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              className={mode === value ? "is-active" : undefined}
              onClick={() => {
                setMode(value);
                setCreated(false);
                setError(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <p className="room-meet__intro">
          {later ? (
            <>
              Everyone in <b>{roomName}</b> is told now, and again when it starts.
            </>
          ) : (
            <>
              Share a meeting with everyone in <b>{roomName}</b>. They get a popup with a Join button.
            </>
          )}
        </p>

        <ol className="room-meet__steps">
          <li className={created ? "is-done" : undefined}>
            <span className="room-meet__num">{created ? <FiCheck /> : 1}</span>
            <div>
              <b>{later ? "Create the meeting for later" : "Create the meeting"}</b>
              <p>
                {later
                  ? "In Google Meet choose New meeting, then Create a meeting for later, and copy its link."
                  : "Google Meet opens in a small window. Copy the link from there."}
              </p>
              <button
                type="button"
                className="room-meet__create"
                onClick={() => {
                  openMeetWindow(later ? "https://meet.google.com/" : "https://meet.google.com/new");
                  setCreated(true);
                }}
              >
                Open Google Meet <FiExternalLink />
              </button>
            </div>
          </li>

          <li className={clean ? "is-done" : undefined}>
            <span className="room-meet__num">{clean ? <FiCheck /> : 2}</span>
            <div>
              <b>Paste the meeting link</b>
              <input
                type="url"
                value={link}
                onChange={(e) => {
                  setLink(e.target.value);
                  setError(null);
                }}
                onKeyDown={(e) => e.key === "Enter" && void share()}
                placeholder="meet.google.com/abc-defg-hij"
                aria-label="Meeting link"
                aria-invalid={invalid}
              />
              {invalid && <p className="room-meet__error">That isn't a Google Meet link.</p>}
            </div>
          </li>

          {later && (
            <li className={!whenError ? "is-done" : undefined}>
              <span className="room-meet__num">{!whenError ? <FiCheck /> : 3}</span>
              <div>
                <b>Name and time</b>
                <input
                  type="text"
                  value={title}
                  maxLength={120}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Sprint planning (optional)"
                  aria-label="Meeting name"
                />
                <input
                  type="datetime-local"
                  value={when}
                  min={dayjs().format(LOCAL_INPUT)}
                  onChange={(e) => {
                    setWhen(e.target.value);
                    setError(null);
                  }}
                  aria-label="Starts at"
                  aria-invalid={!!whenError}
                />
                {whenError ? (
                  <p className="room-meet__error">{whenError}</p>
                ) : (
                  <p className="room-meet__hint">Starts {at.format("ddd D MMM, h:mm A")}</p>
                )}
              </div>
            </li>
          )}
        </ol>

        {error && (
          <p className="room-meet__error room-meet__error--block" role="alert">
            {error}
          </p>
        )}

        <button type="button" className="room-meet__share" onClick={() => void share()} disabled={!ready}>
          {busy ? "Sharing…" : later ? "Schedule in room chat" : "Share in room chat"}
        </button>
      </div>
    </aside>
  );
}
