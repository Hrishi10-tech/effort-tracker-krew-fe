import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from "recharts";
import {
  FiActivity,
  FiCheckCircle,
  FiClipboard,
  FiClock,
  FiLoader,
  FiPauseCircle,
} from "react-icons/fi";

import {
  fetchRecentActivity,
  fetchTaskCompletionTrend,
  fetchTeamPerformance,
  fetchUpcomingDeadlines,
  fetfchTaskCount,
  type ActivityItem,
  type DeadlineItem,
  type TeamMemberStats,
} from "../../../core/actions/spAction";
import RxSpinner from "../../../presentation/RxSpinner";

type Counts = {
  totalTasks: number;
  yetToStart: number;
  inProgress: number;
  completed: number;
  totalHours: string;
};

const NO_COUNTS: Counts = {
  totalTasks: 0,
  yetToStart: 0,
  inProgress: 0,
  completed: 0,
  totalHours: "00:00",
};

const TEAM_PREVIEW = 6;

const TOOLTIP_STYLE = {
  background: "var(--bg-card)",
  border: "1px solid var(--border-light)",
  borderRadius: 10,
  fontSize: 12,
  color: "var(--text-primary)",
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

const timeAgo = (iso: string) => {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(mins)) return "";
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  if (mins < 1440) return `${Math.round(mins / 60)}h`;
  return `${Math.round(mins / 1440)}d`;
};

const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

function Card({
  title,
  aside,
  className = "",
  children,
}: {
  title: string;
  aside?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`dso-card ${className}`}>
      <header className="dso-card__head">
        <h3>{title}</h3>
        {aside}
      </header>
      {children}
    </section>
  );
}

const Empty = ({ text }: { text: string }) => <p className="dso-empty">{text}</p>;

const Loading = () => (
  <div className="dso-loading">
    <RxSpinner size={56} fullscreen={false} />
  </div>
);

type Section = "counts" | "trend" | "activity" | "deadlines" | "team";

