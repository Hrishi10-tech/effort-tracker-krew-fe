import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dayjs from "dayjs";
import { AnimatePresence, motion } from "framer-motion";
import { FiMessageCircle, FiX } from "react-icons/fi";

import { useAppSelector } from "../../store/configureStore";
import {
  chatSocket,
  closeChatSocket,
  deleteChatMessage,
  fetchChatContact,
  fetchChatContacts,
  fetchChatMessages,
  fetchChatUnreadCount,
  fetchOnline,
  markChatRead,
  sendChatMessage,
  sendTyping,
  type ChatContact,
  type ChatDeleted,
  type ChatMessage,
  type RoomMeetingNotice,
  type RoomMeetingEnded,
  type RoomNotice,
} from "../../core/actions/chatAction";
import ChatContactList from "./ChatContactList";
import ChatConversation, { type LocalMessage, type Thread } from "./ChatConversation";
import ChatToasts, { type ChatToast } from "./ChatToasts";
import DirectMessageInfo from "./DirectMessageInfo";
import { ROLE_NAMES, initialsOf, meetLinkOf, openMeetWindow, trackMeetingCall } from "./chatUtils";
import { notificationsChanged } from "../../shared/utils/appEvents";
import { alertMessage, armMessageAlerts, awayFromSite } from "../../shared/utils/messageAlerts";
import { bumpRoomUnread, clearRoomUnread, loadRoomUnread, resetRoomUnread } from "../../core/roomUnread";

// How long "typing…" lasts if the "stopped" event never comes.
const TYPING_TTL_MS = 6000;
const SEARCH_DEBOUNCE_MS = 300;
const TOAST_MS = 7000;
// A meeting popup stays longer: there's time to join.
const MEETING_TOAST_MS = 30000;
const MAX_TOASTS = 3;

type ContactPages = { items: ChatContact[]; page: number; hasMore: boolean; loading: boolean; loadingMore: boolean };

const NO_PAGES: ContactPages = { items: [], page: 0, hasMore: false, loading: true, loadingMore: false };

