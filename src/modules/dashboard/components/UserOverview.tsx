import { useEffect, useState } from "react";
import {
  FiAlertTriangle,
  FiAward,
  FiCheckCircle,
  FiClipboard,
  FiClock,
  FiFolder,
  FiLoader,
  FiPauseCircle,
  FiSlash,
  FiTarget,
  FiZap,
} from "react-icons/fi";

import { fetchMyDashboard, type MyDashboard } from "../../../core/actions/spAction";
import { CountUp } from "./overviewParts";
import {
  ActivityCard,
  CompletionRateCard,
  CompletionTrendCard,
  ProgressCard,
  TasksOverviewCard,
} from "./overviewCharts";
import { pct } from "./overviewUtils";

const NO_DASHBOARD: MyDashboard = {
  counts: { totalTasks: 0, yetToStart: 0, inProgress: 0, completed: 0, blocked: 0, overdue: 0, totalHours: "00:00" },
  trend: [],
  projects: { total: 0, projects: [] },
  activity: [],
  me: null,
};

/** A USER's or DEVLOPER's Overview: the managers' charts, for their own tasks. */
export default function UserOverview() {
  const [data, setData] = useState<MyDashboard>(NO_DASHBOARD);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    fetchMyDashboard()
      .then((res) => {
        if (alive && res) setData({ ...NO_DASHBOARD, ...res });
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const { counts, trend, projects, activity, me } = data;

  const tiles = [
    { label: "Total", value: counts.totalTasks, icon: <FiClipboard /> },
    { label: "Yet to start", value: counts.yetToStart, icon: <FiPauseCircle /> },
    { label: "In progress", value: counts.inProgress, icon: <FiLoader /> },
    { label: "Completed", value: counts.completed, icon: <FiCheckCircle /> },
    { label: "Hours", value: counts.totalHours, icon: <FiClock /> },
  ];

  const kpis = [
    {
      label: "Completion rate",
      value: `${pct(counts.completed, counts.totalTasks)}%`,
      sub: `${counts.completed} of ${counts.totalTasks} tasks`,
      icon: <FiTarget />,
    },
    { label: "Efficiency", value: `${me?.efficiency ?? 0}%`, sub: "tasks finished", icon: <FiZap /> },
    { label: "On-time rate", value: `${me?.onTimeRate ?? 0}%`, sub: "closed before due", icon: <FiAward /> },
    {
      label: "Overdue",
      value: counts.overdue,
      sub: counts.overdue ? "need attention" : "all on track",
      icon: <FiAlertTriangle />,
    },
    { label: "Projects", value: me?.assignedProjects ?? 0, sub: "you're on", icon: <FiFolder /> },
    { label: "Blocked", value: counts.blocked, sub: "waiting on others", icon: <FiSlash /> },
  ];

  const tile = (t: { label: string; value: string | number; icon: React.ReactNode; sub?: string }, kpi = false) => (
    <div key={t.label} className={`dso-tile dso-tile--violet${kpi ? " dso-kpi" : ""}`}>
      <span className="dso-tile__icon">{t.icon}</span>
      <div>
        <p className="dso-tile__value">
          {loading ? <span className="dso-tile__skeleton" /> : <CountUp value={t.value} />}
        </p>
        <p className="dso-tile__label">{t.label}</p>
        {kpi && !loading && <p className="dso-kpi__sub">{t.sub}</p>}
      </div>
    </div>
  );

  return (
    <div className="dso dso--enter">
      <div className="dso-tiles">{tiles.map((t) => tile(t))}</div>
      <div className="dso-kpis">{kpis.map((k) => tile(k, true))}</div>

      <div className="dso-grid dso-grid--wide">
        <CompletionTrendCard trend={trend} waiting={loading} />
        <CompletionRateCard counts={counts} waiting={loading} />
        <ActivityCard activity={activity} waiting={loading} className="dso-span-2" />
        <ProgressCard counts={counts} waiting={loading} />
        <TasksOverviewCard counts={counts} projects={projects} waitingCounts={loading} waitingProjects={loading} />
      </div>
    </div>
  );
}
