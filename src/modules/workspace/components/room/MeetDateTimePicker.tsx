import { useEffect, useMemo, useRef, useState } from "react";
import dayjs, { type Dayjs } from "dayjs";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { FiChevronDown, FiChevronLeft, FiChevronRight } from "react-icons/fi";

type Props = {
  value: Dayjs;
  onChange: (at: Dayjs) => void;
};

// One wheel row, in px; matches .meet-wheel__item.
const ROW = 34;

const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));
const PERIODS = ["AM", "PM"];

/**
 * The Meet panel's date and time picker: a violet summary of the pick, a
 * month bar (arrows, or click it for all twelve months), the month's days as
 * a swipeable strip, and an hour / minute / AM-PM scroll wheel.
 */
export default function MeetDateTimePicker({ value, onChange }: Props) {
  const reduceMotion = useReducedMotion();
  const stripRef = useRef<HTMLDivElement>(null);
  const today = dayjs().startOf("day");
  const thisMonth = today.startOf("month");
  // The month the strip shows, and the year the month grid shows while open.
  const [month, setMonth] = useState(() => value.startOf("month"));
  const [monthsOpen, setMonthsOpen] = useState(false);
  const [gridYear, setGridYear] = useState(() => value.year());

  // A time set from outside (a pasted invite) can land in another month: follow it.
  const valueMonth = value.format("YYYY-MM");
  useEffect(() => {
    setMonth((m) => (m.format("YYYY-MM") === valueMonth ? m : dayjs(`${valueMonth}-01`)));
  }, [valueMonth]);

  const days = useMemo(
    () => Array.from({ length: month.daysInMonth() }, (_, i) => month.date(i + 1)),
    [month]
  );

  const hour12 = value.hour() % 12 || 12;
  const minuteIndex = Math.round(value.minute() / 5) % 12;
  const pm = value.hour() >= 12;

  const setTime = (h12: number, minute: number, isPm: boolean) =>
    onChange(value.hour((h12 % 12) + (isPm ? 12 : 0)).minute(minute).second(0).millisecond(0));

  const pickDay = (day: Dayjs) => onChange(day.hour(value.hour()).minute(value.minute()).second(0).millisecond(0));

  // Show a month and move the pick into it: today in this month, else the 1st.
  const goToMonth = (m: Dayjs) => {
    const next = m.startOf("month");
    if (next.isBefore(thisMonth)) return;
    setMonth(next);
    setMonthsOpen(false);
    if (!value.isSame(next, "month")) pickDay(next.isSame(thisMonth) ? today : next);
  };

  // Keep the chosen day centred in the strip; also run when a new month's strip appears.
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
  useEffect(() => centre(true), [value.format("YYYY-MM-DD")]);

  const dayLabel = value.isSame(today, "day")
    ? "Today"
    : value.isSame(today.add(1, "day"), "day")
      ? "Tomorrow"
      : value.format("dddd");

  return (
    <div className="meet-pick">
      <div className="meet-pick__summary">
        <span className="meet-pick__date">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.b
              key={value.format("YYYY-MM-DD")}
              initial={reduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {value.format("D")}
            </motion.b>
          </AnimatePresence>
          <span>
            <small>{dayLabel}</small>
            {value.format("MMMM YYYY")}
          </span>
        </span>
        <span className="meet-pick__clock">
          {value.format("h:mm")}
          <small>{value.format("A")}</small>
        </span>
      </div>

      <div className="meet-pick__month">
        <button
          type="button"
          className="meet-pick__nav"
          onClick={() => (monthsOpen ? setGridYear((y) => y - 1) : goToMonth(month.subtract(1, "month")))}
          disabled={monthsOpen ? gridYear <= today.year() : !month.isAfter(thisMonth)}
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
                disabled={m.isBefore(thisMonth)}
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
              const active = day.isSame(value, "day");
              return (
                <button
                  key={day.valueOf()}
                  type="button"
                  disabled={day.isBefore(today)}
                  className={`meet-pick__day${active ? " is-active" : ""}`}
                  onClick={() => pickDay(day)}
                  aria-pressed={active}
                  aria-label={day.format("dddd D MMMM")}
                >
                  <small>{day.isSame(today, "day") ? "Today" : day.format("ddd")}</small>
                  <b>{day.format("D")}</b>
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="meet-wheels">
        <Wheel label="Hour" items={HOURS} index={hour12 - 1} onChange={(i) => setTime(i + 1, value.minute(), pm)} />
        <span className="meet-wheels__colon">:</span>
        <Wheel label="Minute" items={MINUTES} index={minuteIndex} onChange={(i) => setTime(hour12, i * 5, pm)} />
        <Wheel label="AM or PM" items={PERIODS} index={pm ? 1 : 0} onChange={(i) => setTime(hour12, value.minute(), i === 1)} />
      </div>
    </div>
  );
}

type WheelProps = {
  label: string;
  items: string[];
  index: number;
  onChange: (index: number) => void;
};

/** One snapping scroll column; the row in the centre band is the pick. */
function Wheel({ label, items, index, onChange }: WheelProps) {
  const ref = useRef<HTMLDivElement>(null);
  const settle = useRef<number | undefined>(undefined);

  // Follow outside changes, unless the wheel is already there.
  useEffect(() => {
    const el = ref.current;
    if (el && Math.abs(el.scrollTop - index * ROW) > ROW / 2) el.scrollTop = index * ROW;
  }, [index]);

  useEffect(() => () => window.clearTimeout(settle.current), []);

  // Once scrolling stops, take the row that landed in the band.
  const onScroll = () => {
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const i = Math.min(items.length - 1, Math.max(0, Math.round(el.scrollTop / ROW)));
      if (i !== index) onChange(i);
    }, 90);
  };

  return (
    <div
      className="meet-wheel"
      ref={ref}
      onScroll={onScroll}
      role="listbox"
      aria-label={label}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowDown" && index < items.length - 1) onChange(index + 1);
        if (e.key === "ArrowUp" && index > 0) onChange(index - 1);
      }}
    >
      {items.map((item, i) => (
        <div
          key={item}
          role="option"
          aria-selected={i === index}
          className={`meet-wheel__item${i === index ? " is-active" : ""}`}
          onClick={() => ref.current?.scrollTo({ top: i * ROW, behavior: "smooth" })}
        >
          {item}
        </div>
      ))}
    </div>
  );
}
