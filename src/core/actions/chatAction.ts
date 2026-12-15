import { io, type Socket } from "socket.io-client";

import { API_BASE_URL } from "../../config/apiEndpoints";
import { userServiceMethood } from "../services/userService";

// Direct messages: contacts and history over REST, live traffic over one
// shared socket (the backend's docs/chat-api.md).

export type ChatQuote = { id: string; from: string; body: string };

export type ChatMessage = {
  id: string;
  from: string;
  to: string;
  body: string;
  // The message this one answers.
  replyTo: ChatQuote | null;
  createdAt: string;
  readAt: string | null;
  // Live messages only: who sent it, and the sender's own temporary id.
  fromName?: string;
  clientId?: string;
};

export type ChatContact = {
  id: string;
  name: string;
  role: string;
  isShared: boolean;
  unread: number;
  last: { body: string; at: string; fromMe: boolean } | null;
};

export const CONTACTS_PAGE = 25;

/** One page of people to message; `search` is matched on the server. */
export const fetchChatContacts = async (page: number, search: string) => {
  const response = await userServiceMethood.getJson("/chat/contacts", {
    page,
    limit: CONTACTS_PAGE,
    ...(search ? { search } : {}),
  });
  return (response.data?.data ?? { contacts: [], hasMore: false, page }) as {
    contacts: ChatContact[];
    hasMore: boolean;
    page: number;
  };
};

/** One person, for a message from someone not on the loaded pages. */
export const fetchChatContact = async (id: string) => {
  const response = await userServiceMethood.getJson("/chat/contacts", { id });
  return ((response.data?.data?.contacts ?? []) as ChatContact[])[0] ?? null;
};

export const fetchChatMessages = async (withId: string, before?: string) => {
  const response = await userServiceMethood.getJson("/chat/messages", { with: withId, ...(before ? { before } : {}) });
  return response.data?.data as { messages: ChatMessage[]; hasMore: boolean };
};

export const fetchChatUnreadCount = async () => {
  const response = await userServiceMethood.getJson("/chat/unread-count");
  return (response.data?.data?.count ?? 0) as number;
};

let socket: Socket | null = null;

/** The one chat socket, signed in by the same cookies as the API. */
export const chatSocket = (): Socket => {
  if (!socket) {
    socket = io(API_BASE_URL, { withCredentials: true, transports: ["websocket", "polling"] });
    // An auth refusal is not retried by socket.io itself. Any API call renews
    // the cookies if the session is still alive, so make one, then try again.
    socket.on("connect_error", (err) => {
      if (err.message !== "unauthorized") return;
      setTimeout(() => {
        fetchChatUnreadCount()
          .catch(() => undefined)
          .finally(() => socket?.connect());
      }, 5000);
    });
  }
  return socket;
};

export const closeChatSocket = () => {
  socket?.disconnect();
  socket = null;
};

type Ack<T> = { ok: boolean; error?: string } & T;

const emitWithAck = <T,>(event: string, payload?: unknown) =>
  new Promise<Ack<T>>((resolve) => {
    const s = chatSocket();
    const timer = setTimeout(() => resolve({ ok: false, error: "No connection. Try again" } as Ack<T>), 10000);
    const done = (res: Ack<T>) => {
      clearTimeout(timer);
      resolve(res);
    };
    if (payload === undefined) s.emit(event, done);
    else s.emit(event, payload, done);
  });

export const sendChatMessage = (to: string, body: string, clientId: string, replyTo?: string) =>
  emitWithAck<{ message?: ChatMessage }>("chat:send", { to, body, clientId, ...(replyTo ? { replyTo } : {}) });

/** Deletes one of my own messages, for both people. */
export const deleteChatMessage = (id: string) => emitWithAck<object>("chat:delete", { id });

// What both people's sockets get when a message is deleted.
export type ChatDeleted = {
  id: string;
  from: string;
  to: string;
  // The recipient hadn't read it yet.
  wasUnread: boolean;
  // The conversation's last message now.
  last: { body: string; at: string; from: string } | null;
};

export const markChatRead = (withId: string) => emitWithAck<object>("chat:read", { with: withId });

export const sendTyping = (to: string, typing: boolean) => chatSocket().emit("chat:typing", { to, typing });

export type OnlinePerson = { id: string; name: string };

export const fetchOnline = () => emitWithAck<{ people?: OnlinePerson[] }>("presence:list");

// ── Room chat (the backend's docs/room-chat-api.md) ─────────────────────────