const newClientId = () => `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

/**
 * The header's chat button, the people drawer on the right, and the small
 * conversation window that opens beside it.
 */
export default function ChatPanel() {
  const me = String(useAppSelector((state) => state.user.user?.id ?? ""));

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<ChatContact | null>(null);
  // "Message info" open on one of my messages in the conversation window.
  const [infoId, setInfoId] = useState<string | null>(null);
  useEffect(() => setInfoId(null), [active?.id]);
  const infoOpenRef = useRef(false);
  infoOpenRef.current = !!infoId;
  const [people, setPeople] = useState<ContactPages>(NO_PAGES);
  const [search, setSearch] = useState("");
  const [threads, setThreads] = useState<Record<string, Thread>>({});
  // Who is connected right now, id to name.
  const [online, setOnline] = useState<Map<string, string>>(new Map());
  const [typing, setTyping] = useState<Record<string, boolean>>({});
  const [unread, setUnread] = useState(0);
  const [connected, setConnected] = useState(true);
  const [toasts, setToasts] = useState<ChatToast[]>([]);

  // The socket handlers outlive renders; they read these.
  const activeRef = useRef<string | null>(null);
  const searchRef = useRef("");
  const typingTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  // Only the newest people request may land.
  const peopleRequest = useRef(0);
  activeRef.current = active?.id ?? null;
  searchRef.current = search.trim();

  const dismissToast = useCallback((id: string) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  // One popup per person: a newer message replaces their older popup.
  const pushToast = useCallback(
    (contactId: string, name: string, body: string, room?: ChatToast["room"]) => {
      const id = `${contactId}-${Date.now()}`;
      setToasts((t) =>
        [...t.filter((x) => x.contactId !== contactId), { id, contactId, name, body, room }].slice(-MAX_TOASTS)
      );
      setTimeout(() => dismissToast(id), room?.meetLink || room?.scheduled || room?.cancelled ? MEETING_TOAST_MS : TOAST_MS);
    },
    [dismissToast]
  );

  const loadPeople = useCallback(async (page: number, query: string) => {
    const request = ++peopleRequest.current;
    setPeople((p) => (page === 1 ? { ...p, loading: true } : { ...p, loadingMore: true }));
    try {
      const res = await fetchChatContacts(page, query);
      if (request !== peopleRequest.current) return;
      setPeople((p) => {
        // A live message can move someone up between pages; keep one row each.
        const items =
          page === 1 ? res.contacts : [...p.items, ...res.contacts.filter((c) => !p.items.some((x) => x.id === c.id))];
        return { items, page, hasMore: res.hasMore, loading: false, loadingMore: false };
      });
    } catch {
      if (request === peopleRequest.current) setPeople((p) => ({ ...p, loading: false, loadingMore: false }));
    }
  }, []);

  // A new search, or opening the drawer, starts again from the first page.
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => void loadPeople(1, search.trim()), search ? SEARCH_DEBOUNCE_MS : 0);
    return () => clearTimeout(timer);
  }, [open, search, loadPeople]);

  const loadMorePeople = () => {
    if (people.hasMore && !people.loadingMore && !people.loading) void loadPeople(people.page + 1, search.trim());
  };

  const putMessage = useCallback((otherId: string, message: LocalMessage) => {
    setThreads((all) => {
      const thread = all[otherId];
      if (!thread) return all;
      const items = thread.items.filter(
        (m) => m.id !== message.id && !(message.clientId && m.clientId === message.clientId)
      );
      items.push(message);
      items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return { ...all, [otherId]: { ...thread, items } };
    });
  }, []);

  // The badge total comes back from the server, so it can't drift.
  const refreshUnread = useCallback(() => {
    fetchChatUnreadCount()
      .then(setUnread)
      .catch(() => undefined);
  }, []);

  const readNow = useCallback(
    (otherId: string) => {
      void markChatRead(otherId).then(refreshUnread);
      setPeople((p) => ({ ...p, items: p.items.map((x) => (x.id === otherId ? { ...x, unread: 0 } : x)) }));
    },
    [refreshUnread]
  );

  // One socket for the session: messages, receipts, typing and presence.
  useEffect(() => {
    if (!me) return;
    const socket = chatSocket();
    refreshUnread();

    const onConnect = () => {
      setConnected(true);
      // Room badges from the server, so messages from while I was away count.
      void loadRoomUnread();
      fetchOnline().then((res) => res.ok && setOnline(new Map((res.people ?? []).map((p) => [p.id, p.name]))));
    };
    const onDisconnect = () => setConnected(false);

    const onMessage = (m: ChatMessage) => {
      const mine = m.from === me;
      const otherId = mine ? m.to : m.from;
      putMessage(otherId, m);

      // The conversation window is open on them and the tab is in front.
      const viewing = activeRef.current === otherId && document.visibilityState === "visible";
      if (!mine && viewing) void markChatRead(otherId);
      if (!mine && !viewing) {
        setUnread((n) => n + 1);
        const name = m.fromName || "Someone";
        pushToast(otherId, name, m.body);
        // A chime; away from the site, the system's own notification too.
        alertMessage({
          title: `Message from ${name}`,
          body: m.body,
          tag: `chat-${otherId}`,
          onClick: () => openByIdRef.current(otherId, name),
        });
      }
      if (!mine) setTyping((t) => ({ ...t, [otherId]: false }));

      const last = { body: m.body, at: m.createdAt, fromMe: mine };
      const bump = (c: ChatContact): ChatContact => ({
        ...c,
        last,
        unread: !mine && !viewing ? c.unread + 1 : c.unread,
      });
      setPeople((p) => {
        const found = p.items.find((c) => c.id === otherId);
        if (found) return { ...p, items: [bump(found), ...p.items.filter((c) => c.id !== otherId)] };
        // Someone not on the loaded pages: fetch them and put them on top,
        // unless a search is showing something else.
        if (!searchRef.current) {
          void fetchChatContact(otherId).then((c) => {
            if (!c) return;
            setPeople((q) => ({ ...q, items: [c, ...q.items.filter((x) => x.id !== c.id)] }));
          });
        }
        return p;
      });
    };

    const onRead = ({ by, readAt }: { by: string; readAt: string }) =>
      setThreads((all) => {
        const thread = all[by];
        if (!thread) return all;
        return {
          ...all,
          [by]: { ...thread, items: thread.items.map((m) => (m.from === me && !m.readAt ? { ...m, readAt } : m)) },
        };
      });

    // Gone for both people: drop it, unquote its replies, fix the preview.
    const onDeleted = (d: ChatDeleted) => {
      const mine = d.from === me;
      const otherId = mine ? d.to : d.from;
      setThreads((all) => {
        const thread = all[otherId];
        if (!thread) return all;
        const items = thread.items
          .filter((m) => m.id !== d.id)
          .map((m) => (m.replyTo?.id === d.id ? { ...m, replyTo: null } : m));
        return { ...all, [otherId]: { ...thread, items } };
      });
      const last = d.last ? { body: d.last.body, at: d.last.at, fromMe: d.last.from === me } : null;
      const dropUnread = !mine && d.wasUnread;
      setPeople((p) => ({
        ...p,
        items: p.items.map((c) =>
          c.id === otherId ? { ...c, last, unread: dropUnread ? Math.max(c.unread - 1, 0) : c.unread } : c
        ),
      }));
      if (dropUnread) {
        refreshUnread();
        setToasts((t) => t.filter((x) => x.contactId !== otherId));
      }
    };

    // Read in another of my tabs.
    const onReadSelf = ({ with: otherId }: { with: string }) => {
      setPeople((p) => ({ ...p, items: p.items.map((x) => (x.id === otherId ? { ...x, unread: 0 } : x)) }));
      refreshUnread();
    };

    const onTyping = ({ from, typing: isTyping }: { from: string; typing: boolean }) => {
      setTyping((t) => ({ ...t, [from]: isTyping }));
      clearTimeout(typingTimers.current[from]);
      if (isTyping) {
        typingTimers.current[from] = setTimeout(() => setTyping((t) => ({ ...t, [from]: false })), TYPING_TTL_MS);
      }
    };

    const onPresence = ({ userId, name, online: isOnline }: { userId: string; name?: string; online: boolean }) =>
      setOnline((s) => {
        const next = new Map(s);
        if (isOnline) next.set(userId, name || "Someone");
        else next.delete(userId);
        return next;
      });

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("chat:message", onMessage);
    socket.on("chat:deleted", onDeleted);
    socket.on("chat:read", onRead);
    socket.on("chat:read-self", onReadSelf);
    socket.on("chat:typing", onTyping);
    // A new message in one of my workspace rooms while I'm not in its chat;
    // `mentioned` when it @-mentions me (the bell has those too). Nothing while
    // that room's page is open and in front: its chat shows the message.
    const onRoomNotice = (m: RoomNotice, mentioned: boolean) => {
      if (mentioned) notificationsChanged();
      const params = new URLSearchParams(window.location.search);
      const onRoomPage = window.location.pathname.endsWith("/room") && params.get("room") === m.roomId;
      // On the room's own page its chat counts the message itself.
      if (!onRoomPage) bumpRoomUnread(m.roomId, m.workspaceId);
      if (onRoomPage && !awayFromSite()) return;
      const name = m.fromName || "Someone";
      const room = { roomId: m.roomId, roomName: m.roomName, workspaceName: m.workspaceName, mentioned };
      pushToast(`room:${m.roomId}`, name, m.body, room);
      const where = [m.workspaceName, m.roomName].filter(Boolean).join(" · ");
      // Clicking it just comes back to the app; it doesn't go to the room.
      alertMessage({
        title: mentioned ? `${name} mentioned you in ${where}` : `${name} in ${where}`,
        body: m.body,
        tag: `room-${m.roomId}`,
      });
    };
    const onRoomMessage = (m: RoomNotice) => onRoomNotice(m, false);
    const onRoomMention = (m: RoomNotice) => onRoomNotice(m, true);

    // A Google Meet in one of my rooms, wherever I am (the bell has it too).
    // Started, or a scheduled one starting: a popup with Join. Scheduled for
    // later: a heads-up with when. The notice's body is the link.
    const onRoomMeeting = (m: RoomMeetingNotice) => {
      notificationsChanged();
      // A started or scheduled meeting is a new message in the room; a
      // scheduled one starting is not. On the room's page its chat counts it.
      const onRoomPage =
        window.location.pathname.endsWith("/room") &&
        new URLSearchParams(window.location.search).get("room") === m.roomId;
      if (m.phase !== "starting" && !onRoomPage) bumpRoomUnread(m.roomId, m.workspaceId);
      const meetLink = meetLinkOf(m.body);
      if (!meetLink) return;
      const name = m.fromName || "Someone";
      const where = [m.workspaceName, m.roomName].filter(Boolean).join(" · ");
      const what = m.title || "Google Meet";
      const when = m.scheduledFor ? dayjs(m.scheduledFor).format("ddd D MMM, h:mm A") : "";
      const scheduled = m.phase === "scheduled";
      const heading =
        m.phase === "scheduled"
          ? "Scheduled a meeting in"
          : m.phase === "starting"
            ? "Meeting starting now in"
            : "Started a meeting in";
      const room = {
        roomId: m.roomId,
        roomName: m.roomName,
        workspaceName: m.workspaceName,
        mentioned: false,
        heading,
        ...(scheduled ? { scheduled: true } : { meetLink, meetingId: m.messageId }),
      };
      const body = scheduled ? `${what} · ${when}` : m.title ? m.title : meetLink.replace("https://", "");
      pushToast(`meet:${m.roomId}`, name, body, room);
      alertMessage({
        title: scheduled
          ? `${name} scheduled a meeting in ${where}`
          : m.phase === "starting"
            ? `${what} is starting now in ${where}`
            : `${name} started a meeting in ${where}`,
        body: scheduled ? `${what} · ${when}` : "Click to join the Google Meet",
        tag: `meet-${m.roomId}`,
        onClick: scheduled ? undefined : () => trackMeetingCall(m.messageId, openMeetWindow(meetLink)),
      });
    };

    // A scheduled meeting in one of my rooms was cancelled, wherever I am: a
    // heads-up (and the bell has it). The room's chat updates its own card.
    const onRoomMeetingEnded = (e: RoomMeetingEnded) => {
      if (!e.cancelled || e.meeting.endedBy === me) return;
      notificationsChanged();
      const what = e.meeting.title || "Meeting";
      const when = e.meeting.scheduledFor ? dayjs(e.meeting.scheduledFor).format("ddd D MMM, h:mm A") : "";
      pushToast(`meet:${e.roomId}`, e.meeting.endedByName || "Someone", `${what} cancelled${when ? ` · was for ${when}` : ""}`, {
        roomId: e.roomId,
        roomName: e.roomName ?? "",
        workspaceName: e.workspaceName ?? "",
        mentioned: false,
        heading: "Cancelled a meeting in",
        cancelled: true,
      });
    };

    socket.on("presence", onPresence);
    socket.on("room:notify", onRoomMessage);
    socket.on("room:mention", onRoomMention);
    socket.on("room:meeting", onRoomMeeting);
    socket.on("room:meeting-ended", onRoomMeetingEnded);
    // I read a room in another tab.
    const onRoomReadSelf = ({ roomId }: { roomId: string }) => clearRoomUnread(roomId);
    socket.on("room:read-self", onRoomReadSelf);
    if (socket.connected) onConnect();

    const timers = typingTimers.current;
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("chat:message", onMessage);
      socket.off("chat:deleted", onDeleted);
      socket.off("chat:read", onRead);
      socket.off("chat:read-self", onReadSelf);
      socket.off("chat:typing", onTyping);
      socket.off("presence", onPresence);
      socket.off("room:notify", onRoomMessage);
      socket.off("room:mention", onRoomMention);
      socket.off("room:meeting", onRoomMeeting);
      socket.off("room:meeting-ended", onRoomMeetingEnded);
      socket.off("room:read-self", onRoomReadSelf);
      resetRoomUnread();
      Object.values(timers).forEach(clearTimeout);
      closeChatSocket();
    };
  }, [me, putMessage, refreshUnread, pushToast]);

  // Once logged in, the first click or key press wakes the chime and asks
  // (once) to show system notifications; browsers need a click for both.
  useEffect(() => {
    if (me) armMessageAlerts();
  }, [me]);

  // Escape closes message info first, then the conversation window, then the drawer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (infoOpenRef.current) setInfoId(null);
      else if (activeRef.current) setActive(null);
      else setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Coming back to the tab with a conversation open reads what arrived meanwhile.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && activeRef.current) readNow(activeRef.current);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [readNow]);

  const openConversation = async (contact: ChatContact) => {
    setActive(contact);
    if (contact.unread) readNow(contact.id);
    if (threads[contact.id]) return;
    setThreads((all) => ({
      ...all,
      [contact.id]: { items: [], hasMore: false, loading: true, loadingEarlier: false },
    }));
    try {
      const res = await fetchChatMessages(contact.id);
      setThreads((all) => {
        // Anything that arrived live while the history loaded stays.
        const live = all[contact.id]?.items ?? [];
        const ids = new Set(res.messages.map((m) => m.id));
        return {
          ...all,
          [contact.id]: {
            items: [...res.messages, ...live.filter((m) => !ids.has(m.id))],
            hasMore: res.hasMore,
            loading: false,
            loadingEarlier: false,
          },
        };
      });
    } catch {
      setThreads((all) => ({
        ...all,
        [contact.id]: { items: [], hasMore: false, loading: false, loadingEarlier: false },
      }));
    }
  };

  // From a popup: the person may not be on the loaded pages, so start from
  // what the message said and fill in the rest from the server.
  const openById = (contactId: string, name: string) => {
    const known = people.items.find((c) => c.id === contactId);
    void openConversation(known ?? { id: contactId, name, role: "", isShared: false, unread: 1, last: null });
    if (!known) {
      void fetchChatContact(contactId).then((c) => {
        if (c) setActive((a) => (a?.id === c.id ? { ...c, unread: 0 } : a));
      });
    }
    setToasts((t) => t.filter((x) => x.contactId !== contactId));
  };
  // The socket handler is set up once; it calls whatever this is now.
  const openByIdRef = useRef(openById);
  openByIdRef.current = openById;

  // A message popup opens the conversation; a meeting popup joins the meeting;
  // any other room popup only goes away.
  const openToast = (t: ChatToast) => {
    if (t.room?.meetLink) {
      const win = openMeetWindow(t.room.meetLink);
      if (t.room.meetingId) trackMeetingCall(t.room.meetingId, win);
      return dismissToast(t.id);
    }
    if (t.room) return dismissToast(t.id);
    openById(t.contactId, t.name);
  };

  const loadEarlier = async () => {
    if (!active) return;
    const id = active.id;
    const thread = threads[id];
    const oldest = thread?.items.find((m) => !m.status)?.createdAt;
    if (!thread || !oldest) return;
    setThreads((all) => ({ ...all, [id]: { ...all[id], loadingEarlier: true } }));
    try {
      const res = await fetchChatMessages(id, oldest);
      setThreads((all) => ({
        ...all,
        [id]: {
          ...all[id],
          items: [...res.messages, ...all[id].items],
          hasMore: res.hasMore,
          loadingEarlier: false,
        },
      }));
    } catch {
      setThreads((all) => ({ ...all, [id]: { ...all[id], loadingEarlier: false } }));
    }
  };

  const deliver = async (to: string, body: string, clientId: string, replyTo?: string) => {
    const res = await sendChatMessage(to, body, clientId, replyTo);
    if (res.ok && res.message) {
      putMessage(to, res.message);
    } else {
      setThreads((all) => {
        const thread = all[to];
        if (!thread) return all;
        return {
          ...all,
          [to]: {
            ...thread,
            items: thread.items.map((m) =>
              m.clientId === clientId ? { ...m, status: "failed" as const, error: res.error } : m
            ),
          },
        };
      });
    }
  };

  const send = (body: string, replyTo: LocalMessage | null) => {
    if (!active) return;
    const clientId = newClientId();
    putMessage(active.id, {
      id: clientId,
      clientId,
      from: me,
      to: active.id,
      body,
      replyTo: replyTo ? { id: replyTo.id, from: replyTo.from, body: replyTo.body.slice(0, 200) } : null,
      createdAt: new Date().toISOString(),
      readAt: null,
      status: "sending",
    });
    void deliver(active.id, body, clientId, replyTo?.id);
  };

  // The socket's chat:deleted removes it; a failure comes back as the error.
  const remove = async (message: LocalMessage) => {
    // Never reached the server: just drop it here.
    if (message.status === "failed") {
      setThreads((all) => {
        const thread = all[message.to];
        if (!thread) return all;
        return {
          ...all,
          [message.to]: { ...thread, items: thread.items.filter((m) => m.clientId !== message.clientId) },
        };
      });
      return null;
    }
    const res = await deleteChatMessage(message.id);
    return res.ok ? null : res.error || "Couldn't delete the message";
  };

  const retry = (message: LocalMessage) => {
    if (!message.clientId) return;
    putMessage(message.to, { ...message, status: "sending", error: undefined });
    void deliver(message.to, message.body, message.clientId, message.replyTo?.id);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-lg p-2 transition-colors"
        style={{
          color: open ? "var(--text-primary)" : "var(--text-muted)",
          backgroundColor: open ? "var(--bg-hover)" : "transparent",
        }}
        title="Messages"
        aria-label={unread ? `Messages, ${unread} unread` : "Messages"}
      >
        <FiMessageCircle size={20} />
        {unread > 0 && (
          <span
            className="absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-[16px] h-[16px] px-0.5 text-[9px] font-bold text-white rounded-full"
            style={{ backgroundColor: "#AD21DB", boxShadow: "0 0 0 2px var(--bg-card)" }}
          >
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {createPortal(
        <>
          <AnimatePresence>
            {open && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setOpen(false)}
                  className="fixed inset-0 bg-black/10 z-[80]"
                />
                <motion.aside
                  initial={{ x: "100%" }}
                  animate={{ x: 0 }}
                  exit={{ x: "100%" }}
                  transition={{ type: "spring", damping: 28, stiffness: 320 }}
                  className="chat-drawer"
                  aria-label="Messages"
                >
                  <header className="chat-head">
                    <span className="chat-head__title">
                      <FiMessageCircle /> Messages
                    </span>
                    <button
                      type="button"
                      className="chat-icon-btn"
                      onClick={() => setOpen(false)}
                      aria-label="Close messages"
                    >
                      <FiX />
                    </button>
                  </header>

                  {!connected && <p className="chat-offline">Reconnecting…</p>}

                  <ChatContactList
                    contacts={people.items}
                    loading={people.loading}
                    loadingMore={people.loadingMore}
                    hasMore={people.hasMore}
                    search={search}
                    online={online}
                    me={me}
                    activeId={active?.id ?? null}
                    onSearch={setSearch}
                    onLoadMore={loadMorePeople}
                    onOpen={openConversation}
                    onOpenActive={(id, name) => openById(id, name)}
                  />
                </motion.aside>
              </>
            )}
          </AnimatePresence>

          {/* The conversation, in its own small window beside the drawer. It
              stays open, moved to the edge, when the drawer closes. */}
          <AnimatePresence>
            {active && (
              <motion.section
                key={active.id}
                initial={{ opacity: 0, y: 24, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 24, scale: 0.97 }}
                transition={{ type: "spring", damping: 26, stiffness: 320 }}
                className={`chat-window${open ? " chat-window--beside" : ""}`}
                aria-label={`Chat with ${active.name}`}
              >
                <header className="chat-head">
                  <span className="chat-avatar chat-avatar--sm">
                    {initialsOf(active.name)}
                    {online.has(active.id) && <i className="chat-avatar__dot" />}
                  </span>
                  <span className="chat-head__who">
                    <b title={active.name}>{active.name}</b>
                    <small>
                      {typing[active.id]
                        ? "typing…"
                        : online.has(active.id)
                          ? "Online"
                          : (ROLE_NAMES[active.role] ?? active.role)}
                    </small>
                  </span>
                  <button
                    type="button"
                    className="chat-icon-btn"
                    onClick={() => setActive(null)}
                    aria-label="Close chat"
                  >
                    <FiX />
                  </button>
                </header>

                {!connected && <p className="chat-offline">Reconnecting…</p>}

                <ChatConversation
                  me={me}
                  otherName={active.name}
                  thread={threads[active.id]}
                  typing={!!typing[active.id]}
                  onLoadEarlier={loadEarlier}
                  onSend={send}
                  onRetry={retry}
                  onDelete={remove}
                  onTyping={(isTyping) => sendTyping(active.id, isTyping)}
                  onInfo={(m) => setInfoId(m.id)}
                />

                <AnimatePresence>
                  {infoId && threads[active.id]?.items.find((m) => m.id === infoId) && (
                    <DirectMessageInfo
                      key={infoId}
                      message={threads[active.id]!.items.find((m) => m.id === infoId)!}
                      otherName={active.name}
                      onClose={() => setInfoId(null)}
                    />
                  )}
                </AnimatePresence>
              </motion.section>
            )}
          </AnimatePresence>

          <ChatToasts
            toasts={toasts}
            offset={open && active ? "both" : active ? "window" : open ? "drawer" : "none"}
            onOpen={openToast}
            onDismiss={dismissToast}
          />
        </>,
        document.body
      )}
    </>
  );
}
