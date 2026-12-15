import dayjs from "dayjs";
import { AnimatePresence, motion } from "framer-motion";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { RoomReport } from "../../../../core/actions/reportAction";
import { AXIS_TICK, initials } from "../../../dashboard/components/overviewUtils";

// The app's violet ramp (theme.css), dark to light, plus reserved colours for
// blocked work and lanes outside the four statuses.
const DONE = "var(--chart-done)";
const PROGRESS = "var(--chart-progress)";
const PENDING = "var(--chart-pending)";
const BLOCKED = "#dc2626";
const OTHER = "#94a3b8";

// Fixed order, so a status keeps its colour whatever else is in the range.
const STATUS_ORDER = [
  { name: "Completed", color: DONE },
  { name: "In Progress", color: PROGRESS },
  { name: "Yet to Start", color: PENDING },
  { name: "Blocked", color: BLOCKED },
];
const PRIORITY_ORDER = [
  { name: "High", color: DONE },
  { name: "Medium", color: PROGRESS },
  { name: "Low", color: PENDING },
  { name: "None", color: OTHER },
];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Up or down against the window before, as "+12%" — nothing when there is no earlier work. */
const change = (now: number, before: number) => {
  if (!before) return null;
  const d = Math.round(((now - before) / before) * 100);
  return d === 0 ? null : { up: d > 0, text: `${d > 0 ? "+" : ""}${d}%` };
};

const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

type TipRow = { name?: string | number; value?: number | string; color?: string; payload?: { fill?: string; color?: string } };

/** One tooltip for every chart: a title, then a swatch, name and value per series. */
function ChartTip({
  active,
  payload,
  label,
  unit = "",
}: {
  active?: boolean;
  payload?: TipRow[];
  label?: string | number;
  unit?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rwg-tip">
      {label !== undefined && label !== "" && <div className="rwg-tip__title">{label}</div>}
      {payload.map((row) => (
        <div key={String(row.name)} className="rwg-tip__row">
          <i style={{ background: row.payload?.fill ?? row.color ?? row.payload?.color ?? "var(--chart-progress)" }} />
          <span>{row.name}</span>
          <b>
            {row.value}
            {unit}
          </b>
        </div>
      ))}
    </div>
  );
}

function Legend({ items }: { items: { name: string; color: string }[] }) {
  return (
    <div className="rwg-legend">
      {items.map((i) => (
        <span key={i.name}>
          <i style={{ background: i.color }} />
          {i.name}
        </span>
      ))}
    </div>
  );
}

/** A number that slides when it changes. */
function Rolling({ value, reduce }: { value: string | number; reduce: boolean }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={String(value)}
        initial={reduce ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduce ? undefined : { opacity: 0, y: -12 }}
        transition={{ duration: 0.25 }}
      >
        {value}
      </motion.span>
    </AnimatePresence>
  );
}

/** The completion ring in the third tile. */
function Ring({ value, reduce }: { value: number; reduce: boolean }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <svg className="rwg-ring" viewBox="0 0 56 56" aria-hidden="true">
      <circle cx="28" cy="28" r={r} className="rwg-ring__track" />
      <motion.circle
        cx="28"
        cy="28"
        r={r}
        className="rwg-ring__fill"
        strokeDasharray={c}
        initial={reduce ? false : { strokeDashoffset: c }}
        animate={{ strokeDashoffset: c * (1 - value / 100) }}
        transition={{ duration: 0.7, ease: "easeOut" }}
      />
    </svg>
  );
}

