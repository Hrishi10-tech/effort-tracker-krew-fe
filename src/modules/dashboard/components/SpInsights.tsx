import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  FiAlertTriangle,
  FiAward,
  FiClock,
  FiTarget,
  FiUsers,
  FiZap,
} from "react-icons/fi";

import type { TasksByProject, TeamMemberStats } from "../../../core/actions/spAction";
import { Card, CountUp, Empty, Loading } from "./overviewParts";
import { CompletionRateCard, CompletionTrendCard, ProgressCard, TasksOverviewCard } from "./overviewCharts";
import WorkloadBubbles from "./WorkloadBubbles";
import { AXIS_TICK, TOOLTIP_STYLE, firstName, initials, pct, toHours } from "./overviewUtils";

const TOP = 8;

type Props = {
  counts: { totalTasks: number; yetToStart: number; inProgress: number; completed: number };
  trend: { month: string; completed: number }[];
  team: TeamMemberStats[];
  projects: TasksByProject;
  waiting: (s: "counts" | "trend" | "team" | "projects") => boolean;
};

/** SP and AM: KPI cards and charts derived from the overview's own requests. */
export default function SpInsights({ counts, trend, team, projects, waiting }: Props) {
  const stats = useMemo(() => {
    const members = team.length;
    const avg = (f: (m: TeamMemberStats) => number) =>
      members ? Math.round(team.reduce((s, m) => s + f(m), 0) / members) : 0;
    const withOnTime = team.filter((m) => typeof m.onTimeRate === "number");
    return {
      members,
      active: team.filter((m) => m.inProgress > 0).length,
      avgEfficiency: avg((m) => m.efficiency),
      avgHours: avg((m) => toHours(m.totalHours)),
      overdue: team.reduce((s, m) => s + (m.overdue ?? 0), 0),
      onTime: withOnTime.length
        ? Math.round(withOnTime.reduce((s, m) => s + (m.onTimeRate ?? 0), 0) / withOnTime.length)
        : null,
    };
  }, [team]);

  const completionRate = pct(counts.completed, counts.totalTasks);


  const [tickHover, setTickHover] = useState<TickHover>(null);
  const [overdueHover, setOverdueHover] = useState<TickHover>(null);

  const byLoad = useMemo(
    () =>
      [...team]
        .map((m) => ({
          name: firstName(m.name),
          full: m.name,
          Completed: m.completed,
          "In progress": m.inProgress,
          "Yet to start": m.yetToStart,
          total: m.completed + m.inProgress + m.yetToStart,
        }))
        .sort((a, b) => b.total - a.total)
        .slice(0, TOP),
    [team]
  );

  const overdueBy = useMemo(
    () =>
      team
        .filter((m) => (m.overdue ?? 0) > 0)
        .sort((a, b) => (b.overdue ?? 0) - (a.overdue ?? 0))
        .slice(0, TOP)
        .map((m) => ({ name: firstName(m.name), full: m.name, overdue: m.overdue ?? 0 })),
    [team]
  );

  const kpis = [
    {
      label: "Completion rate",
      value: `${completionRate}%`,
      sub: `${counts.completed} of ${counts.totalTasks} tasks`,
      icon: <FiTarget />,
      tone: "violet",
      section: "counts" as const,
    },
    {
      label: "Avg efficiency",
      value: `${stats.avgEfficiency}%`,
      sub: `across ${stats.members} members`,
      icon: <FiZap />,
      tone: "violet",
      section: "team" as const,
    },
    {
      label: "On-time rate",
      value: stats.onTime === null ? "—" : `${stats.onTime}%`,
      sub: "tasks closed before due",
      icon: <FiAward />,
      tone: "violet",
      section: "team" as const,
    },
    {
      label: "Overdue",
      value: stats.overdue,
      sub: stats.overdue ? "need attention" : "all on track",
      icon: <FiAlertTriangle />,
      tone: "violet",
      section: "team" as const,
    },
    {
      label: "Active members",
      value: `${stats.active}/${stats.members}`,
      sub: "with work in progress",
      icon: <FiUsers />,
      tone: "violet",
      section: "team" as const,
    },
    {
      label: "Avg hours / member",
      value: `${stats.avgHours}h`,
      sub: "logged per person",
      icon: <FiClock />,
      tone: "violet",
      section: "team" as const,
    },
  ];

  const nameTooltip = (_: unknown, payload: readonly { payload?: { full?: string } }[]) =>
    payload?.[0]?.payload?.full ?? "";

  return (
    <>
      <div className="dso-kpis">
        {kpis.map((k) => (
          <div key={k.label} className={`dso-tile dso-tile--${k.tone} dso-kpi`}>
            <span className="dso-tile__icon">{k.icon}</span>
            <div>
              <p className="dso-tile__value">
                {waiting(k.section) ? <span className="dso-tile__skeleton" /> : <CountUp value={k.value} />}
              </p>
              <p className="dso-tile__label">{k.label}</p>
              {!waiting(k.section) && <p className="dso-kpi__sub">{k.sub}</p>}
            </div>
          </div>
        ))}
      </div>

      <div className="dso-grid dso-grid--wide">
        <CompletionTrendCard trend={trend} waiting={waiting("trend")} />

        <CompletionRateCard counts={counts} waiting={waiting("counts")} />

        <Card title="Team workload" className="dso-span-2">
          {waiting("team") ? (
            <Loading />
          ) : byLoad.length ? (
            <>
              <div className="dso-chart dso-chart--workload dso-chart--anchor">
                {tickHover && (
                  <span className="dso-tick-tip" style={{ left: tickHover.x + 20, top: tickHover.y }}>
                    {tickHover.name}
                  </span>
                )}
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byLoad} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid horizontal={false} stroke="var(--border-table)" />
                    <XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} tick={AXIS_TICK} />
                    <YAxis
                      type="category"
                      dataKey="full"
                      width={44}
                      axisLine={false}
                      tickLine={false}
                      tick={<AvatarTick onHover={setTickHover} />}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      cursor={{ fill: "var(--bg-hover)" }}
                      labelFormatter={nameTooltip}
                    />
                    <Bar dataKey="Completed" stackId="s" fill="var(--chart-done)" stroke="var(--bg-card)" strokeWidth={2} maxBarSize={18} />
                    <Bar dataKey="In progress" stackId="s" fill="var(--chart-progress)" stroke="var(--bg-card)" strokeWidth={2} maxBarSize={18} />
                    <Bar dataKey="Yet to start" stackId="s" fill="var(--chart-pending)" stroke="var(--bg-card)" strokeWidth={2} maxBarSize={18} radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <ul className="dso-legend dso-legend--row">
                <li><span className="dso-dot" style={{ background: "var(--chart-done)" }} />Completed</li>
                <li><span className="dso-dot" style={{ background: "var(--chart-progress)" }} />In progress</li>
                <li><span className="dso-dot" style={{ background: "var(--chart-pending)" }} />Yet to start</li>
              </ul>
            </>
          ) : (
            <Empty text="No team members yet" />
          )}
        </Card>

        <ProgressCard counts={counts} waiting={waiting("counts")} />

        <Card title="Workload vs efficiency" className="dso-span-2">
          {waiting("team") ? (
            <Loading />
          ) : team.length ? (
            <WorkloadBubbles team={team} />
          ) : (
            <Empty text="No team members yet" />
          )}
        </Card>

        <Card title="Overdue by member">
          {waiting("team") ? (
            <Loading />
          ) : overdueBy.length ? (
            <div className="dso-chart dso-chart--overdue dso-chart--anchor">
              {overdueHover && (
                <span
                  className="dso-tick-tip dso-tick-tip--above"
                  style={{ left: overdueHover.x, top: overdueHover.y - 20 }}
                >
                  {overdueHover.name}
                </span>
              )}
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overdueBy} margin={{ top: 20, right: 8, left: 8, bottom: 4 }}>
                  <defs>
                    {/* Spans the plot, not each bar: the taller the bar (the more
                        overdue), the further it climbs into red. */}
                    <linearGradient id="spOverdueFill" gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="0" y2="356">
                      <stop offset="0%" style={{ stopColor: "#dc2626" }} />
                      <stop offset="45%" style={{ stopColor: "#c026d3" }} />
                      <stop offset="100%" style={{ stopColor: "#7c3aed" }} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--border-table)" />
                  <XAxis
                    dataKey="full"
                    height={40}
                    interval={0}
                    axisLine={false}
                    tickLine={false}
                    tick={<AvatarTick side="bottom" onHover={setOverdueHover} />}
                  />
                  {/* No headroom, so the most overdue bar reaches the red end. */}
                  <YAxis hide allowDecimals={false} domain={[0, "dataMax"]} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    cursor={{ fill: "var(--bg-hover)" }}
                    formatter={(v) => [v, "Overdue"]}
                  />
                  <Bar
                    dataKey="overdue"
                    fill="url(#spOverdueFill)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                    label={{ position: "top", fill: "var(--text-primary)", fontSize: 12, fontWeight: 700 }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty text="Nothing overdue 🎉" />
          )}
        </Card>

        <TasksOverviewCard
          counts={counts}
          projects={projects}
          waitingCounts={waiting("counts")}
          waitingProjects={waiting("projects")}
        />
      </div>
    </>
  );
}

type TickHover = { name: string; x: number; y: number } | null;

/**
 * An axis tick drawn as the person's initials, left of a y-axis or under an
 * x-axis; hovering it reports where it is so the chart can name them.
 */
function AvatarTick({
  x = 0,
  y = 0,
  payload,
  side = "left",
  onHover,
}: {
  x?: number;
  y?: number;
  payload?: { value?: unknown };
  side?: "left" | "bottom";
  onHover?: (h: TickHover) => void;
}) {
  const name = String(payload?.value ?? "");
  const cx = side === "left" ? x - 18 : x;
  const cy = side === "left" ? y : y + 16;
  return (
    <g
      transform={`translate(${cx},${cy})`}
      className="dso-avatar-tick"
      onMouseEnter={() => onHover?.({ name, x: cx, y: cy })}
      onMouseLeave={() => onHover?.(null)}
    >
      <circle r={14} />
      <text textAnchor="middle" dominantBaseline="central">
        {initials(name)}
      </text>
    </g>
  );
}
