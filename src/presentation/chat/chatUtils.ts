import dayjs from "dayjs";

export const initialsOf = (name: string | null | undefined) =>
  (name ?? "")
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

/** "10:42" today, "Mon" this week, "12 Dec" before that. */
export const shortTime = (iso: string) => {
  const d = dayjs(iso);
  if (d.isSame(dayjs(), "day")) return d.format("HH:mm");
  if (d.isAfter(dayjs().subtract(6, "day"), "day")) return d.format("ddd");
  return d.format("D MMM");
};

export const dayLabel = (iso: string) => {
  const d = dayjs(iso);
  if (d.isSame(dayjs(), "day")) return "Today";
  if (d.isSame(dayjs().subtract(1, "day"), "day")) return "Yesterday";
  return d.format("dddd, D MMM YYYY");
};

export const ROLE_NAMES: Record<string, string> = {
  SP: "Super Admin",
  AM: "Account Manager",
  USER: "Team Member",
  DEVLOPER: "Developer",
};
