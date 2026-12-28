import { useEffect, useRef, useState } from "react";
import CircularProgress from "@mui/material/CircularProgress";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import MeetingRoomOutlinedIcon from "@mui/icons-material/MeetingRoomOutlined";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import VpnKeyOutlinedIcon from "@mui/icons-material/VpnKeyOutlined";
import type { Workspace } from "../../../user/types";
import { STATUS_LABEL } from "./constants";
import LockIllustration from "./LockIllustration";

export function WorkspaceNotFound({ onBack }: { onBack: () => void }) {
  return (
    <div className="wsd">
      <div className="wsl__center">
        <h2 className="wsl__empty-title">Workspace not found</h2>
        <p className="wsl__empty-caption">
          It may have been deleted, or you may not have access to it.
        </p>
        <button type="button" className="cws__ghost" onClick={onBack}>
          <ArrowBackRoundedIcon sx={{ fontSize: 17 }} /> Back
        </button>
      </div>
    </div>
  );
}

export function WorkspaceNotOpen({
  reason,
  onBack,
}: {
  reason: string;
  onBack: () => void;
}) {
  return (
    <div className="wsd">
      <div className="wsl__center">
        <span className="cws__tile cws__tile--brand">
          <MeetingRoomOutlinedIcon sx={{ fontSize: 22 }} />
        </span>
        <h2 className="wsl__empty-title">Not open yet</h2>
        <p className="wsl__empty-caption">{reason}</p>
        <button type="button" className="cws__ghost" onClick={onBack}>
          <ArrowBackRoundedIcon sx={{ fontSize: 17 }} /> Back
        </button>
      </div>
    </div>
  );
}

const initials = (fullName: string) =>
  fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");

export function WorkspaceLocked({
  workspace,
  codeTry,
  setCodeTry,
  unlocking,
  onUnlock,
  onBack,
}: {
  workspace: Workspace;
  codeTry: string;
  setCodeTry: (value: string) => void;
  unlocking: boolean;
  onUnlock: () => void;
  onBack: () => void;
}) {
  // A try that ends with the code still typed in did not match (a match clears it).
  const [wrong, setWrong] = useState(false);
  const [shown, setShown] = useState(false);
  const wasUnlocking = useRef(false);
  useEffect(() => {
    if (wasUnlocking.current && !unlocking && codeTry) setWrong(true);
    wasUnlocking.current = unlocking;
  }, [unlocking, codeTry]);

  const { status, managers = [] } = workspace;
  const lead = managers[0]?.fullName;

  return (
    <div className="wsd__gate">
      <aside className="wsd__gate-art">
        <div className="wsd__gate-top">
          <span className="wsd__gate-chip">
            <LockOutlinedIcon sx={{ fontSize: 12 }} />
            Private
          </span>
          <span className={`wsd__gate-status wsd__gate-status--${status}`}>
            <span className="wsd__gate-status-dot" />
            {STATUS_LABEL[status] ?? status}
          </span>
        </div>

        <div className="wsd__gate-center">
          <LockIllustration open={unlocking} />
        </div>

        {lead && (
          <div className="wsd__gate-managers">
            <span className="wsd__gate-avatars">
              {managers.slice(0, 3).map((m) => (
                <span
                  key={m.id}
                  className="wsd__gate-avatar"
                  title={m.fullName}
                >
                  {initials(m.fullName)}
                </span>
              ))}
            </span>
            <span className="wsd__gate-managed">
              Managed by <b>{lead}</b>
              {managers.length > 1 && ` +${managers.length - 1}`}
            </span>
          </div>
        )}
      </aside>

      <section className="wsd__gate-form">
        <button type="button" className="wsd__gate-back" onClick={onBack}>
          <ArrowBackRoundedIcon sx={{ fontSize: 16 }} />
          Back
        </button>

        <div className="wsd__gate-panel">
          <div className="wsd__gate-title-row">
            <span className="wsd__gate-badge">
              <VpnKeyOutlinedIcon sx={{ fontSize: 20 }} />
            </span>
            <h3 className="wsd__gate-heading">Unlock workspace</h3>
          </div>
          <p className="wsd__gate-caption">
            {lead ? (
              <>
                Ask <b>{lead}</b> for the workspace code.
              </>
            ) : (
              "Ask your manager for the workspace code."
            )}
          </p>

          <form
            className={`wsd__key${wrong ? " wsd__key--wrong" : ""}`}
            onSubmit={(e) => {
              e.preventDefault();
              if (codeTry.trim() && !unlocking) onUnlock();
            }}
          >
            <div className="wsd__key-field">
              <input
                id="wsd-code"
                type={shown ? "text" : "password"}
                autoFocus
                autoComplete="off"
                spellCheck={false}
                className="wsd__key-input"
                maxLength={20}
                value={codeTry}
                onChange={(e) => {
                  setWrong(false);
                  setCodeTry(e.target.value.toUpperCase());
                }}
                placeholder=" "
                aria-invalid={wrong}
              />
              <label className="wsd__key-label" htmlFor="wsd-code">
                Workspace code
              </label>
              <button
                type="button"
                className="wsd__key-eye"
                title={shown ? "Hide code" : "Show code"}
                aria-label={shown ? "Hide code" : "Show code"}
                aria-pressed={shown}
                onClick={() => setShown((v) => !v)}
              >
                {shown ? (
                  <VisibilityOffOutlinedIcon sx={{ fontSize: 19 }} />
                ) : (
                  <VisibilityOutlinedIcon sx={{ fontSize: 19 }} />
                )}
              </button>
              <button
                type="submit"
                className="wsd__key-go"
                title="Unlock"
                aria-label="Unlock"
                disabled={!codeTry.trim() || unlocking}
              >
                {unlocking ? (
                  <CircularProgress size={16} sx={{ color: "#fff" }} />
                ) : (
                  <ArrowForwardRoundedIcon sx={{ fontSize: 19 }} />
                )}
              </button>
            </div>
            <p className="wsd__key-hint">
              {wrong ? (
                "That code didn't match — check it and try again."
              ) : (
                <>
                  Press <kbd>Enter</kbd> to unlock
                </>
              )}
            </p>
          </form>

          <p className="wsd__gate-note">
            <ShieldOutlinedIcon sx={{ fontSize: 15 }} />
            Rooms, tasks and chat stay hidden until it is unlocked.
          </p>
        </div>
      </section>
    </div>
  );
}
