import { Fragment, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import dayjs from "dayjs";
import {
  FiAlertCircle,
  FiCalendar,
  FiCheck,
  FiCopy,
  FiCornerUpLeft,
  FiInfo,
  FiMoreVertical,
  FiSend,
  FiTrash2,
  FiVideo,
  FiVideoOff,
  FiX,
} from "react-icons/fi";

import type { ChatMessage, RoomMeetingState } from "../../core/actions/chatAction";
import Dialoge from "../Dialog";
import RxSpinner from "../RxSpinner";
import EmojiPicker from "./EmojiPicker";
import { dayLabel, hasEnteredMeeting, initialsOf, meetLinkOf, openMeetWindow } from "./chatUtils";

export type LocalMessage = ChatMessage & {
  status?: "sending" | "failed";
  error?: string;
  // A Google Meet shared in a room's chat.
  meeting?: RoomMeetingState;
};

export type Thread = { items: LocalMessage[]; hasMore: boolean; loading: boolean; loadingEarlier: boolean };

type Props = {
  me: string;
  otherName: string;
  thread: Thread | undefined;
  typing: boolean;
  onLoadEarlier: () => void;
  // `mentions`: the ids picked with @ whose name is still in the body.
  onSend: (body: string, replyTo: LocalMessage | null, mentions: string[]) => void;
  onRetry: (message: LocalMessage) => void;
  // Resolves to an error to show, or null once it's gone.
  onDelete: (message: LocalMessage) => Promise<string | null>;
  onTyping: (typing: boolean) => void;
  // Group chat (a room): names over others' messages, and who may delete.
  group?: boolean;
  nameOf?: (id: string) => string;
  canDelete?: (message: LocalMessage) => boolean;
  // Who is typing, when there can be several.
  typingLabel?: string;
  // Off where the chat sits on a page rather than opening on demand.
  autoFocus?: boolean;
  // Who can be @-mentioned; none means no @ picker.
  mentionable?: Mentionable[];
  // Group chat: who has seen up to each message, by message id.
  seenBy?: Record<string, { id: string; name: string }[]>;
  // Adds "Info" to a message's menu.
  onInfo?: (message: LocalMessage) => void;
  // A shared meeting's card: who may end it, ending it, and its window opening.
  canEndMeeting?: (message: LocalMessage) => boolean;
  onEndMeeting?: (message: LocalMessage) => Promise<string | null>;
  onMeetingOpened?: (message: LocalMessage, win: Window | null) => void;
};

export type Mentionable = { id: string; name: string };

const MAX_BODY = 4000;
// Stop "typing…" this long after the last keystroke.
const TYPING_IDLE_MS = 2500;
// "Copied" shows under a message this long.
const COPIED_MS = 1500;
// A message's menu opens upward when there's less room than this below it.
const MENU_HEIGHT_PX = 190;
// Fetch older messages once the reader scrolls this close to the top.
const LOAD_EARLIER_PX = 60;
// Suggestions shown while typing after @.
const MENTION_OPTIONS = 6;
// Faces under a message before "+N".
const SEEN_FACES = 5;
// An @ at the start or after a space, then the name typed so far, up to the cursor.
const MENTION_AT = /(^|\s)@([^\s@]{0,30})$/;

// "@all": the server mentions everyone in the room when the text says so.
const ALL: Mentionable = { id: "__all__", name: "all" };

// How often a scheduled meeting's countdown is redrawn.
const CLOCK_MS = 30_000;

// "42 min", "1 h 5 min", "under a minute".
const meetingLength = (from: string, to: string) => {
  const minutes = Math.max(0, dayjs(to).diff(dayjs(from), "minute"));
  if (minutes < 1) return "under a minute";
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ""}`;
};

// "in 5 min", "in 2 h", "in 3 days".
const startsIn = (at: number, now: number) => {
  const minutes = Math.max(1, Math.ceil((at - now) / 60_000));
  if (minutes < 60) return `in ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `in ${hours} h`;
  const days = Math.round(hours / 24);
  return `in ${days} day${days === 1 ? "" : "s"}`;
};

