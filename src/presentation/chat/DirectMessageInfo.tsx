import dayjs from "dayjs";
import { motion, useReducedMotion } from "framer-motion";
import { FiCheckCircle, FiClock, FiX } from "react-icons/fi";

import type { LocalMessage } from "./ChatConversation";
import { initialsOf } from "./chatUtils";

type Props = {
  // From the live thread, so "Seen" appears the moment they read it.
  message: LocalMessage;
  otherName: string;
  onClose: () => void;
};

const when = (iso: string) => {
  const d = dayjs(iso);
  if (d.isSame(dayjs(), "day")) return `Today, ${d.format("HH:mm")}`;
  if (d.isSame(dayjs().subtract(1, "day"), "day")) return `Yesterday, ${d.format("HH:mm")}`;
  return d.format("D MMM YYYY, HH:mm");
};

/**
 * "Message info" for one of my direct messages, over the conversation window:
 * when I sent it, and whether (and when) they've seen it. The room chat's
 * info panel look (.room-info), filling the small window. Escape is handled
 * by ChatPanel, which closes this before the window.
 */
export default function DirectMessageInfo({ message, otherName, onClose }: Props) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      className="room-info dm-info"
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
          <small>You</small>
          <p>{message.body}</p>
          <span>Sent {when(message.createdAt)}</span>
        </div>

        {message.readAt ? (
          <section className="room-info__section">
            <h4>
              <FiCheckCircle /> Seen
            </h4>
            <ul>
              <li>
                <span className="chat-avatar chat-avatar--sm">{initialsOf(otherName)}</span>
                <span className="room-info__name">{otherName}</span>
                <span className="room-info__time">{when(message.readAt)}</span>
              </li>
            </ul>
          </section>
        ) : (
          <section className="room-info__section room-info__section--waiting">
            <h4>
              <FiClock /> Not seen yet
            </h4>
            <ul>
              <li>
                <span className="chat-avatar chat-avatar--sm">{initialsOf(otherName)}</span>
                <span className="room-info__name">{otherName}</span>
              </li>
            </ul>
          </section>
        )}
      </div>
    </motion.div>
  );
}
