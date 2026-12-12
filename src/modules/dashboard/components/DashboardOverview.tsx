import { useEffect, useState } from "react";
import { CPagination, CPaginationItem } from "@coreui/react";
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
  FiCheckCircle,
  FiClipboard,
  FiClock,
  FiLoader,
  FiPauseCircle,
  FiShare2,
} from "react-icons/fi";

import {
  fetchRecentActivity,
  fetchTaskCompletionTrend,
  fetchTasksByProject,
  fetchTeamPerformance,
  fetchTeamPerformancePage,
  fetfchTaskCount,
  type ActivityItem,
  type TeamMemberStats,
  type TasksByProject,
  type TeamPerformancePage,
} from "../../../core/actions/spAction";
import RxSpinner from "../../../presentation/RxSpinner";
import { Card, CountUp, Empty, Loading } from "./overviewParts";
import { TOOLTIP_STYLE, initials, pct } from "./overviewUtils";
import SpInsights from "./SpInsights";
import { ActivityCard } from "./overviewCharts";
import MemberStatsModal from "./MemberStatsModal";
import { pageNumbers } from "../../../shared/utils/pageNumbers";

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

// The project pie has five violet steps: four projects, then "Other".
const PROJECT_SLICES = 5;
const TEAM_PAGE_SIZE = 10;
const TEAM_LOADER_MIN_MS = 350;
const NO_TEAM_PAGE: TeamPerformancePage = { members: [], totalRecords: 0, totalPages: 0, currentPage: 1 };

type Section = "counts" | "trend" | "activity" | "team" | "teamPage" | "projects";

