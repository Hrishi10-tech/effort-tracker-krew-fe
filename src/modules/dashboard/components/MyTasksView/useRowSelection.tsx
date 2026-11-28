import { useState } from "react";

import type { Column } from "../../../../shared/components/Table/types";
import { SelectAllBox } from "./BulkDelete";
import type { GroupedTask } from "./types";

/**
 * Checkbox selection over list rows, limited to the rows the viewer may
 * delete. Picks that leave the list (a new day, a filter) are dropped.
 */
export function useRowSelection(
  rows: GroupedTask[],
  selectable: (row: GroupedTask) => boolean
) {
  const [picked, setPicked] = useState<Set<string>>(() => new Set());

  const pickable = rows.filter(selectable);
  const chosen = pickable.filter((r) => picked.has(r.key));
  const allOn = pickable.length > 0 && chosen.length === pickable.length;

  const toggle = (key: string) =>
    setPicked((p) => {
      const next = new Set(p);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const column: Column<GroupedTask> = {
    key: "__select",
    width: 36,
    header: (
      <SelectAllBox
        checked={allOn}
        partial={chosen.length > 0 && !allOn}
        disabled={!pickable.length}
        onChange={() => setPicked(allOn ? new Set() : new Set(pickable.map((r) => r.key)))}
      />
    ),
    render: (row) =>
      selectable(row) ? (
        <input
          type="checkbox"
          className="bulk-check"
          checked={picked.has(row.key)}
          onChange={() => toggle(row.key)}
          onClick={(e) => e.stopPropagation()}
          aria-label={`Select ${row.description}`}
        />
      ) : null,
  };

  return { chosen, column, clear: () => setPicked(new Set()) };
}
