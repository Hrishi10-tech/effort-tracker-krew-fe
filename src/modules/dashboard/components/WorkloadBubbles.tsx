import { useMemo } from "react";
import {
  CartesianGrid,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";

import type { TeamMemberStats } from "../../../core/actions/spAction";
import { AXIS_TICK, TOOLTIP_STYLE, initials, toHours } from "./overviewUtils";

type Quadrant = "stars" | "overloaded" | "growth" | "support";

// Split at the team's averages: busier than average to the right, more
// efficient than average to the top. All violet, deepest where things go best;
// the labels, not the colors, name each zone.
const QUADRANTS: Record<Quadrant, { label: string; hint: string; tint: string; ink: string }> = {
  stars: { label: "Stars", hint: "busy and efficient", tint: "rgba(124, 58, 237, 0.12)", ink: "#5b21b6" },
  overloaded: { label: "Overloaded", hint: "busy, efficiency slipping", tint: "rgba(124, 58, 237, 0.06)", ink: "#7c3aed" },
  growth: { label: "Room to grow", hint: "efficient, light load", tint: "rgba(124, 58, 237, 0.06)", ink: "#8b5cf6" },
  support: { label: "Needs support", hint: "light load, low efficiency", tint: "rgba(124, 58, 237, 0.02)", ink: "#a78bfa" },
};
const ORDER: Quadrant[] = ["stars", "overloaded", "growth", "support"];

type Bubble = {
  name: string;
  tasks: number;
  efficiency: number;
  hours: number;
  quadrant: Quadrant;
};

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** People placed by workload and efficiency, sized by hours, against the team averages. */
export default function WorkloadBubbles({ team }: { team: TeamMemberStats[] }) {
  const { bubbles, avgTasks, avgEff, maxTasks } = useMemo(() => {
    const rows = team.map((m) => ({
      name: m.name,
      tasks: m.completed + m.inProgress + m.yetToStart,
      efficiency: m.efficiency,
      hours: Math.round(toHours(m.totalHours) * 10) / 10,
    }));
    const avgTasks = avg(rows.map((r) => r.tasks));
    const avgEff = avg(rows.map((r) => r.efficiency));
    const bubbles: Bubble[] = rows.map((r) => {
      const busy = r.tasks >= avgTasks;
      const good = r.efficiency >= avgEff;
      return {
        ...r,
        quadrant: busy ? (good ? "stars" : "overloaded") : good ? "growth" : "support",
      };
    });
    // Headroom so the biggest bubbles at the edge are not clipped, rounded to a
    // whole step so the axis reads 0, 5, 10 ...
    const top = Math.max(0, ...rows.map((r) => r.tasks)) * 1.15;
    const step = top > 50 ? 20 : top > 25 ? 10 : 5;
    const maxTasks = Math.max(step, Math.ceil(top / step) * step);
    return { bubbles, avgTasks, avgEff, maxTasks };
  }, [team]);

  const xStep = maxTasks > 50 ? 20 : maxTasks > 25 ? 10 : 5;
  const xTicks = Array.from({ length: maxTasks / xStep + 1 }, (_, i) => i * xStep);
  const counts = ORDER.map((q) => ({ q, n: bubbles.filter((b) => b.quadrant === q).length }));

  const corner = (q: Quadrant, position: "insideTopLeft" | "insideTopRight" | "insideBottomLeft" | "insideBottomRight") => ({
    value: QUADRANTS[q].label,
    position,
    fill: QUADRANTS[q].ink,
    fontSize: 11,
    fontWeight: 700,
    offset: 10,
  });

  return (
    <>
      <div className="dso-chart dso-chart--bubbles">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 12, right: 20, left: -4, bottom: 16 }}>
            <defs>
              <radialGradient id="wbFill" cx="35%" cy="30%" r="75%">
                <stop offset="0%" style={{ stopColor: "#c4b5fd" }} />
                <stop offset="100%" style={{ stopColor: "#6d28d9" }} />
              </radialGradient>
            </defs>

            <ReferenceArea x1={avgTasks} x2={maxTasks} y1={avgEff} y2={100} fill={QUADRANTS.stars.tint} stroke="none" label={corner("stars", "insideTopRight")} />
            <ReferenceArea x1={avgTasks} x2={maxTasks} y1={0} y2={avgEff} fill={QUADRANTS.overloaded.tint} stroke="none" label={corner("overloaded", "insideBottomRight")} />
            <ReferenceArea x1={0} x2={avgTasks} y1={avgEff} y2={100} fill={QUADRANTS.growth.tint} stroke="none" label={corner("growth", "insideTopLeft")} />
            <ReferenceArea x1={0} x2={avgTasks} y1={0} y2={avgEff} fill={QUADRANTS.support.tint} stroke="none" label={corner("support", "insideBottomLeft")} />

            <CartesianGrid stroke="var(--border-table)" strokeDasharray="2 4" />
            <XAxis
              type="number"
              dataKey="tasks"
              domain={[0, maxTasks]}
              ticks={xTicks}
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              tick={AXIS_TICK}
              label={{ value: "Tasks assigned →", position: "insideBottom", offset: -10, fill: "var(--text-faint)", fontSize: 11 }}
            />
            <YAxis
              type="number"
              dataKey="efficiency"
              unit="%"
              domain={[0, 100]}
              axisLine={false}
              tickLine={false}
              tick={AXIS_TICK}
            />
            <ZAxis type="number" dataKey="hours" range={[500, 2200]} />

            <ReferenceLine
              x={avgTasks}
              stroke="var(--text-faint)"
              strokeDasharray="5 4"
              label={{ value: `avg ${Math.round(avgTasks)} tasks`, position: "top", fill: "var(--text-faint)", fontSize: 10 }}
            />
            <ReferenceLine
              y={avgEff}
              stroke="var(--text-faint)"
              strokeDasharray="5 4"
              label={{ value: `avg ${Math.round(avgEff)}%`, position: "insideRight", fill: "var(--text-faint)", fontSize: 10, dy: -8 }}
            />

            <Tooltip cursor={false} content={<BubbleTip />} />
            <Scatter data={bubbles} shape={<AvatarBubble />} isAnimationActive />
          </ScatterChart>
        </ResponsiveContainer>
      </div>

      <ul className="wb-legend">
        {counts.map(({ q, n }) => (
          <li key={q} title={QUADRANTS[q].hint}>
            <span className="wb-legend__swatch" style={{ background: QUADRANTS[q].ink }} />
            {QUADRANTS[q].label}
            <strong>{n}</strong>
          </li>
        ))}
        <li className="wb-legend__note">Bubble size = hours logged</li>
      </ul>
    </>
  );
}