function Spark({ data, color, id }: { data: number[]; color: string; id: string }) {
  return (
    <div className="rwg-tile__spark" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data.map((v, i) => ({ i, v }))} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area type="monotone" dataKey="v" stroke={color} strokeWidth={2} fill={`url(#${id})`} dot={false} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

type Props = {
  report: RoomReport;
  /** Days in the range. */
  days: number;
  /** "previous 7 days" or "the range before", for the change lines. */
  span: string;
  /** Changes whenever the range does, to replay the chart animations. */
  rangeKey: string;
  rangeText: string;
  reduce: boolean;
};

/** Everything under the work graph's header: tiles, activity, status, priority, weekdays, rate, people. */
export default function RoomWorkCharts({ report, days, span, rangeKey, rangeText, reduce }: Props) {
  const t = report.totals;
  const daily = report.daily;
  const anim = { isAnimationActive: !reduce, animationDuration: 700 };

  // ── Tiles ────────────────────────────────────────────────────────────────
  const activeDays = daily.filter((d) => d.tasks_worked > 0).length;
  const busiest = daily.reduce<(typeof daily)[number] | null>(
    (best, d) => (d.tasks_worked > (best?.tasks_worked ?? 0) ? d : best),
    null
  );

  // ── Activity ─────────────────────────────────────────────────────────────
  const fmt = days > 7 ? "D MMM" : "ddd D";
  const activity = daily.map((d) => ({
    day: dayjs(d.date).format(fmt),
    Worked: d.tasks_worked,
    Completed: d.completed,
  }));

  // ── Status donut ─────────────────────────────────────────────────────────
  const known = new Set(STATUS_ORDER.map((s) => s.name));
  const statusCount = (name: string) => report.by_status.find((s) => s.name === name)?.count ?? 0;
  const otherCount = report.by_status.filter((s) => !known.has(s.name)).reduce((n, s) => n + s.count, 0);
  const statuses = [
    ...STATUS_ORDER.map((s) => ({ ...s, value: statusCount(s.name) })),
    { name: "Other lanes", color: OTHER, value: otherCount },
  ].filter((s) => s.value > 0);
  const statusTotal = statuses.reduce((n, s) => n + s.value, 0);

  // ── Priority ─────────────────────────────────────────────────────────────
  const priorities = PRIORITY_ORDER.map((p) => ({
    ...p,
    value: report.by_priority.find((x) => x.name === p.name)?.count ?? 0,
  })).filter((p) => p.value > 0 || p.name !== "None");
  const topPriority = Math.max(1, ...priorities.map((p) => p.value));

  // ── Weekdays: the average tasks worked on each day of the week ───────────
  const weekdays = WEEKDAYS.map((name, i) => {
    const same = daily.filter((d) => (dayjs(d.date).day() + 6) % 7 === i);
    const sum = same.reduce((n, d) => n + d.tasks_worked, 0);
    return { name, Average: same.length ? Math.round((sum / same.length) * 10) / 10 : 0 };
  });
  const topWeekday = Math.max(...weekdays.map((w) => w.Average));

  // ── Completion rate, only on days with work ──────────────────────────────
  const rate = daily.map((d) => ({
    day: dayjs(d.date).format(fmt),
    Rate: d.tasks_worked ? d.productivity : null,
  }));

  // ── People ───────────────────────────────────────────────────────────────
  const people = report.members
    .filter((m) => m.tasks_worked > 0)
    .sort((a, b) => b.tasks_worked - a.tasks_worked || b.completed - a.completed);
  const most = Math.max(1, ...people.map((m) => m.tasks_worked));

  const tiles = [
    {
      label: "Tasks worked",
      value: t.tasks_worked,
      delta: change(t.tasks_worked, report.previous.tasks_worked),
      spark: <Spark id="rwg-spark-worked" color={PENDING} data={daily.map((d) => d.tasks_worked)} />,
    },
    {
      label: "Completed",
      value: t.completed,
      delta: change(t.completed, report.previous.completed),
      spark: <Spark id="rwg-spark-done" color={DONE} data={daily.map((d) => d.completed)} />,
    },
    {
      label: "Completion rate",
      value: `${t.completion_rate}%`,
      note: `${t.in_progress} in progress · ${t.pending} not started`,
      ring: <Ring value={t.completion_rate} reduce={reduce} />,
    },
    {
      label: "Active days",
      value: `${activeDays}/${days}`,
      note: busiest ? `Busiest: ${dayjs(busiest.date).format("ddd D MMM")} (${busiest.tasks_worked})` : "No busy day yet",
    },
  ];

  const card = (i: number) => ({
    initial: reduce ? false : { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.3, delay: reduce ? 0 : i * 0.05, ease: "easeOut" as const },
  });

  return (
    <>
      <div className="rwg__tiles">
        {tiles.map((tile, i) => (
          <motion.div key={tile.label} className="rwg-tile" {...card(i)}>
            <div className="rwg-tile__main">
              <span className="rwg-tile__label">{tile.label}</span>
              <span className="rwg-tile__value">
                <Rolling value={tile.value} reduce={reduce} />
              </span>
              {"delta" in tile && tile.delta ? (
                <span className={`rwg-tile__delta${tile.delta.up ? " is-up" : " is-down"}`}>
                  {tile.delta.up ? "▲" : "▼"} {tile.delta.text.replace(/^[+-]/, "")} vs {span}
                </span>
              ) : (
                <span className="rwg-tile__note">{"note" in tile ? tile.note : `No change vs ${span}`}</span>
              )}
            </div>
            {"ring" in tile && tile.ring}
            {"spark" in tile && tile.spark}
          </motion.div>
        ))}
      </div>

      {t.tasks_worked === 0 ? (
        <div className="rwg-card rwg-card--empty">
          <p className="rwg__empty">No work logged on this room's tasks in {rangeText}.</p>
        </div>
      ) : (
        <>
          <motion.section className="rwg-card" {...card(4)}>
            <header className="rwg-card__head">
              <div>
                <h4>Activity</h4>
                <p>Tasks worked and completed each day</p>
              </div>
            </header>
            <Legend
              items={[
                { name: "Worked", color: PENDING },
                { name: "Completed", color: DONE },
              ]}
            />
            <div className="rwg-card__plot rwg-card__plot--tall">
              <ResponsiveContainer key={rangeKey} width="100%" height="100%">
                <AreaChart data={activity} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="rwg-worked" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={PENDING} stopOpacity={0.45} />
                      <stop offset="100%" stopColor={PENDING} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="rwg-done" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={DONE} stopOpacity={0.4} />
                      <stop offset="100%" stopColor={DONE} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--border-light)" />
                  <XAxis dataKey="day" tick={AXIS_TICK} axisLine={false} tickLine={false} minTickGap={14} />
                  <YAxis allowDecimals={false} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTip />} cursor={{ stroke: "var(--chart-progress)", strokeDasharray: "4 4" }} />
                  <Area type="monotone" dataKey="Worked" stroke={PENDING} strokeWidth={2} fill="url(#rwg-worked)" activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--bg-card)" }} {...anim} />
                  <Area type="monotone" dataKey="Completed" stroke={DONE} strokeWidth={2} fill="url(#rwg-done)" activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--bg-card)" }} {...anim} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </motion.section>

          <div className="rwg__grid">
            <motion.section className="rwg-card" {...card(5)}>
              <header className="rwg-card__head">
                <div>
                  <h4>Task status</h4>
                  <p>Where the worked tasks stand now</p>
                </div>
              </header>
              <div className="rwg-donut">
                <div className="rwg-donut__plot">
                  <ResponsiveContainer key={rangeKey} width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statuses}
                        dataKey="value"
                        nameKey="name"
                        innerRadius="68%"
                        outerRadius="100%"
                        paddingAngle={statuses.length > 1 ? 2 : 0}
                        cornerRadius={4}
                        stroke="var(--bg-card)"
                        strokeWidth={2}
                        startAngle={90}
                        endAngle={-270}
                        {...anim}
                      >
                        {statuses.map((s) => (
                          <Cell key={s.name} fill={s.color} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTip />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="rwg-donut__centre">
                    <b>{statusTotal}</b>
                    <span>tasks</span>
                  </div>
                </div>
                <ul className="rwg-donut__list">
                  {statuses.map((s) => (
                    <li key={s.name}>
                      <i style={{ background: s.color }} />
                      <span>{s.name}</span>
                      <b>{s.value}</b>
                      <small>{pct(s.value, statusTotal)}%</small>
                    </li>
                  ))}
                </ul>
              </div>
            </motion.section>

            <motion.section className="rwg-card" {...card(6)}>
              <header className="rwg-card__head">
                <div>
                  <h4>Priority</h4>
                  <p>How urgent the worked tasks were</p>
                </div>
              </header>
              <div className="rwg-bars">
                {priorities.map((p) => (
                  <div key={p.name} className="rwg-bars__row">
                    <span className="rwg-bars__name">{p.name}</span>
                    <span className="rwg-bars__track" title={`${p.name}: ${p.value}`}>
                      <motion.span
                        style={{ background: p.color }}
                        initial={reduce ? false : { width: 0 }}
                        animate={{ width: `${p.value ? Math.max(2, (p.value / topPriority) * 100) : 0}%` }}
                        transition={{ duration: 0.6, ease: "easeOut" }}
                      />
                    </span>
                    <b className="rwg-bars__value">{p.value}</b>
                  </div>
                ))}
              </div>
            </motion.section>

            <motion.section className="rwg-card" {...card(7)}>
              <header className="rwg-card__head">
                <div>
                  <h4>Busiest weekdays</h4>
                  <p>Average tasks worked on each day of the week</p>
                </div>
              </header>
              <div className="rwg-card__plot">
                <ResponsiveContainer key={rangeKey} width="100%" height="100%">
                  <BarChart data={weekdays} margin={{ top: 8, right: 4, left: -22, bottom: 0 }} barCategoryGap="22%">
                    <CartesianGrid vertical={false} stroke="var(--border-light)" />
                    <XAxis dataKey="name" tick={AXIS_TICK} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                    <Tooltip content={<ChartTip />} cursor={{ fill: "rgba(124, 58, 237, 0.06)" }} />
                    <Bar dataKey="Average" radius={[4, 4, 0, 0]} {...anim}>
                      {weekdays.map((w) => (
                        <Cell key={w.name} fill={w.Average === topWeekday && topWeekday > 0 ? DONE : PENDING} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </motion.section>

            <motion.section className="rwg-card" {...card(8)}>
              <header className="rwg-card__head">
                <div>
                  <h4>Completion rate</h4>
                  <p>Share of each day's tasks that got completed</p>
                </div>
              </header>
              <div className="rwg-card__plot">
                <ResponsiveContainer key={rangeKey} width="100%" height="100%">
                  <LineChart data={rate} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="var(--border-light)" />
                    <XAxis dataKey="day" tick={AXIS_TICK} axisLine={false} tickLine={false} minTickGap={14} />
                    <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={(v) => `${v}%`} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                    <Tooltip content={<ChartTip unit="%" />} cursor={{ stroke: "var(--chart-progress)", strokeDasharray: "4 4" }} />
                    <Line
                      type="monotone"
                      dataKey="Rate"
                      stroke={PROGRESS}
                      strokeWidth={2}
                      connectNulls
                      dot={days <= 31 ? { r: 3, fill: PROGRESS, strokeWidth: 0 } : false}
                      activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--bg-card)" }}
                      {...anim}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </motion.section>
          </div>

          {people.length > 0 && (
            <motion.section className="rwg-card" {...card(9)}>
              <header className="rwg-card__head">
                <div>
                  <h4>Who worked</h4>
                  <p>Each person's tasks in this room, by where they stand</p>
                </div>
              </header>
              <Legend
                items={[
                  { name: "Completed", color: DONE },
                  { name: "In progress", color: PROGRESS },
                  { name: "Not started", color: PENDING },
                ]}
              />
              <div className="rwg-people">
                {people.map((m) => {
                  const parts = [
                    { key: "done", n: m.completed, color: DONE, label: "completed" },
                    { key: "doing", n: m.in_progress, color: PROGRESS, label: "in progress" },
                    { key: "todo", n: m.pending, color: PENDING, label: "not started" },
                  ].filter((p) => p.n > 0);
                  return (
                    <div key={m.user.id} className="rwg-people__row">
                      <span className="rwg-people__avatar">{initials(m.user.fullName || "?")}</span>
                      <div className="rwg-people__main">
                        <div className="rwg-people__top">
                          <span className="rwg-people__name">{m.user.fullName || "Someone"}</span>
                          <span className="rwg-people__meta">
                            <b>{m.completed}</b>/{m.tasks_worked} done · {m.completion_rate}%
                          </span>
                        </div>
                        <motion.span
                          className="rwg-people__bar"
                          initial={reduce ? false : { width: 0 }}
                          animate={{ width: `${Math.max(4, (m.tasks_worked / most) * 100)}%` }}
                          transition={{ duration: 0.6, ease: "easeOut" }}
                        >
                          {parts.map((p) => (
                            <span
                              key={p.key}
                              style={{ flexGrow: p.n, background: p.color }}
                              title={`${p.n} ${p.label}`}
                            />
                          ))}
                        </motion.span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.section>
          )}
        </>
      )}
    </>
  );
}
