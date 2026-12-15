import { useEffect, useMemo, useRef, useState } from "react";
import dayjs, { type Dayjs } from "dayjs";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { FiChevronDown, FiChevronLeft, FiChevronRight } from "react-icons/fi";

type Props = {
  value: Dayjs;
  /** Confirm pressed: the day to show. */
  onConfirm: (day: Dayjs) => void;
  onCancel: () => void;
};

/**
 * One day, in the Meet picker's look: a violet summary of the pick, a month
 * bar (arrows, or click it for all twelve months) and the month's days as a
 * strip with its own arrows (a day back or on). Everything moves a draft;
 * nothing is applied until Confirm.
 */
export default function MeetDayPicker({ value, onConfirm, onCancel }: Props) {
  const reduceMotion = useReducedMotion();
  const stripRef = useRef<HTMLDivElement>(null);
  const today = dayjs().startOf("day");
  const [draft, setDraft] = useState(() => value.startOf("day"));
  const [month, setMonth] = useState(() => value.startOf("month"));
  const [monthsOpen, setMonthsOpen] = useState(false);
  const [gridYear, setGridYear] = useState(() => value.year());

  const days = useMemo(
    () => Array.from({ length: month.daysInMonth() }, (_, i) => month.date(i + 1)),
    [month]
  );

  // The draft moves; the strip follows it into its month.
  const pick = (day: Dayjs) => {
    setDraft(day);
    if (!day.isSame(month, "month")) setMonth(day.startOf("month"));
  };

  // The draft's day number in another month, e.g. 31 Jan → 28 Feb.
  const inMonth = (m: Dayjs) => m.date(Math.min(draft.date(), m.daysInMonth()));

  const goToMonth = (m: Dayjs) => {
    setMonthsOpen(false);
    pick(inMonth(m.startOf("month")));
  };

  // In the month grid the arrows move a whole year, and the draft goes with it.
  const shiftYear = (delta: number) => {
    const next = month.add(delta, "year");
    setGridYear(next.year());
    pick(inMonth(next));
  };

  // Bring the draft day into view; also run when a new month's strip appears.
  const centre = (smooth: boolean) => {
    const strip = stripRef.current;
    const el = strip?.querySelector<HTMLElement>(".is-active");
    if (!strip || !el) return;
    strip.scrollTo({
      left: el.offsetLeft - strip.clientWidth / 2 + el.clientWidth / 2,
      behavior: smooth && !reduceMotion ? "smooth" : "auto",
    });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => centre(true), [draft.format("YYYY-MM-DD")]);

  const dayLabel = draft.isSame(today, "day")
    ? "Today"
    : draft.isSame(today.subtract(1, "day"), "day")
      ? "Yesterday"
      : draft.isSame(today.add(1, "day"), "day")
        ? "Tomorrow"
        : draft.format("dddd");

  return (
    <div className="meet-pick meet-day-pick">
      <div className="meet-pick__summary">
        <span className="meet-pick__date">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.b
              key={draft.format("YYYY-MM-DD")}
              initial={reduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {draft.format("D")}
            </motion.b>
          </AnimatePresence>
          <span>
            <small>{dayLabel}</small>
            {draft.format("MMMM YYYY")}
          </span>
        </span>
        <button
          type="button"
          className="meet-day-pick__today"
          disabled={draft.isSame(today, "day")}
          onClick={() => pick(today)}
        >
          Today
        </button>
      </div>

      <div className="meet-pick__month">
        <button
          type="button"
          className="meet-pick__nav"
          onClick={() => (monthsOpen ? shiftYear(-1) : goToMonth(month.subtract(1, "month")))}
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
          onClick={() => (monthsOpen ? shiftYear(1) : goToMonth(month.add(1, "month")))}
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
                className={[m.isSame(month, "month") && "is-active", m.isSame(today, "month") && "is-current"]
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
              onClick={() => pick(draft.subtract(1, "day"))}
              aria-label="Previous day"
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
                  const active = day.isSame(draft, "day");
                  return (
                    <button
                      key={day.valueOf()}
                      type="button"
                      className={`meet-pick__day${active ? " is-active" : ""}`}
                      onClick={() => pick(day)}
                      aria-pressed={active}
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
              onClick={() => pick(draft.add(1, "day"))}
              aria-label="Next day"
            >
              <FiChevronRight />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="rwg-pick__foot">
        <span className="rwg-pick__count">{draft.format("ddd, D MMM YYYY")}</span>
        <button type="button" className="rwg-pick__btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="rwg-pick__btn rwg-pick__btn--go" onClick={() => onConfirm(draft)}>
          Confirm
        </button>
      </div>
    </div>
  );
}
