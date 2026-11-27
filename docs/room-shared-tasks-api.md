# Room shared tasks — backend request

## What we want to build

Inside a workspace **room** with 3+ members:

1. One member creates a **main task** for the room.
2. On that task he adds **subtasks**, and assigns **each subtask to a different room member**.
3. All of those members see the same main task and work on it together — each on their own
   subtask.
4. The subtasks run **in order**: subtask 2 cannot be started until subtask 1 is completed,
   so one person works while the next waits.
5. Anyone on the task can leave **comments**, on the main task or on a single subtask.

## What already works today

- `POST /role-user/task` accepts `subtasks: [{ name, priority, start_date, due_date }]`.
- `/task-list` returns children nested under `subtasks`, and the UI already renders them
  (`SubtaskList.tsx`) and starts/completes them.
- Rooms and `room_members` exist, so we know exactly who the assignable people are.

**Everything below is what is missing.** Until it ships, the modal can collect the extra
fields but a subtask still belongs to whoever owns the parent, nothing is ordered, and there
is nowhere to put a comment.

**No new tables.** Everything here is columns on `tasks` plus changes to existing routes.

---

## 1. `tasks` — four new columns

| Column | Type | Notes |
| --- | --- | --- |
| `room_id` | nullable FK → `rooms.id` | `ON DELETE SET NULL`. Also asked for in `workspace-api.md` §(b) |
| `position` | int, default 0 | Order of a child inside its parent. Only meaningful when `parent_id` is set |
| `sequential` | bool, default false | Set on the **parent**. When true its children run strictly in `position` order |
| `comments` | JSON / JSONB, default `[]` | See §5 |

---

## 2. `POST /role-user/task` — accept the new fields

`room_id` and `sequential` on the main task, and **`assigned_to` + `position` inside each
subtask**. That last one is the change the whole feature rests on: today every subtask
inherits the parent's `assigned_to`, so a task cannot be split across people.

```json
{
  "description": "Ship the checkout redesign",
  "project_id": "xFv91SJKHWdHyu9",
  "room_id": "RM_9fBz3kTn2Wqe",
  "assigned_to": "USR_owner",
  "priority": "HIGH",
  "status": "yet_to_start",
  "start_date": "2026-09-10",
  "due_date": "2026-09-30",
  "sequential": true,
  "subtasks": [
    { "name": "Design the screens", "assigned_to": "USR_aaa", "position": 1,
      "priority": "HIGH", "start_date": "2026-09-10", "due_date": "2026-09-15" },
    { "name": "Build the UI", "assigned_to": "USR_bbb", "position": 2,
      "priority": "MEDIUM", "start_date": "2026-09-15", "due_date": "2026-09-24" },
    { "name": "QA pass", "assigned_to": "USR_ccc", "position": 3,
      "priority": "LOW", "start_date": "2026-09-24", "due_date": "2026-09-30" }
  ]
}
```

**Validation:** each `subtasks[].assigned_to` must be a member of the room named by
`room_id`. Return `400` naming the offending index if not — the picker only offers room
members, so a failure here means something is out of date on our side and we want to say so.

Please also **let us stop duplicating the parent**. Right now, to give a task to two people
the frontend sends `POST /task` once per assignee, producing two independent rows
(`MyTasksView.handleModalCreate`). With per-subtask assignees that is wrong: the room needs
**one** main task with three children. We will send exactly one request per task — no change
needed from you beyond accepting it.

---

## 3. `GET /role-user/task-list` — change who gets the task

This is the change that makes the feature visible at all. Today the list scopes by
`assigned_to`, so only the parent's owner sees the main task — the other two members would
see nothing.

**The rule we need:** a caller gets a task row when **any** of these is true:

- they are the task's `assigned_to`; **or**
- they are the `assigned_to` of **any of its subtasks**; **or**
- they created it (`created_by`).

**Those three, and no more** — see the correction below. Membership of the room is not by
itself a reason to return somebody else's task.

When someone is included only because of a child, still return the **whole** parent with
**all** of its subtasks nested — they need to see who is ahead of them and whether that
person has finished. Each nested subtask needs to carry:

