import { useMemo, useRef, useState } from "react";
import { isAxiosError } from "axios";
import {
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import DownloadIcon from "@mui/icons-material/Download";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ErrorIcon from "@mui/icons-material/Error";
import CloseIcon from "@mui/icons-material/Close";

import { bulkCreateTasks } from "../../../../../core/actions/action";
import { useSnackbar } from "../../../../../contexts/SnackbarContext";
import SpinLoader from "../../../../../presentation/SpinLoader";
import { GENERAL_PROJECT } from "../../../../../shared/utils/projectName";
import { cardStyle, priorityColors } from "./constants";
import type { ProjectOption } from "./utils";
import {
  buildBulkPayload,
  downloadTaskTemplate,
  statusOf,
  parseTaskFile,
  rowsFromDrafts,
  PRIORITIES,
  type DraftRow,
  type ImportRow,
} from "./bulkImport";

type Mode = "excel" | "manual";
const BLANK_DRAFT_COUNT = 3;

type Props = {
  projects: ProjectOption[];
  createdBy?: string;
  /** Every imported task goes to this person, e.g. the one whose tasks are being viewed. */
  assigneeId?: string;
  assigneeName?: string;
  /** Inside a room, every imported task is saved to that room instead of General. */
  roomId?: string;
  roomName?: string;
  /** Imported from the General page: tasks get no project and no room. */
  general?: boolean;
  onCreated: () => void;
  onClose?: () => void;
};

const headCellSx = {
  fontSize: 12,
  fontWeight: 700,
  color: "var(--text-secondary)",
  backgroundColor: "var(--bg-surface)",
  whiteSpace: "nowrap" as const,
};
const cellSx = { fontSize: 13, color: "var(--text-primary)", borderColor: "var(--border-light)" };
const inputStyle = {
  width: "100%",
  fontSize: 13,
  padding: "5px 8px",
  borderRadius: 6,
  border: "1px solid var(--border-light)",
  backgroundColor: "var(--bg-surface)",
  color: "var(--text-primary)",
};

const BulkTaskImport = ({
  projects,
  createdBy,
  assigneeId,
  assigneeName,
  roomId,
  roomName,
  general = false,
  onCreated,
  onClose,
}: Props) => {
  const { showSnackbar } = useSnackbar();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [parsing, setParsing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [downloading, setDownloading] = useState(false);

  // A room's tasks all belong to its workspace's project, so there is nothing to pick.
  // A General task has no project and shows as "General".
  const fixedProject = general
    ? GENERAL_PROJECT
    : roomId && projects.length === 1
      ? projects[0].name
      : undefined;

  // "Fill here": the same import, typed into a grid instead of an Excel file.
  const [mode, setMode] = useState<Mode>("excel");
  const nextDraftId = useRef(1);
  const newDraft = (): DraftRow => ({
    row: nextDraftId.current++,
    taskName: "",
    projectName: fixedProject ?? (projects.length === 1 ? projects[0].name : ""),
    priority: "HIGH",
    startDate: "",
    dueDate: "",
  });
  const blankDrafts = () => Array.from({ length: BLANK_DRAFT_COUNT }, newDraft);
  const [drafts, setDrafts] = useState<DraftRow[]>(blankDrafts);
  // The server's reason for a typed row it refused; cleared when the row is edited.
  const [draftErrors, setDraftErrors] = useState<Record<number, string>>({});

  const manualRows = useMemo(
    () =>
      rowsFromDrafts(drafts, projects, fixedProject, general).map((r) =>
        draftErrors[r.row] ? { ...r, errors: [...r.errors, draftErrors[r.row]] } : r
      ),
    [drafts, projects, fixedProject, general, draftErrors]
  );
  const manualByRow = new Map(manualRows.map((r) => [r.row, r]));
  const manualErrorCount = manualRows.filter((r) => r.errors.length).length;

  const editDraft = (row: number, patch: Partial<DraftRow>) => {
    setDrafts((prev) => prev.map((d) => (d.row === row ? { ...d, ...patch } : d)));
    setDraftErrors((prev) => {
      const rest = { ...prev };
      delete rest[row];
      return rest;
    });
  };
  const removeDraft = (row: number) =>
    setDrafts((prev) => (prev.length > 1 ? prev.filter((d) => d.row !== row) : [newDraft()]));

  const activeRows = mode === "manual" ? manualRows : rows;
  const payload = useMemo(
    () => buildBulkPayload(activeRows, assigneeId, createdBy, roomId),
    [activeRows, assigneeId, createdBy, roomId]
  );
  const errorCount = rows.filter((r) => r.errors.length).length;
  // The file's "Assigned To" column says who it was downloaded for; warn on a mismatch.
  const fileAssignee = rows.find((r) => r.fileAssignee)?.fileAssignee;
  const wrongPerson =
    fileAssignee && assigneeName && fileAssignee.toLowerCase() !== assigneeName.trim().toLowerCase()
      ? fileAssignee
      : undefined;
  // Same check for the "Room" column.
  const fileRoom = rows.find((r) => r.fileRoom)?.fileRoom;
  const wrongRoom =
    fileRoom && roomName && fileRoom.toLowerCase() !== roomName.trim().toLowerCase()
      ? fileRoom
      : undefined;

  const reset = () => {
    setRows([]);
    setFileName("");
    if (inputRef.current) inputRef.current.value = "";
  };

  const handleTemplate = async () => {
    setDownloading(true);
    try {
      await downloadTaskTemplate(
        projects,
        assigneeName,
        roomId ? roomName : undefined,
        fixedProject
      );
    } catch {
      showSnackbar({ message: "Could not generate the template", severity: "error" });
    } finally {
      setDownloading(false);
    }
  };

  const handleFile = async (file?: File) => {
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) {
      showSnackbar({ message: "Please upload an .xlsx file", severity: "error" });
      return;
    }
    setParsing(true);
    setFileName(file.name);
    try {
      const parsed = await parseTaskFile(file, projects, fixedProject, general);
      if (!parsed.length) {
        showSnackbar({ message: "No task rows found in the file", severity: "warning" });
        reset();
        return;
      }
      setRows(parsed);
    } catch (e) {
      showSnackbar({ message: e instanceof Error ? e.message : "Could not read the Excel file", severity: "error" });
      reset();
    } finally {
      setParsing(false);
    }
  };

  const handleSubmit = async () => {
    if (!assigneeId) {
      showSnackbar({ message: "No person to assign the tasks to", severity: "error" });
      return;
    }
    if (!payload.length) return;
    setSubmitting(true);
    try {
      const result = await bulkCreateTasks(payload);
      if (mode === "manual") {
        // Created lines leave the grid; refused ones stay with the server's reason.
        const failed = new Map(result.errors.map((e) => [Number(e.row), e.message]));
        const sent = new Set(payload.map((p) => p.row));
        setDrafts((prev) => {
          const left = prev.filter((d) => !sent.has(d.row) || failed.has(d.row));
          return left.length ? left : blankDrafts();
        });
        setDraftErrors(Object.fromEntries(failed));
        showSnackbar(
          result.errors.length
            ? {
                message: `${result.created} task(s) created, ${result.failed} failed`,
                severity: result.created ? "warning" : "error",
              }
            : { message: `${result.created} task(s) created successfully`, severity: "success" }
        );
      } else if (result.errors.length) {
        // Keep the failed rows on screen with the server's reason.
        const serverErrors = new Map(result.errors.map((e) => [e.row, e.message]));
        setRows((prev) =>
          prev
            .filter((r) => serverErrors.has(r.row) || r.errors.length)
            .map((r) =>
              serverErrors.has(r.row) ? { ...r, errors: [...r.errors, serverErrors.get(r.row)!] } : r
            )
        );
        showSnackbar({
          message: `${result.created} task(s) created, ${result.failed} failed`,
          severity: result.created ? "warning" : "error",
        });
      } else {
        showSnackbar({ message: `${result.created} task(s) created successfully`, severity: "success" });
        reset();
      }
      if (result.created) onCreated();
    } catch (error) {
      const msg = isAxiosError(error) ? error.response?.data?.message : undefined;
      showSnackbar({ message: msg || "Failed to import tasks", severity: "error" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={onClose ? "p-4" : "rounded-3 border p-4 mb-4"} style={onClose ? undefined : cardStyle}>
      <SpinLoader isLoading={parsing} delay={0} label="Reading Excel..." />
      <SpinLoader isLoading={submitting} delay={0} label="Creating tasks..." />
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
        <div className="d-flex align-items-center gap-2">
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
              background: "linear-gradient(135deg, #16a34a, #22c55e)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <UploadFileIcon sx={{ color: "#fff", fontSize: 16 }} />
          </div>
          <h5 className="fw-bold mb-0" style={{ fontSize: 16 }}>
            Import Tasks from Excel
          </h5>
        </div>
        <div className="d-flex flex-wrap align-items-center gap-2">
          <ToggleButtonGroup
            size="small"
            exclusive
            value={mode}
            onChange={(_, next: Mode | null) => next && setMode(next)}
            disabled={submitting}
            sx={{
              "& .MuiToggleButton-root": {
                textTransform: "none",
                fontSize: 13,
                px: 1.5,
                py: 0.25,
                color: "var(--text-secondary)",
                borderColor: "var(--border-light)",
              },
              "& .MuiToggleButton-root.Mui-selected": {
                color: "#7c3aed",
                backgroundColor: "rgba(124,58,237,0.1)",
              },
            }}
          >
            <ToggleButton value="excel">Excel</ToggleButton>
            <ToggleButton value="manual">Fill here</ToggleButton>
          </ToggleButtonGroup>
          {mode === "excel" && (
            <>
              <Button
                size="small"
                variant="outlined"
                startIcon={downloading ? <CircularProgress size={14} /> : <DownloadIcon />}
                onClick={handleTemplate}
                disabled={downloading}
                sx={{ textTransform: "none", borderRadius: "8px", borderColor: "#7c3aed", color: "#7c3aed" }}
              >
                Download Template
              </Button>
              <Button
                size="small"
                variant="contained"
                startIcon={<UploadFileIcon />}
                onClick={() => inputRef.current?.click()}
                disabled={parsing || submitting}
                sx={{ textTransform: "none", borderRadius: "8px", backgroundColor: "#7c3aed", "&:hover": { backgroundColor: "#6d28d9" } }}
              >
                Upload Excel
              </Button>
            </>
          )}
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            hidden
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          {onClose && (
            <IconButton size="small" onClick={onClose} disabled={submitting} aria-label="Close">
              <CloseIcon fontSize="small" />
            </IconButton>
          )}
        </div>
      </div>
      <p className="mb-0" style={{ fontSize: 13, color: "var(--text-muted)" }}>
        {mode === "excel"
          ? "Download the template, fill one task per row, then upload it to preview and create all tasks at once."
          : "Type one task per row, then create them all at once."}
        {assigneeName && (
          <>
            {" "}All tasks will be assigned to <b style={{ color: "var(--text-primary)" }}>{assigneeName}</b>.
          </>
        )}
        {general && (
          <>
            {" "}They will be created as <b style={{ color: "var(--text-primary)" }}>{GENERAL_PROJECT}</b> tasks, with no project or room.
          </>
        )}
        {roomId && roomName && (
          <>
            {" "}They will be added to the room <b style={{ color: "var(--text-primary)" }}>{roomName}</b>.
          </>
        )}
      </p>
      {!general && projects.length === 0 && (
        <p className="mb-0 mt-2" style={{ fontSize: 13, color: "#b45309" }}>
          You aren't assigned to any project yet, so there is nothing to import tasks into.
        </p>
      )}

      {mode === "manual" && (
        <>
          <TableContainer
            className="rounded-3 border mt-3"
            sx={{ maxHeight: 380, borderColor: "var(--border-light)" }}
          >
            <Table stickyHeader size="small">
              <TableHead>
                <TableRow>
                  {["#", "Task", "Project", "Priority", "Start", "Due", "Check", ""].map((h, i) => (
                    <TableCell key={i} sx={headCellSx}>{h}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {drafts.map((d, i) => {
                  const checked = manualByRow.get(d.row);
                  const hasError = Boolean(checked?.errors.length);
                  return (
                    <TableRow
                      key={d.row}
                      sx={{ backgroundColor: hasError ? "rgba(220,38,38,0.06)" : undefined }}
                    >
                      <TableCell sx={cellSx}>{i + 1}</TableCell>
                      <TableCell sx={{ ...cellSx, minWidth: 240 }}>
                        <input
                          style={inputStyle}
                          value={d.taskName}
                          placeholder="Task name"
                          disabled={submitting}
                          onChange={(e) => editDraft(d.row, { taskName: e.target.value })}
                          onKeyDown={(e) => {
                            // Enter on the last line starts the next one.
                            if (e.key === "Enter" && i === drafts.length - 1) {
                              setDrafts((prev) => [...prev, newDraft()]);
                            }
                          }}
                        />
                      </TableCell>
                      <TableCell sx={{ ...cellSx, minWidth: 170 }}>
                        <select
                          style={inputStyle}
                          value={d.projectName}
                          disabled={submitting || Boolean(fixedProject)}
                          onChange={(e) => editDraft(d.row, { projectName: e.target.value })}
                        >
                          {!fixedProject && <option value="">Select project</option>}
                          {general && <option value={GENERAL_PROJECT}>{GENERAL_PROJECT}</option>}
                          {!general && projects.map((p) => (
                            <option key={String(p.id)} value={p.name}>{p.name}</option>
                          ))}
                        </select>
                      </TableCell>
                      <TableCell sx={cellSx}>
                        <select
                          style={inputStyle}
                          value={d.priority}
                          disabled={submitting}
                          onChange={(e) => editDraft(d.row, { priority: e.target.value })}
                        >
                          {PRIORITIES.map((p) => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                        </select>
                      </TableCell>
                      <TableCell sx={cellSx}>
                        <input
                          type="date"
                          style={inputStyle}
                          value={d.startDate}
                          disabled={submitting}
                          onChange={(e) => editDraft(d.row, { startDate: e.target.value })}
                        />
                      </TableCell>
                      <TableCell sx={cellSx}>
                        <input
                          type="date"
                          style={inputStyle}
                          value={d.dueDate}
                          min={d.startDate || undefined}
                          disabled={submitting}
                          onChange={(e) => editDraft(d.row, { dueDate: e.target.value })}
                        />
                      </TableCell>
                      <TableCell sx={{ ...cellSx, minWidth: 160 }}>
                        {hasError ? (
                          <span className="d-inline-flex gap-1" style={{ color: "#dc2626", fontSize: 12 }}>
                            <ErrorIcon sx={{ fontSize: 16 }} />
                            <span>{checked!.errors.join("; ")}</span>
                          </span>
                        ) : checked ? (
                          <span className="d-inline-flex align-items-center gap-1">
                            <CheckCircleIcon sx={{ fontSize: 18, color: "#16a34a" }} />
                            {statusOf(checked) === "completed" && (
                              <Chip
                                size="small"
                                label="Saves as completed"
                                color="success"
                                variant="outlined"
                                sx={{ fontSize: 11, height: 22 }}
                              />
                            )}
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell sx={cellSx}>
                        <IconButton
                          size="small"
                          onClick={() => removeDraft(d.row)}
                          disabled={submitting}
                          aria-label="Remove row"
                        >
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>

          <div className="d-flex flex-wrap align-items-center gap-2 mt-3">
            <Button
              size="small"
              startIcon={<AddIcon />}
              onClick={() => setDrafts((prev) => [...prev, newDraft()])}
              disabled={submitting}
              sx={{ textTransform: "none", color: "#7c3aed" }}
            >
              Add row
            </Button>
            {manualErrorCount > 0 && (
              <span style={{ fontSize: 12, color: "#d97706" }}>
                Rows with errors will be skipped until they are fixed.
              </span>
            )}
            <Button
              size="small"
              variant="contained"
              onClick={handleSubmit}
              disabled={submitting || payload.length === 0}
              sx={{ marginLeft: "auto", textTransform: "none", borderRadius: "8px", backgroundColor: "#16a34a", "&:hover": { backgroundColor: "#15803d" } }}
            >
              {submitting ? "Creating..." : `Create ${payload.length} Task${payload.length === 1 ? "" : "s"}${assigneeName ? ` for ${assigneeName}` : ""}`}
            </Button>
          </div>
        </>
      )}

      {mode === "excel" && rows.length > 0 && (
        <>
          <div className="d-flex flex-wrap align-items-center gap-2 mt-3 mb-2">
            <span style={{ fontSize: 13, fontWeight: 600 }}>{fileName}</span>
            <Chip size="small" label={`${rows.length} rows`} />
            <Chip size="small" color="success" variant="outlined" label={`${payload.length} tasks ready`} />
            {errorCount > 0 && <Chip size="small" color="error" variant="outlined" label={`${errorCount} with errors`} />}
          </div>

          {wrongPerson && (
            <div
              className="rounded-3 mb-2 px-3 py-2"
              style={{ fontSize: 13, color: "#b45309", backgroundColor: "rgba(245,158,11,0.1)" }}
            >
              This file was downloaded for <b>{wrongPerson}</b>, but these tasks will be assigned to{" "}
              <b>{assigneeName}</b>.
            </div>
          )}

          {wrongRoom && (
            <div
              className="rounded-3 mb-2 px-3 py-2"
              style={{ fontSize: 13, color: "#b45309", backgroundColor: "rgba(245,158,11,0.1)" }}
            >
              This file was downloaded for the room <b>{wrongRoom}</b>, but these tasks will be added to{" "}
              <b>{roomName}</b>.
            </div>
          )}

          <TableContainer
            className="rounded-3 border"
            sx={{ maxHeight: 380, borderColor: "var(--border-light)" }}
          >
            <Table stickyHeader size="small">
              <TableHead>
                <TableRow>
                  {["Row", "Task", "Project", "Priority", "Start", "Due", "Saves As", "Check"].map((h) => (
                    <TableCell key={h} sx={headCellSx}>{h}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((r) => {
                  const hasError = r.errors.length > 0;
                  const pColor = priorityColors[r.priority] || priorityColors.LOW;
                  return (
                    <TableRow
                      key={r.row}
                      sx={{ backgroundColor: hasError ? "rgba(220,38,38,0.06)" : undefined }}
                    >
                      <TableCell sx={cellSx}>{r.row}</TableCell>
                      <TableCell sx={{ ...cellSx, minWidth: 200 }}>
                        {r.taskName || <i style={{ color: "#9ca3af" }}>missing</i>}
                      </TableCell>
                      <TableCell sx={cellSx}>{r.projectName || "-"}</TableCell>
                      <TableCell sx={cellSx}>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: "2px 8px",
                            borderRadius: 6,
                            backgroundColor: pColor.bg,
                            color: pColor.text,
                          }}
                        >
                          {r.priority}
                        </span>
                      </TableCell>
                      <TableCell sx={{ ...cellSx, whiteSpace: "nowrap" }}>{r.startDate || "-"}</TableCell>
                      <TableCell sx={{ ...cellSx, whiteSpace: "nowrap" }}>{r.dueDate || "-"}</TableCell>
                      <TableCell sx={{ ...cellSx, whiteSpace: "nowrap" }}>
                        {!hasError && (
                          <Chip
                            size="small"
                            label={statusOf(r) === "completed" ? "Completed" : "Yet to start"}
                            color={statusOf(r) === "completed" ? "success" : "default"}
                            variant="outlined"
                            sx={{ fontSize: 11, height: 22 }}
                          />
                        )}
                      </TableCell>
                      <TableCell sx={{ ...cellSx, minWidth: 180 }}>
                        {hasError ? (
                          <span className="d-inline-flex gap-1" style={{ color: "#dc2626", fontSize: 12 }}>
                            <ErrorIcon sx={{ fontSize: 16 }} />
                            <span>{r.errors.join("; ")}</span>
                          </span>
                        ) : (
                          <CheckCircleIcon sx={{ fontSize: 18, color: "#16a34a" }} />
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>

          <div className="d-flex flex-wrap align-items-center justify-content-end gap-2 mt-3">
            {errorCount > 0 && payload.length > 0 && (
              <span style={{ fontSize: 12, color: "#d97706", marginRight: "auto" }}>
                Rows with errors will be skipped. Fix them in Excel and re-upload to include them.
              </span>
            )}
            <Button
              size="small"
              onClick={reset}
              disabled={submitting}
              sx={{ textTransform: "none", color: "var(--text-secondary)" }}
            >
              Clear
            </Button>
            <Button
              size="small"
              variant="contained"
              onClick={handleSubmit}
              disabled={submitting || payload.length === 0}
              sx={{ textTransform: "none", borderRadius: "8px", backgroundColor: "#16a34a", "&:hover": { backgroundColor: "#15803d" } }}
            >
              {submitting ? "Creating..." : `Create ${payload.length} Task${payload.length === 1 ? "" : "s"}${assigneeName ? ` for ${assigneeName}` : ""}`}
            </Button>
          </div>
        </>
      )}
    </div>
  );
};

export default BulkTaskImport;
