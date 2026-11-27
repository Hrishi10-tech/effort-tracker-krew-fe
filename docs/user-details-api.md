# `GET /role-sp/user-details` — one call for a single user's details

> **Status: live, and the Edit User modal consumes it.** Guard is
> `AdminOrSuperAdmin`, the same as `list-users`, so one route serves SP and AM —
> no `/role-am` variant needed. The envelope is `{ success, message, data }`
> (`sendResponse`); the frontend reads `response.data.data`.
>
> Field names follow **`PATCH /role-sp/edit-user` (camelCase)**, not `add-user`.
> The modal reads this response and PATCHes the same shape back. See
> "Outstanding: add-user disagrees" at the bottom.

## Why

The Edit User modal (User Management / Team Management) opens from a `list-users` row, and
that row does not carry enough to fill the form: Phone Number and Designation open blank,
and "Created On" has nothing behind it. We want **one call per row-open** that returns the
full record.

Suggested endpoint, matching the `?id=` style already used by `block-user` / `delete-user`:

```
GET /role-sp/user-details?id=USR-10023
```

(Also add it under `/role-am/...` if AM has to go through its own prefix — the frontend
already switches base URLs by role.)

## Response we want

```json
{
  "success": true,
  "data": {
    "id": "USR-10023",
    "fullName": "Pradeep Intern",
    "email": "pradeepintern@rhythmrx.ai",
    "role": "USER",

    "isBlocked": false,
    "is_shared": false,
    "manager_id": "USR-10001",

    "contactNumber": "9876543210",
    "jobTitle": "Intern",
    "employeeId": "EMP-1043",
    "department": "Engineering",
    "dateOfBirth": "1999-04-12",
    "bloodGroup": "O+",
    "workSchedule": "General",
    "joiningDate": "2026-08-10",

    "projects": [
      { "id": "4", "name": "AI kimi Cloud" },
      { "id": "7", "name": "BeatX V1" }
    ],
    "domains": [{ "id": "dom_ab12", "name": "Web" }],

    "createdAt": "2026-08-10T09:15:00.000Z",
    "lastSeenAt": "2026-08-19T10:22:00.000Z",
    "image": null
  }
}
```

### Field by field — what each one is for

| Field | Used for | Notes |
| --- | --- | --- |
| `id` | Account Information → User ID | |
| `fullName`, `email` | Basic Information | |
| `role` | Role select | Existing set: `USER` \| `DEVLOPER` \| `AM` \| `SP`, uppercase |
| `isBlocked` | Status select (Active / Blocked) | |
| `is_shared` | "Shared across all managers" toggle | |
| `manager_id` | Sent back unchanged on save | |
| `contactNumber` | Phone Number | **10 digits, no country code, no spaces** — the form validates `/^\d{10}$/` |
| `jobTitle` | Designation | |
| `employeeId`, `department`, `dateOfBirth`, `bloodGroup`, `workSchedule`, `joiningDate` | The modal's **Employment** section (added once these landed) | Date-only fields as `YYYY-MM-DD` so they drop straight into `<input type="date">` |
| `projects` | Projects chip picker | Array of `{ id, name }` — same shape `list-users` already returns. Ids as strings |
| `domains` | Needed for shared users, which are scoped by domain (see `shared-users-by-domain.md`) | Same `{ id, name }` shape |
| `createdAt` | Account Information → Created On | ISO 8601, UTC |
| `lastSeenAt` | Account Information → Last Active | ISO 8601, UTC. `null` when never seen |
| `image` | Avatar, if there is one | URL or `null` |

### Conventions

- **Field names match `PATCH /role-sp/edit-user` (camelCase)** — as shipped. The original
  ask said "match `add-user`", which turned out to be the odd one out; see the last
  section.
- Missing values as `null` or `""` — either is fine, just always send the key.
- Timestamps: ISO 8601 with the offset (`...Z`). We had a bug where naive timestamps
  rendered an hour early, so please don't send bare `YYYY-MM-DD HH:mm:ss`.

### Access control

- SP: any user.
- AM: their own team members, plus shared users in their domains. Anything else → `403`.
- Unknown or deleted id → `404` with `{ "success": false, "message": "User not found" }`.

## Two things we do NOT need here

- **Password** — never return it, not even hashed.
- **Access level / permissions** — there is no such field yet. If you add one, call it
  `accessLevel` with values `standard` \| `limited` \| `full` and the modal's disabled
  select will start working. Otherwise we drop that field from the design.

## Alternative, if a new route is a hassle

Adding these same fields to each row of `GET /role-sp/list-users` also works and saves a
round trip. The reason we are asking for a per-user route instead is payload size: the
list is paginated at 10 but the table only needs name/email/role/projects, so the rest
would be dead weight on every page load. Your call.

---

## What the frontend does with it

- `fetchUserDetails(id)` in `src/core/actions/spAction.ts`, typed as `UserDetails`
  in `src/shared/types/User.ts`.
- The modal fills instantly from the `list-users` row, then locks the form while
  `user-details` loads and replaces every field with the authoritative record.
  A failed call leaves the row data on screen with a snackbar rather than an
  empty modal.
- `lastSeenAt`: taken from this endpoint when present, but the row fallback can
  still carry the raw `"No login activity recorded"` sentinel, so both paths go
  through one `formatLastSeen` helper that renders anything unparseable as
  "No login activity".
- `createdAt` now fills the "Created On" box the design asked for.
- `employeeId`, `department`, `dateOfBirth`, `bloodGroup`, `workSchedule` and
  `joiningDate` gained an **Employment** section — until now `add-user` collected
  them and no screen could show or correct them.
- `domains` render as read-only chips, shown only for `is_shared` users.
- `manager_id` is read here and PATCHed back untouched, so a save never
  re-parents a user.

## Outstanding: `add-user` disagrees

`POST /role-sp/add-user` takes `job_title`, `employee_id`, … (snake_case, because
its controller forwards `req.body`), while `edit-user`, `user-details` and
`GET /role-sp/user` all use camelCase.

`CreateUser.tsx` sends **camelCase** (`jobTitle`, `employeeId`, `contactNumber`,
`dateOfBirth`, `bloodGroup`, `department`, `workSchedule`, `joiningDate`). If
`add-user` only reads snake_case, then every user created through the form has
those seven fields empty — which matches what we see: the Employment section and
Phone/Designation come back blank for existing users.

**Yes please to realigning `add-user` on camelCase with a transition period
accepting both.** Once it accepts camelCase, the create form needs no change. If
that will take a while, tell us and we will send both key spellings in the
meantime so newly created users stop losing the data.
