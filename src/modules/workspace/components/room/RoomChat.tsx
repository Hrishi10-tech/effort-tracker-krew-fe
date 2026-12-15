import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { FiMessageSquare, FiVideo, FiX } from "react-icons/fi";

import {
  chatSocket,
  deleteRoomMessage,
  fetchRoomMessages,
  joinRoomChat,
  leaveRoomChat,
  markRoomRead,
  sendRoomMessage,
  sendRoomTyping,
  startRoomMeeting,
  endRoomMeeting,
  type RoomChatMessage,
  type RoomMeetingState,
  type RoomRead,
} from "../../../../core/actions/chatAction";
import ChatConversation, {
  type LocalMessage,
  type Mentionable,
  type Thread,
} from "../../../../presentation/chat/ChatConversation";
import {
  currentMeetWindow,
  initialsOf,
  markMeetingEntered,
  meetLinkOf,
  trackMeetingCall,
} from "../../../../presentation/chat/chatUtils";
import RoomMessageInfo from "./RoomMessageInfo";
import RoomMeetPanel, { type MeetSchedule } from "./RoomMeetPanel";
import type { RoomMember } from "../../../user/types";
import { clearRoomUnread } from "../../../../core/roomUnread";
import { alertMessage, awayFromSite } from "../../../../shared/utils/messageAlerts";

type Props = {
  roomId: string;
  roomName: string;
  members: RoomMember[];
  me: string;
  // Managers may delete anyone's message; the server decides as well.
  canManage: boolean;
  // Who is connected right now (useOnlineUsers).
  online: Set<string>;
  // Closed, it keeps listening and reports each new message from someone else.
  open: boolean;
  onClose: () => void;
  // Called once the closing animation has finished.
  onClosed?: () => void;
  onUnseen: () => void;
};

// How long "typing…" lasts if the "stopped" event never comes.
const TYPING_TTL_MS = 6000;
// Tell the room I've read it this long after the last thing changed.
const READ_DELAY_MS = 600;

// Online faces beside the title before "+N".
const ONLINE_FACES = 8;

const EMPTY: Thread = { items: [], hasMore: false, loading: true, loadingEarlier: false };

const without = (all: Record<string, string>, key: string) => {
  const next = { ...all };
  delete next[key];
  return next;
};

