import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FiMessageSquare, FiX } from "react-icons/fi";

import {
  chatSocket,
  deleteRoomMessage,
  fetchRoomMessages,
  joinRoomChat,
  leaveRoomChat,
  sendRoomMessage,
  sendRoomTyping,
  type RoomChatMessage,
} from "../../../../core/actions/chatAction";
import ChatConversation, { type LocalMessage, type Thread } from "../../../../presentation/chat/ChatConversation";
import type { RoomMember } from "../../../user/types";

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
  onUnseen: () => void;
};

// How long "typing…" lasts if the "stopped" event never comes.
const TYPING_TTL_MS = 6000;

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
 * The room's group chat: a small window under the room header's chat icon. It stays connected
 * while closed, so the room header's chat icon can count new messages.
 */
function RoomChatInner({ roomId, roomName, members, me, canManage, online, open, onClose, onUnseen }: Props) {
  // The socket handlers outlive renders; they read these.
  const openRef = useRef(open);
  openRef.current = open;
  const onUnseenRef = useRef(onUnseen);
  onUnseenRef.current = onUnseen;
  const [thread, setThread] = useState<Thread>(EMPTY);
  // Who is typing, id to name.
  const [typing, setTyping] = useState<Record<string, string>>({});
  const [connected, setConnected] = useState(true);
  const [joinError, setJoinError] = useState<string | null>(null);

  const typingTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  // Names from messages, for people no longer in the room.
  const seenNames = useRef<Map<string, string>>(new Map());

  const memberNames = useMemo(() => new Map(members.map((m) => [String(m.id), m.fullName || "Someone"])), [members]);
  const nameOf = useCallback(
    (id: string) => memberNames.get(id) ?? seenNames.current.get(id) ?? "Someone",
    [memberNames]
  );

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

    const join = async () => {
      setConnected(true);
      const res = await joinRoomChat(roomId);
      if (!alive) return;
      setJoinError(res.ok ? null : res.error || "Couldn't open the room chat");
    };
    const onDisconnect = () => setConnected(false);

    const onMessage = (m: RoomChatMessage) => {
      if (m.roomId !== roomId) return;
      remember([m]);
      putMessage(toLocal(m));
      if (m.from !== me) {
        setTyping((t) => without(t, m.from));
        if (!openRef.current) onUnseenRef.current();
      }
    };

    const onDeleted = ({ id, roomId: from }: { id: string; roomId: string }) => {
      if (from !== roomId) return;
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
    if (socket.connected) void join();

    fetchRoomMessages(roomId)
      .then((res) => {
        if (!alive) return;
        remember(res.messages);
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
      Object.values(timers).forEach(clearTimeout);
      leaveRoomChat(roomId);
    };
  }, [me, roomId, putMessage]);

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
    const res = await sendRoomMessage(roomId, body, clientId, replyTo);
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

  const send = (body: string, replyTo: LocalMessage | null) => {
    const clientId = newClientId();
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
  const typingNames = Object.values(typing);
  const typingLabel =
    typingNames.length === 0
      ? undefined
      : typingNames.length === 1
        ? `${typingNames[0]} is typing…`
        : typingNames.length === 2
          ? `${typingNames[0]} and ${typingNames[1]} are typing…`
          : "Several people are typing…";

  if (!open) return null;

  return (
    <section className="room-chat" aria-label={`${roomName} chat`}>
      <header className="chat-head">
        <span className="chat-head__title">
          <FiMessageSquare /> Room chat
        </span>
        <small className="room-chat__count">
          {typingLabel ??
            `${members.length} member${members.length === 1 ? "" : "s"}${
              onlineMembers.length ? ` · ${onlineMembers.length} online` : ""
            }`}
        </small>
        <button type="button" className="chat-icon-btn" onClick={onClose} aria-label="Close chat" title="Close chat">
          <FiX />
        </button>
      </header>

      {!connected && <p className="chat-offline">Reconnecting…</p>}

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
        />
      )}
    </section>
  );
}
