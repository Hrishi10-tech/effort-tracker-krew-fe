import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Funnel,
  FunnelChart,
  LabelList,
  Pie,
  PieChart,
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { FiActivity, FiTrendingDown, FiTrendingUp } from "react-icons/fi";

import type { ActivityItem, TasksByProject } from "../../../core/actions/spAction";
import { Card, Empty, Loading } from "./overviewParts";
import { AXIS_TICK, TOOLTIP_STYLE, initials, pct } from "./overviewUtils";

// The overview cards SP, AM and a person's own dashboard share.

export type StatusCounts = { totalTasks: number; yetToStart: number; inProgress: number; completed: number };

const timeAgo = (iso: string) => {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(mins)) return "";
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  if (mins < 1440) return `${Math.round(mins / 60)}h`;
  return `${Math.round(mins / 1440)}d`;
};

export function CompletionTrendCard({
  trend,
  waiting,
  className = "dso-span-2",
}: {
  trend: { month: string; completed: number }[];
  waiting: boolean;
  className?: string;
}) {
  const months = trend.slice(-12);
  const last = months[months.length - 1]?.completed ?? 0;
  const prev = months[months.length - 2]?.completed ?? 0;
  const delta = prev ? Math.round(((last - prev) / prev) * 100) : null;

  return (
    <Card
      title="Completion trend"
      className={className}
      aside={
        delta !== null && (
          <span className={`dso-delta ${delta >= 0 ? "dso-delta--up" : "dso-delta--down"}`}>
            {delta >= 0 ? <FiTrendingUp /> : <FiTrendingDown />}
            {Math.abs(delta)}% vs last month
          </span>
        )
      }
    >
      {waiting ? (
        <Loading />
      ) : months.length ? (
        <div className="dso-chart dso-chart--tall">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={months} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="spTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-trend)" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="var(--chart-trend)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--border-table)" />
              <XAxis dataKey="month" axisLine={false} tickLine={false} tick={AXIS_TICK} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={AXIS_TICK} />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                cursor={{ stroke: "var(--text-faint)", strokeDasharray: "3 3" }}
              />
              <Area
                type="monotone"
                dataKey="completed"
                name="Completed"
                stroke="var(--chart-trend)"
                strokeWidth={2}
                fill="url(#spTrendFill)"
                dot={{ r: 3, strokeWidth: 2, fill: "var(--bg-card)" }}
                activeDot={{ r: 5 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <Empty text="Nothing completed yet" />
      )}
    </Card>
  );
}

export function CompletionRateCard({ counts, waiting }: { counts: StatusCounts; waiting: boolean }) {
  const completionRate = pct(counts.completed, counts.totalTasks);
  // Concentric rings, innermost first: each is a status's share of all tasks.
  const rings = [
    { key: "todo", label: "Yet to start", count: counts.yetToStart, fill: "var(--chart-pending)", swatch: "var(--chart-pending)" },
    { key: "prog", label: "In progress", count: counts.inProgress, fill: "var(--chart-progress)", swatch: "var(--chart-progress)" },
    { key: "done", label: "Completed", count: counts.completed, fill: "url(#spDoneRing)", swatch: "var(--chart-done)" },
  ].map((r) => ({ ...r, value: pct(r.count, counts.totalTasks) }));

  return (
    <Card
      title="Completion rate"
      aside={
        !waiting &&
        counts.totalTasks > 0 && (
          <span className={`dso-delta ${completionRate >= 50 ? "dso-delta--up" : "dso-delta--down"}`}>
            {completionRate >= 50 ? <FiTrendingUp /> : <FiTrendingDown />}
            {completionRate >= 50 ? "On track" : "Behind"}
          </span>
        )
      }
    >
      {waiting ? (
        <Loading />
      ) : counts.totalTasks ? (
        <>
          <div className="dso-rings">
            <ResponsiveContainer width="100%" height="100%">
              <RadialBarChart
                data={rings}
                innerRadius="42%"
                outerRadius="100%"
                barSize={14}
                startAngle={90}
                endAngle={-270}
              >
                <defs>
                  <linearGradient id="spDoneRing" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="var(--chart-progress)" />
                    <stop offset="100%" stopColor="var(--chart-done)" />
                  </linearGradient>
                </defs>
                <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                <RadialBar dataKey="value" cornerRadius={8} background={{ fill: "var(--bg-hover)" }}>
                  {rings.map((r) => (
                    <Cell key={r.key} fill={r.fill} />
                  ))}
                </RadialBar>
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  cursor={false}
                  formatter={(v, _n, item) => [`${v}% · ${item.payload.count} tasks`, item.payload.label]}
                  labelFormatter={() => ""}
                />
              </RadialBarChart>
            </ResponsiveContainer>
            <div className="dso-rings__center">
              <strong>{completionRate}%</strong>
              <span>completed</span>
            </div>
          </div>
          <ul className="dso-rings__stats">
            {[...rings].reverse().map((r) => (
              <li key={r.key}>
                <span className="dso-dot" style={{ background: r.swatch }} />
                <strong>{r.count}</strong>
                <span>{r.label}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Empty text="No tasks yet" />
      )}
    </Card>
  );
}

export function ProgressCard({ counts, waiting }: { counts: StatusCounts; waiting: boolean }) {
  // Each stage holds the tasks that reached it: all, then started, then done.
  const funnel = [
    { key: "all", label: "All tasks", value: counts.totalTasks, fill: "var(--chart-pending)" },
    { key: "started", label: "Started", value: counts.inProgress + counts.completed, fill: "var(--chart-progress)" },
    { key: "done", label: "Completed", value: counts.completed, fill: "var(--chart-done)" },
  ];

  return (
    <Card title="Progress">
      {waiting ? (
        <Loading />
      ) : counts.totalTasks ? (
        <>
          <div className="dso-chart">
            <ResponsiveContainer width="100%" height="100%">
              <FunnelChart margin={{ top: 4, right: 0, left: 0, bottom: 4 }}>
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(v, _n, item) => [
                    `${v} tasks · ${pct(Number(v), counts.totalTasks)}%`,
                    item.payload.label,
                  ]}
                />
                <Funnel data={funnel} dataKey="value" nameKey="label" isAnimationActive stroke="var(--bg-card)" strokeWidth={2}>
                  {funnel.map((f) => (
                    <Cell key={f.key} fill={f.fill} />
                  ))}
                  <LabelList
                    dataKey="value"
                    position="center"
                    stroke="none"
                    style={{ fill: "#fff", fontSize: 14, fontWeight: 700 }}
                  />
                </Funnel>
              </FunnelChart>
            </ResponsiveContainer>
          </div>
          <ul className="dso-funnel__legend">
            {funnel.map((f) => (
              <li key={f.key}>
                <span className="dso-dot" style={{ background: f.fill }} />
                <span>{f.label}</span>
                <strong>{pct(f.value, counts.totalTasks)}%</strong>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Empty text="No tasks yet" />
      )}
    </Card>
  );
}

export function ActivityCard({
  activity,
  waiting,
  className = "",
}: {
  activity: ActivityItem[];
  waiting: boolean;
  className?: string;
}) {
  return (
    <Card title="Recent activity" className={className} aside={<FiActivity className="dso-card__icon" />}>
      {waiting ? (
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
  );
}

/** Violet steps from dark to light, one per project slice in rank order. */
const PROJECT_SHADES = ["#4c1d95", "#6d28d9", "#8b5cf6", "#a78bfa", "#c4b5fd"];

/** Task status and tasks by project side by side, in one card. */
export function TasksOverviewCard({
  counts,
  projects,
  waitingCounts,
  waitingProjects,
}: {
  counts: StatusCounts;
  projects: TasksByProject;
  waitingCounts: boolean;
  waitingProjects: boolean;
}) {
  const status = [
    { key: "done", label: "Completed", value: counts.completed, color: "var(--chart-done)" },
    { key: "prog", label: "In progress", value: counts.inProgress, color: "var(--chart-progress)" },
    { key: "todo", label: "Yet to start", value: counts.yetToStart, color: "var(--chart-pending)" },
  ];
  // Violet steps by rank, darkest for the biggest project.
  const slices = projects.projects.map((p, i) => ({
    key: p.projectId ?? `rest-${i}`,
    name: p.name,
    value: p.count,
    color: PROJECT_SHADES[Math.min(i, PROJECT_SHADES.length - 1)],
  }));

  return (
    <Card title="Tasks overview" className="dso-span-all">
      <div className="dso-split">
        <section className="dso-split__half">
          <h4 className="dso-split__title">Task status</h4>
          {waitingCounts ? (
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
                    <span className="dso-legend__value">
                      {s.value} · {pct(s.value, counts.totalTasks)}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <Empty text="No tasks yet" />
          )}
        </section>

        <section className="dso-split__half">
          <h4 className="dso-split__title">Tasks by project</h4>
          {waitingProjects ? (
            <Loading />
          ) : slices.length ? (
            <div className="dso-status">
              <div className="dso-status__chart">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={slices} dataKey="value" nameKey="name" outerRadius="100%" stroke="var(--bg-card)" strokeWidth={2}>
                      {slices.map((d) => (
                        <Cell key={d.key} fill={d.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="dso-legend">
                {slices.map((d) => (
                  <li key={d.key}>
                    <span className="dso-dot" style={{ background: d.color }} />
                    <span className="dso-legend__label" title={d.name}>
                      {d.name}
                    </span>
                    <span className="dso-legend__value">
                      {d.value} · {pct(d.value, projects.total)}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <Empty text="No tasks yet" />
          )}
        </section>
      </div>
    </Card>
  );
}
