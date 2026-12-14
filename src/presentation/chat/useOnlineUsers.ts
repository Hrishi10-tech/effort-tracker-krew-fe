import { useEffect, useState } from "react";

import { chatSocket, fetchOnline } from "../../core/actions/chatAction";

/** The ids of everyone connected right now, kept live from the chat socket. */
export default function useOnlineUsers(): Set<string> {
  const [online, setOnline] = useState<Set<string>>(new Set());

  useEffect(() => {
    const socket = chatSocket();
    let alive = true;

    const load = () => {
      fetchOnline().then((res) => {
        if (alive && res.ok) setOnline(new Set((res.people ?? []).map((p) => String(p.id))));
      });
    };
    const onPresence = ({ userId, online: isOnline }: { userId: string; online: boolean }) =>
      setOnline((s) => {
        const next = new Set(s);
        if (isOnline) next.add(String(userId));
        else next.delete(String(userId));
        return next;
      });
    // Gone quiet: nobody is shown as active until the socket is back.
    const onDisconnect = () => setOnline(new Set());

    socket.on("connect", load);
    socket.on("disconnect", onDisconnect);
    socket.on("presence", onPresence);
    if (socket.connected) load();

    return () => {
      alive = false;
      socket.off("connect", load);
      socket.off("disconnect", onDisconnect);
      socket.off("presence", onPresence);
    };
  }, []);

  return online;
}