| Field | Why we need it |
| --- | --- |
| `assigned_to` | Whose subtask it is |
| `assignedUser: { id, fullName, email }` | The avatar and name on the row. Same shape as `dailyLog.assignedUser`, which we already read |
| `position` | To render them in order |
| `is_blocked` (bool) | See §4 |
| `blocked_by: { id, description, assignedUser }` or `null` | So the row can name what it is waiting on and who has it, instead of just being greyed out |
| `comments`, `comment_count` | See §5 |

`is_blocked` / `blocked_by` are **computed at read time**, not stored — please do not add
columns for them.

### Authorization — **correction, please change this**

An earlier version of this doc suggested "a task with a `room_id` is readable by every member
of that room", and that is what shipped as rule 4. **It is too broad and we need it dropped.**

**What it does today:** a member opens their own task page inside a room and gets *every task
in the room* — their colleagues' work included. Rules 1–3 above are exactly right and are all
the shared-task feature needs. Rule 4 is the one causing it.

| Rule | Keep? |
| --- | --- |
| 1. They are the task's assignee | **keep** |
| 2. They are the assignee of any of its subtasks | **keep** — this is what makes a shared task visible to everyone working it |
| 3. They created it | **keep** |
| 4. It has a `room_id` and they are a member of that room | **drop** |

Being in a room means you share *work*, not that you can read everyone's list. A member still
sees the shared task and all of its subtasks — through rule 2, because they hold one of them —
which is the whole point, and rule 4 adds nothing to it.

Managers are unaffected: SP/AM open anybody's board through `assigned_to`, below.

### `assigned_to` must filter for **every** role

The parameter table says `assigned_to` is "SP/AM only". That conflates two different things:

- **Visibility** — what a caller is *allowed* to see. Role-based, and yours to enforce.
- **Filtering** — what they *asked for*. Never widens anything, so there is no reason to
  restrict it by role.

Today a USER sending `assigned_to=<their own id>` has it ignored, so nothing narrows the
result and they get everything the visibility rules allow. Please honour `assigned_to` for
all roles, applied **after** the visibility rules — a USER asking for somebody else's id
should get their own visible set narrowed to nothing, not an error and not a widening.

Together with dropping rule 4, that makes a member's room page show exactly their own tasks.

**On our side:** the frontend already sends `assigned_to` on every one of these requests, and
now also drops any row the viewed person is not on before rendering. That guard is a
stop-gap — it cannot repair `totalPages`, which still counts what you returned, so a page can
render lighter than its own pagination claims. It comes out as soon as this lands.

---

## 4. `PATCH /role-user/updateTask?id=` — two rules

### (a) Enforce the order

When the parent has `sequential: true`, a child may only move to `in_progress` if every
child with a lower `position` is `completed`.

- Allowed → `200`, as today.
- Blocked → **`409`** with a message we can show as-is, e.g.
  `{ "message": "Build the UI can't start until Design the screens is completed" }`.

The `is_blocked` flag from §3 is what lets us disable the Start button up front; the `409` is
the backstop for two people clicking at the same moment.

### (b) ~~Roll the parent's status up on the server~~ — **RETRACTED. Please turn it off.**

An earlier version of this doc asked you to move the parent roll-up onto the server: first
child to start sets the parent `in_progress`, last child to finish sets it `completed`. You
built that, and it works. **We now need it gone.**

**The rule we actually want:** a subtask and the task it belongs to are **separate units of
work with separate clocks**. Starting a subtask starts *that subtask*. It must not touch the
parent's `status`, its `start_time`, its `end_time` or its `total_seconds`.

The main task is started and completed by **its own assignee**, from its own card in the
detail panel, with a normal `PATCH /updateTask` against the parent's id — exactly like any
other task.

**Why.** A room task is split across three people. The parent belongs to the person who
raised it, and their clock is the time *they* spend on it — coordinating, reviewing, writing
it up. When the first subtask starts, that person has not started anything, so a parent that
flips to In Progress and starts counting is reporting time nobody worked. It also takes the
Start button away from the one person entitled to press it.

**What to change:**

