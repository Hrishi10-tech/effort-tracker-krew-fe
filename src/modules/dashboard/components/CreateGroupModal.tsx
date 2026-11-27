import { useEffect, useState } from "react";
import Dialog from "@mui/material/Dialog";
import CloseIcon from "@mui/icons-material/Close";
import CheckIcon from "@mui/icons-material/Check";

import { BOARD_COLUMNS, GROUP_COLORS, GROUP_NAME_MAX } from "./boardConstants";
import type { GroupLaneChoice, MarkableStatus, NewGroupData } from "../types";
import SpinLoader from "../../../presentation/SpinLoader";

const COMPLETED_ACCENT = BOARD_COLUMNS.find((c) => c.key === "completed")!.accent;

const MARK_CHOICES: { value: MarkableStatus | null; label: string }[] = [
  { value: null, label: "Keep its status" },
  { value: "in_progress", label: "Mark In Progress" },
  { value: "completed", label: "Mark Completed" },
];

interface CreateGroupModalProps {
  open: boolean;
  onClose: () => void;
  takenNames: Set<string>;
  onCreate: (data: NewGroupData, lanes?: GroupLaneChoice) => Promise<void>;
  /** The board shows the 4 default lanes: ask where the user's groups go. */
  askLanes?: boolean;
}

const LANE_CHOICES: { key: GroupLaneChoice; title: string; caption: string }[] = [
  {
    key: "only_mine",
    title: "Use only my groups",
    caption: "Hides the 4 lanes on your board only and shows your own groups. No task is changed.",
  },
  {
    key: "after_default",
    title: "Add after the 4 lanes",
    caption: "Shows after Yet to Start, In Progress, Completed and Production. Not shown with \"Use only my groups\".",
  },
];

