import { AnimatePresence, motion } from "framer-motion";
import { FiAtSign, FiCalendar, FiCornerUpLeft, FiHash, FiVideo, FiVideoOff, FiX } from "react-icons/fi";

import { initialsOf } from "./chatUtils";

export type ChatToast = {
  id: string;
  contactId: string;
  name: string;
  body: string;
  // A workspace room's chat rather than a direct message.
  room?: {
    roomId: string;
    roomName: string;
    workspaceName: string;
    mentioned: boolean;
    // A Google Meet started (or starting) in the room: the popup joins it.
    meetLink?: string;
    // That meeting's id: joining from the popup counts as being in its call.
    meetingId?: string;
    // One scheduled for later: a heads-up with a calendar badge, no Join.
    scheduled?: boolean;
    // A scheduled one called off: a heads-up with a crossed-out camera.
    cancelled?: boolean;
    // Replaces "New message in" for meeting popups.
    heading?: string;
  };
};

type Props = {
  toasts: ChatToast[];
  // Leave room on the right for the drawer or chat window when they are open.
  offset: "none" | "drawer" | "window" | "both";
  onOpen: (toast: ChatToast) => void;
  onDismiss: (id: string) => void;
};

/** "Message from …" popups, and room ones: messages, mentions and meetings. */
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
            className={`chat-toast${
              t.room?.cancelled
                ? " chat-toast--meet chat-toast--cancelled"
                : t.room?.meetLink || t.room?.scheduled
                  ? " chat-toast--meet"
                  : t.room?.mentioned
                    ? " chat-toast--mention"
                    : t.room
                      ? " chat-toast--room"
                      : ""
            }`}
            role="status"
          >
            <button type="button" className="chat-toast__main" onClick={() => onOpen(t)}>
              <span className="chat-avatar chat-avatar--sm">
                {initialsOf(t.name)}
                {t.room && (
                  <i className="chat-toast__at">
                    {t.room.cancelled ? (
                      <FiVideoOff />
                    ) : t.room.scheduled ? (
                      <FiCalendar />
                    ) : t.room.meetLink ? (
                      <FiVideo />
                    ) : t.room.mentioned ? (
                      <FiAtSign />
                    ) : (
                      <FiHash />
                    )}
                  </i>
                )}
              </span>
              <span className="chat-toast__text">
                <small>
                  {t.room
                    ? `${
                        t.room.heading
                          ? t.room.heading
                          : t.room.meetLink
                            ? "Started a meeting in"
                            : t.room.mentioned
                              ? "Mentioned you in"
                              : "New message in"
                      } ${[t.room.workspaceName, t.room.roomName].filter(Boolean).join(" · ")}`
                    : "Message from"}
                </small>
                <b>{t.name}</b>
                <span>{t.body}</span>
              </span>
            </button>
            {/* A message popup has Reply and a meeting popup Join; any other room
                popup is a heads-up only, and clicking it just closes it. */}
            <div className={`chat-toast__actions${t.room && !t.room.meetLink ? " chat-toast__actions--close" : ""}`}>
              {!t.room && (
                <button type="button" className="chat-toast__reply" onClick={() => onOpen(t)}>
                  <FiCornerUpLeft /> Reply
                </button>
              )}
              {t.room?.meetLink && (
                <button type="button" className="chat-toast__reply chat-toast__join" onClick={() => onOpen(t)}>
                  <FiVideo /> Join meeting
                </button>
              )}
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