| Trigger | Before | Now |
| --- | --- | --- |
| A child moves to `in_progress` | parent → `in_progress`, `start_time` set | parent untouched |
| The last child moves to `completed` | parent → `completed`, `end_time` set | parent untouched |
| `PATCH /updateTask` on the **parent's** id | (unused for a task with children) | the normal transition rules, as for any task |

**Keep returning `data.parent`.** It is still needed and still correct — a child's move
changes the `is_blocked` / `blocked_by` of its siblings, and that recomputation is the thing
we read it for. Just don't let its own `status` or timestamps move as a side effect.

**Nothing to change on our side.** The frontend already does not roll the parent up, reads
`data.parent` only to report what happened, and gives the main task its own Start / Complete.
So the moment you stop rolling up, this is correct end to end.

**One thing to confirm:** if all three subtasks finish and nobody completes the parent, the
task sits In Progress (or Not Started) with 3/3 done. We think that is right — somebody has
to say the work is accepted. Tell us if you would rather it auto-completed and we will put
the affordance somewhere sensible instead.

### (c) A parent cannot be completed while its subtasks are open — **please enforce**

Separate *start* does not mean separate *finish*. We are currently seeing a task badged
**DONE** on the list beside a "1/2" subtask counter, which is simply reporting something
untrue: one of its two pieces is still pending.

**The rule:** reject a move to `completed` on a task that has subtasks, unless **every** one
of them is `completed`.

```
PATCH /role-user/updateTask?id=<parent id>   { "status": "completed" }
→ 409 { "message": "Can't complete this task — 1 subtask still to finish" }
```

A `409` again, and the message is written to be shown as-is.

This is a **guard, not a roll-up**. Finishing the last subtask still must not complete the
parent by itself — see (b). It only stops the parent being finished *early*.

The frontend does **not** pre-empt this. A task's Complete is offered to its owner whether
its children are open or not — they are separate units of work with separate clocks, which
is the whole point of (b) — so this guard is the only thing between a stale page and a task
badged DONE beside "1/2". Please enforce it server-side; the `409` message is shown as-is.

**Existing rows.** Whatever put those two tasks into `completed` with unfinished children,
they are wrong now and we cannot fix them from the UI: the transition rules refuse to reopen
a completed task. Either relax that for this case or correct the rows directly — there should
be very few.

---

## 5. Comments — on the `tasks` row, not a new table

A subtask is already a row in `tasks`, so the `comments` column from §1 covers comments on
the main task **and** on any subtask with no extra work. `comment_count` is the array length.

Each element:

```json
{ "id": "c_a1b2c3", "user_id": "USR_aaa", "body": "waiting on design",
  "created_at": "2026-09-10T09:14:00Z", "updated_at": null }
```

`body` capped at 2000 chars, plain text for now. `updated_at` stays null until edited, so we
can show "edited".

### The one thing that must be right

**Append atomically in the database** — Postgres `jsonb` `||` / `jsonb_set`, MySQL
`JSON_ARRAY_APPEND` — **not** read-the-array-into-Node, push, write-it-back. This feature is
three or more people commenting on the same task at once, and a read-modify-write silently
drops comments when two land in the same moment. Same for edit and delete: operate on the
element in SQL, or take a row lock.

### Routes

| Route | Body / params | Notes |
| --- | --- | --- |
| `POST /role-user/task-comment` | `{ task_id, body }` | Returns the created comment object |
| `PATCH /role-user/task-comment` | `{ task_id, comment_id, body }` | Author only, else `403` |
| `DELETE /role-user/task-comment?task_id=<id>&comment_id=<id>` | — | Author, or whoever created the task |

**No GET route** — comments come back inside `/task-list` (§3).

We still need these three writes rather than letting the client PATCH the array itself: a
whole-array write from the browser both loses concurrent comments and lets anyone rewrite
someone else's.

Who may comment: anyone who can read the task under §3.

### What we accept by not using a table

- No pagination. A task with hundreds of comments ships the whole array on every
  `/task-list`. If that worries you, return the newest 50 and we will add a "load older"
  route when it actually bites.
- No FK on `user_id` — a deleted user leaves a dangling id. Either store `fullName` at write
  time or resolve it on read; tell us which and we will render accordingly.
- No cross-task comment queries without a scan. We do not need any today.

### One thing not to do

