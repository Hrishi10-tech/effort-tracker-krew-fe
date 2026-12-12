import { Dialog, IconButton } from "@mui/material";
import { FiX } from "react-icons/fi";
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";

import type { TeamMemberStats } from "../../../core/actions/spAction";
import { AXIS_TICK, TOOLTIP_STYLE, initials, pct } from "./overviewUtils";

const STATUS = [
  { key: "completed", label: "Completed", color: "var(--chart-done)" },
  { key: "inProgress", label: "In progress", color: "var(--chart-progress)" },
  { key: "yetToStart", label: "Yet to start", color: "var(--chart-pending)" },
] as const;

type Props = {
  member: TeamMemberStats | null;
  /** 1-based place in the team's efficiency ranking. */
  rank: number;
  teamSize: number;
  onClose: () => void;
};

/** One person's numbers, opened from a Team performance row. */
export default function MemberStatsModal({ member, rank, teamSize, onClose }: Props) {
  if (!member) return null;

  const m = member;
  const total = m.completed + m.inProgress + m.yetToStart;
  const slices = STATUS.map((s) => ({ ...s, value: m[s.key] }));

  const facts = [
    { label: "Tasks", value: total },
    { label: "Hours", value: `${m.totalHours}h` },
    { label: "Projects", value: m.assignedProjects },
    { label: "Completion", value: `${pct(m.completed, total)}%` },
    ...(typeof m.onTimeRate === "number" ? [{ label: "On time", value: `${m.onTimeRate}%` }] : []),
    ...(typeof m.overdue === "number" ? [{ label: "Overdue", value: m.overdue, alert: m.overdue > 0 }] : []),
  ];

  return (
    <Dialog
      open
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      PaperProps={{ sx: { borderRadius: 4, backgroundColor: "var(--bg-card)", backgroundImage: "none" } }}
    >
      <div className="msm">
        <header className="msm__head">
          <span className="msm__avatar">{initials(m.name)}</span>
          <div className="msm__who">
            <h3>{m.name}</h3>
            <span>
              Rank #{rank} of {teamSize} by efficiency
            </span>
          </div>
          <IconButton size="small" onClick={onClose} aria-label="Close" sx={{ color: "var(--text-muted)" }}>
            <FiX />
          </IconButton>
        </header>

        <div className="msm__charts">
          <div className="msm__donut">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={total ? slices : [{ key: "none", label: "No tasks", value: 1, color: "var(--bg-hover)" }]}
                  dataKey="value"
                  nameKey="label"
                  innerRadius="70%"
                  outerRadius="100%"
                  paddingAngle={total ? 3 : 0}
                  cornerRadius={6}
                  stroke="none"
                  startAngle={90}
                  endAngle={-270}
                >
                  {(total ? slices : [{ key: "none", color: "var(--bg-hover)" }]).map((s) => (
                    <Cell key={s.key} fill={s.color} />
                  ))}
                </Pie>
                {total > 0 && <Tooltip contentStyle={TOOLTIP_STYLE} />}
              </PieChart>
            </ResponsiveContainer>
            <div className="msm__score">
              <strong>{m.efficiency}%</strong>
              <span>efficiency</span>
            </div>
          </div>

          <div className="msm__bars">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={slices} margin={{ top: 16, right: 4, left: 4, bottom: 0 }}>
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={AXIS_TICK} interval={0} />
                <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "var(--bg-hover)" }} formatter={(v) => [v, "Tasks"]} />
                <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={44} label={{ position: "top", fill: "var(--text-primary)", fontSize: 12, fontWeight: 600 }}>
                  {slices.map((s) => (
                    <Cell key={s.key} fill={s.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <ul className="msm__facts">
          {facts.map((f) => (
            <li key={f.label} className={"alert" in f && f.alert ? "msm__fact--alert" : undefined}>
              <strong>{f.value}</strong>
              <span>{f.label}</span>
            </li>
          ))}
        </ul>

      </div>
    </Dialog>
  );
}
