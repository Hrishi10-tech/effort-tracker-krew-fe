import CircularProgress from "@mui/material/CircularProgress";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import { isCarriedOver } from "../../../shared/utils/taskTime";


const chipBase = (dense: boolean) => ({
  display: "inline-flex",
  alignItems: "center",
  gap: 5,
  borderRadius: 8,
  fontSize: dense ? 10 : 11,
  fontWeight: 700,
  whiteSpace: "nowrap" as const,
});

interface TaskActionCellProps {
  status?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  owns: boolean;
  busy?: boolean;
  dense?: boolean;
  onStart: () => void;
  onComplete: () => void;
}

export default function TaskActionCell({
  status,
  startTime,
  endTime,
  owns,
  busy = false,
  dense = false,
  onStart,
  onComplete,
}: TaskActionCellProps) {
  const st = (status || "").toLowerCase().replace(/[\s-]+/g, "_");
  const base = chipBase(dense);

  const act = (run: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    run();
  };

  if ((st === "yet_to_start" || st === "pending") && owns) {
    return (
      <button
        type="button"
        title="Start this task"
        disabled={busy}
        onClick={act(onStart)}
        style={{
          ...base,
          padding: dense ? "3px 8px" : "4px 10px",
          border: "none",
          backgroundColor: "rgba(37, 99, 235, 0.12)",
          color: "#2563eb",
          cursor: busy ? "not-allowed" : "pointer",
          opacity: busy ? 0.6 : 1,
        }}
      >
        {busy ? (
          <CircularProgress size={dense ? 9 : 11} sx={{ color: "inherit" }} />
        ) : (
          <PlayArrowRoundedIcon sx={{ fontSize: dense ? 12 : 14 }} />
        )}
        Start
      </button>
    );
  }

  if (st === "in_progress" && isCarriedOver({ status, start_time: startTime, end_time: endTime })) {
    return (
      <span
        title="Stopped at the end of the day and carried over to today"
        style={{
          ...base,
          padding: dense ? "3px 8px" : "4px 10px",
          backgroundColor: "rgba(100, 116, 139, 0.12)",
          color: "var(--text-faint)",
        }}
      >
        Carried over
      </span>
    );
  }

  if (st === "in_progress") {
    return (
      <span
        style={{
          ...base,
          padding: owns
            ? dense
              ? "2px 3px 2px 8px"
              : "3px 4px 3px 10px"
            : dense
              ? "3px 8px"
              : "4px 10px",
          backgroundColor: "rgba(37, 99, 235, 0.12)",
          color: "#2563eb",
        }}
      >
        <span className="task-running-dot" />
        Running
        {owns && (
          <button
            type="button"
            className="task-running-done"
            title="Mark this task complete"
            disabled={busy}
            onClick={act(onComplete)}
          >
            {busy ? (
              <CircularProgress size={10} sx={{ color: "inherit" }} />
            ) : (
              <CheckRoundedIcon sx={{ fontSize: dense ? 12 : 13 }} />
            )}
          </button>
        )}
      </span>
    );
  }

  if (st === "completed" || st === "done") {
    return (
      <span
        style={{
          ...base,
          padding: dense ? "3px 8px" : "4px 10px",
          backgroundColor: "rgba(22, 163, 74, 0.12)",
          color: "#16a34a",
        }}
      >
        <CheckRoundedIcon sx={{ fontSize: dense ? 12 : 13 }} />
        Completed
      </span>
    );
  }

  return <span style={{ fontSize: dense ? 10 : 12, color: "var(--text-faint)" }}>--</span>;
}
