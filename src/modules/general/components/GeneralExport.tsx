import { useEffect, useRef, useState } from "react";
import dayjs, { type Dayjs } from "dayjs";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { FiCalendar, FiChevronDown, FiChevronLeft, FiDownload } from "react-icons/fi";

import { fetchUserReport, type ReportTask } from "../../../core/actions/reportAction";
import { useSnackbar } from "../../../contexts/SnackbarContext";
import RoomRangePicker, { type DayRange } from "../../workspace/components/room/RoomRangePicker";

type Preset = { key: string; label: string; range: () => DayRange };

const today = () => dayjs().startOf("day");

// Calendar weeks start on Monday, as on the boards.
const weekStart = (d: Dayjs) => d.subtract((d.day() + 6) % 7, "day");

const PRESETS: Preset[] = [
  { key: "7d", label: "Last 7 days", range: () => ({ from: today().subtract(6, "day"), to: today() }) },
  { key: "week", label: "This week", range: () => ({ from: weekStart(today()), to: today() }) },
  { key: "2w", label: "Last 2 weeks", range: () => ({ from: today().subtract(13, "day"), to: today() }) },
  { key: "month", label: "This month", range: () => ({ from: today().startOf("month"), to: today() }) },
  { key: "30d", label: "Last 30 days", range: () => ({ from: today().subtract(29, "day"), to: today() }) },
  {
    key: "lastmonth",
    label: "Last month",
    range: () => {
      const m = today().subtract(1, "month");
      return { from: m.startOf("month"), to: m.endOf("month").startOf("day") };
    },
  },
];

const label = ({ from, to }: DayRange) => {
  const fmt = (d: Dayjs) => d.format(d.year() === dayjs().year() ? "D MMM" : "D MMM YYYY");
  return from.isSame(to, "day") ? fmt(from) : `${fmt(from)} – ${fmt(to)}`;
};

type Props = { role: string; name: string };

/**
 * "Download Excel" on the General page: pick a period (or a custom range) and
 * get the viewer's own work in it — a summary, a day-by-day sheet and every task.
 */
export default function GeneralExport({ role, name }: Props) {
  const reduce = useReducedMotion();
  const { showSnackbar } = useSnackbar();
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [busy, setBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const [customRange, setCustomRange] = useState<DayRange>(() => PRESETS[0].range());

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const download = async (range: DayRange) => {
    setOpen(false);
    setBusy(true);
    try {
      const report = await fetchUserReport(role, {
        from: range.from.format("YYYY-MM-DD"),
        to: range.to.format("YYYY-MM-DD"),
        include: "tasks",
      });
      const { exportReportXlsx } = await import("../../settings/data/reportExport");
      await exportReportXlsx(
        { member: name, project: "All projects", from: range.from.toDate(), to: range.to.toDate() },
        report.totals,
        report.daily,
        [],
        (report.tasks ?? []) as ReportTask[],
        report.tasks_truncated === true
      );
      showSnackbar({
        message: `Downloaded ${report.totals.tasks_worked} task${report.totals.tasks_worked === 1 ? "" : "s"} (${report.totals.completed} completed) for ${label(range)}`,
        severity: "success",
      });
    } catch {
      showSnackbar({ message: "Could not download the Excel file", severity: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="gen-export" ref={boxRef}>
      <button
        type="button"
        className="gen-btn gen-btn--outline"
        disabled={busy}
        aria-expanded={open}
        onClick={() => {
          setCustom(false);
          setOpen((o) => !o);
        }}
      >
        <FiDownload size={16} />
        {busy ? "Preparing…" : "Download Excel"}
        <FiChevronDown size={14} className={`gen-export__chev${open ? " is-open" : ""}`} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            className={`gen-export__menu${custom ? " is-wide" : ""}`}
            initial={reduce ? false : { opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? undefined : { opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
          >
            {custom ? (
              <>
                <button type="button" className="gen-export__back" onClick={() => setCustom(false)}>
                  <FiChevronLeft /> Periods
                </button>
                <RoomRangePicker
                  value={customRange}
                  applyLabel="Download"
                  onCancel={() => setCustom(false)}
                  onApply={(range) => {
                    setCustomRange(range);
                    void download(range);
                  }}
                />
              </>
            ) : (
              <>
                <p className="gen-export__title">Your tasks for…</p>
                {PRESETS.map((p, i) => {
                  const range = p.range();
                  return (
                    <motion.button
                      key={p.key}
                      type="button"
                      className="gen-export__item"
                      onClick={() => void download(range)}
                      initial={reduce ? false : { opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.18, delay: reduce ? 0 : i * 0.03 }}
                    >
                      <span>{p.label}</span>
                      <small>{label(range)}</small>
                    </motion.button>
                  );
                })}
                <button type="button" className="gen-export__item gen-export__item--custom" onClick={() => setCustom(true)}>
                  <span>
                    <FiCalendar /> Custom range
                  </span>
                  <small>Pick dates</small>
                </button>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
