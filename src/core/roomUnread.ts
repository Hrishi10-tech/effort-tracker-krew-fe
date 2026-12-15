import { useSyncExternalStore } from "react";

import { userServiceMethood } from "./services/userService";

// Unseen room-chat messages, per room: the badges on the sidebar's workspaces
// and rooms and on a room's chat icon. The server keeps each person's read
// position, so the counts come back after a reload or a new login; live
// messages add to them, and opening a room's chat (its read) clears that room.

type Entry = { workspaceId: string; count: number };

let counts = new Map<string, Entry>();
const listeners = new Set<() => void>();

const set = (next: Map<string, Entry>) => {
  counts = next;
  listeners.forEach((l) => l());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Takes the server's counts; on every (re)connect, so nothing missed offline is lost. */
export const loadRoomUnread = async () => {
  try {
    const response = await userServiceMethood.getJson("/room-messages/unread");
    const rows = (response.data?.data ?? []) as { roomId: string; workspaceId: string; count: number }[];
    set(new Map(rows.filter((r) => r.count > 0).map((r) => [r.roomId, { workspaceId: r.workspaceId, count: r.count }])));
  } catch {
    // Keep what we have; the next connect tries again.
  }
};

/** One more unseen message in a room. */
export const bumpRoomUnread = (roomId: string, workspaceId: string) => {
  const next = new Map(counts);
  const was = next.get(roomId);
  next.set(roomId, { workspaceId: was?.workspaceId || workspaceId, count: (was?.count ?? 0) + 1 });
  set(next);
};

/** The room's chat was opened (and read). */
export const clearRoomUnread = (roomId: string) => {
  if (!counts.has(roomId)) return;
  const next = new Map(counts);
  next.delete(roomId);
  set(next);
};

/** Logged out: nothing carries over to the next person. */
export const resetRoomUnread = () => set(new Map());

export const useRoomUnread = (roomId: string | undefined | null) =>
  useSyncExternalStore(subscribe, () => (roomId ? (counts.get(roomId)?.count ?? 0) : 0));

export const useWorkspaceUnread = (workspaceId: string) =>
  useSyncExternalStore(subscribe, () => {
    let n = 0;
    counts.forEach((e) => {
      if (e.workspaceId === workspaceId) n += e.count;
    });
    return n;
  });

/** "99+" past 99. */
export const unreadLabel = (n: number) => (n > 99 ? "99+" : String(n));
