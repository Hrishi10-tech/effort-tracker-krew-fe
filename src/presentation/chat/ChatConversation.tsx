import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import { FiAlertCircle, FiCheck, FiCornerUpLeft, FiSend, FiTrash2, FiX } from "react-icons/fi";

import type { ChatMessage } from "../../core/actions/chatAction";
import RxSpinner from "../RxSpinner";
import EmojiPicker from "./EmojiPicker";
import { dayLabel } from "./chatUtils";

export type LocalMessage = ChatMessage & { status?: "sending" | "failed"; error?: string };

export type Thread = { items: LocalMessage[]; hasMore: boolean; loading: boolean; loadingEarlier: boolean };

type Props = {
  me: string;
  otherName: string;
  thread: Thread | undefined;
  typing: boolean;
  onLoadEarlier: () => void;
  onSend: (body: string, replyTo: LocalMessage | null) => void;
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
};

const MAX_BODY = 4000;
// Stop "typing…" this long after the last keystroke.
const TYPING_IDLE_MS = 2500;
// A first click on delete asks to confirm; it stands down after this long.
const CONFIRM_MS = 3000;
// Fetch older messages once the reader scrolls this close to the top.
const LOAD_EARLIER_PX = 60;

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
}: Props) {
  const [draft, setDraft] = useState("");
  const [replying, setReplying] = useState<LocalMessage | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  // The message whose delete button is waiting for the second click.
  const [confirming, setConfirming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<{ id: string; text: string } | null>(null);
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTyping = useRef(false);
  const items = thread?.items ?? [];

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
      if (confirmTimer.current) clearTimeout(confirmTimer.current);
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

  const submit = () => {
    const body = draft.trim();
    if (!body) return;
    onSend(body, replying);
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

  // First click arms it, the second deletes.
  const clickDelete = async (m: LocalMessage) => {
    const key = keyOf(m);
    if (confirmTimer.current) clearTimeout(confirmTimer.current);
    if (confirming !== key) {
      setConfirming(key);
      setDeleteError(null);
      confirmTimer.current = setTimeout(() => setConfirming((c) => (c === key ? null : c)), CONFIRM_MS);
      return;
    }
    setConfirming(null);
    setDeleting(key);
    const error = await onDelete(m);
    setDeleting((d) => (d === key ? null : d));
    if (error) setDeleteError({ id: key, text: error });
    if (replying && keyOf(replying) === key) setReplying(null);
  };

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
                      <div className={`chat-bubble${m.status === "failed" ? " is-failed" : ""}`}>
                        {m.replyTo && (
                          <button type="button" className="chat-quote" onClick={() => showQuoted(m.replyTo!.id)}>
                            <b>{nameOf(m.replyTo.from)}</b>
                            <span>{m.replyTo.body}</span>
                          </button>
                        )}
                        <p>{m.body}</p>
                        <span className="chat-bubble__meta" title={dayjs(m.createdAt).format("D MMM YYYY, HH:mm")}>
                          {dayjs(m.createdAt).format("D MMM, HH:mm")}
                          {mine && m.status === "sending" && " · Sending…"}
                          {mine && sent && <FiCheck aria-label="Sent" />}
                        </span>
                      </div>
                      {sent && (
                        <button
                          type="button"
                          className="chat-reply-btn"
                          onClick={() => startReply(m)}
                          aria-label="Reply"
                          title="Reply"
                        >
                          <FiCornerUpLeft />
                        </button>
                      )}
                      {m.status !== "sending" && (canDelete ? canDelete(m) : mine) && (
                        <button
                          type="button"
                          className={`chat-reply-btn chat-delete-btn${confirming === keyOf(m) ? " is-confirm" : ""}`}
                          onClick={() => void clickDelete(m)}
                          disabled={deleting === keyOf(m)}
                          aria-label={confirming === keyOf(m) ? "Click again to delete" : "Delete"}
                          title={confirming === keyOf(m) ? "Click again to delete" : "Delete for everyone"}
                        >
                          <FiTrash2 />
                          {confirming === keyOf(m) && <span>Delete?</span>}
                        </button>
                      )}
                    </div>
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
        <EmojiPicker onPick={insertEmoji} />
        <textarea
          ref={box}
          rows={1}
          value={draft}
          maxLength={MAX_BODY}
          placeholder="Write a message…"
          aria-label="Message"
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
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
    </>
  );
}
