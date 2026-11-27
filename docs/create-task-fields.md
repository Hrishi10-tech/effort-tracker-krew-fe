# Create Task modal — fields the API cannot store yet

## What we built

Board View → **+ Create Task** opens the full modal from the design: task name,
project, status, priority, type, start/due date **and time**, assignee, tags,
category, estimated time, track-time toggle, reminder, a description editor and an
attachments drop area, with a "Create another task" checkbox in the footer.

The List view keeps its existing slide-in panel; only the Board uses the modal.

## Saving today

These map onto `POST /role-user/task` as it already works:

| Field in the modal | Sent as |
| --- | --- |
| Task Name | `description` — this API's `description` **is** the task's name |
| Project | `project` |
| Status | `group_id` (the selected lane) + `status` |
| Priority | `priority` |
| Start Date + Start Time | `start_time`, combined into one ISO timestamp |
| Due Date + Due Time | `end_time`, combined into one ISO timestamp |
| Assignee | `assigned_to` — one request per assignee, as before |
| Track Time (on) | `status: "in_progress"` and `start_time: now` |
| Create another task | UI only — keeps the modal open, no payload |

## Not stored — needs columns

The modal sends these keys already, so each one starts working the moment the API
accepts it. No frontend change needed when they land.

| Key sent | Type | Notes |
| --- | --- | --- |
| `type` | string | Task / Bug / Feature / Improvement / Research |
| `tags` | string[] | free text, added with Enter or comma |
| `category` | string | Development / Design / QA / DevOps / Documentation / Meeting |
| `estimate` | string | as typed, e.g. `2h 30m`. A minutes int would be better if you prefer — say so and we will send that instead |
| `reminder` | string | `""` \| `10m` \| `1h` \| `1d`, relative to the due time. Firing the reminder is a backend job |
| `details` | string | the long description, max 500 chars, markdown. **Cannot reuse `description`** — that field holds the task name |

The lists above are hard-coded in `CreateTaskModal.tsx`. If Type and Category
should be configurable, they want their own tables and a `GET` each, like
`task-groups`.

## Attachments — needs an endpoint

There is no file upload route, and files cannot go in a JSON body. The drop area
collects and lists files, and says plainly that they are not uploaded, so nobody
believes they were saved.

To finish it we need either:

- `POST /role-user/task-attachment` accepting `multipart/form-data` with the task
  id, called after the task is created; or
- task creation itself as `multipart/form-data`.

Either way, tell us the field name, the size cap and the allowed types.

## One thing to confirm

`start_time` now carries a **planned** start when a task is created with a start
date, and the **actual** start once someone begins work — the same overloading
`end_time` already has (due date, then completion time). If you would rather keep
plan and actual apart, that is two more columns and we will send them separately.
