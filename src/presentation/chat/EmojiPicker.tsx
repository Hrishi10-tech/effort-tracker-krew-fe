import { useEffect, useRef, useState } from "react";
import { FiSmile } from "react-icons/fi";

const words = (list: string) => list.split(" ");

// A short, built-in set: enough for chat without pulling in a picker library.
const GROUPS: { name: string; emojis: string[] }[] = [
  {
    name: "Smileys",
    emojis: words(
      "😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 😉 😌 😍 🥰 😘 😋 😛 😜 🤪 😎 🤩 🥳 😏 😒 😞 😔 😟 😕 🙁 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤯 😳 😱 😨 😰 😓 🤗 🤔 🤭 🤫 😶 😐 😑 😬 🙄 😯 😴 🤤 😪 😵 🤐 🥴 🤢 🤮 🤧 😷 🤒 🤕"
    ),
  },
  {
    name: "Gestures",
    emojis: words("👍 👎 👌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 👏 🙌 👐 🤲 🤝 🙏 💪 ✍️"),
  },
  {
    name: "Hearts",
    emojis: words("❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 💕 💞 💓 💗 💖 💘 💝"),
  },
  {
    name: "Work",
    emojis: words("✅ ❌ ⚠️ ❓ ❗ 💯 🔥 ⭐ ✨ 🎉 🎊 🚀 💡 📌 📎 📅 📈 📉 📊 📝 💻 ⌛ ⏰ ☕ 🍕 🎯 🏆"),
  },
];

const RECENT_KEY = "chat-recent-emojis";
const RECENT_MAX = 16;

const readRecent = (): string[] => {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((e) => typeof e === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
};

type Props = {
  onPick: (emoji: string) => void;
};

/** The smiley button in the composer and the grid it opens. */
export default function EmojiPicker({ onPick }: Props) {
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>(readRecent);
  const root = useRef<HTMLDivElement>(null);

  // Close on a click outside, or on Escape without closing the chat window.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const pick = (emoji: string) => {
    onPick(emoji);
    const next = [emoji, ...recent.filter((e) => e !== emoji)].slice(0, RECENT_MAX);
    setRecent(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      // Recents are a convenience; without storage they last this visit.
    }
  };

  const groups = recent.length ? [{ name: "Recent", emojis: recent }, ...GROUPS] : GROUPS;

  return (
    <div className="chat-emoji" ref={root}>
      <button
        type="button"
        className={`chat-icon-btn${open ? " is-open" : ""}`}
        onClick={() => setOpen((o) => !o)}
        aria-label="Emoji"
        aria-expanded={open}
      >
        <FiSmile />
      </button>
      {open && (
        <div className="chat-emoji__panel" role="dialog" aria-label="Pick an emoji">
          {groups.map((g) => (
            <section key={g.name}>
              <h5>{g.name}</h5>
              <div className="chat-emoji__grid">
                {g.emojis.map((emoji) => (
                  <button key={emoji} type="button" onClick={() => pick(emoji)} aria-label={emoji}>
                    {emoji}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
