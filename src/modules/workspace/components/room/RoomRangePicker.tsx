import { useEffect, useMemo, useRef, useState } from "react";
import dayjs, { type Dayjs } from "dayjs";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { FiArrowRight, FiChevronDown, FiChevronLeft, FiChevronRight } from "react-icons/fi";

export type DayRange = { from: Dayjs; to: Dayjs };

type Props = {
  value: DayRange;
  onApply: (range: DayRange) => void;
  onCancel: () => void;
  /** The apply button's text. */
  applyLabel?: string;
};

// The report API's longest window.
const MAX_DAYS = 366;

/**
 * The work graph's custom range, in the Meet picker's look: a violet summary
 * of From → To (click either end to change it), a month bar with a month grid,
 * and the month's days as a strip. Only past days and today can be picked.
 */
export default function RoomRangePicker({ value, onApply, onCancel, applyLabel = "Show" }: Props) {
  const reduceMotion = useReducedMotion();
  const stripRef = useRef<HTMLDivElement>(null);
  const today = dayjs().startOf("day");
  const thisMonth = today.startOf("month");

  const [from, setFrom] = useState(value.from.startOf("day"));
  const [to, setTo] = useState(value.to.startOf("day"));
  // Which end the next click on a day sets.
  const [editing, setEditing] = useState<"from" | "to">("from");
  const [month, setMonth] = useState(() => value.from.startOf("month"));
  const [monthsOpen, setMonthsOpen] = useState(false);
  const [gridYear, setGridYear] = useState(() => value.from.year());

  const days = useMemo(
    () => Array.from({ length: month.daysInMonth() }, (_, i) => month.date(i + 1)),
    [month]
  );
  const length = to.diff(from, "day") + 1;
  const tooLong = length > MAX_DAYS;

  const pickDay = (day: Dayjs) => {
    if (editing === "from") {
      setFrom(day);
      if (day.isAfter(to)) setTo(day);
      setEditing("to");
    } else if (day.isBefore(from)) {
      // Before the start: it becomes the new start, and the end is still to pick.
      setFrom(day);
    } else {
      setTo(day);
      setEditing("from");
    }
  };

  // The strip's arrows: the end being edited moves a day, and the other end
  // is pushed along if it would cross. Never past today.
  const nudge = (delta: number) => {
    if (editing === "from") {
      const next = from.add(delta, "day");
      if (next.isAfter(today)) return;
      setFrom(next);
      if (next.isAfter(to)) setTo(next);
      setMonth(next.startOf("month"));
    } else {
      const next = to.add(delta, "day");
      if (next.isAfter(today)) return;
      setTo(next);
      if (next.isBefore(from)) setFrom(next);
      setMonth(next.startOf("month"));
    }
  };

  const goToMonth = (m: Dayjs) => {
    const next = m.startOf("month");
    if (next.isAfter(thisMonth)) return;
    setMonth(next);
    setMonthsOpen(false);
  };

  // Clicking an end shows its month.
  const edit = (end: "from" | "to") => {
    setEditing(end);
    setMonthsOpen(false);
    setMonth((end === "from" ? from : to).startOf("month"));
  };

  // Bring the end being edited (or the first in-range day) into view.
  const centre = (smooth: boolean) => {
    const strip = stripRef.current;
    const el =
      strip?.querySelector<HTMLElement>(`[data-day="${(editing === "from" ? from : to).format("YYYY-MM-DD")}"]`) ??
      strip?.querySelector<HTMLElement>(".is-active, .is-between");
    if (!strip || !el) return;
    strip.scrollTo({
      left: el.offsetLeft - strip.clientWidth / 2 + el.clientWidth / 2,
      behavior: smooth && !reduceMotion ? "smooth" : "auto",
    });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => centre(true), [editing, from.valueOf(), to.valueOf()]);

  const end = (which: "from" | "to", d: Dayjs) => (
    <button
      type="button"
      className={`rwg-pick__end${editing === which ? " is-editing" : ""}`}
      onClick={() => edit(which)}
      aria-pressed={editing === which}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.b
          key={d.format("YYYY-MM-DD")}
          initial={reduceMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? undefined : { opacity: 0, y: -10 }}
          transition={{ duration: 0.2 }}
        >
          {d.format("D")}
        </motion.b>
      </AnimatePresence>
      <span>
        <small>{which === "from" ? "From" : "To"}</small>
        {d.format("ddd, MMM YYYY")}
      </span>
    </button>
  );

  return (
    <div className="meet-pick rwg-pick">
      <div className="meet-pick__summary">
        {end("from", from)}
        <FiArrowRight className="rwg-pick__arrow" />
        {end("to", to)}
      </div>

      <div className="meet-pick__month">
        <button
          type="button"
          className="meet-pick__nav"
          onClick={() => (monthsOpen ? setGridYear((y) => y - 1) : goToMonth(month.subtract(1, "month")))}
          aria-label={monthsOpen ? "Previous year" : "Previous month"}
        >
          <FiChevronLeft />
        </button>
        <button
          type="button"
          className={`meet-pick__month-label${monthsOpen ? " is-open" : ""}`}
          onClick={() => {
            setGridYear(month.year());
            setMonthsOpen((o) => !o);
          }}
          aria-expanded={monthsOpen}
        >
          {monthsOpen ? gridYear : month.format("MMMM YYYY")}
          <FiChevronDown />
        </button>
        <button
          type="button"
          className="meet-pick__nav"
          onClick={() => (monthsOpen ? setGridYear((y) => y + 1) : goToMonth(month.add(1, "month")))}
          disabled={monthsOpen ? gridYear >= today.year() : !month.isBefore(thisMonth)}
          aria-label={monthsOpen ? "Next year" : "Next month"}
        >
          <FiChevronRight />
        </button>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {monthsOpen ? (
          <motion.div
            key="months"
            className="meet-pick__months"
            initial={reduceMotion ? false : { opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.18 }}
          >
            {Array.from({ length: 12 }, (_, i) => dayjs().year(gridYear).month(i).startOf("month")).map((m) => (
              <button
                key={m.month()}
                type="button"
                disabled={m.isAfter(thisMonth)}
                className={[m.isSame(month, "month") && "is-active", m.isSame(thisMonth, "month") && "is-current"]
                  .filter(Boolean)
                  .join(" ") || undefined}
                onClick={() => goToMonth(m)}
              >
                {m.format("MMM")}
              </button>
            ))}
          </motion.div>
        ) : (
          <motion.div
            key="days"
            className="meet-day-pick__days"
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <button
              type="button"
              className="meet-pick__nav"
              onClick={() => nudge(-1)}
              aria-label={editing === "from" ? "Start a day earlier" : "End a day earlier"}
            >
              <FiChevronLeft />
            </button>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={month.format("YYYY-MM")}
                className="meet-pick__strip"
                ref={stripRef}
                initial={reduceMotion ? false : { opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, x: -16 }}
                transition={{ duration: 0.18 }}
                onAnimationStart={() => centre(false)}
              >
                {days.map((day) => {
                  const edge = day.isSame(from, "day") || day.isSame(to, "day");
                  const between = day.isAfter(from, "day") && day.isBefore(to, "day");
                  return (
                    <button
                      key={day.valueOf()}
                      type="button"
                      data-day={day.format("YYYY-MM-DD")}
                      disabled={day.isAfter(today)}
                      className={`meet-pick__day${edge ? " is-active" : between ? " is-between" : ""}`}
                      onClick={() => pickDay(day)}
                      aria-pressed={edge || between}
                      aria-label={day.format("dddd D MMMM")}
                    >
                      <small>{day.isSame(today, "day") ? "Today" : day.format("ddd")}</small>
                      <b>{day.format("D")}</b>
                    </button>
                  );
                })}
              </motion.div>
            </AnimatePresence>
            <button
              type="button"
              className="meet-pick__nav"
              onClick={() => nudge(1)}
              disabled={!(editing === "from" ? from : to).isBefore(today)}
              aria-label={editing === "from" ? "Start a day later" : "End a day later"}
            >
              <FiChevronRight />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="rwg-pick__foot">
        <span className={`rwg-pick__count${tooLong ? " is-error" : ""}`}>
          {tooLong ? `Pick ${MAX_DAYS} days or fewer` : `${length} day${length === 1 ? "" : "s"}`}
        </span>
        <button type="button" className="rwg-pick__btn" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="rwg-pick__btn rwg-pick__btn--go"
          disabled={tooLong}
          onClick={() => onApply({ from, to })}
        >
          {applyLabel}
        </button>
      </div>
    </div>
  );
}
