# Room shared tasks — frontend integration

What to send, what comes back, and what to delete. Every response below is
copied from the shapes the code actually produces.

Companion to `docs/room-shared-tasks-api.md`, which explains *why*. This file is
just the wire format.

**All routes are mounted on `/role-user` and need the normal auth cookie/token.**
Every response is wrapped:

```json
{ "success": true, "message": "...", "data": ... }
```

Errors are the same wrapper with `"success": false` and the message in
`message`. Show `message` directly — the ones that matter are written for that.

---

## Contents

1. [Create the shared task](#1-create-the-shared-task) — `POST /task`
2. [Read the board](#2-read-the-board) — `GET /task-list`
3. [Start / complete a subtask](#3-start--complete-a-subtask) — `PATCH /updateTask`
4. [Comments](#4-comments) — `POST` / `PATCH` / `DELETE /task-comment`
5. [Notifications](#5-notifications)
6. [Delete these from the frontend](#6-delete-these-from-the-frontend)
7. [Gotchas](#7-gotchas)

---

## 1. Create the shared task

### `POST /role-user/task`

**One request per task. Not one per assignee.**

```json
{
  "created_by": "USR_owner",
  "assigned_to": "USR_owner",
  "project_id": "xFv91SJKHWdHyu9",
  "room_id": "RM_9fBz3kTn2Wqe",
  "description": "Ship the checkout redesign",
  "priority": "HIGH",
  "status": "yet_to_start",
  "start_date": "2026-09-10",
  "due_date": "2026-09-30",
  "tags": ["checkout", "q3"],
  "sequential": true,
  "subtasks": [
    { "name": "Design the screens", "assigned_to": "USR_aaa", "position": 1, "priority": "HIGH",   "start_date": "2026-09-10", "due_date": "2026-09-15" },
    { "name": "Build the UI",       "assigned_to": "USR_bbb", "position": 2, "priority": "MEDIUM", "start_date": "2026-09-15", "due_date": "2026-09-24" },
    { "name": "QA pass",            "assigned_to": "USR_ccc", "position": 3, "priority": "LOW",    "start_date": "2026-09-24", "due_date": "2026-09-30" }
  ]
}
```

#### Field reference

| Field | Required | Notes |
| --- | --- | --- |
| `created_by` | yes | the logged-in user |
| `assigned_to` | yes | owner of the **main** task |
| `project_id` | yes | or `project` (name) — one of the two |
| `room_id` | no | **send it for a room task.** It is what makes the task readable by the room and what subtask assignees are validated against |
| `description` | yes | the main task title |
| `priority` | no | `"HIGH"` / `"MEDIUM"` / `"LOW"` (any case) — comes back title-cased, see [gotchas](#7-gotchas) |
| `status` | no | defaults `yet_to_start`. `"pending"` is accepted and stored as `yet_to_start` |
| `start_date` / `due_date` | no | `YYYY-MM-DD` |
| `tags` | no | array of strings, or a comma-separated string |
| `sequential` | no | **`true` = subtasks run strictly in `position` order.** Defaults `false` |
| `subtasks[]` | no | see below |

**`subtasks[]` entries:**

| Field | Required | Notes |
| --- | --- | --- |
| `name` | yes | the subtask title. `description` also accepted |
| `assigned_to` | no | **the room member who owns this subtask.** Omit → inherits the parent's assignee |
| `position` | no | omit → the 1-based array index. Two children on the same number are peers and don't block each other |
| `priority` | no | omit → inherits the parent's |
| `start_date` / `due_date` / `status` / `tags` | no | same formats as the parent |

`room_id` is inherited by every child — don't send it per subtask.

### Response — `201`

`data` is the created parent in the same read model `/task-list` returns, so you
can render the new card straight from it without a refetch.

```json
{
  "success": true,
  "message": "Task added successful",
  "data": {
    "id": "aB3xK9mQ2pLr7Tz",
    "daily_log_id": "Lg8Vn2QpXr4Ktz9",
    "project_id": "xFv91SJKHWdHyu9",
    "room_id": "RM_9fBz3kTn2Wqe",
    "group_id": null,
    "parent_id": null,
    "description": "Ship the checkout redesign",
    "priority": "High",
    "status": "yet_to_start",
    "sequential": true,
    "position": 0,
    "tags": ["checkout", "q3"],
    "start_date": "2026-09-10",
    "due_date": "2026-09-30",
    "start_time": null,
    "end_time": null,
    "total_seconds": 0,
    "total_time": null,
    "isLocked": false,
    "created_at": "2026-09-10T06:31:22.118Z",
    "updated_at": "2026-09-10T06:31:22.118Z",

    "assigned_to": "USR_owner",
    "created_by": "USR_owner",
    "assignedUser": { "id": "USR_owner", "fullName": "Ravi Menon", "email": "ravi@example.com" },

    "comments": [],
    "comment_count": 0,
    "subtask_count": 3,
    "subtask_done_count": 0,

    "dailyLog": {
      "id": "Lg8Vn2QpXr4Ktz9",
      "created_by": "USR_owner",
      "assigned_to": "USR_owner",
      "assignedUser": { "id": "USR_owner", "fullName": "Ravi Menon", "email": "ravi@example.com" }
    },

    "subtasks": [
      {
        "id": "Sb1Qw2Er3Ty4Ui5",
        "parent_id": "aB3xK9mQ2pLr7Tz",
        "room_id": "RM_9fBz3kTn2Wqe",
        "description": "Design the screens",
        "priority": "High",
        "status": "yet_to_start",
        "position": 1,
        "sequential": false,
        "start_date": "2026-09-10",
        "due_date": "2026-09-15",
        "tags": [],
        "total_seconds": 0,
        "isLocked": false,

        "assigned_to": "USR_aaa",
        "created_by": "USR_owner",
        "assignedUser": { "id": "USR_aaa", "fullName": "Asha Rao", "email": "asha@example.com" },

        "is_blocked": false,
        "blocked_by": null,

        "comments": [],
        "comment_count": 0,

        "group": null,
        "dailyLog": {
          "id": "Lg9Ap1BqCr2Dst3",
          "created_by": "USR_owner",
          "assigned_to": "USR_aaa",
          "assignedUser": { "id": "USR_aaa", "fullName": "Asha Rao", "email": "asha@example.com" }
        }
      },
      {
        "id": "Sb6Op7As8Df9Gh0",
        "description": "Build the UI",
        "status": "yet_to_start",
        "position": 2,
        "assigned_to": "USR_bbb",
        "assignedUser": { "id": "USR_bbb", "fullName": "Bo Chen", "email": "bo@example.com" },
        "is_blocked": true,
        "blocked_by": {
          "id": "Sb1Qw2Er3Ty4Ui5",
          "description": "Design the screens",
          "assignedUser": { "id": "USR_aaa", "fullName": "Asha Rao", "email": "asha@example.com" }
        },
        "comments": [],
        "comment_count": 0
      },
      {
        "id": "Sb1Zx2Cv3Bn4Mq5",
        "description": "QA pass",
        "status": "yet_to_start",
        "position": 3,
        "assigned_to": "USR_ccc",
        "assignedUser": { "id": "USR_ccc", "fullName": "Chi Okafor", "email": "chi@example.com" },
        "is_blocked": true,
        "blocked_by": {
          "id": "Sb1Qw2Er3Ty4Ui5",
          "description": "Design the screens",
          "assignedUser": { "id": "USR_aaa", "fullName": "Asha Rao", "email": "asha@example.com" }
        },
        "comments": [],
        "comment_count": 0
      }
    ]
  }
}
```

(The last two children are trimmed for length — they carry every key the first
one does.)

Note `blocked_by` on subtask 3 names **subtask 1**, not subtask 2. It is always
the *earliest* thing still outstanding, which is what someone waiting actually
needs to know.

This response has **no `project` and no `group` on the parent** — the create read
does not join them. `/task-list` does. Children do carry `group`.

### Errors

| Code | `message` | Meaning |
| --- | --- | --- |
| `400` | `subtasks[1].assigned_to (USR_bbb) is not a member of room RM_9fBz3kTn2Wqe` | show it against that row and refresh your member list |
| `400` | `subtasks[1].assigned_to (USR_bbb) is not a known user` | only when no `room_id` was sent |
| `400` | `Room not found` | stale `room_id` |
| `400` | `Either project or project_id is required` / `Project "X" not found` | |
| `423` | `Daily log is locked. Cannot add new task.` | that person's day is closed |

**Nothing is written when validation fails** — no partial task to clean up.

---

## 2. Read the board

### `GET /role-user/task-list`

| Param | Notes |
| --- | --- |
| `date` | **effectively required** (`YYYY-MM-DD`). Omit it and you must send `project` instead |
| `project` | project **name**. With no `date`, returns that project's tasks across all dates |
| `assigned_to` | SP/AM only: view one person's board |
| `status` | filter, comma-separated. Matches slugified, so `In Progress`, `in_progress` and `in-progress` all work |
| `page` / `limit` | default `1` / `10`. Pagination counts **parents only** |

### Who now gets a row

A caller gets a task when **any** is true:

1. they are the task's assignee, **or**
2. they are the assignee of **any of its subtasks**, **or**
3. they created it, **or**
4. it has a `room_id` and they are an **active** member of that room.

Rule 2 is the one that makes this feature visible: all three members now get the
**same main task**, with **all** of its subtasks — not just their own.

### Response — `200`

```json
{
  "success": true,
  "message": "fetch task successful",
  "data": [ { "...one task, same shape as the POST response..." } ],
  "totalPages": 3
}
```

Each parent in `data` carries everything shown in §1 **plus** the two joins the
create read omits:

```json
{
  "project": { "id": "xFv91SJKHWdHyu9", "name": "Checkout" },
  "group":   { "id": "Gp1...", "name": "Production", "color": "#8b5cf6", "position": 2 },
  "dailyLog": {
    "id": "Lg8...", "created_by": "USR_owner", "assigned_to": "USR_owner",
    "assignedUser": { "id": "USR_owner", "fullName": "Ravi Menon", "email": "ravi@example.com" },
    "creator":      { "id": "USR_owner", "fullName": "Ravi Menon", "email": "ravi@example.com" }
  }
}
```

**Empty board is `200`, not an error:**

```json
{ "success": true, "message": "No task found", "data": [], "totalPages": 0 }
```

### The fields you need for the UI

On the **parent**:

| Field | Use |
| --- | --- |
| `sequential` | whether to show the "runs in order" affordance |
| `subtask_count`, `subtask_done_count` | the "2 of 3" progress label — stop computing it |
| `comments`, `comment_count` | the thread on the main task |

On each **subtask**, already sorted by `position`:

| Field | Use |
| --- | --- |
| `assigned_to`, `assignedUser` | the avatar and name. `assignedUser` is `{ id, fullName, email }` — same shape as `dailyLog.assignedUser` |
| `position` | render order (already applied) |
| `is_blocked` | **disable the Start button when `true`** |
| `blocked_by` | `{ id, description, assignedUser }` or `null`. Use it for the tooltip: *"waiting on Design the screens (Asha Rao)"* |
| `comments`, `comment_count` | the thread on that subtask |

`is_blocked` is `false` for anything already `in_progress` or `completed` — it
answers "can Start be pressed", so there's no button to disable.

---

## 3. Start / complete a subtask

### `PATCH /role-user/updateTask?id=<task_or_subtask_id>`

The id goes in the **query string**, not the body. Unchanged.

```json
{ "status": "in_progress" }
```

Also unchanged: `{ "status": "...", "group_id": null }` for a status-lane drop,
`{ "group_id": "Gp1..." }` for a group drop. An absent key means "leave alone";
an explicit `null` means "clear".

### Response — `200`

```json
{
  "success": true,
  "message": "Task updated successfuly",
  "data": {
    "id": "Sb1Qw2Er3Ty4Ui5",
    "parent_id": "aB3xK9mQ2pLr7Tz",
    "description": "Design the screens",
    "status": "completed",
    "position": 1,
    "start_time": "2026-09-10T06:40:11.004Z",
    "end_time": "2026-09-10T09:12:47.881Z",
    "total_seconds": 9156,
    "total_time": "2h 32m",
    "comments": [],
    "comment_count": 0,
    "dailyLog": { "locked": false, "assigned_to": "USR_aaa" },

    "parent": {
      "id": "aB3xK9mQ2pLr7Tz",
      "description": "Ship the checkout redesign",
      "status": "in_progress",
      "sequential": true,
      "subtask_count": 3,
      "subtask_done_count": 1,
      "subtasks": [
        { "id": "Sb1Qw2Er3Ty4Ui5", "position": 1, "status": "completed",    "is_blocked": false, "blocked_by": null, "assignedUser": { "id": "USR_aaa", "fullName": "Asha Rao", "email": "asha@example.com" } },
        { "id": "Sb6Op7As8Df9Gh0", "position": 2, "status": "yet_to_start", "is_blocked": false, "blocked_by": null, "assignedUser": { "id": "USR_bbb", "fullName": "Bo Chen",  "email": "bo@example.com"  } },
        { "id": "Sb1Zx2Cv3Bn4Mq5", "position": 3, "status": "yet_to_start", "is_blocked": true,
          "blocked_by": { "id": "Sb6Op7As8Df9Gh0", "description": "Build the UI", "assignedUser": { "id": "USR_bbb", "fullName": "Bo Chen", "email": "bo@example.com" } } }
      ]
    }
  }
}
```

**`data.parent` is the whole parent card, fully recomputed** — status rolled up,
every child's `is_blocked` / `blocked_by` re-evaluated. Replace the card with it.
Notice subtask 2 became unblocked and subtask 3's `blocked_by` moved from 1 to 2.

`data.parent` is `null` when you updated a top-level task.

Two things about `data` itself (the row you updated):

- It carries `comments` / `comment_count`, but **not** `subtasks` — this read
  never fetched them. Use `data.parent`, or refetch `/task-list`.
- Its `dailyLog` is the slim `{ locked, assigned_to }` form, with no
  `assignedUser`. The full assignee objects are in `data.parent.subtasks[]`.

### Errors

| Code | `message` | Meaning |
| --- | --- | --- |
| `409` | `Build the UI can't start until Design the screens is completed` | **out-of-turn start.** Show the message as-is, then refetch — someone else moved |
| `409` | `A completed task cannot be reopened`, `A task must be started before it can be completed`, … | the pre-existing transition rules, unchanged |
| `423` | `Daily log is locked. Cannot update task status.` | |
| `404` | `Task not found` / `Group not found` | |
| `400` | `Invalid status. …`, `Nothing to update: …` | |

Match on the **`409`**, not on the message text — that copy will change.

The `409` is the backstop for two people clicking in the same moment.
`is_blocked` is what stops it happening in the first place.

---

## 4. Comments

There is **no GET route.** Comments arrive inside `/task-list` (and in every
`data.parent`). These three writes only mutate.

`task_id` is the **id of whatever the comment is on** — the main task or a
single subtask. Both are rows in `tasks`, so there is nothing special to do for
a subtask.

**Who may comment:** anyone who can read the task under §2. Same rule.

### The comment object

Every route returns this shape, and it is what sits in `task.comments[]`:

```json
{
  "id": "c_k4m9x2pq7z1w",
  "user_id": "USR_aaa",
  "user_name": "Asha Rao",
  "user": { "id": "USR_aaa", "fullName": "Asha Rao", "email": "asha@example.com" },
  "body": "waiting on design",
  "created_at": "2026-09-10T09:14:00.000Z",
  "updated_at": null
}
```

- **Render `user.fullName`; fall back to `user_name` when `user` is `null`.**
  `user` is the live user, resolved on read, so renames show through. `user`
  is `null` for a deleted account, and `user_name` is the snapshot taken when
  the comment was written.
- `updated_at !== null` → show your "edited" marker.
- `comments` holds the **newest 50**, oldest first. `comment_count` is the
  **true** total, so `comment_count > comments.length` means there are older
  ones. There is no "load older" route yet — ask if you need it.

### `POST /role-user/task-comment` → `201`

```json
{ "task_id": "Sb6Op7As8Df9Gh0", "body": "blocked on the Figma link" }
```

```json
{ "success": true, "message": "Comment added successfully", "data": { "...the comment object..." } }
```

Append it to your local array — the server appended it atomically, so you will
not clobber a comment someone else posted in the same moment.

`body` is plain text, max **2000** characters. Newlines and tabs are kept;
other control characters are stripped. Over-length is truncated, not rejected.

### `PATCH /role-user/task-comment` → `200`

```json
{ "task_id": "Sb6Op7As8Df9Gh0", "comment_id": "c_k4m9x2pq7z1w", "body": "unblocked, link found" }
```

Returns the updated comment. **Author only** — anyone else gets `403`.

### `DELETE /role-user/task-comment?task_id=<id>&comment_id=<id>` → `200`

Query params, **not** a body.

```json
{
  "success": true,
  "message": "Comment deleted successfully",
  "data": { "task_id": "Sb6Op7As8Df9Gh0", "comment_id": "c_k4m9x2pq7z1w", "deleted": true }
}
```

Allowed for the **author**, or **whoever created the task**.

### Mentions

To `@`-mention someone, put their **raw user id** after the `@` in `body`:

```json
{ "task_id": "Sb6...", "body": "@USR_bbb can you look at this?" }
```

The backend parses `@<user_id>` and notifies them. It raises nothing unless the
id is a real user **and** already on the task, so `@here` or an email address in
the body is harmless. If you render mentions as chips, store the id in the text
and resolve the display name from your own user list.

### Comment errors

| Code | When |
| --- | --- |
| `400` | empty `body`; missing `task_id` / `comment_id` |
| `401` | no session |
| `403` | you can't read the task; editing someone else's comment; deleting when you're neither author nor task creator |
| `404` | task or comment gone |

---

## 5. Notifications

Nothing new to call — the existing `GET /role-user/notifications` picks these up.
Four new `type` values to handle in your renderer:

| `type` | Title | Who gets it |
| --- | --- | --- |
| `task_subtask_assigned` | *New Subtask Assigned* | the subtask's assignee |
| `task_subtask_unblocked` | *Your Turn To Start* | the next subtask's assignee, when the one before theirs completes |
| `task_comment` | *New Comment* | everyone on the task or any subtask, except the author |
| `task_comment_mention` | *You Were Mentioned* | the mentioned user |

**`reference_id` is always the PARENT task id**, never the subtask — a subtask
has no card of its own, so that is the id a click should open.

`task_subtask_unblocked` is the one that matters: it is what stops the next
person having to poll the board to find out their turn came. It fires only for
the subtask that actually became startable.

A mentioned participant gets `task_comment_mention` **instead of**
`task_comment`, not both.

---

## 6. Delete these from the frontend

| Where | What to remove |
| --- | --- |
| `MyTasksView.handleModalCreate` | the loop that sends one `POST /task` per assignee. **Send one request.** Two rows for one task is now wrong |
| `MyTasksView.handleSubtaskStatus` | the local parent roll-up ("first child to start → parent in_progress, last to finish → completed"). The server does it in the same transaction. Use `data.parent` |
| wherever you compute it | subtask progress counts — use `subtask_count` / `subtask_done_count` |
| wherever you compute it | any local "can this subtask start" guess — use `is_blocked` |

Also: `canOpenMemberTasks` needs to allow a room member to open the shared task.
The backend now permits that read (rule 4 in §2).

---

## 7. Gotchas

**`priority` case changes.** You send `"HIGH"`, you get back `"High"`. The
column is an enum of `Low` / `Medium` / `High`. Compare case-insensitively.

**`status` `"pending"` becomes `"yet_to_start"`.** Accepted on create, stored
canonically.

**`status` can hold a group name.** Since migration 009, a task parked in a
custom lane carries that lane's **name** in `status` (`"Production"`), not one of
the four values. Don't assume `status` is always one of
`yet_to_start` / `in_progress` / `completed` / `blocked`.

**`date` is effectively required on `/task-list`.** Without it, and without
`project`, the request fails rather than defaulting to today.

**There is no `assigned_to` column on tasks.** Assignment lives on the daily
log. You don't need to care — every task and subtask now carries flat
`assigned_to`, `created_by` and `assignedUser` — but it explains why
`dailyLog` is still in the payload. Keep reading the flat fields; `dailyLog` is
unchanged and still there.

**Two children can share a `position`.** If you send the same number twice they
are peers and neither blocks the other. Send distinct numbers if you want a
strict chain.

**A day can be locked for one member and open for another.** Locking is
per-person, and a shared task now spans three people's days. So one member may
get `423` on their subtask while the others work normally.

**Nothing existing changed shape.** Every field in this document is either
additive or was already there. Current screens keep working while you build.

---

## One thing the backend still needs

Migration `018_room_shared_tasks.sql` has to be run before any of this works —
and until it is, **every** task read fails, not just the new ones. Confirm with
the backend that it has been applied to the environment you're pointing at.
