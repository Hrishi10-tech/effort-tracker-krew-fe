import { useEffect, useRef, useState } from "react";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";

import Dialoge from "../../../../presentation/Dialog";
import SpinLoader from "../../../../presentation/SpinLoader";
import type { GroupedTask } from "./types";

/** The header checkbox: on, off, or part of the rows picked. */
export function SelectAllBox({
  checked,
  partial,
  disabled,
  onChange,
}: {
  checked: boolean;
  partial: boolean;
  disabled: boolean;
  onChange: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = partial;
  }, [partial]);
  return (
    <input
      ref={ref}
      type="checkbox"
      className="bulk-check"
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      aria-label="Select all tasks"
    />
  );
}

/** The bar over the list while rows are picked, and its confirm step. */
export function BulkDeleteBar({
  chosen,
  busy,
  onClear,
  onDelete,
}: {
  chosen: GroupedTask[];
  busy: boolean;
  onClear: () => void;
  onDelete: (rows: GroupedTask[]) => Promise<unknown>;
}) {
  const [confirming, setConfirming] = useState(false);
  if (!chosen.length) return null;

  const taskCount = chosen.reduce((n, r) => n + r.tasks.length, 0);
  const label = taskCount === 1 ? "1 task" : `${taskCount} tasks`;

  return (
    <>
      <div className="bulk-bar" role="region" aria-label="Selected tasks">
        <span className="bulk-bar__count">{label} selected</span>
        <button type="button" className="bulk-bar__clear" onClick={onClear} disabled={busy}>
          Clear
        </button>
        <button
          type="button"
          className="bulk-bar__delete"
          onClick={() => setConfirming(true)}
          disabled={busy}
        >
          <DeleteOutlineIcon sx={{ fontSize: 16 }} />
          Delete
        </button>
      </div>

      <Dialoge
        open={confirming}
        data="delete"
        busy={busy}
        title={`Delete ${label}?`}
        message="Their subtasks are deleted with them. This cannot be undone."
        confirmLabel="Yes, delete"
        onClose={() => setConfirming(false)}
        onConfirm={() => {
          // The dialog steps aside so the Rx loader shows while the delete runs.
          setConfirming(false);
          void onDelete(chosen).finally(onClear);
        }}
      />

      <SpinLoader isLoading={busy} label={`Deleting ${label}…`} />
    </>
  );
}
