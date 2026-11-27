# Board groups — backend request

## What we built

My Tasks → **Board View** is a kanban board. Three lanes are fixed and already work off
the existing `status` field: **To Do** (`yet_to_start`), **In Progress** (`in_progress`),
**Completed** (`completed`). Cards drag between them and save through the existing
`PATCH /role-user/updateTask`.

On top of that, a **+ New Group** button lets the user create their own lane — a name and
a colour, e.g. "Design Review" in purple. Tasks can be dragged into it.

Those groups currently have nowhere to live. **Everything below is what we need to store
them and link tasks to them.** Until it ships the board still works, it just shows the
three status lanes and the New Group actions fail with the API's error.

## The rule the board follows

Every lane is a row in `task_groups`, including To Do / In Progress / Completed. A task
sits in **exactly one** lane, decided in this order:

1. `task.group_id` is set and that group is on the board → that group's lane.
2. Otherwise → the lane whose group drives the task's `status`.

Step 2 is what makes existing tasks work with no migration: none of them have a `group_id`
yet, so they are placed by `status` against the group of the matching name.

The board also **normalises two things for display only**, without touching stored values:

- A group named "Yet to Start" is shown as **To Do**. Any other name is shown as typed.
- Lanes are ordered To Do → In Progress → Completed → Blocked, then the custom groups by
  `position`. The stored `position` of the status groups is ignored so the workflow always
  reads left to right; `position` still orders the custom groups among themselves.

## 1. New table: `task_groups`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | same id type as other tables | PK |
| `name` | string | required, max 40 chars (the UI enforces 40) |
| `color` | string | required, hex like `#7c3aed` |
| `position` | int | display order, ascending; used to order the lanes |
| `created_at` / `updated_at` | timestamp | |

**Scope — please confirm what you pick.** The frontend does not send an owner or a project;
it just asks for "the groups I should see". Per-user is what we assumed. Whatever you
choose, `GET /task-groups` should return only the groups the caller should see.

## 2. New column on `tasks`: `group_id`

| Column | Type | Notes |
| --- | --- | --- |
| `group_id` | nullable FK → `task_groups.id` | `ON DELETE SET NULL` |

`ON DELETE SET NULL` matters: when a group is deleted its tasks must fall back to their
status lane. The frontend already expects that and reloads the board after a delete.

## 3. `GET /role-user/task-groups` — new

No params. Same response envelope as `/task-list`.

```json
{
  "success": true,
  "message": "fetch groups successful",
  "data": [
    { "id": "aBc123", "name": "Design Review", "color": "#7c3aed", "position": 0 },
    { "id": "dEf456", "name": "On Hold",       "color": "#f59e0b", "position": 1 }
  ]
}
```

The frontend sorts by `position` and tolerates it being absent. A failure here is swallowed
— the board falls back to the three status lanes — so this route 404ing is safe but means
no groups.

## 4. `POST /role-user/task-groups` — new

```json
{ "name": "Design Review", "color": "#7c3aed" }
```

Please reject a duplicate `name` within the same scope with a clear `message` — the UI
already blocks duplicates it knows about, but two tabs can race. Assign `position` as
last + 1.

## 5. `PATCH /role-user/task-groups?id=<groupId>` — new

Partial update. The rename in the lane header sends only `name`:

```json
{ "name": "Design QA" }
```

`color` and `position` use the same route and should be accepted the same way (we are not
calling them yet, but reorder is the obvious next step).

## 6. `DELETE /role-user/task-groups?id=<groupId>` — new

Deletes the group. Its tasks keep their `status` and get `group_id = null` (see 2).

## 7. `PATCH /role-user/updateTask?id=<taskId>` — one field added

**Confirmed contract. Two shapes, that is all.**

Drop on a group lane — which is every lane in normal operation, since To Do /
In Progress / Completed are themselves rows in `task_groups`:

```json
{ "group_id": "TG_J9ctquyY7orP" }
```

Only `group_id`. The backend derives the status from the group.

Drop on a bare status lane — only reachable if `/task-groups` returned nothing and the
board fell back to hard-coded lanes:

```json
{ "status": "completed", "group_id": null }
```

`group_id: null` so the card leaves whatever group it was in.

Please treat an absent key as "leave it alone" rather than "set to null" — the group drop
deliberately sends no `status`.

## 8. `GET /role-user/task-list` — one field added to the response

Each task in `data[]` must include `group_id`. **This is the one that actually makes the
board work** — it is what each card is bucketed on. Without it every task falls back to its
status lane and groups look permanently empty even after a successful drop.

```json
{
  "id": "27P602RgSac8Kt4",
  "description": "board view task task add modal ui design",
  "status": "in_progress",
  "group_id": "aBc123",
  "priority": "Medium",
  "...": "unchanged"
}
```

Returning the nested group too (`"group": { "id", "name", "color" }`) would be nice but is
not required — the board already has the group list from route 3.

## Also worth knowing

- The board asks for one large page: `GET /task-list?...&page=1&limit=200`. If a day can
  exceed 200 tasks, tell us and we will page it.
- `created_at` is already returned and we now use it — a To Do card shows "Added <time>"
  since `start_time` and `end_time` are null until a task starts. No change needed.
- Nothing here touches the List or Gantt views.

## Summary of what to build

1. `task_groups` table (+ decide the scope).
2. `tasks.group_id`, nullable FK, `ON DELETE SET NULL`.
3. `GET` / `POST` / `PATCH` / `DELETE /role-user/task-groups`.
4. `PATCH /updateTask` accepts `group_id` (and `null`) — two shapes, see 7.
5. `GET /task-list` returns `group_id` on every task.

## Why each change is needed

Read as: **1–2 are where the data lives, 3–4 are how it is written, 5 is how it is read
back.** Miss the last one and the first four are invisible.

| # | Check in the current code | Why it is needed / what breaks without it |
| --- | --- | --- |
| 1 | No `task_groups` table exists | The group's name and colour are data the user creates. Today they live only in the browser, so they vanish on refresh and never reach another device or teammate. |
| 2 | `tasks` has `status`, nothing pointing at a group | This is the link — a group nothing can be put into is useless. Nullable because most tasks are in a status lane and belong to no group. `ON DELETE SET NULL` so deleting a group returns its tasks to their status lane instead of orphaning rows or cascade-deleting real work. |
| 3 | Nothing under `/role-user/task-groups` | One route per action the UI already performs: `GET` draws the lanes on load, `POST` is the Create Group button, `PATCH` is the inline rename in the lane header, `DELETE` is Remove group. All four 404 today. |
| 4 | The handler most likely reads only `{ status }` and drops other keys | This is the drag saving. If `group_id` is ignored the request returns 200, the card looks moved, then snaps back on the next load — the worst failure mode, because it looks like it worked. Must accept `group_id: null`, and must treat an **absent** key as "leave unchanged", since a group drop deliberately sends no `status`. |
| 5 | The `/task-list` response selects specific fields; `group_id` is not among them | **The one that makes or breaks the feature.** The board picks each card's lane by reading `group_id` off the task. If the response omits it the frontend sees `undefined` on every task, falls back to the status lane, and groups stay empty forever — even though the writes in 4 succeeded and the database is correct. |