/** The manager Overview: counts, status split, trend, activity, deadlines, team. */
export default function DashboardOverview({ role, userId }: { role: string; userId: string }) {
  const [counts, setCounts] = useState<Counts>(NO_COUNTS);
  const [trend, setTrend] = useState<{ month: string; completed: number }[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [deadlines, setDeadlines] = useState<DeadlineItem[]>([]);
  const [team, setTeam] = useState<TeamMemberStats[]>([]);
  const [showAllTeam, setShowAllTeam] = useState(false);
  // Each card waits only on its own request.
  const [pending, setPending] = useState<Set<Section>>(
    () => new Set<Section>(["counts", "trend", "activity", "deadlines", "team"])
  );
  const waiting = (s: Section) => pending.has(s);

  useEffect(() => {
    let alive = true;
    const load = <T,>(section: Section, request: Promise<T>, set: (v: T) => void) =>
      request
        .then((v) => {
          if (alive) set(v);
        })
        .catch(() => undefined)
        .finally(() => {
          if (alive)
            setPending((p) => {
              const next = new Set(p);
              next.delete(section);
              return next;
            });
        });
    const today = new Date().toISOString().split("T")[0];
    void load("counts", fetfchTaskCount(today, role, Number(userId)), (res) => {
      if (res?.data) setCounts({ ...NO_COUNTS, ...res.data });
    });
    void load("trend", fetchTaskCompletionTrend(), setTrend);
    void load("activity", fetchRecentActivity(), setActivity);
    void load("deadlines", fetchUpcomingDeadlines(), setDeadlines);
    void load("team", fetchTeamPerformance(), setTeam);
    return () => {
      alive = false;
    };
  }, [role, userId]);

  const status = [
    { key: "done", label: "Completed", value: counts.completed, color: "var(--chart-done)" },
    { key: "prog", label: "In progress", value: counts.inProgress, color: "var(--chart-progress)" },
    { key: "todo", label: "Yet to start", value: counts.yetToStart, color: "var(--chart-pending)" },
  ];

  const tiles = [
    { label: "Total", value: counts.totalTasks, icon: <FiClipboard />, tone: "violet" },
    { label: "Yet to start", value: counts.yetToStart, icon: <FiPauseCircle />, tone: "amber" },
    { label: "In progress", value: counts.inProgress, icon: <FiLoader />, tone: "blue" },
    { label: "Completed", value: counts.completed, icon: <FiCheckCircle />, tone: "green" },
    { label: "Hours", value: counts.totalHours, icon: <FiClock />, tone: "pink" },
  ];

  const recentMonths = trend.slice(-6);
  const ranked = useMemo(
    () =>
      [...team].sort(
        (a, b) =>
          b.efficiency - a.efficiency ||
          b.completed + b.inProgress + b.yetToStart - (a.completed + a.inProgress + a.yetToStart)
      ),
    [team]
  );
  const shownTeam = showAllTeam ? ranked : ranked.slice(0, TEAM_PREVIEW);

  return (
    <div className="dso">
      <div className="dso-tiles">
        {tiles.map((t) => (
          <div key={t.label} className={`dso-tile dso-tile--${t.tone}`}>
            <span className="dso-tile__icon">{t.icon}</span>
            <div>
              <p className="dso-tile__value">
                {waiting("counts") ? <span className="dso-tile__skeleton" /> : t.value}
              </p>
              <p className="dso-tile__label">{t.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="dso-grid">
        <Card title="Task status">
          {waiting("counts") ? (
            <Loading />
          ) : counts.totalTasks ? (
            <div className="dso-status">
              <div className="dso-status__chart">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={status}
                      dataKey="value"
                      nameKey="label"
                      innerRadius="68%"
                      outerRadius="100%"
                      paddingAngle={2}
                      stroke="none"
                    >
                      {status.map((s) => (
                        <Cell key={s.key} fill={s.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="dso-status__center">
                  <strong>{counts.totalTasks}</strong>
                  <span>tasks</span>
                </div>
              </div>
              <ul className="dso-legend">
                {status.map((s) => (
                  <li key={s.key}>
                    <span className="dso-dot" style={{ background: s.color }} />
                    <span className="dso-legend__label">{s.label}</span>
                    <span className="dso-legend__value">{pct(s.value, counts.totalTasks)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <Empty text="No tasks yet" />
          )}
        </Card>

        <Card title="Completed per month">
          {waiting("trend") ? (
            <Loading />
          ) : recentMonths.length ? (
            <div className="dso-trend">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={recentMonths} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                  <XAxis
                    dataKey="month"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "var(--text-faint)", fontSize: 12 }}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--bg-hover)" }}
                    contentStyle={TOOLTIP_STYLE}
                  />
                  <Bar dataKey="completed" name="Completed" fill="var(--chart-trend)" radius={[8, 8, 8, 8]} maxBarSize={34} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty text="Nothing completed yet" />
          )}
        </Card>

        <Card title="Recent activity" aside={<FiActivity className="dso-card__icon" />}>
          {waiting("activity") ? (
            <Loading />
          ) : activity.length ? (
            <ul className="dso-feed">
              {activity.map((a, i) => (
                <li key={`${a.time}-${i}`}>
                  <span className="dso-avatar">{initials(a.user)}</span>
                  <p className="dso-feed__text">
                    <b>{a.user}</b> {a.action} <span title={a.task}>{a.task}</span>
                  </p>
                  <time className="dso-feed__time">{timeAgo(a.time)}</time>
                </li>
              ))}
            </ul>
          ) : (
            <Empty text="No activity yet" />
          )}
        </Card>

        <Card title="Upcoming deadlines">
          {waiting("deadlines") ? (
            <Loading />
          ) : deadlines.length ? (
            <ul className="dso-deadlines">
              {deadlines.map((d, i) => (
                <li key={`${d.task}-${i}`}>
                  <div className="dso-deadlines__main">
                    <p title={d.task}>{d.task}</p>
                    <span>{d.project}</span>
                  </div>
                  <span
                    className={`dso-pill ${
                      d.daysLeft <= 1 ? "dso-pill--red" : d.daysLeft <= 3 ? "dso-pill--amber" : ""
                    }`}
                  >
                    {d.daysLeft <= 0 ? "Today" : `${d.daysLeft}d`}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty text="No upcoming deadlines" />
          )}
        </Card>
      </div>

      <Card
        title="Team performance"
        className="dso-team"
        aside={
          ranked.length > TEAM_PREVIEW && (
            <button type="button" className="dso-link" onClick={() => setShowAllTeam((v) => !v)}>
              {showAllTeam ? "Show less" : `View all ${ranked.length}`}
            </button>
          )
        }
      >
        {waiting("team") ? (
          <Loading />
        ) : shownTeam.length ? (
          <ul className="dso-team__list">
            {shownTeam.map((m) => {
              const total = m.completed + m.inProgress + m.yetToStart;
              return (
                <li key={m.userId}>
                  <span className="dso-avatar">{initials(m.name)}</span>
                  <div className="dso-team__who">
                    <p>{m.name}</p>
                    <span>
                      {total} tasks · {m.totalHours}h
                    </span>
                  </div>
                  <div
                    className="dso-team__bar"
                    title={`${m.completed} done · ${m.inProgress} in progress · ${m.yetToStart} to start`}
                  >
                    <span style={{ width: `${pct(m.completed, total)}%`, background: "var(--chart-done)" }} />
                    <span style={{ width: `${pct(m.inProgress, total)}%`, background: "var(--chart-progress)" }} />
                    <span style={{ width: `${pct(m.yetToStart, total)}%`, background: "var(--chart-pending)" }} />
                  </div>
                  <strong className="dso-team__score">{m.efficiency}%</strong>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty text="No team members yet" />
        )}
      </Card>
    </div>
  );
}
