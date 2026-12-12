export const TOOLTIP_STYLE = {
  background: "var(--bg-card)",
  border: "1px solid var(--border-light)",
  borderRadius: 10,
  fontSize: 12,
  color: "var(--text-primary)",
};

export const AXIS_TICK = { fill: "var(--text-faint)", fontSize: 12 };

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

export const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

/** "12:30" or "12.5" -> hours as a number. */
export const toHours = (v: string | number | undefined) => {
  if (typeof v === "number") return v;
  if (!v) return 0;
  if (v.includes(":")) {
    const [h, m] = v.split(":").map(Number);
    return (h || 0) + (m || 0) / 60;
  }
  return Number(v) || 0;
};
