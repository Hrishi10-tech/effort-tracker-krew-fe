# Editing, adding subtasks and deleting — frontend

What the frontend does with the two things the backend added: fields on the existing
`PATCH /role-user/updateTask`, and a new `POST /role-user/task/subtask`.

Both are reached from the **task detail panel** (`TaskDetailPanel`), which is the one
surface that already shows a task and its children together.

## 1. Editing — `PATCH /role-user/updateTask?id=<taskId>`

There is no "edit task" endpoint. The same call a board drop makes now takes the task's
own fields as well, so the frontend has two wrappers over one endpoint:

| Function | File | Sends |
| --- | --- | --- |
| `updateTaskLane(taskId, lane)` | `src/core/actions/action.ts` | `status`, `group_id` — a lane move, unchanged |
| `updateTask(taskId, fields)` | same | `description`, `priority`, `start_date`, `due_date`, `tags`, `sequential` |

They stay separate because they are two different user actions with two different failure
modes — a refused *move* is a `409` about the workflow, a refused *edit* is a `400` about
a field — not because the endpoint cares.

### Only what changed is sent

`updateTask` copies across every key present on `fields` and drops only `undefined`. The
edit form (`TaskEditForm`) builds `fields` by diffing against the row it opened on, so:

- a field nobody touched is **absent**, and the column is left alone;
- a date the user emptied is sent as **`null`**, which is the API's "clear it";
- a form where nothing moved does not call the API at all — an empty body is a `400`
  (`"Nothing to update: send status, group_id or an edited field"`), and there is nothing
  to save anyway, so Save just closes the form.

`priority` goes up as `HIGH` / `MEDIUM` / `LOW`, which is what the rest of the app already
stores; the API does not check the case.

### What the form offers

Name, priority, start date, due date and tags on any row. `sequential` only on a **main
task** — the API refuses it on a subtask, and a subtask has no children to order.

`assigned_to` is **not** offered, because the endpoint does not take it yet. The form says
so in as many words rather than leaving a missing field to be discovered. If reassignment
lands, it belongs here.

## 2. Adding subtasks — `POST /role-user/task/subtask`

`addSubtask(parentId, input)` in `src/core/actions/action.ts` adds one. Required:
`parent_id`, `description`. Optional and sent only when set: `assigned_to`, `priority`,
`start_date`, `due_date`, `tags`.

Nothing is sent for `project_id`, `room_id` or `status` — the server takes those from the
parent. Nor for `position`: omitted, the child goes last, which is where a just-added one
belongs, and sending it wrong would file the new subtask above the existing ones.

### Several at a time

The composer is the **same `SubtaskEditor` the create form uses** — rows are named, dragged
into order and given their own assignee, priority and dates — because breaking a task down
is one job whether it happens as the task is raised or a week later.

`handleSubtasksAdd` then sends them **one request at a time, in listed order**. That is not
timidity about concurrency: the endpoint appends, so the order they are sent in is the
order they end up in, and with "Run in order" on that order is the plan. Firing them in
parallel would shuffle it.

One request per row makes partial success real — four rows can leave two on the server and
two in the form — so the handler resolves with **how many were taken**. The composer drops
those and keeps the rest, and the message says `Added 2 of 4 — <the API's reason>`.

"Run in order" is a property of the parent, not of any child, so it goes up separately as
`PATCH /updateTask { sequential }`, last, and only when the toggle actually moved.

In a workspace room, each row's assignee is picked by **typing `@`**
(`shared/components/User/MentionPicker`) against the room's roster (`roomMembers`) — the
same list the create form validates against. The `@` opens the menu and is then stripped
from the query, so "@may" and "may" find the same person; arrow keys and Enter pick,
Backspace on an empty box takes the chip off, and a "Same as task owner" row unassigns.

The menu is fixed to the viewport and portalled to the body. It was absolutely positioned
inside the form first, which broke the subtask row: an absolutely positioned child still
counts towards its ancestors' scroll height, so the menu made the subtask list scrollable,
the browser scrolled the focused input into view, and the row being edited slid off the top
of its own list. Out of the flow it cannot move anything, and it flips above the field when
there is no room beneath it.
Outside a room the field is hidden and each child inherits the parent's assignee.

The picker replaced a dropdown, and it replaced it everywhere `SubtaskEditor` is used: this
composer, the board's Create Task dialog and the list view's create panel.

### Getting to it

The panel is reached by the **pencil beside the task's name** in the List view, which
appears on row hover (and stays put on touch, where there is no hover). It used to be
reached only through the subtask progress bar in the Action column — which a task with no
children does not have, so the one task most likely to need splitting was the one that
could not be opened at all.