export default function CreateGroupModal({
  open,
  onClose,
  takenNames,
  onCreate,
  askLanes = false,
}: CreateGroupModalProps) {
  const [lanes, setLanes] = useState<GroupLaneChoice>("only_mine");
  const    [marks, setMarks] = useState<MarkableStatus | null>(null);
  const [marksTouched, setMarksTouched] = useState(false);
  const [name, setName] = useState("");
  const [accent, setAccent] = useState(GROUP_COLORS[5]);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) {
      setName("");
      setAccent(GROUP_COLORS[5]);
      setMarks(null);
      setLanes("only_mine");
      setMarksTouched(false);
      setSaving(false);
    }
  }, [open]);

  const label = name.trim();
  const duplicate = !!label && takenNames.has(label.toLowerCase());
  const valid = !!label && !duplicate && !saving;

  const submit = async () => {
    if (!valid) return;
    setSaving(true);
    try {
      await onCreate(
        { name: label, color: accent, marks_status: marks },
        askLanes ? lanes : undefined
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="xs"
      fullWidth
      slotProps={{
        paper: {
          sx: {
            borderRadius: 4,
            backgroundColor: "var(--bg-card)",
            backgroundImage: "none",
            boxShadow: "0 24px 60px rgba(15, 23, 42, 0.22)",
          },
        },
      }}
    >
      {/* Creating saves the group, updates the lanes and reloads the board;
          the spinner shows only when that takes a moment (after 300ms). */}
      <SpinLoader isLoading={saving} label="Creating group" />
      <div style={{ padding: 22 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 18,
          }}
        >
          <h3
            style={{
              margin: 0,
              fontSize: 16,
              fontWeight: 700,
              color: "var(--text-primary)",
            }}
          >
            Create New Group
          </h3>
          <button
            type="button"
            onClick={onClose}
            title="Close"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 26,
              height: 26,
              border: "none",
              borderRadius: 8,
              background: "none",
              color: "var(--text-faint)",
              cursor: "pointer",
            }}
          >
            <CloseIcon sx={{ fontSize: 18 }} />
          </button>
        </div>

        <p
          style={{
            margin: "0 0 7px",
            fontSize: 12,
            fontWeight: 600,
            color: "var(--text-secondary)",
          }}
        >
          Group Name
        </p>
        <div style={{ position: "relative" }}>
          <input
            autoFocus
            value={name}
            maxLength={GROUP_NAME_MAX}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void submit();
            }}
            placeholder="Enter group name"
            style={{
              width: "100%",
              padding: "11px 56px 11px 13px",
              borderRadius: 11,
              border: `1px solid ${duplicate ? "#dc2626" : "var(--border-light)"}`,
              backgroundColor: "var(--bg-surface)",
              color: "var(--text-primary)",
              fontSize: 13,
              outline: "none",
            }}
          />
          <span
            style={{
              position: "absolute",
              right: 13,
              top: "50%",
              transform: "translateY(-50%)",
              fontSize: 11,
              color: "var(--text-faint)",
              pointerEvents: "none",
            }}
          >
            {name.length}/{GROUP_NAME_MAX}
          </span>
        </div>
        {duplicate && (
          <p style={{ margin: "6px 0 0", fontSize: 11, color: "#dc2626" }}>
            A group with that name is already on the board.
          </p>
        )}

        <p
          style={{
            margin: "18px 0 9px",
            fontSize: 12,
            fontWeight: 600,
            color: "var(--text-secondary)",
          }}
        >
          Choose Color
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
          {GROUP_COLORS.map((c) => {
            const active = accent === c;
            return (
              <button
                key={c}
                type="button"
                title={c}
                onClick={() => {
                  setAccent(c);
                  if (!marksTouched) setMarks(c === COMPLETED_ACCENT ? "completed" : null);
                }}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 30,
                  height: 30,
                  padding: 0,
                  borderRadius: "50%",
                  backgroundColor: c,
                  border: "none",
                  boxShadow: active ? `0 0 0 3px ${c}44` : "none",
                  cursor: "pointer",
                }}
              >
                {active && <CheckIcon sx={{ fontSize: 17, color: "#fff" }} />}
              </button>
            );
          })}
        </div>


        <p
          style={{
            margin: "18px 0 7px",
            fontSize: 12,
            fontWeight: 600,
            color: "var(--text-secondary)",
          }}
        >
          When a task is moved here
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {MARK_CHOICES.map((m) => {
            const active = marks === m.value;
            return (
              <button
                key={m.label}
                type="button"
                onClick={() => {
                  setMarks(m.value);
                  setMarksTouched(true);
                }}
                style={{
                  padding: "7px 12px",
                  borderRadius: 999,
                  border: `1px solid ${active ? "#7c3aed" : "var(--border-light)"}`,
                  backgroundColor: active ? "rgba(124, 58, 237, 0.08)" : "var(--bg-surface)",
                  color: active ? "#7c3aed" : "var(--text-secondary)",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {m.label}
              </button>
            );
          })}
        </div>
        {marks === "completed" && (
          <p style={{ margin: "6px 0 0", fontSize: 11, color: "var(--text-muted)" }}>
            Tasks moved here are completed and no longer carry over to the next day.
            A task has to be started first.
          </p>
        )}

        <p
          style={{
            margin: "18px 0 7px",
            fontSize: 12,
            fontWeight: 600,
            color: "var(--text-secondary)",
          }}
        >
          Preview
        </p>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 9,
            padding: "12px 13px",
            borderRadius: 11,
            border: "1px solid var(--border-light)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: "50%",
              backgroundColor: accent,
              flexShrink: 0,
            }}
          />
          <span
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: label ? "var(--text-primary)" : "var(--text-faint)",
              minWidth: 0,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {label || "Group name"}
          </span>
        </div>

        {askLanes && (
          <>
            <p
              style={{
                margin: "18px 0 7px",
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-secondary)",
              }}
            >
              Where should this group show?
            </p>
            <div style={{ display: "grid", gap: 8 }}>
              {LANE_CHOICES.map((c) => {
                const active = lanes === c.key;
                return (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setLanes(c.key)}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 10,
                      padding: "10px 12px",
                      borderRadius: 11,
                      border: `1px solid ${active ? "#7c3aed" : "var(--border-light)"}`,
                      backgroundColor: active ? "rgba(124, 58, 237, 0.06)" : "var(--bg-surface)",
                      textAlign: "left",
                      cursor: "pointer",
                    }}
                  >
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        width: 16,
                        height: 16,
                        marginTop: 1,
                        flexShrink: 0,
                        borderRadius: "50%",
                        border: `2px solid ${active ? "#7c3aed" : "var(--border-light)"}`,
                      }}
                    >
                      {active && (
                        <span
                          style={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: "#7c3aed" }}
                        />
                      )}
                    </span>
                    <span style={{ minWidth: 0 }}>
                      <span
                        style={{
                          display: "block",
                          fontSize: 12.5,
                          fontWeight: 600,
                          color: "var(--text-primary)",
                        }}
                      >
                        {c.title}
                      </span>
                      <span style={{ display: "block", fontSize: 11.5, color: "var(--text-muted)" }}>
                        {c.caption}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 10,
            marginTop: 22,
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: "9px 20px",
              borderRadius: 10,
              border: "1px solid var(--border-light)",
              backgroundColor: "var(--bg-surface)",
              color: "var(--text-secondary)",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!valid}
            style={{
              padding: "9px 20px",
              borderRadius: 10,
              border: "none",
              background: valid
                ? "linear-gradient(135deg, #7c3aed, #a855f7)"
                : "var(--bg-hover)",
              color: valid ? "#fff" : "var(--text-faint)",
              fontSize: 13,
              fontWeight: 600,
              cursor: valid ? "pointer" : "not-allowed",
            }}
          >
            {saving ? "Creating\u2026" : "Create Group"}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
