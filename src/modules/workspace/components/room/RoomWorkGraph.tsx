import { useEffect, useRef, useState } from "react";
import { IconButton } from "@mui/material";
import { FiCalendar, FiX } from "react-icons/fi";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import dayjs from "dayjs";

import { fetchRoomReport, type RoomReport } from "../../../../core/actions/reportAction";
import { apiMessage } from "../../../../shared/utils/apiMessage";
import RoomRangePicker, { type DayRange } from "./RoomRangePicker";
import RoomWorkCharts from "./RoomWorkCharts";

const RANGES = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
] as const;

type Preset = 7 | 30 | 90 | "custom";

const lastDays = (n: number): DayRange => ({
  from: dayjs().subtract(n - 1, "day").startOf("day"),
  to: dayjs().startOf("day"),
});

/** "12 Nov – 5 Dec", with the year only when it isn't this one. */
const rangeLabel = ({ from, to }: DayRange) => {
  const fmt = (d: dayjs.Dayjs) => d.format(d.year() === dayjs().year() ? "D MMM" : "D MMM YYYY");
  return from.isSame(to, "day") ? fmt(from) : `${fmt(from)} – ${fmt(to)}`;
};

type Props = { roomId: string; roomName: string; onClose: () => void };

/** The room's work: tasks worked and completed per day, and who did it. Takes the members' place while open. */
export default function RoomWorkGraph({ roomId, roomName, onClose }: Props) {
  const reduce = useReducedMotion();
  const [preset, setPreset] = useState<Preset>(7);
  const [range, setRange] = useState<DayRange>(() => lastDays(7));
  const [picking, setPicking] = useState(false);
  const headRef = useRef<HTMLElement>(null);

  // The calendar floats over the graph: a click outside it or Escape closes it.
  useEffect(() => {
    if (!picking) return;
    const away = (e: MouseEvent) => {
      if (!headRef.current?.contains(e.target as Node)) setPicking(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setPicking(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [picking]);
  const days = range.to.diff(range.from, "day") + 1;
  const fromKey = range.from.format("YYYY-MM-DD");
  const toKey = range.to.format("YYYY-MM-DD");
  const [report, setReport] = useState<RoomReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    fetchRoomReport({
      room_id: roomId,
      from: fromKey,
      to: toKey,
    })
      .then((r) => alive && setReport(r))
      .catch((e) => alive && setError(apiMessage(e, "Could not load the room's work")))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [roomId, fromKey, toKey]);

  const choose = (p: Preset) => {
    if (p === "custom") return setPicking((o) => !o);
    setPicking(false);
    setPreset(p);
    setRange(lastDays(p));
  };
  const span = preset === "custom" ? "the range before" : `previous ${days} days`;

  return (
    <motion.div
      className="rwg"
      initial={reduce ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
    >
        <header className="rwg__head" ref={headRef}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <h3 className="rwg__title">Work in {roomName}</h3>
            <p className="rwg__sub">Tasks from this room's board, by the day they were worked.</p>
          </div>
          <div className="rwg__ranges" role="tablist">
            {[...RANGES, { days: "custom" as const, label: "" }].map((r) => {
              const on = preset === r.days;
              return (
                <button
                  key={r.days}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  aria-expanded={r.days === "custom" ? picking : undefined}
                  className={`${on ? "is-active" : ""}${r.days === "custom" && picking ? " is-picking" : ""}`}
                  onClick={() => choose(r.days)}
                >
                  {on && (
                    <motion.span
                      layoutId="rwg-range-pill"
                      className="rwg__range-pill"
                      transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }}
                    />
                  )}
                  <span className="rwg__range-label">
                    {r.days === "custom" ? (
                      <>
                        <FiCalendar />
                        {preset === "custom" ? rangeLabel(range) : "Custom"}
                      </>
                    ) : (
                      r.label
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          <IconButton size="small" onClick={onClose} aria-label="Close graph" title="Back to the room" sx={{ color: "var(--text-muted)" }}>
            <FiX />
          </IconButton>

          <AnimatePresence initial={false}>
            {picking && (
              <motion.div
                key="picker"
                className="rwg__picker"
                initial={reduce ? false : { opacity: 0, y: -8, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduce ? undefined : { opacity: 0, y: -8, scale: 0.97 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
              >
                <RoomRangePicker
                  value={range}
                  onCancel={() => setPicking(false)}
                  onApply={(next) => {
                    setPreset("custom");
                    setRange(next);
                    setPicking(false);
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </header>

        {error ? (
          <p className="rwg__empty">{error}</p>
        ) : !report ? (
          <p className="rwg__empty">Loading…</p>
        ) : (
          <div className={`rwg__body${loading ? " is-loading" : ""}`}>
            <RoomWorkCharts
              report={report}
              days={days}
              span={span}
              rangeKey={`${fromKey}:${toKey}`}
              rangeText={rangeLabel(range)}
              reduce={!!reduce}
            />
          </div>
        )}
    </motion.div>
  );
}
