import { AnimatePresence, motion } from "framer-motion";
import { FiCornerUpLeft, FiX } from "react-icons/fi";

import { initialsOf } from "./chatUtils";

export type ChatToast = { id: string; contactId: string; name: string; body: string };

type Props = {
  toasts: ChatToast[];
  // Leave room on the right for the drawer or chat window when they are open.
  offset: "none" | "drawer" | "window" | "both";
  onOpen: (toast: ChatToast) => void;
  onDismiss: (id: string) => void;
};

/** "Message from …" popups for messages that arrive while their chat is closed. */
export default function ChatToasts({ toasts, offset, onOpen, onDismiss }: Props) {
  return (
    <div className={`chat-toasts chat-toasts--${offset}`} aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 40 }}
            transition={{ type: "spring", damping: 26, stiffness: 320 }}
            className="chat-toast"
            role="status"
          >
            <button type="button" className="chat-toast__main" onClick={() => onOpen(t)}>
              <span className="chat-avatar chat-avatar--sm">{initialsOf(t.name)}</span>
              <span className="chat-toast__text">
                <small>Message from</small>
                <b>{t.name}</b>
                <span>{t.body}</span>
              </span>
            </button>
            <div className="chat-toast__actions">
              <button type="button" className="chat-toast__reply" onClick={() => onOpen(t)}>
                <FiCornerUpLeft /> Reply
              </button>
              <button type="button" className="chat-icon-btn" onClick={() => onDismiss(t.id)} aria-label="Dismiss">
                <FiX />
              </button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
