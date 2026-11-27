# Board View — every request the frontend sends

All paths are relative to `API_BASE_URL + /role-user`. Every GET also carries a
`_t=<epoch>` cache-buster; ignore it.

---

## 1. Load the lanes — on entering the Board

```
GET /task-groups
GET /task-groups?assigned_to=<userId>      // SP/AM viewing someone else's board
```

`assigned_to` is only sent when the viewer is SP or AM **and** an assignee filter
is set. Response as you already ship it: `{ success, data: [ {id, name, color,
position, status?} ] }`.

**Lanes are drawn entirely from this.** An empty group appears nowhere in
`/task-list`, so the board would lose it otherwise. If this call fails the board
falls back to three hard-coded status lanes and keeps working.

`status` on a group is optional and preferred if present. Without it the lane's
status is derived from the group's **name**, so renaming "In Progress" to
something unrecognised turns it into a plain group. Adding the column would make
that link explicit.

## 2. Load the cards

```
GET /task-list?date=<ISO>&page=1&limit=200[&assigned_to=][&project=][&status=]
```

- `limit=200` — the Board is not paginated; it wants the whole day in one call.
  If a day can exceed 200 tasks, say so and we will page it.
- `date` is the selected day as a full ISO timestamp.
- `status` is only sent when the Status filter is set; it may be a group name
  (`Production`) or a comma-separated pair (`in_progress,yet_to_start`).

Each task must include `group_id`, `group`, `start_date`, `due_date`,
`total_seconds` — the board buckets on `group_id` and the timer runs off
`total_seconds`.

---

## 3. Move a card — drag and drop

```
PATCH /updateTask?id=<taskId>
```

**Two bodies, and only two.** Every lane is a group in normal operation, so in
practice it is always the first:

```json
{ "group_id": "TG_J9ctquyY7orP" }
```

Only `group_id`; the backend derives the status from the group. The second shape
is a fallback used only if `/task-groups` returned nothing and the board fell
back to bare status lanes:

```json
{ "status": "completed", "group_id": null }
```

Notes:

- **An absent key means "leave it alone"**, not "set to null". A group drop
  deliberately sends no `status`.
- One request **per underlying task**. A card can be one task assigned to several
  people; the board fires a `Promise.all` of PATCHes, skipping any already on the
  target. With single-assignee tasks it is always one request.
- Illegal moves never reach you. The board enforces
  `yet_to_start → in_progress → completed → group → group` client-side and
  refuses the drop, so the 409s are a backstop, not the primary path.

## 4. Start / complete a card — from the task detail modal

Same endpoint, resolved to the group that drives the status:

```
PATCH /updateTask?id=<taskId>
Start Timer   → { "group_id": "<the In Progress group's id>" }
Complete Task → { "group_id": "<the Completed group's id>" }
```

Falls back to `{ "status": "in_progress", "group_id": null }` if the group list
is unavailable.

---

## 5. Create a task — the Board's modal

```
POST /task
```

```json
{
  "description": "Design landing page UI",
  "project": "Effort Tracker",
  "project_id": "xFv91SJKHWdHyu9",
  "assigned_to": "Yh3VS4ionqQWSMc",
  "created_by": "Yh3VS4ionqQWSMc",
  "priority": "MEDIUM",
  "status": "yet_to_start",
  "group_id": "TG_OReK0FIGcnvm",
  "start_date": "2026-09-02",
  "due_date": "2026-09-05",
  "tags": ["UI/UX", "Frontend"],
  "subtasks": [
    {
      "name": "Wire up the API call",
      "priority": "HIGH",
      "start_date": "2026-09-02",
      "due_date": "2026-09-03"
    }
  ]
}
```

- **`description` is the task's name.** That is what this API has always meant by
  the field; there is no separate title.
- **A new task always starts in Yet to Start** — status and `group_id` are both
  fixed to that lane, not chosen. It is where the board's only path begins.
- `project` (name) and `project_id` are both sent. Drop whichever you do not want.
- **`start_date` / `due_date` are the plan**, `YYYY-MM-DD`. They no longer ride in
  `end_time`, which you overwrite on completion — that was destroying the
  deadline the moment a task finished.
- **`start_time` is not sent on create.** It records actual work.
- One request per assignee, as before.

### Not stored yet

`tags` and `subtasks` have no column. They are sent so they start working the
moment you accept them; nothing breaks while you ignore them.

**`subtasks` needs a decision before you build it.** Each entry is a real task in
its own right — name, priority, start and due date — so most likely child rows in
`tasks` with a `parent_id`, which would give subtasks their own status and timers
for free. A separate table would not.

---

## 6. Groups — create, rename, remove

```
POST   /task-groups                  { "name": "Design Review", "color": "#7c3aed" }
PATCH  /task-groups?id=<groupId>     { "name": "Design QA" }
DELETE /task-groups?id=<groupId>
```

- The rename from a lane header sends only `name`. `color` and `position` use the
  same route and should be accepted the same way — we are not calling them yet,
  but recolour and reorder are the obvious next steps.
- Delete must leave the tasks alone: `ON DELETE SET NULL` on `tasks.group_id`, so
  they fall back to their status lane. The board reloads both lists afterwards and
  already expects that.
- 409 on a duplicate name, including a clash with a shared group. The dialog
  blocks duplicates it knows about, but two tabs can race.

---

## Still open on the backend

1. **`/task-list` errors return 304**, which has no body — a real failure arrives
   as an empty response the snackbar cannot read, and axios may treat it as a
   cache hit. `HTTP_statusCode.TaskFailed = 304` in `statuCode.ts`. Please make
   it 500.
2. **`end_time` → `due_date` backfill.** Tasks created before the split have
   `end_time` set and `due_date: null`; if those had deadlines, they are lost.
3. **`status` on `task_groups`** — see §1.
