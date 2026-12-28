import { useId } from "react";

/**
 * The lock screen's artwork: a 3D padlock floating over blurred workspace
 * cards (the rooms and tasks it keeps hidden), with a shield and a key in
 * orbit. While a code is being checked the shackle lifts open.
 */
export default function LockIllustration({ open = false }: { open?: boolean }) {
  // Gradient and filter ids are document-wide, so each instance gets its own.
  const uid = useId().replace(/:/g, "");
  const id = (name: string) => `${uid}-${name}`;
  const url = (name: string) => `url(#${id(name)})`;

  return (
    <svg
      className={`wsd-lockart${open ? " wsd-lockart--open" : ""}`}
      viewBox="0 0 360 320"
      role="img"
      aria-label={open ? "Unlocking" : "Locked"}
    >
      <defs>
        <radialGradient id={id("halo")} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#d8b4fe" stopOpacity="0.55" />
          <stop offset="60%" stopColor="#a855f7" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#a855f7" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id("card")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.07" />
        </linearGradient>
        <linearGradient id={id("body")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#c4b5fd" />
          <stop offset="38%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#4c1d95" />
        </linearGradient>
        <linearGradient id={id("face")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="45%" stopColor="#ffffff" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={id("shackle")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#a594e0" />
          <stop offset="22%" stopColor="#f5f3ff" />
          <stop offset="50%" stopColor="#c9bcf5" />
          <stop offset="78%" stopColor="#f5f3ff" />
          <stop offset="100%" stopColor="#8b78d6" />
        </linearGradient>
        <radialGradient id={id("keyglow")} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#f0abfc" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#f0abfc" stopOpacity="0" />
        </radialGradient>
        <filter id={id("lift")} x="-40%" y="-40%" width="180%" height="190%">
          <feDropShadow
            dx="0"
            dy="16"
            stdDeviation="14"
            floodColor="#14002e"
            floodOpacity="0.55"
          />
        </filter>
        <filter id={id("soft")} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="0.8" />
        </filter>
        <filter id={id("chip")} x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow
            dx="0"
            dy="6"
            stdDeviation="6"
            floodColor="#14002e"
            floodOpacity="0.4"
          />
        </filter>
        <filter id={id("blur")} x="-50%" y="-200%" width="200%" height="500%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
      </defs>

      {/* Halo and orbit */}
      <circle cx="180" cy="158" r="150" fill={url("halo")} />
      <ellipse
        className="wsd-lockart__orbit"
        cx="180"
        cy="200"
        rx="150"
        ry="42"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.22"
        strokeWidth="1.2"
        strokeDasharray="2 9"
        strokeLinecap="round"
      />

      {/* The hidden workspace: frosted cards behind the lock */}
      <g transform="rotate(-11 104 108)" filter={url("soft")}>
        <g className="wsd-lockart__card">
          <rect
            x="44"
            y="66"
            width="122"
            height="86"
            rx="14"
            fill={url("card")}
            stroke="#fff"
            strokeOpacity="0.28"
          />
          <circle cx="62" cy="86" r="7" fill="#fff" fillOpacity="0.55" />
          <rect
            x="76"
            y="82"
            width="54"
            height="7"
            rx="3.5"
            fill="#fff"
            fillOpacity="0.55"
          />
          <rect
            x="58"
            y="104"
            width="92"
            height="6"
            rx="3"
            fill="#fff"
            fillOpacity="0.3"
          />
          <rect
            x="58"
            y="117"
            width="74"
            height="6"
            rx="3"
            fill="#fff"
            fillOpacity="0.3"
          />
          <rect
            x="58"
            y="130"
            width="40"
            height="10"
            rx="5"
            fill="#f0abfc"
            fillOpacity="0.55"
          />
        </g>
      </g>
      <g transform="rotate(10 256 98)" filter={url("soft")}>
        <g className="wsd-lockart__card wsd-lockart__card--late">
          <rect
            x="198"
            y="58"
            width="116"
            height="80"
            rx="14"
            fill={url("card")}
            stroke="#fff"
            strokeOpacity="0.28"
          />
          <rect
            x="212"
            y="74"
            width="46"
            height="7"
            rx="3.5"
            fill="#fff"
            fillOpacity="0.55"
          />
          <rect
            x="212"
            y="94"
            width="12"
            height="28"
            rx="3"
            fill="#fff"
            fillOpacity="0.45"
          />
          <rect
            x="230"
            y="102"
            width="12"
            height="20"
            rx="3"
            fill="#fff"
            fillOpacity="0.3"
          />
          <rect
            x="248"
            y="88"
            width="12"
            height="34"
            rx="3"
            fill="#c4b5fd"
            fillOpacity="0.8"
          />
          <rect
            x="266"
            y="108"
            width="12"
            height="14"
            rx="3"
            fill="#fff"
            fillOpacity="0.3"
          />
          <rect
            x="284"
            y="98"
            width="12"
            height="24"
            rx="3"
            fill="#fff"
            fillOpacity="0.45"
          />
        </g>
      </g>
      <g transform="rotate(-6 262 222)" filter={url("soft")}>
        <g className="wsd-lockart__card">
          <rect
            x="222"
            y="196"
            width="94"
            height="54"
            rx="12"
            fill={url("card")}
            stroke="#fff"
            strokeOpacity="0.24"
          />
          <circle cx="240" cy="214" r="6" fill="#fff" fillOpacity="0.5" />
          <circle cx="252" cy="214" r="6" fill="#f0abfc" fillOpacity="0.6" />
          <rect
            x="236"
            y="230"
            width="62"
            height="6"
            rx="3"
            fill="#fff"
            fillOpacity="0.3"
          />
        </g>
      </g>

      {/* Ground shadow */}
      <ellipse
        className="wsd-lockart__shadow"
        cx="180"
        cy="284"
        rx="74"
        ry="12"
        fill="#14002e"
        fillOpacity="0.6"
        filter={url("blur")}
      />

      {/* The padlock */}
      <g className="wsd-lockart__lock">
        <g className="wsd-lockart__shackle">
          <path
            d="M138 168 V124 a42 42 0 0 1 84 0 V168"
            fill="none"
            stroke={url("shackle")}
            strokeWidth="20"
            strokeLinecap="round"
          />
          <path
            d="M132 160 V124 a48 48 0 0 1 30 -44"
            fill="none"
            stroke="#ffffff"
            strokeOpacity="0.7"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>

        <g filter={url("lift")}>
          <rect
            x="108"
            y="150"
            width="144"
            height="118"
            rx="28"
            fill={url("body")}
          />
        </g>
        <rect
          x="108"
          y="150"
          width="144"
          height="118"
          rx="28"
          fill={url("face")}
        />
        <rect
          x="109"
          y="151"
          width="142"
          height="116"
          rx="27"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.4"
          strokeWidth="1.5"
        />
        <rect
          x="126"
          y="160"
          width="60"
          height="6"
          rx="3"
          fill="#ffffff"
          fillOpacity="0.45"
        />

        <circle
          className="wsd-lockart__keyglow"
          cx="180"
          cy="204"
          r="30"
          fill={url("keyglow")}
        />
        <circle cx="180" cy="198" r="13" fill="#2e1065" />
        <path d="M173 205 H187 L191 232 Q180 238 169 232 Z" fill="#2e1065" />
        <circle cx="176" cy="194" r="3.5" fill="#ffffff" fillOpacity="0.35" />
      </g>

      {/* Shield, top right of the lock */}
      <g className="wsd-lockart__chip" filter={url("chip")}>
        <circle cx="270" cy="160" r="24" fill="#ffffff" />
        <path
          d="M270 146 l11 4.5 v8 c0 7.5 -4.8 13 -11 15 c-6.2 -2 -11 -7.5 -11 -15 v-8 z"
          fill="#7c3aed"
        />
        <path
          d="M265 160 l3.6 3.6 l6.6 -7"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Key, bottom left of the lock */}
      <g
        className="wsd-lockart__chip wsd-lockart__chip--late"
        filter={url("chip")}
      >
        <rect x="62" y="198" width="50" height="50" rx="15" fill="#ffffff" />
        <circle
          cx="79"
          cy="223"
          r="7.5"
          fill="none"
          stroke="#7c3aed"
          strokeWidth="3.4"
        />
        <path
          d="M86 223 H100 M95 223 V229 M100 223 V228"
          fill="none"
          stroke="#7c3aed"
          strokeWidth="3.4"
          strokeLinecap="round"
        />
      </g>

      {/* Sparkles */}
      <g className="wsd-lockart__sparkles" fill="#ffffff">
        <path
          d="M62 40 l2.5 6.5 l6.5 2.5 l-6.5 2.5 l-2.5 6.5 l-2.5 -6.5 l-6.5 -2.5 l6.5 -2.5 z"
          fillOpacity="0.85"
        />
        <path
          d="M300 36 l1.8 4.7 l4.7 1.8 l-4.7 1.8 l-1.8 4.7 l-1.8 -4.7 l-4.7 -1.8 l4.7 -1.8 z"
          fillOpacity="0.7"
        />
        <path
          d="M326 270 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 l5 -2 z"
          fillOpacity="0.6"
        />
        <circle cx="36" cy="150" r="2.2" fillOpacity="0.6" />
        <circle cx="330" cy="168" r="1.8" fillOpacity="0.5" />
        <circle cx="120" cy="28" r="1.6" fillOpacity="0.5" />
      </g>
    </svg>
  );
}
