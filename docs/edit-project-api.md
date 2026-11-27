# Edit Project modal — backend request

## What we built

Domains & Projects → Overview → **Projects** list. Every row's Actions cell now has an
outlined **Manage Members** button plus a **⋮** menu holding **Edit Project** and
**Change Status**. Edit Project opens the modal from the design.

| Field in the modal | How it is saved |
| --- | --- |
| Project Name | `PATCH /role-sp/project?id=` — **new endpoint, see 1** |
| Domain | same call, `domain_id` |
| Project Category | same call, written to **both** `project_category` and `client_department` |
| Due Date (date **and** time) | same call, `end_date` |
| Team Assigned | existing `POST` / `DELETE /role-sp/project-members` |

## 1. `PATCH /role-sp/project?id=<projectId>` — this does not exist yet

Everything except members needs one endpoint that we do not have. Today the only project
writes are `POST /project` (create), `PATCH /project-status?id=` (status only) and the two
`/project-members` routes. So **name, client/department and due date are not editable
through any API**. The modal is built and calls this route; it will 404 until it ships.

Request:

```json
{
  "name": "Effort Tracker",
  "domain_id": "4",
  "client_department": "Engineering",
  "project_category": "Engineering",
  "end_date": "2026-09-27T00:00:00.000Z"
}
```

| Field | Type | Notes |
| --- | --- | --- |
| `name` | string | trimmed, 1–100 chars. The modal enforces 100 with a live counter |
| `domain_id` | string \| number | must be a domain the caller can see. This is the modal's **Domain** field |
| `project_category` | string | one of `Engineering`, `Design`, `Marketing`, `Finance`, `HR`, `Operations`, `Electronics` — the same fixed list Create Project offers, now shared from one constant |
| `client_department` | string | **the same value as `project_category`.** `add-project` writes the category to both columns, so we kept that behaviour rather than inventing a new one. If you would rather store it once and derive the other, say so and we will send only `project_category` |
| `end_date` | string | full ISO 8601. The design's Due Date field carries a **time**, not just a date, unlike Create Project which is date-only |

`id` is in the **query string** here, matching `/project-status?id=` and `/delete-user?id=`
rather than the body style `edit-user` uses. Say the word if you'd rather it move into the
body and we will switch.

Please confirm: **omitted keys are left unchanged**, not nulled.

Response — anything consistent works; the FE only reads `message` on failure:

```json
{ "success": true, "message": "Project updated successfully", "data": { /* project */ } }
```

## 2. `progress` — not editable, read-only for now

**Resolved: dropped.** The modal no longer has a progress slider and the payload does not
carry `progress`. `GET /list-projects` still returns it and the table still renders the
bar — nothing changes there. Nothing in the frontend writes it.

Treat it as **derived / server-owned**. If it ever becomes a field a manager should set by
hand, add `progress` (integer 0–100) to the payload above and we will put the control
back.

## 3. Status — one way in, unchanged

**Resolved.** Status was removed from the modal, so `PATCH /project` does **not** carry it
and there is still exactly one write path: `PATCH /project-status?id=`, reached from the
status badge in the table and from ⋮ → Change Status. Whatever guards and side effects live
on that route (notifications, closing open tasks, stamping a completion date) stay the only
implementation — nothing to mirror.

If you'd rather the generic update accept `status` too, we can send it, but there is no
frontend need for it today.

## 4. AM access

There is no `/role-am/project`. `DomainProject` is the same screen for SP and AM, and
`updateProject` has no role branch, so an AM editing a project hits
`PATCH /role-sp/project` too. Guard it the way `user-details` is (AdminOrSuperAdmin) and
scope AM writes to projects their `list-projects` already returns.

Same note as `edit-user`: the frontend has no AM-specific project route, so either the
`/role-sp` one accepts both roles or we need `/role-am/project` and a branch on our side.

## 5. Members are still two extra round trips

The modal diffs the team against what the project started with and, after the `PATCH`
succeeds, fires `POST /project-members` for additions and `DELETE /project-members` for
removals. So one save can be three requests, and a member call failing after a successful
`PATCH` leaves the record saved but the team half-applied.

If `PATCH /project` accepted `user_ids: ["3","9"]` as a full replacement we would send
everything in one atomic call and drop the extra requests. Worth doing if it is cheap on
your side.