type MeetCardProps = {
  message: LocalMessage;
  mine: boolean;
  me: string;
  hostName: string;
  now: number;
  canEnd: boolean;
  onOpen: (win: Window | null) => void;
  onEnd: () => void;
};

/**
 * A shared Google Meet: scheduled (when, and how soon), on (Join, or for the
 * host Open until they've gone in, then only End), or ended (how long it ran).
 */
function MeetCard({ message: m, mine, me, hostName, now, canEnd, onOpen, onEnd }: MeetCardProps) {
  const link = meetLinkOf(m.body)!;
  const meeting = m.meeting;
  const startsAt = meeting?.scheduledFor ? dayjs(meeting.scheduledFor) : null;
  const upcoming = !!startsAt && startsAt.valueOf() > now;
  const title = meeting?.title;

  if (meeting?.endedAt) {
    // Ended before its time: it never happened.
    const cancelled = !!startsAt && dayjs(meeting.endedAt).isBefore(startsAt);
    const by = meeting.endedByName
      ? ` · ${cancelled ? "cancelled" : "ended"} by ${meeting.endedBy === me ? "you" : meeting.endedByName}`
      : "";
    return (
      <div className="chat-meet is-ended">
        <span className="chat-meet__icon" aria-hidden="true">
          <FiVideoOff />
        </span>
        <span className="chat-meet__text">
          <b>{cancelled ? `${title ?? "Meeting"} cancelled` : `${title ?? "Meeting"} ended`}</b>
          <small>
            {cancelled
              ? `Was for ${startsAt!.format("ddd D MMM, h:mm A")}`
              : meetingLength((startsAt ?? dayjs(m.createdAt)).toISOString(), meeting.endedAt)}
            {by}
          </small>
        </span>
      </div>
    );
  }

  // The host who has gone in has only End left.
  const entered = mine && !!meeting && hasEnteredMeeting(m.id);

  return (
    <div className={`chat-meet${upcoming ? " is-upcoming" : ""}`}>
      <span className="chat-meet__icon" aria-hidden="true">
        {upcoming ? <FiCalendar /> : <FiVideo />}
      </span>
      <span className="chat-meet__text">
        {upcoming ? (
          <>
            <b>{title ?? "Meeting"}</b>
            <small>
              {startsAt!.format("ddd D MMM, h:mm A")} · {startsIn(startsAt!.valueOf(), now)}
            </small>
            <small>{mine ? "You scheduled it" : `Scheduled by ${hostName}`}</small>
          </>
        ) : (
          <>
            <b>{title ?? `${hostName} started a meeting`}</b>
            <small>{title ? `${hostName} · ${link.replace("https://", "")}` : link.replace("https://", "")}</small>
          </>
        )}
      </span>
      {!entered && (
        <a
          className="chat-meet__join"
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          // A small window beside the app; a middle-click still opens a tab.
          onClick={(e) => {
            e.preventDefault();
            onOpen(openMeetWindow(link));
          }}
        >
          {/* The host goes into their own meeting; everyone else joins it. */}
          {mine ? "Open" : "Join"}
        </a>
      )}
      {canEnd && (
        <button type="button" className="chat-meet__end" onClick={onEnd}>
          {upcoming ? "Cancel" : "End"}
        </button>
      )}
    </div>
  );
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export default function ChatConversation({
  me,
  otherName,
  thread,
  typing,
  onLoadEarlier,
  onSend,
  onRetry,
  onDelete,
  onTyping,
  group = false,
  nameOf: nameOfProp,
  canDelete,
  typingLabel,
  autoFocus = true,
  mentionable,
  seenBy,
  onInfo,
  canEndMeeting,
  onEndMeeting,
  onMeetingOpened,
}: Props) {
  const [draft, setDraft] = useState("");
  const [replying, setReplying] = useState<LocalMessage | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  // The message whose ⋮ menu is open, and whether it opens upward.
  const [menu, setMenu] = useState<{ key: string; up: boolean } | null>(null);
  // Waiting on the confirmation modal.
  const [toDelete, setToDelete] = useState<LocalMessage | null>(null);
  // Scheduled meetings' "in 20 min" and their switch to started need a clock;
  // it only ticks while one is still to come.
  const [now, setNow] = useState(() => Date.now());
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  // A meeting waiting on "End it for everyone?".
  const [toEnd, setToEnd] = useState<LocalMessage | null>(null);
  const [ending, setEnding] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<{ id: string; text: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTyping = useRef(false);
  // The @ being typed: where it starts and the name so far.
  const [mention, setMention] = useState<{ start: number; query: string } | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  // Names picked from the list, to their ids.
  const picked = useRef<Map<string, string>>(new Map());
  const items = thread?.items ?? [];
  const hasUpcoming = items.some(
    (m) => m.meeting?.scheduledFor && !m.meeting.endedAt && dayjs(m.meeting.scheduledFor).valueOf() > now
  );
  useEffect(() => {
    if (!hasUpcoming) return;
    const timer = setInterval(() => setNow(Date.now()), CLOCK_MS);
    return () => clearInterval(timer);
  }, [hasUpcoming]);

  // Keep the view pinned to the newest message when it was already at the
  // bottom; loading older messages keeps the reader where they were.
  const lastId = items[items.length - 1]?.id;
  const firstId = items[0]?.id;
  const lastFrom = items[items.length - 1]?.from;
  const prevFirst = useRef<string | undefined>(undefined);
  const prevHeight = useRef(0);
  const nearBottom = useRef(true);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (prevFirst.current && firstId !== prevFirst.current && lastId) {
      el.scrollTop += el.scrollHeight - prevHeight.current;
    } else if (nearBottom.current || lastFrom === me) {
      el.scrollTop = el.scrollHeight;
    }
    prevFirst.current = firstId;
    prevHeight.current = el.scrollHeight;
  }, [firstId, lastId, lastFrom, me, typing]);

  useEffect(() => {
    if (autoFocus) box.current?.focus();
    return () => {
      if (typingTimer.current) clearTimeout(typingTimer.current);
      if (isTyping.current) onTyping(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopTyping = () => {
    if (typingTimer.current) clearTimeout(typingTimer.current);
    if (isTyping.current) {
      isTyping.current = false;
      onTyping(false);
    }
  };

  const change = (value: string) => {
    setDraft(value);
    if (!value.trim()) return stopTyping();
    if (!isTyping.current) {
      isTyping.current = true;
      onTyping(true);
    }
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(stopTyping, TYPING_IDLE_MS);
  };

  const findMention = (value: string, cursor: number | null) => {
    if (!mentionable?.length || cursor === null) return setMention(null);
    const at = MENTION_AT.exec(value.slice(0, cursor));
    setMention(at ? { start: cursor - at[2].length - 1, query: at[2].toLowerCase() } : null);
    setMentionIndex(0);
  };

  const mentionOptions = useMemo(() => {
    if (!mention || !mentionable) return [];
    const q = mention.query;
    const people = mentionable.filter(
      (p) =>
        p.id !== me &&
        (!q ||
          p.name
            .toLowerCase()
            .split(/\s+/)
            .some((word) => word.startsWith(q)))
    );
    // "@all" first, while what's typed could still be it.
    const everyone = mentionable.some((p) => p.id !== me) && ALL.name.startsWith(q) ? [ALL] : [];
    return [...everyone, ...people].slice(0, MENTION_OPTIONS);
  }, [mention, mentionable, me]);

  // Swap the typed "@jo" for "@John Doe " and leave the cursor after it.
  const pickMention = (person: Mentionable) => {
    if (!mention) return;
    const el = box.current;
    const end = el?.selectionStart ?? draft.length;
    const text = `@${person.name} `;
    const next = draft.slice(0, mention.start) + text + draft.slice(end);
    if (next.length > MAX_BODY) return;
    picked.current.set(person.name, person.id);
    change(next);
    setMention(null);
    const at = mention.start + text.length;
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at, at);
    });
  };

  // "@Name" in a message, highlighted; mentions of me stand out more.
  const mentionPattern = useMemo(() => {
    const names = [...new Set((mentionable ?? []).map((p) => p.name).filter(Boolean))].sort(
      (a, b) => b.length - a.length
    );
    if (!names.length) return null;
    // Not "@allison" or inside an email, the same rule as the server's "@all".
    const alternatives = [...names, ALL.name].map(escapeRegExp).join("|");
    return new RegExp(`(?<![\\w@.])@(${alternatives})(?![\\w@]|[.-]\\w)`, "gi");
  }, [mentionable]);
  const myName = mentionable?.find((p) => p.id === me)?.name;

  const renderBody = (body: string, mine: boolean): ReactNode => {
    if (!mentionPattern) return body;
    const parts: ReactNode[] = [];
    let last = 0;
    for (const match of body.matchAll(mentionPattern)) {
      const index = match.index ?? 0;
      if (index > last) parts.push(body.slice(last, index));
      parts.push(
        <span
          key={index}
          // "@all" includes me, unless I wrote it.
          className={`chat-mention${
            match[1].toLowerCase() === myName?.toLowerCase() || (!mine && match[1].toLowerCase() === ALL.name)
              ? " is-me"
              : ""
          }`}
        >
          {match[0]}
        </span>
      );
      last = index + match[0].length;
    }
    if (!parts.length) return body;
    if (last < body.length) parts.push(body.slice(last));
    return parts;
  };

  const submit = () => {
    const body = draft.trim();
    if (!body) return;
    const mentions = [
      ...new Set(
        [...picked.current].filter(([name, id]) => id !== ALL.id && body.includes(`@${name}`)).map(([, id]) => id)
      ),
    ];
    onSend(body, replying, mentions);
    picked.current.clear();
    setMention(null);
    setDraft("");
    setReplying(null);
    stopTyping();
    nearBottom.current = true;
    box.current?.focus();
  };

  // Put the emoji where the cursor is, and leave the cursor after it.
  const insertEmoji = (emoji: string) => {
    const el = box.current;
    const start = el?.selectionStart ?? draft.length;
    const end = el?.selectionEnd ?? draft.length;
    const next = draft.slice(0, start) + emoji + draft.slice(end);
    if (next.length > MAX_BODY) return;
    change(next);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  const keyOf = (m: LocalMessage) => m.clientId ?? m.id;

  // Confirmed in the modal.
  // Ending one that hasn't started yet is cancelling it.
  const toEndUpcoming = !!toEnd?.meeting?.scheduledFor && dayjs(toEnd.meeting.scheduledFor).valueOf() > now;

  const confirmEnd = async () => {
    const m = toEnd;
    if (!m || !onEndMeeting) return;
    setEnding(true);
    const error = await onEndMeeting(m);
    setEnding(false);
    setToEnd(null);
    if (error) setDeleteError({ id: keyOf(m), text: error });
  };

  const confirmDelete = async () => {
    const m = toDelete;
    if (!m) return;
    const key = keyOf(m);
    setDeleting(key);
    setDeleteError(null);
    const error = await onDelete(m);
    setDeleting(null);
    setToDelete(null);
    if (error) setDeleteError({ id: key, text: error });
    if (replying && keyOf(replying) === key) setReplying(null);
  };

  const copy = async (m: LocalMessage) => {
    try {
      await navigator.clipboard.writeText(m.body);
    } catch {
      // No clipboard access (an http page): the old way.
      const area = document.createElement("textarea");
      area.value = m.body;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    const key = keyOf(m);
    setCopied(key);
    setTimeout(() => setCopied((c) => (c === key ? null : c)), COPIED_MS);
  };

  // Up when the message sits too near the bottom of the thread to fit below.
  const toggleMenu = (key: string, button: HTMLElement) => {
    if (menu?.key === key) return setMenu(null);
    const bottom = scroller.current?.getBoundingClientRect().bottom ?? window.innerHeight;
    setMenu({ key, up: bottom - button.getBoundingClientRect().bottom < MENU_HEIGHT_PX });
  };

  // A click anywhere else, scrolling or Escape closes the menu.
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (!(e.target as Element | null)?.closest?.(".chat-menu-wrap")) setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(null);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  const startReply = (m: LocalMessage) => {
    setReplying(m);
    box.current?.focus();
  };

  // Jump to the message a reply quotes, if it is loaded, and flash it.
  const showQuoted = (id: string) => {
    const target = scroller.current?.querySelector(`[data-mid="${CSS.escape(id)}"]`);
    if (!target) return;
    target.scrollIntoView({ block: "center", behavior: "smooth" });
    setFlash(id);
    setTimeout(() => setFlash((f) => (f === id ? null : f)), 1400);
  };

  const nameOf = (id: string) => (id === me ? "You" : nameOfProp ? nameOfProp(id) : otherName);

  // "Seen" goes under the last of my messages the other person has read.
  const lastSeenId = [...items].reverse().find((m) => m.from === me && m.readAt)?.id;

  return (
    <>
      <div
        className="chat-scroll chat-thread"
        ref={scroller}
        onScroll={(e) => {
          if (menu) setMenu(null);
          const el = e.currentTarget;
          nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          if (el.scrollTop < LOAD_EARLIER_PX && thread?.hasMore && !thread.loadingEarlier) onLoadEarlier();
        }}
      >
        {!thread || thread.loading ? (
          <div className="chat-center">
            <RxSpinner size={48} fullscreen={false} />
          </div>
        ) : !items.length ? (
          <p className="chat-center chat-muted">No messages yet. Say hello 👋</p>
        ) : (
          <>
            {thread.loadingEarlier ? (
              <div className="chat-more">
                <RxSpinner size={28} fullscreen={false} />
              </div>
            ) : (
              !thread.hasMore && <div className="chat-day chat-day--start">Start of your conversation</div>
            )}
            {items.map((m, i) => {
              const mine = m.from === me;
              const prev = items[i - 1];
              const newDay = !prev || !dayjs(prev.createdAt).isSame(m.createdAt, "day");
              const grouped = !newDay && prev?.from === m.from;
              const sent = !m.status;
              return (
                <Fragment key={m.clientId ?? m.id}>
                  {newDay && <div className="chat-day">{dayLabel(m.createdAt)}</div>}
                  <div
                    data-mid={m.id}
                    className={`chat-msg${mine ? " chat-msg--mine" : ""}${grouped ? " chat-msg--grouped" : ""}${
                      flash === m.id ? " is-flash" : ""
                    }`}
                  >
                    {group && !mine && !grouped && <span className="chat-msg__from">{nameOf(m.from)}</span>}
                    <div className="chat-msg__row">
                      <div
                        className={`chat-bubble${m.status === "failed" ? " is-failed" : ""}${
                          meetLinkOf(m.body) ? " chat-bubble--meet" : ""
                        }`}
                      >
                        {m.replyTo && (
                          <button type="button" className="chat-quote" onClick={() => showQuoted(m.replyTo!.id)}>
                            <b>{nameOf(m.replyTo.from)}</b>
                            <span>{m.replyTo.body}</span>
                          </button>
                        )}
                        {meetLinkOf(m.body) ? (
                          // A Google Meet link on its own: a card to join it.
                          <MeetCard
                            message={m}
                            mine={mine}
                            me={me}
                            hostName={mine ? "You" : nameOf(m.from)}
                            now={now}
                            canEnd={!!m.meeting && sent && !!canEndMeeting?.(m)}
                            onOpen={(win) => {
                              onMeetingOpened?.(m, win);
                              // The host's card drops Open once they're in.
                              redraw();
                            }}
                            onEnd={() => setToEnd(m)}
                          />
                        ) : (
                          <p>{renderBody(m.body, mine)}</p>
                        )}
                        <span className="chat-bubble__meta" title={dayjs(m.createdAt).format("D MMM YYYY, HH:mm")}>
                          {dayjs(m.createdAt).format("D MMM, HH:mm")}
                          {mine && m.status === "sending" && " · Sending…"}
                          {mine && sent && <FiCheck aria-label="Sent" />}
                        </span>
                      </div>
                      {m.status !== "sending" && (
                        <div className="chat-menu-wrap">
                          <button
                            type="button"
                            className={`chat-reply-btn${menu?.key === keyOf(m) ? " is-open" : ""}`}
                            onClick={(e) => toggleMenu(keyOf(m), e.currentTarget)}
                            disabled={deleting === keyOf(m)}
                            aria-label="Message options"
                            aria-haspopup="menu"
                            aria-expanded={menu?.key === keyOf(m)}
                            title="More"
                          >
                            <FiMoreVertical />
                          </button>
                          {menu?.key === keyOf(m) && (
                            <div className={`chat-menu${menu.up ? " chat-menu--up" : ""}`} role="menu">
                              {sent && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setMenu(null);
                                    startReply(m);
                                  }}
                                >
                                  <FiCornerUpLeft /> Reply
                                </button>
                              )}
                              {/* A meeting card's text is just its link; Join already opens it. */}
                              {!meetLinkOf(m.body) && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setMenu(null);
                                    void copy(m);
                                  }}
                                >
                                  <FiCopy /> Copy
                                </button>
                              )}
                              {sent && onInfo && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setMenu(null);
                                    onInfo(m);
                                  }}
                                >
                                  <FiInfo /> Info
                                </button>
                              )}
                              {(canDelete ? canDelete(m) : mine) && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  className="chat-menu__danger"
                                  onClick={() => {
                                    setMenu(null);
                                    setToDelete(m);
                                  }}
                                >
                                  <FiTrash2 /> Delete
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    {copied === keyOf(m) && <span className="chat-seen">Copied</span>}
                    {deleteError?.id === keyOf(m) && (
                      <span className="chat-failed" role="alert">
                        <FiAlertCircle /> {deleteError.text}
                      </span>
                    )}
                    {m.status === "failed" && (
                      <button type="button" className="chat-failed" onClick={() => onRetry(m)}>
                        <FiAlertCircle /> {m.error || "Not sent"} · Retry
                      </button>
                    )}
                    {m.id === lastSeenId && <span className="chat-seen">Seen</span>}
                    {seenBy?.[m.id]?.length ? (
                      <span
                        className="chat-seen-by"
                        title={`Seen by ${seenBy[m.id].map((p) => p.name).join(", ")}`}
                        aria-label={`Seen by ${seenBy[m.id].map((p) => p.name).join(", ")}`}
                      >
                        {seenBy[m.id].slice(0, SEEN_FACES).map((p) => (
                          <span key={p.id} className="chat-seen-by__face">
                            {initialsOf(p.name)}
                          </span>
                        ))}
                        {seenBy[m.id].length > SEEN_FACES && (
                          <span className="chat-seen-by__more">+{seenBy[m.id].length - SEEN_FACES}</span>
                        )}
                      </span>
                    ) : null}
                  </div>
                </Fragment>
              );
            })}
          </>
        )}
        {typing && (
          <div className="chat-msg">
            <div className="chat-bubble chat-typing" aria-label="Typing">
              <i />
              <i />
              <i />
            </div>
            {typingLabel && <span className="chat-typing__who">{typingLabel}</span>}
          </div>
        )}
      </div>

      {replying && (
        <div className="chat-replying">
          <FiCornerUpLeft />
          <span>
            <b>Replying to {replying.from === me ? "yourself" : nameOf(replying.from)}</b>
            <small>{replying.body}</small>
          </span>
          <button type="button" className="chat-icon-btn" onClick={() => setReplying(null)} aria-label="Cancel reply">
            <FiX />
          </button>
        </div>
      )}

      <form
        className="chat-compose"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {mention && mentionOptions.length > 0 && (
          <ul className="chat-mentions" role="listbox" aria-label="Mention someone">
            {mentionOptions.map((person, i) => (
              <li key={person.id} role="option" aria-selected={i === mentionIndex}>
                <button
                  type="button"
                  className={i === mentionIndex ? "is-active" : undefined}
                  // Keep the focus in the box, so it doesn't blur and close the list first.
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pickMention(person);
                  }}
                  onMouseEnter={() => setMentionIndex(i)}
                >
                  {person.id === ALL.id ? (
                    <>
                      <span className="chat-avatar chat-avatar--sm chat-mentions__all">@</span>
                      <span className="chat-mentions__label">
                        all
                        <small>Notify everyone in this room</small>
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="chat-avatar chat-avatar--sm">{initialsOf(person.name)}</span>
                      {person.name}
                    </>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
        <EmojiPicker onPick={insertEmoji} />
        <textarea
          ref={box}
          rows={1}
          value={draft}
          maxLength={MAX_BODY}
          placeholder={mentionable?.length ? "Write a message… type @ to mention" : "Write a message…"}
          aria-label="Message"
          onChange={(e) => {
            change(e.target.value);
            findMention(e.target.value, e.target.selectionStart);
          }}
          onBlur={() => setMention(null)}
          onKeyDown={(e) => {
            // While the @ list is open, the arrows, Enter and Tab work it.
            if (mention && mentionOptions.length) {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const step = e.key === "ArrowDown" ? 1 : -1;
                setMentionIndex((i) => (i + step + mentionOptions.length) % mentionOptions.length);
                return;
              }
              if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                pickMention(mentionOptions[mentionIndex] ?? mentionOptions[0]);
                return;
              }
              if (e.key === "Escape") {
                e.stopPropagation();
                setMention(null);
                return;
              }
            }
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            } else if (e.key === "Escape" && replying) {
              e.stopPropagation();
              setReplying(null);
            }
          }}
        />
        <button type="submit" className="chat-send" disabled={!draft.trim()} aria-label="Send">
          <FiSend />
        </button>
      </form>

      <Dialoge
        open={!!toDelete}
        data="delete"
        title="Delete message"
        message={
          toDelete?.status === "failed"
            ? "Remove this unsent message?"
            : "Delete this message for everyone? This can't be undone."
        }
        confirmLabel="Yes, Delete"
        busy={!!deleting}
        onClose={() => setToDelete(null)}
        onConfirm={() => void confirmDelete()}
      />

      <Dialoge
        open={!!toEnd}
        data="delete"
        title={toEndUpcoming ? "Cancel meeting" : "End meeting"}
        message={
          toEndUpcoming
            ? "Cancel this scheduled meeting for everyone in the chat? Nobody is reminded when its time comes."
            : "Mark this meeting as ended for everyone in the chat? Its card stops showing Join. The Google Meet call itself is closed in Google Meet."
        }
        confirmLabel={toEndUpcoming ? "Yes, Cancel" : "Yes, End"}
        busy={ending}
        onClose={() => setToEnd(null)}
        onConfirm={() => void confirmEnd()}
      />
    </>
  );
}