const newClientId = () => `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

// The room's messages in the shape the shared conversation view draws.
const toLocal = (m: RoomChatMessage): LocalMessage => ({
  id: m.id,
  from: m.from,
  to: m.roomId,
  body: m.body,
  replyTo: m.replyTo ? { id: m.replyTo.id, from: m.replyTo.from, body: m.replyTo.body } : null,
  createdAt: m.createdAt,
  readAt: null,
  fromName: m.fromName,
  clientId: m.clientId,
  meeting: m.meeting,
});

// The chat must never take the room page down with it: if it throws, the page
// carries on without it.
class ChatGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("[room chat]", error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function RoomChat(props: Props) {
  return (
    <ChatGuard>
      <RoomChatInner {...props} />
    </ChatGuard>
  );
}

/**
 * The room's group chat, shown in place of the members while open. It stays connected
 * while closed, so the room header's chat icon can count new messages.
 */
function RoomChatInner({ roomId, roomName, members, me, canManage, online, open, onClose, onClosed, onUnseen }: Props) {
  const reduceMotion = useReducedMotion();
  // The socket handlers outlive renders; they read these.
  const openRef = useRef(open);
  openRef.current = open;
  const onUnseenRef = useRef(onUnseen);
  onUnseenRef.current = onUnseen;
  const roomNameRef = useRef(roomName);
  roomNameRef.current = roomName;
  const [thread, setThread] = useState<Thread>(EMPTY);
  // Who is typing, id to name.
  const [typing, setTyping] = useState<Record<string, string>>({});
  const [connected, setConnected] = useState(true);
  const [joinError, setJoinError] = useState<string | null>(null);
  // In the room's live channel: needed before marking it read.
  const [joined, setJoined] = useState(false);
  // How far each person has read, by id.
  const [reads, setReads] = useState<Map<string, RoomRead>>(new Map());
  // The message whose "Message info" is open over the chat.
  const [infoFor, setInfoFor] = useState<LocalMessage | null>(null);
  const closeInfo = useCallback(() => setInfoFor(null), []);
  // "Start a Google Meet", in the same place as Message info.
  const [meetOpen, setMeetOpen] = useState(false);
  const closeMeet = useCallback(() => setMeetOpen(false), []);

  const typingTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  // Names from messages, for people no longer in the room.
  const seenNames = useRef<Map<string, string>>(new Map());

  const memberNames = useMemo(() => new Map(members.map((m) => [String(m.id), m.fullName || "Someone"])), [members]);
  const nameOf = useCallback(
    (id: string) => memberNames.get(id) ?? seenNames.current.get(id) ?? "Someone",
    [memberNames]
  );

  // Everyone in the room, for the @ picker and highlighting.
  const mentionable = useMemo<Mentionable[]>(
    () => members.filter((m) => m.fullName).map((m) => ({ id: String(m.id), name: m.fullName })),
    [members]
  );
  // A message's mentions, kept until it sends, so a retry still notifies.
  const pendingMentions = useRef<Map<string, string[]>>(new Map());

  const remember = (list: RoomChatMessage[]) => {
    for (const m of list) {
      seenNames.current.set(m.from, m.fromName);
      if (m.replyTo) seenNames.current.set(m.replyTo.from, m.replyTo.fromName);
    }
  };

  const putMessage = useCallback((message: LocalMessage) => {
    setThread((t) => {
      const items = t.items.filter(
        (m) => m.id !== message.id && !(message.clientId && m.clientId === message.clientId)
      );
      items.push(message);
      items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return { ...t, items };
    });
  }, []);

  // Join the room's channel, and again after every reconnect; then the history.
  useEffect(() => {
    if (!me || !roomId) return;
    const socket = chatSocket();
    let alive = true;
    setThread(EMPTY);
    setReads(new Map());
    setJoined(false);
    setInfoFor(null);
    setMeetOpen(false);

    let joinedBefore = false;
    const join = async () => {
      setConnected(true);
      const res = await joinRoomChat(roomId);
      if (!alive) return;
      setJoinError(res.ok ? null : res.error || "Couldn't open the room chat");
      setJoined(res.ok);
      if (!res.ok) return;
      // Back after a dropped connection: a meeting may have been ended or
      // cancelled meanwhile, so take the newest page's meeting states again.
      if (joinedBefore) {
        fetchRoomMessages(roomId)
          .then((latest) => {
            if (!alive) return;
            const fresh = new Map(latest.messages.filter((m) => m.meeting).map((m) => [m.id, m.meeting]));
            setThread((t) => ({
              ...t,
              items: t.items.map((m) => (fresh.has(m.id) ? { ...m, meeting: fresh.get(m.id) } : m)),
            }));
          })
          .catch(() => {});
      }
      joinedBefore = true;
    };
    const onDisconnect = () => {
      setConnected(false);
      setJoined(false);
    };

    const onMeetingEnded = (e: { id: string; roomId: string; meeting: RoomMeetingState }) => {
      if (e.roomId !== roomId) return;
      setThread((t) => ({ ...t, items: t.items.map((m) => (m.id === e.id ? { ...m, meeting: e.meeting } : m)) }));
    };

    const onRead = (r: RoomRead & { roomId: string }) => {
      if (r.roomId !== roomId) return;
      setReads((all) => new Map(all).set(r.userId, r));
    };

    const onMessage = (m: RoomChatMessage) => {
      if (m.roomId !== roomId) return;
      remember([m]);
      putMessage(toLocal(m));
      if (m.from !== me) {
        setTyping((t) => without(t, m.from));
        if (!openRef.current) onUnseenRef.current();
        // This tab gets no room:notify while it's in the room's channel, so
        // the chime and system notification come from here. A meeting is
        // announced everywhere already (room:meeting).
        if ((!openRef.current || awayFromSite()) && !meetLinkOf(m.body)) {
          alertMessage({
            title: `${m.fromName || "Someone"} in ${roomNameRef.current}`,
            body: m.body,
            tag: `room-${roomId}`,
          });
        }
      }
    };

    const onDeleted = ({ id, roomId: from }: { id: string; roomId: string }) => {
      if (from !== roomId) return;
      setInfoFor((f) => (f?.id === id ? null : f));
      setThread((t) => ({
        ...t,
        items: t.items.filter((m) => m.id !== id).map((m) => (m.replyTo?.id === id ? { ...m, replyTo: null } : m)),
      }));
    };

    const onTyping = (e: { roomId: string; from: string; name: string; typing: boolean }) => {
      if (e.roomId !== roomId || e.from === me) return;
      clearTimeout(typingTimers.current[e.from]);
      const stop = () => setTyping((t) => without(t, e.from));
      if (!e.typing) return stop();
      setTyping((t) => ({ ...t, [e.from]: e.name || "Someone" }));
      typingTimers.current[e.from] = setTimeout(stop, TYPING_TTL_MS);
    };

    socket.on("connect", join);
    socket.on("disconnect", onDisconnect);
    socket.on("room:message", onMessage);
    socket.on("room:deleted", onDeleted);
    socket.on("room:typing", onTyping);
    socket.on("room:read", onRead);
    socket.on("room:meeting-ended", onMeetingEnded);
    if (socket.connected) void join();

    fetchRoomMessages(roomId)
      .then((res) => {
        if (!alive) return;
        remember(res.messages);
        // Live reads that came in meanwhile are newer; keep them.
        setReads((live) => new Map([...(res.reads ?? []).map((r) => [r.userId, r] as const), ...live]));
        setThread((t) => {
          // Anything that arrived live while the history loaded stays.
          const ids = new Set(res.messages.map((m) => m.id));
          return {
            items: [...res.messages.map(toLocal), ...t.items.filter((m) => !ids.has(m.id))],
            hasMore: res.hasMore,
            loading: false,
            loadingEarlier: false,
          };
        });
      })
      .catch(() => alive && setThread({ ...EMPTY, loading: false }));

    const timers = typingTimers.current;
    return () => {
      alive = false;
      socket.off("connect", join);
      socket.off("disconnect", onDisconnect);
      socket.off("room:message", onMessage);
      socket.off("room:deleted", onDeleted);
      socket.off("room:typing", onTyping);
      socket.off("room:read", onRead);
      socket.off("room:meeting-ended", onMeetingEnded);
      Object.values(timers).forEach(clearTimeout);
      leaveRoomChat(roomId);
    };
  }, [me, roomId, putMessage]);

  // While the chat is open and in front, I've read everything in it: say so
  // whenever a new message lands, and on coming back to the tab.
  const newest = thread.items.filter((m) => !m.status).slice(-1)[0]?.id;
  useEffect(() => {
    if (!open || !joined || thread.loading || !newest) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const mark = () => {
      clearTimeout(timer);
      if (document.visibilityState !== "visible") return;
      timer = setTimeout(() => {
        void markRoomRead(roomId).then((res) => res.ok && clearRoomUnread(roomId));
      }, READ_DELAY_MS);
    };
    mark();
    document.addEventListener("visibilitychange", mark);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", mark);
    };
  }, [open, joined, thread.loading, newest, roomId]);

  // Each reader's face goes under the last message they've seen. Not mine,
  // and not on their own message: sending it says they saw it.
  const seenBy = useMemo(() => {
    const out: Record<string, { id: string; name: string }[]> = {};
    const sent = thread.items.filter((m) => !m.status);
    for (const r of reads.values()) {
      if (r.userId === me) continue;
      const at = new Date(r.readAt).getTime();
      let last: LocalMessage | undefined;
      for (const m of sent) {
        if (new Date(m.createdAt).getTime() <= at) last = m;
        else break;
      }
      if (!last || last.from === r.userId) continue;
      (out[last.id] ??= []).push({ id: r.userId, name: memberNames.get(r.userId) ?? r.name ?? "Someone" });
    }
    return out;
  }, [reads, thread.items, me, memberNames]);

  // Posted as its link, shown in the chat as a "Join meeting" card; everyone
  // else in the room is told. The panel closes once it's in.
  const shareMeeting = async (link: string, schedule?: MeetSchedule) => {
    const res = await startRoomMeeting(roomId, link, newClientId(), schedule);
    if (!res.ok || !res.message) return res.error || "Couldn't share the meeting";
    // Started now, the host is already in it (they made it): their card offers
    // only End, and closing that window ends it. Marked before the card is
    // drawn, so it never shows Open. A scheduled one waits for Open.
    const id = res.message.id;
    if (!schedule) {
      markMeetingEntered(id);
      trackMeetingCall(id, currentMeetWindow());
    }
    remember([res.message]);
    putMessage(toLocal(res.message));
    setMeetOpen(false);
    return null;
  };

  // The card's End (host or manager). room:meeting-ended updates everyone,
  // this tab included; the ack updates it here in case that's slow.
  const endMeeting = async (message: LocalMessage) => {
    const res = await endRoomMeeting(message.id);
    if (!res.ok) return res.error || "Couldn't end the meeting";
    if (res.meeting) {
      const meeting = res.meeting;
      setThread((t) => ({ ...t, items: t.items.map((m) => (m.id === message.id ? { ...m, meeting } : m)) }));
    }
    return null;
  };

  // Someone going into the meeting's call: counted as in it while its window
  // is open; when everyone has closed theirs, it's marked ended. The host's
  // card then offers only End.
  const meetingOpened = (message: LocalMessage, win: Window | null) => {
    if (!message.meeting || message.meeting.endedAt) return;
    if (message.from === me) markMeetingEntered(message.id);
    trackMeetingCall(message.id, win);
  };

  const loadEarlier = async () => {
    const oldest = thread.items.find((m) => !m.status)?.createdAt;
    if (!oldest || thread.loadingEarlier) return;
    setThread((t) => ({ ...t, loadingEarlier: true }));
    try {
      const res = await fetchRoomMessages(roomId, oldest);
      remember(res.messages);
      setThread((t) => ({
        ...t,
        items: [...res.messages.map(toLocal), ...t.items],
        hasMore: res.hasMore,
        loadingEarlier: false,
      }));
    } catch {
      setThread((t) => ({ ...t, loadingEarlier: false }));
    }
  };

  const deliver = async (body: string, clientId: string, replyTo?: string) => {
    const res = await sendRoomMessage(roomId, body, clientId, replyTo, pendingMentions.current.get(clientId));
    if (res.ok) pendingMentions.current.delete(clientId);
    if (res.ok && res.message) {
      remember([res.message]);
      putMessage(toLocal(res.message));
    } else {
      setThread((t) => ({
        ...t,
        items: t.items.map((m) =>
          m.clientId === clientId ? { ...m, status: "failed" as const, error: res.error } : m
        ),
      }));
    }
  };

  const send = (body: string, replyTo: LocalMessage | null, mentions: string[]) => {
    const clientId = newClientId();
    if (mentions.length) pendingMentions.current.set(clientId, mentions);
    putMessage({
      id: clientId,
      clientId,
      from: me,
      to: roomId,
      body,
      replyTo: replyTo ? { id: replyTo.id, from: replyTo.from, body: replyTo.body.slice(0, 200) } : null,
      createdAt: new Date().toISOString(),
      readAt: null,
      status: "sending",
    });
    void deliver(body, clientId, replyTo?.id);
  };

  const retry = (message: LocalMessage) => {
    if (!message.clientId) return;
    putMessage({ ...message, status: "sending", error: undefined });
    void deliver(message.body, message.clientId, message.replyTo?.id);
  };

  // The socket's room:deleted removes it; a failure comes back as the error.
  const remove = async (message: LocalMessage) => {
    // Never reached the server: just drop it here.
    if (message.status === "failed") {
      setThread((t) => ({ ...t, items: t.items.filter((m) => m.clientId !== message.clientId) }));
      return null;
    }
    const res = await deleteRoomMessage(message.id);
    return res.ok ? null : res.error || "Couldn't delete the message";
  };

  const onlineMembers = members.filter((m) => online.has(String(m.id)));
  // Everyone online but me, as faces beside the title.
  const onlineOthers = onlineMembers.filter((m) => String(m.id) !== me);
  const typingNames = Object.values(typing);
  const typingLabel =
    typingNames.length === 0
      ? undefined
      : typingNames.length === 1
        ? `${typingNames[0]} is typing…`
        : typingNames.length === 2
          ? `${typingNames[0]} and ${typingNames[1]} are typing…`
          : "Several people are typing…";

  return (
    <AnimatePresence onExitComplete={onClosed}>
      {open && (
        <motion.section
          key="room-chat"
          className="room-chat"
          aria-label={`${roomName} chat`}
          initial={{ opacity: 0, y: 28, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 28, scale: 0.97 }}
          transition={{ duration: reduceMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
        >
          <header className="chat-head">
            <span className="chat-head__title">
              <FiMessageSquare /> Room chat
              {onlineOthers.length > 0 && (
                <span className="room-chat__online" aria-label="Online now">
                  {onlineOthers.slice(0, ONLINE_FACES).map((m) => (
                    <span
                      key={m.id}
                      className="chat-avatar chat-avatar--sm"
                      title={`${m.fullName || "Someone"} · online`}
                    >
                      {initialsOf(m.fullName)}
                      <i className="chat-avatar__dot" />
                    </span>
                  ))}
                  {onlineOthers.length > ONLINE_FACES && (
                    <span className="room-chat__online-more">+{onlineOthers.length - ONLINE_FACES}</span>
                  )}
                </span>
              )}
            </span>
            <small className="room-chat__count">
              {typingLabel ??
                `${members.length} member${members.length === 1 ? "" : "s"}${
                  onlineMembers.length ? ` · ${onlineMembers.length} online` : ""
                }`}
            </small>
            <button
              type="button"
              className={`room-chat__meet${meetOpen ? " is-open" : ""}`}
              onClick={() => {
                setInfoFor(null);
                setMeetOpen((o) => !o);
              }}
              aria-label="Start meeting"
              aria-expanded={meetOpen}
              title="Start meeting"
            >
              <FiVideo />
            </button>
            <button
              type="button"
              className="chat-icon-btn"
              onClick={onClose}
              aria-label="Close chat"
              title="Close chat"
            >
              <FiX />
            </button>
          </header>

          {!connected && <p className="chat-offline">Reconnecting…</p>}

          {/* The conversation, with "Message info" or "Start a Google Meet" as a column on its right. */}
          <div className="room-chat__body">
            <div className="room-chat__main">
              {joinError ? (
                <p className="chat-center chat-muted">{joinError}</p>
              ) : (
                <ChatConversation
                  me={me}
                  otherName={roomName}
                  thread={thread}
                  typing={typingNames.length > 0}
                  typingLabel={typingLabel}
                  onLoadEarlier={loadEarlier}
                  onSend={send}
                  onRetry={retry}
                  onDelete={remove}
                  onTyping={(isTyping) => sendRoomTyping(roomId, isTyping)}
                  group
                  nameOf={nameOf}
                  canDelete={(m) => m.from === me || canManage}
                  mentionable={mentionable}
                  seenBy={seenBy}
                  canEndMeeting={(m) => m.from === me || canManage}
                  onEndMeeting={endMeeting}
                  onMeetingOpened={meetingOpened}
                  onInfo={(m) => {
                    setMeetOpen(false);
                    setInfoFor(m);
                  }}
                />
              )}
            </div>

            <AnimatePresence>
              {infoFor && (
                <RoomMessageInfo
                  key={infoFor.id}
                  message={infoFor}
                  fromName={infoFor.from === me ? "You" : nameOf(infoFor.from)}
                  version={reads}
                  onClose={closeInfo}
                />
              )}
            </AnimatePresence>

            {meetOpen && <RoomMeetPanel roomName={roomName} onClose={closeMeet} onShare={shareMeeting} />}
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