/** The manager Overview: counts, status split, trend, activity, team. */
export default function DashboardOverview({ role, userId }: { role: string; userId: string }) {
  const [counts, setCounts] = useState<Counts>(NO_COUNTS);
  const [trend, setTrend] = useState<{ month: string; completed: number }[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  // The whole team feeds SP's charts; the Team performance list pages through
  // the server ten at a time.
  const [team, setTeam] = useState<TeamMemberStats[]>([]);
  const [projects, setProjects] = useState<TasksByProject>({ total: 0, projects: [] });
  const [teamPage, setTeamPage] = useState(1);
  const [teamList, setTeamList] = useState<TeamPerformancePage>(NO_TEAM_PAGE);
  // SP and AM open a person's numbers from their Team performance row.
  const [openMember, setOpenMember] = useState<TeamMemberStats | null>(null);
  // Each card waits only on its own request.
  const [pending, setPending] = useState<Set<Section>>(
    () => new Set<Section>(["counts", "trend", "activity", "team", "teamPage", "projects"])
  );
  const waiting = (s: Section) => pending.has(s);
  const settle = (section: Section) =>
    setPending((p) => {
      const next = new Set(p);
      next.delete(section);
      return next;
    });

  useEffect(() => {
    let alive = true;
    const load = <T,>(section: Section, request: Promise<T>, set: (v: T) => void) =>
      request
        .then((v) => {
          if (alive) set(v);
        })
        .catch(() => undefined)
        .finally(() => {
          if (alive) settle(section);
        });
    const today = new Date().toISOString().split("T")[0];
    void load("counts", fetfchTaskCount(today, role, Number(userId)), (res) => {
      if (res?.data) setCounts({ ...NO_COUNTS, ...res.data });
    });
    void load("trend", fetchTaskCompletionTrend(), setTrend);
    void load("activity", fetchRecentActivity(), setActivity);
    // SP's and AM's charts need every person at once.
    const charts = role === "SP" || role === "AM";
    void load("team", charts ? fetchTeamPerformance() : Promise.resolve([]), setTeam);
    if (charts) void load("projects", fetchTasksByProject(PROJECT_SLICES - 1), setProjects);
    else settle("projects");
    return () => {
      alive = false;
    };
  }, [role, userId]);

  useEffect(() => {
    let alive = true;
    setPending((p) => new Set(p).add("teamPage"));
    const started = Date.now();
    fetchTeamPerformancePage(teamPage, TEAM_PAGE_SIZE)
      .then((res) => {
        if (alive && res) setTeamList(res);
      })
      .catch(() => undefined)
      .finally(() => {
        // Hold the loader long enough to be seen, even on a quick page.
        const left = TEAM_LOADER_MIN_MS - (Date.now() - started);
        setTimeout(() => {
          if (alive) settle("teamPage");
        }, Math.max(left, 0));
      });
    return () => {
      alive = false;
    };
  }, [role, userId, teamPage]);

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

  const isSP = role === "SP";
  // AM gets SP's dashboard.
  const rich = isSP || role === "AM";
  const recentMonths = trend.slice(-6);
  const shownTeam = teamList.members;
  const teamPages = teamList.totalPages;
  const teamTotal = teamList.totalRecords;
  // The page whose rows are on screen; it trails teamPage while the next loads.
  const shownPage = teamList.currentPage;

  return (
    <div className={rich ? "dso dso--enter" : "dso"}>
      <div className="dso-tiles">
        {tiles.map((t) => (
          <div key={t.label} className={`dso-tile dso-tile--${rich ? "violet" : t.tone}`}>
            <span className="dso-tile__icon">{t.icon}</span>
            <div>
              <p className="dso-tile__value">
                {waiting("counts") ? <span className="dso-tile__skeleton" /> : rich ? <CountUp value={t.value} /> : t.value}
              </p>
              <p className="dso-tile__label">{t.label}</p>
            </div>
          </div>
        ))}
      </div>

      {rich && (
        <SpInsights counts={counts} trend={trend} team={team} projects={projects} waiting={waiting} />
      )}

      <div className="dso-grid">
        {/* SP and AM see task status in their Tasks overview card. */}
        {!rich && (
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
        )}

        {!rich && (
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
        )}

        <ActivityCard activity={activity} waiting={waiting("activity")} className={rich ? "dso-span-all" : ""} />
      </div>

      <Card
        title="Team performance"
        className="dso-team"
        aside={teamTotal > 0 && <span className="dso-count">{teamTotal} members</span>}
      >
        {waiting("teamPage") && !shownTeam.length ? (
          <Loading />
        ) : shownTeam.length ? (
          // On a page change the current page stays put, dimmed, under the loader.
          <div className={`dso-team__body${waiting("teamPage") ? " is-loading" : ""}`} aria-busy={waiting("teamPage")}>
            {waiting("teamPage") && (
              <div className="dso-team__overlay">
                <RxSpinner size={56} fullscreen={false} />
              </div>
            )}
            <ul className="dso-team__list">
              {shownTeam.map((m) => {
                const total = m.completed + m.inProgress + m.yetToStart;
                return (
                  <li
                    key={m.userId}
                    {...(rich && {
                      className: "dso-team__row--open",
                      role: "button",
                      tabIndex: 0,
                      title: `See ${m.name}'s numbers`,
                      onClick: () => setOpenMember(m),
                      onKeyDown: (e: React.KeyboardEvent) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setOpenMember(m);
                        }
                      },
                    })}
                  >
                    <span className="dso-avatar">{initials(m.name)}</span>
                    <div className="dso-team__who">
                      <p>
                        <b title={m.name}>{m.name}</b>
                        {m.isShared && (
                          <span className="dso-team__shared" title="Shared user" aria-label="Shared user">
                            <FiShare2 />
                          </span>
                        )}
                      </p>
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
          </div>
        ) : (
          <Empty text="No team members yet" />
        )}

        {teamPages > 1 && (
          <div className="advanced-pagination dso-team__pager">
            <div className="pagination-left">
              Showing {(shownPage - 1) * TEAM_PAGE_SIZE + 1}–{Math.min(shownPage * TEAM_PAGE_SIZE, teamTotal)} of{" "}
              {teamTotal}
            </div>
            <CPagination size="sm">
              <CPaginationItem disabled={teamPage === 1 || waiting("teamPage")} onClick={() => setTeamPage(teamPage - 1)}>
                Prev
              </CPaginationItem>
              {pageNumbers(teamPage, teamPages).map((item) =>
                typeof item === "number" ? (
                  <CPaginationItem
                    key={item}
                    active={teamPage === item}
                    disabled={waiting("teamPage")}
                    onClick={() => setTeamPage(item)}
                  >
                    {item}
                  </CPaginationItem>
                ) : (
                  <CPaginationItem key={item} disabled>
                    …
                  </CPaginationItem>
                )
              )}
              <CPaginationItem
                disabled={teamPage === teamPages || waiting("teamPage")}
                onClick={() => setTeamPage(teamPage + 1)}
              >
                Next
              </CPaginationItem>
            </CPagination>
          </div>
        )}
      </Card>

      <MemberStatsModal
        member={openMember}
        rank={openMember ? (shownPage - 1) * TEAM_PAGE_SIZE + shownTeam.indexOf(openMember) + 1 : 0}
        teamSize={teamTotal}
        onClose={() => setOpenMember(null)}
      />
    </div>
  );
}
