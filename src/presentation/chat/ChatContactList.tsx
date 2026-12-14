import { FiSearch, FiShare2 } from "react-icons/fi";

import type { ChatContact } from "../../core/actions/chatAction";
import RxSpinner from "../RxSpinner";
import { ROLE_NAMES, initialsOf, shortTime } from "./chatUtils";

type Props = {
  contacts: ChatContact[];
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  search: string;
  // Who is connected right now, id to name.
  online: Map<string, string>;
  me: string;
  activeId: string | null;
  onSearch: (value: string) => void;
  onLoadMore: () => void;
  onOpen: (contact: ChatContact) => void;
  onOpenActive: (id: string, name: string) => void;
};

// Ask for the next page this close to the bottom of the list.
const LOAD_MORE_PX = 120;

/** People to message, a page at a time; the search runs on the server. */
export default function ChatContactList({
  contacts,
  loading,
  loadingMore,
  hasMore,
  search,
  online,
  me,
  activeId,
  onSearch,
  onLoadMore,
  onOpen,
  onOpenActive,
}: Props) {
  // Everyone else who is online, by name; the search narrows it here.
  const activeNow = [...online].filter(([id]) => id !== me).sort((a, b) => a[1].localeCompare(b[1]));
  const query = search.trim().toLowerCase();
  const activeShown = query ? activeNow.filter(([, name]) => name.toLowerCase().includes(query)) : activeNow;
  // Online people are listed above, so the rest of the list leaves them out.
  const byId = new Map(contacts.map((c) => [c.id, c]));
  const others = contacts.filter((c) => !online.has(c.id));

  return (
    <>
      <label className="chat-search">
        <FiSearch />
        <input
          placeholder="Search people"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          aria-label="Search people"
        />
      </label>

      <div
        className="chat-scroll"
        onScroll={(e) => {
          const el = e.currentTarget;
          if (hasMore && !loadingMore && el.scrollHeight - el.scrollTop - el.clientHeight < LOAD_MORE_PX) onLoadMore();
        }}
      >
        {activeShown.length > 0 && (
          <section aria-label="Active now">
            <h4 className="chat-section">
              <i className="chat-section__dot" />
              Active now <span>{activeShown.length}</span>
            </h4>
            <ul className="chat-contacts">
              {activeShown.map(([id, name]) => {
                const c = byId.get(id);
                return (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => (c ? onOpen(c) : onOpenActive(id, name))}
                      className={`${c?.unread ? "is-unread" : ""}${id === activeId ? " is-active" : ""}`}
                    >
                      <span className="chat-avatar">
                        {initialsOf(name)}
                        <i className="chat-avatar__dot" aria-label="Online" />
                      </span>
                      <span className="chat-contacts__main">
                        <span className="chat-contacts__top">
                          <b title={name}>{name}</b>
                          {c?.isShared && (
                            <FiShare2 className="chat-contacts__shared" aria-label="Shared user" title="Shared user" />
                          )}
                          {c?.last && <time>{shortTime(c.last.at)}</time>}
                        </span>
                        <span className="chat-contacts__bottom">
                          {c?.last ? (
                            <span className="chat-contacts__preview">
                              {`${c.last.fromMe ? "You: " : ""}${c.last.body}`}
                            </span>
                          ) : (
                            <span className="chat-contacts__online">Active now</span>
                          )}
                          {!!c?.unread && <span className="chat-badge">{c.unread > 99 ? "99+" : c.unread}</span>}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {(others.length > 0 || hasMore) && <h4 className="chat-section">All people</h4>}
          </section>
        )}

        {loading ? (
          <div className="chat-center">
            <RxSpinner size={48} fullscreen={false} />
          </div>
        ) : !others.length ? (
          !activeShown.length && (
            <p className="chat-center chat-muted">{search.trim() ? "No one matches" : "No one to message yet"}</p>
          )
        ) : (
          <ul className="chat-contacts">
            {others.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => onOpen(c)}
                  className={`${c.unread ? "is-unread" : ""}${c.id === activeId ? " is-active" : ""}`}
                >
                  <span className="chat-avatar">
                    {initialsOf(c.name)}
                  </span>
                  <span className="chat-contacts__main">
                    <span className="chat-contacts__top">
                      <b title={c.name}>{c.name}</b>
                      {c.isShared && (
                        <FiShare2 className="chat-contacts__shared" aria-label="Shared user" title="Shared user" />
                      )}
                      {c.last && <time>{shortTime(c.last.at)}</time>}
                    </span>
                    <span className="chat-contacts__bottom">
                      <span className="chat-contacts__preview">
                        {c.last ? `${c.last.fromMe ? "You: " : ""}${c.last.body}` : (ROLE_NAMES[c.role] ?? c.role)}
                      </span>
                      {c.unread > 0 && <span className="chat-badge">{c.unread > 99 ? "99+" : c.unread}</span>}
                    </span>
                  </span>
                </button>
              </li>
            ))}
            {loadingMore && (
              <li className="chat-more">
                <RxSpinner size={28} fullscreen={false} />
              </li>
            )}
          </ul>
        )}
      </div>
    </>
  );
}
