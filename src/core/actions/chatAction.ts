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
};

export const fetchRoomMessages = async (roomId: string, before?: string) => {
  const response = await userServiceMethood.getJson("/room-messages", { room: roomId, ...(before ? { before } : {}) });
  return response.data?.data as { messages: RoomChatMessage[]; hasMore: boolean };
};

/** Joins the room's live channel; needed again after every reconnect. */
export const joinRoomChat = (roomId: string) => emitWithAck<object>("room:join", { roomId });

export const leaveRoomChat = (roomId: string) => chatSocket().emit("room:leave", { roomId });

export const sendRoomMessage = (roomId: string, body: string, clientId: string, replyTo?: string) =>
  emitWithAck<{ message?: RoomChatMessage }>("room:send", {
    roomId,
    body,
    clientId,
    ...(replyTo ? { replyTo } : {}),
  });

export const deleteRoomMessage = (id: string) => emitWithAck<object>("room:delete", { id });

export const sendRoomTyping = (roomId: string, typing: boolean) => chatSocket().emit("room:typing", { roomId, typing });