/** A bubble with the person's initials, its area from their hours. */
function AvatarBubble(props: { cx?: number; cy?: number; size?: number; payload?: Bubble }) {
  const { cx = 0, cy = 0, size = 0, payload } = props;
  const r = Math.sqrt(size / Math.PI);
  return (
    <g className="wb-bubble">
      <circle cx={cx} cy={cy} r={r} fill="url(#wbFill)" style={{ stroke: "var(--bg-card)" }} strokeWidth={2} />
      {r >= 12 && (
        <text
          x={cx}
          y={cy}
          textAnchor="middle"
          dominantBaseline="central"
          fill="#fff"
          fontSize={Math.min(13, Math.max(9, r * 0.55))}
          fontWeight={700}
          pointerEvents="none"
        >
          {initials(payload?.name ?? "")}
        </text>
      )}
    </g>
  );
}

function BubbleTip({ active, payload }: { active?: boolean; payload?: readonly { payload?: Bubble }[] }) {
  const m = payload?.[0]?.payload;
  if (!active || !m) return null;
  const q = QUADRANTS[m.quadrant];
  return (
    <div className="wb-tip" style={TOOLTIP_STYLE}>
      <div className="wb-tip__head">
        <span className="wb-tip__avatar">{initials(m.name)}</span>
        <strong>{m.name}</strong>
      </div>
      <span className="wb-tip__badge" style={{ color: q.ink, background: q.tint }}>
        {q.label} · {q.hint}
      </span>
      <dl>
        <div>
          <dt>Tasks</dt>
          <dd>{m.tasks}</dd>
        </div>
        <div>
          <dt>Efficiency</dt>
          <dd>{m.efficiency}%</dd>
        </div>
        <div>
          <dt>Hours</dt>
          <dd>{m.hours}h</dd>
        </div>
      </dl>
    </div>
  );
}
