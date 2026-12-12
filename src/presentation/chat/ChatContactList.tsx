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
  online: Set<string>;
  activeId: string | null;
  onSearch: (value: string) => void;
  onLoadMore: () => void;
  onOpen: (contact: ChatContact) => void;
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
  activeId,
  onSearch,
  onLoadMore,
  onOpen,
}: Props) {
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
        {loading ? (
          <div className="chat-center">
            <RxSpinner size={48} fullscreen={false} />
          </div>
        ) : !contacts.length ? (
          <p className="chat-center chat-muted">{search.trim() ? "No one matches" : "No one to message yet"}</p>
        ) : (
          <ul className="chat-contacts">
            {contacts.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => onOpen(c)}
                  className={`${c.unread ? "is-unread" : ""}${c.id === activeId ? " is-active" : ""}`}
                >
                  <span className="chat-avatar">
                    {initialsOf(c.name)}
                    {online.has(c.id) && <i className="chat-avatar__dot" aria-label="Online" />}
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
                        {c.last ? `${c.last.fromMe ? "You: " : ""}${c.last.body}` : ROLE_NAMES[c.role] ?? c.role}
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
