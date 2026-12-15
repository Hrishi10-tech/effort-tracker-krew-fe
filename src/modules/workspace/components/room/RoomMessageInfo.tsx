import { useEffect, useState } from "react";
import dayjs from "dayjs";
import { motion, useReducedMotion } from "framer-motion";
import { FiCheckCircle, FiClock, FiX } from "react-icons/fi";

import { fetchRoomMessageInfo, type RoomMessageInfo as Info } from "../../../../core/actions/chatAction";
import type { LocalMessage } from "../../../../presentation/chat/ChatConversation";
import { initialsOf } from "../../../../presentation/chat/chatUtils";
import RxSpinner from "../../../../presentation/RxSpinner";

type Props = {
  message: LocalMessage;
  fromName: string;
  // Changes whenever someone reads the room, so the lists stay live.
  version: unknown;
  onClose: () => void;
};

const when = (iso: string) => {
  const d = dayjs(iso);
  if (d.isSame(dayjs(), "day")) return `Today, ${d.format("HH:mm")}`;
  if (d.isSame(dayjs().subtract(1, "day"), "day")) return `Yesterday, ${d.format("HH:mm")}`;
  return d.format("D MMM YYYY, HH:mm");
};

/** "Message info" beside the room chat: who has seen one message, and when. */
export default function RoomMessageInfo({ message, fromName, version, onClose }: Props) {
  const reduceMotion = useReducedMotion();
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetchRoomMessageInfo(message.id)
      .then((res) => {
        if (!alive) return;
        setInfo(res);
        setError(null);
      })
      .catch(() => alive && setError("Couldn't load the message info"));
    return () => {
      alive = false;
    };
  }, [message.id, version]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <motion.div
      className="room-info"
      role="dialog"
      aria-label="Message info"
      initial={{ opacity: 0, x: 40 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 40 }}
      transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
    >
      <header className="room-info__head">
        <b>Message info</b>
        <button type="button" className="chat-icon-btn" onClick={onClose} aria-label="Close message info" title="Close">
          <FiX />
        </button>
      </header>

      <div className="room-info__body chat-scroll">
        <div className="room-info__message">
          <small>{fromName}</small>
          <p>{message.body}</p>
          <span>Sent {when(message.createdAt)}</span>
        </div>

        {error ? (
          <p className="chat-center chat-muted">{error}</p>
        ) : !info ? (
          <div className="chat-center">
            <RxSpinner size={36} fullscreen={false} />
          </div>
        ) : (
          <>
            <section className="room-info__section">
              <h4>
                <FiCheckCircle /> Seen by {info.seen.length}
              </h4>
              {info.seen.length === 0 ? (
                <p className="room-info__none">Nobody has seen it yet.</p>
              ) : (
                <ul>
                  {info.seen.map((p) => (
                    <li key={p.userId}>
                      <span className="chat-avatar chat-avatar--sm">{initialsOf(p.name)}</span>
                      <span className="room-info__name">{p.name}</span>
                      <span className="room-info__time">{p.seenAt ? when(p.seenAt) : "Seen"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {info.notSeen.length > 0 && (
              <section className="room-info__section room-info__section--waiting">
                <h4>
                  <FiClock /> Not seen yet {info.notSeen.length}
                </h4>
                <ul>
                  {info.notSeen.map((p) => (
                    <li key={p.userId}>
                      <span className="chat-avatar chat-avatar--sm">{initialsOf(p.name)}</span>
                      <span className="room-info__name">{p.name}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </motion.div>
  );
}