export type RoomChatMessage = {
  id: string;
  roomId: string;
  from: string;
  fromName: string;
  body: string;
  replyTo: { id: string; from: string; fromName: string; body: string } | null;
  createdAt: string;
  // Live messages only: the sender's own temporary id.
  clientId?: string;
  // A Google Meet shared in the chat.
  meeting?: RoomMeetingState;
};

/** A shared Google Meet: ended* null while it's on; scheduledFor null for one started there and then. */
export type RoomMeetingState = {
  endedAt: string | null;
  endedBy: string | null;
  endedByName: string | null;
  scheduledFor: string | null;
  title: string | null;
};

/** `room:meeting`: started now, scheduled for later, or a scheduled one starting. */
export type RoomMeetingNotice = RoomNotice & {
  phase: "started" | "scheduled" | "starting";
  scheduledFor: string | null;
  title: string | null;
};

export const fetchRoomMessages = async (roomId: string, before?: string) => {
  const response = await userServiceMethood.getJson("/room-messages", { room: roomId, ...(before ? { before } : {}) });
  return response.data?.data as {
    messages: RoomChatMessage[];
    hasMore: boolean;
    workspaceId?: string;
    // Newest page only: how far everyone has read.
    reads?: RoomRead[];
  };
};

/** Someone has seen the room's messages up to readAt. */
export type RoomRead = { userId: string; name: string; readAt: string };

/** "Message info": who has seen one room message, and when (null: before times were kept). */
export type RoomMessageInfo = {
  id: string;
  sentAt: string;
  seen: { userId: string; name: string; seenAt: string | null }[];
  notSeen: { userId: string; name: string }[];
};

export const fetchRoomMessageInfo = async (id: string) => {
  const response = await userServiceMethood.getJson("/room-message-info", { id });
  return response.data?.data as RoomMessageInfo;
};

/**
 * A new message in one of my rooms, wherever I am: `room:notify`, or
 * `room:mention` when it @-mentions me.
 */
export type RoomNotice = {
  roomId: string;
  roomName: string;
  workspaceId: string;
  workspaceName: string;
  messageId: string;
  from: string;
  fromName: string;
  body: string;
};

/** Joins the room's live channel; needed again after every reconnect. */
export const joinRoomChat = (roomId: string) => emitWithAck<object>("room:join", { roomId });

export const leaveRoomChat = (roomId: string) => chatSocket().emit("room:leave", { roomId });

export const sendRoomMessage = (
  roomId: string,
  body: string,
  clientId: string,
  replyTo?: string,
  mentions?: string[]
) =>
  emitWithAck<{ message?: RoomChatMessage }>("room:send", {
    roomId,
    body,
    clientId,
    ...(replyTo ? { replyTo } : {}),
    ...(mentions?.length ? { mentions } : {}),
  });

export const deleteRoomMessage = (id: string) => emitWithAck<object>("room:delete", { id });

/** `room:meeting-ended`: a meeting ended, or (ended before its time) cancelled. */
export type RoomMeetingEnded = {
  id: string;
  roomId: string;
  meeting: RoomMeetingState;
  cancelled: boolean;
  roomName: string | null;
  workspaceName: string | null;
};

/** Marks a shared meeting ended (host or manager); the room's members get `room:meeting-ended`. */
export const endRoomMeeting = (id: string) =>
  emitWithAck<{ id?: string; roomId?: string; meeting?: RoomMeetingState }>("room:meet-end", { id });

/** Shares a Google Meet link in the room, now or scheduled; everyone else gets `room:meeting`. */
export const startRoomMeeting = (
  roomId: string,
  link: string,
  clientId: string,
  schedule?: { at: string; title?: string }
) =>
  emitWithAck<{ message?: RoomChatMessage }>("room:meet", {
    roomId,
    link,
    clientId,
    ...(schedule ? { schedule } : {}),
  });

export const sendRoomTyping = (roomId: string, typing: boolean) => chatSocket().emit("room:typing", { roomId, typing });

/**
 * I'm in a meeting's Google Meet call (its window is open in this tab), or
 * I've left it. When everyone from the app has left, the server marks the
 * meeting ended and the room gets `room:meeting-ended`.
 */
export const joinedMeetingCall = (id: string) => emitWithAck<object>("room:meet-in", { id });
export const leftMeetingCall = (id: string) => chatSocket().emit("room:meet-out", { id });

/** The live socket's id, once connected: a new one means the server forgot us. */
export const chatSocketId = () => (socket?.connected ? socket.id : undefined);

/** I've seen the room up to now; the room's chat gets `room:read`. */
export const markRoomRead = (roomId: string) => emitWithAck<object>("room:read", { roomId });