The pencil is shown to whoever holds any part of the task and to whoever raised it
(`mayEditRow`), matching the per-card rule inside the panel. The panel also now opens on the
**Work** tab whether or not there are subtasks yet: the tab holds the main card and the
control that splits it.

## 3. Deleting — `DELETE /role-user/task?id=<taskId>`

`deleteTask(taskId)` in `src/core/actions/action.ts`. Id in the query string, not the body.
Deleting a main task takes every subtask with it, including ones assigned to other people;
deleting a subtask takes only that row.

### It always asks first

Two entry points, both behind the shared confirm dialog (`presentation/Dialog`):

- the **trash beside the pencil** on a List row (`MyTasksView`), and
- a **trash on every card** in the detail panel — the main task and each subtask.

The prompt names what goes rather than asking "are you sure": the task by name, the number
of subtasks going with it, that some of those may be other people's, and that the tracked
time goes too — the reports read the same rows, so a delete rewrites somebody's past
numbers. It is irreversible and there is no undo, so the wording carries the weight.

A manager's List row can be one piece of work assigned to several people — one row, several
task rows — so `handleRowDelete` deletes each in turn, says so in the prompt ("It is
assigned to 3 people, and every copy goes"), and reports how far it got if the run stops.

### Who gets the control

Narrower than who may edit, and much narrower than who may see (`mayDeleteTask`):

- SP;
- the task's creator, or the person it is assigned to;
- an AM over that person's board — in practice, the assignee being one of the users the
  AM's own list covers;
- for a subtask, the parent's creator as well.

On a room board everyone can read a shared task, and that must not mean everyone can
destroy it. The API enforces the same list and answers `403` with a message; this only
decides whether to draw the button.

### After it lands

`deleted_subtask_ids` would allow removing the rows by hand, and `parent` comes back for a
deleted subtask because its siblings' `is_blocked` / `blocked_by` shift when one disappears.
Neither is used: the list is reloaded, as everywhere else in this view. `deleted_subtasks`
is used only to say what happened. Deleting the task the panel is about closes the panel.

Codes: `400` no id, `403` not allowed, `404` already gone, `423` locked — all shown as-is.

## 4. Who sees the controls

Per row, not per task — a shared task's subtasks each have an owner:

- whoever **holds** the row, or
- whoever **created** the task.

The server enforces this as well; the check here only decides whether to draw the control,
so a refusal still arrives as a message rather than a blank failure.

## 5. After a write

Both handlers in `MyTasksView` reload the task list rather than splicing the response in.
The responses would allow it — an edit of a main task returns the whole card in
`/task-list` shape, and an add returns the decorated parent — but the panel derives the row
it shows from `tasks` by id, and every other write in that view already reloads.

Neither leaves a refusal to the snackbar alone — the form stays open with the typing in it
so it can be fixed and sent again. They say so differently, because the failures differ:
an edit is one request, so `handleTaskEdit` **rethrows**; an add is one request per row, so
`handleSubtasksAdd` **resolves with the count** that landed.

## 6. Errors

Every message from these two endpoints is written to be shown, so all of them are
displayed as-is with a fallback only when there is none:

| Code | Where from | Shown as |
| --- | --- | --- |
| `400` | bad priority, bad date, blank description, `sequential` on a subtask, empty body | the API's message |
| `404` | subtask add, parent not found | the API's message |
| `423` | subtask add, the task is locked | the API's message |

## Files

| File | What changed |
| --- | --- |
| `src/core/actions/action.ts` | `updateTask`, `addSubtask`, `deleteTask` |
| `src/core/services/userService.ts` | `createSubtask`, `deleteTask` (`patchTask` already existed) |
| `src/modules/user/types/index.ts` | `TaskEditFields`, `AddSubtaskInput`, `DeleteTaskResult` |
| `src/modules/dashboard/components/TaskEditForm.tsx` | new — the edit form and the multi-row add-subtask composer |
| `src/modules/dashboard/components/TaskDetailPanel.tsx` | the controls, and where the forms open |
| `src/modules/dashboard/components/MyTasksView.tsx` | `handleTaskEdit`, `handleSubtasksAdd`, `mayEditRow` and the row's pencil |
| `src/shared/utils/taskStatus.ts` | `toDateValue` — a stored date as a `<input type="date">` value |
| `src/styles/_task-detail-panel.scss` | `.tdp__edit*`, `.tdp__head-btn`, `.tdp__btn` |
| `src/styles/table.scss` | `.task-edit-btn` |
| `src/shared/components/User/MentionPicker.tsx` | new — the @-mention person picker |
| `src/modules/dashboard/components/SubtaskEditor.tsx` | assignee dropdown → the picker |
| `src/styles/_mention-picker.scss` | new |