Do **not** store a comment as a row in `tasks` with a `type = 'comment'` flag. It looks like
reuse, but comments would then be counted as subtasks, appear on the board as cards, and be
pulled into the sequential-order and parent-status rules in §4.

---

## 6. Notifications

The notification system already exists and **nothing about it changes** — same table, same
four routes, same row shape. All we need are four new `type` values raised by the events
below. The frontend already renders them; they will start appearing the moment you emit them.

### What the frontend already does with a notification row

Unchanged, listed so there is no doubt about the contract we read:

| Route | Used for |
| --- | --- |
| `GET /role-user/notifications?page=&limit=` | the panel list — we read `data[]` and `totalPages` |
| `GET /role-user/notifications/count` | the unread badge — we read `data.unreadCount` |
| `PATCH /role-user/notifications/read` `{ notification_id }` | clicking one |
| `PATCH /role-user/notifications/read-all` | "Mark all read" |

And the row itself:

```json
{
  "id": "...",
  "user_id": "USR_bbb",
  "type": "task_subtask_unblocked",
  "title": "Your Turn To Start",
  "message": "\"Design the screens\" is done — \"Build the UI\" is ready for you.",
  "reference_id": "aB3xK9mQ2pLr7Tz",
  "is_read": false,
  "created_at": "2026-09-10T09:12:47.881Z"
}
```

`title` and `message` are rendered **verbatim** — we do not compose copy from the type. So the
wording is yours, and it should name the thing it is about: a message that says "a subtask was
completed" is no use to somebody holding four of them.

### The four new types

| `type` | Suggested title | Raised when | Goes to |
| --- | --- | --- | --- |
| `task_subtask_assigned` | *New Subtask Assigned* | a task is created (or edited) with `subtasks[].assigned_to` set to them | that subtask's assignee |
| `task_subtask_unblocked` | *Your Turn To Start* | a subtask completes and that makes the next one startable | the assignee of the subtask that just became startable |
| `task_comment` | *New Comment* | a comment is posted on a task or any of its subtasks | everyone assigned to the task or one of its subtasks, **except the author** |
| `task_comment_mention` | *You Were Mentioned* | a comment's `body` contains `@<user_id>` | the mentioned user |

Three rules that matter:

1. **`reference_id` is always the PARENT task id** — never a subtask id. A subtask has no page
   of its own; we open the task it belongs to and the subtask is a row inside it. Sending a
   subtask id gives us a link that opens nothing.
2. **`task_subtask_unblocked` fires only for the subtask that actually became startable** —
   not for every remaining one. On a `sequential` task that is exactly one person. On a
   non-sequential task nothing was blocked, so nothing fires.
3. **A mentioned participant gets `task_comment_mention` instead of `task_comment`, not both.**

### Do not notify people about their own actions

The author of a comment, the person who completes their own subtask, the person who assigned a
subtask to themselves — none of them need telling. Every event above should skip the actor.

**On our side:** the four types have icons and colours, and clicking one opens the task —
`/{role}/dashboard?tab=myTasks&task=<reference_id>`, which lands on the task list and opens
that task's detail panel. That is why rule 1 matters.

---

## 7. Still outstanding from the earlier docs

- **`tags`** — sent by the create form, still no column (`create-task-fields.md`).

---

## Summary — the whole change list

1. `tasks`: add `room_id`, `position`, `sequential`, `comments`. **No new tables.**
2. `POST /task` accepts `room_id`, `sequential`, and `assigned_to` + `position` per subtask.
3. `/task-list` returns a task to subtask assignees too, with each child's assignee,
   `position`, `is_blocked`, `blocked_by`, `comments`, `comment_count`.
4. `PATCH /updateTask` refuses an out-of-order start with `409`. It does **not** roll the
   parent's status up — see §4b, which retracts that: a subtask's move never touches the
   task it belongs to. It **does** refuse to complete a parent whose subtasks are still
   open (§4c).
5. Three `task-comment` routes, appending atomically in the DB.
6. Notifications for assignment, unblocked, comment and mention.
7. `tags` column, still pending from before.

Nothing here changes an existing response shape — it only adds fields — so the current screens
keep working while you build it.
