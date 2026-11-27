# Shared users scoped by domain — backend request

## What changes

Today `is_shared` means "visible to **every** manager". We want it to mean "visible to
managers who share a **domain** with this user".

Flow we're building:

1. A manager (AM) creates a user in Team Management and ticks **Shared across managers**.
2. Instead of picking projects, they pick **domains** (the form lists all domains).
3. Any manager assigned to one of those domains sees that user in their list.
4. That manager then assigns the shared user to specific projects, as normal.

Example: domains `Web` and `Mobile`. A shared user is created against both. A manager
assigned `Web` sees them; a manager assigned only to `Finance` does not.

The toggle is being **removed from the super-admin form** and only offered to AM, since
domain-scoped sharing is a manager-level concern.

## Good news — no new table

`domain_assignment` (Domain ↔ User many-to-many) already exists and managers already get
rows in it. A shared user's domains should be stored the same way, so the visibility check
is a self-join on one existing table.

## 1. Create user — `POST /role-sp/add-user`

Accept a list of domain IDs alongside the existing flag:

```json
{
  "fullName": "Priya Testing",
  "email": "priya@example.com",
  "password": "...",
  "role": "USER",
  "is_shared": true,
  "domain_ids": ["dom_ab12", "dom_cd34"]
}
```

- `domain_ids` — the domains this shared user belongs to. Please write one
  `domain_assignment` row per entry.
- Only meaningful when `is_shared` is true. If `is_shared` is false, ignore it.
- If `is_shared` is true and `domain_ids` is empty, please **reject with 400** rather than
  silently creating a user no manager can see.
- Field name is negotiable — say the word if you'd rather have `domains`, or a
  comma-separated string to match how `projects` is currently sent.

Note we send `role: "USER"` for shared users. The form pins it, because shared staff
(testers, QA, designers) are never managers.

## 2. List users — `GET /role-sp/list-users`

This is the actual behaviour change. `super-admin.repository.ts:434` currently reads:

```js
[Op.or]: [{ manager_id }, { is_shared: true }]
```

`{ is_shared: true }` is unqualified, so every shared user matches for every manager.
It needs to become "shared **and** shares a domain with the requesting manager":

```sql
manager_id = :managerId
OR (
  is_shared = true
  AND EXISTS (
    SELECT 1
    FROM tracker.domain_assignment shared_da
    WHERE shared_da.user_id = users.id
      AND shared_da.domain_id IN (
        SELECT domain_id
        FROM tracker.domain_assignment
        WHERE user_id = :managerId
      )
  )
)
```

Super admin should keep seeing all shared users regardless of domain.

Please also return the user's domains in each row so we can show which domains a shared
user covers, and pre-tick them on the edit form:

```json
{
  "id": "aB3xK9",
  "fullName": "Priya Testing",
  "role": "USER",
  "is_shared": true,
  "domains": [{ "id": "dom_ab12", "name": "Web" }],
  "projects": [{ "id": "...", "name": "..." }]
}
```

## 3. Edit user — `PATCH /role-sp/edit-user`

Accept `domain_ids` to replace the set (omit to leave unchanged). Same snake_case as
`is_shared` and `manager_id`.

Two things to confirm:

- `/edit-user` is guarded by `roleGuards.SuperAdmin`, so an **AM cannot change domains
  after creation** — they can only set them at create time. If AMs should be able to edit
  them, the guard needs to change. Your call.
- When domains are removed, should the shared user's `project_member` rows for projects in
  those domains be cleaned up? There's already similar cleanup logic around
  `super-admin.repository.ts:1107`. Our assumption is **yes** — otherwise a manager keeps
  a user on a project in a domain they no longer share.

## 4. Assigning projects

Step 4 of the flow uses the existing project-members endpoint. Please confirm an **AM** is
allowed to add a shared user to their project — the shared user has `manager_id` pointing
at whoever created them, so any check of the form "is this user on my team" would reject a
manager who merely shares the domain.

## Questions back to us

1. Field name — `domain_ids` array, or match the `projects` comma-separated string style?
2. Should an AM be able to share into a domain they are **not** assigned to? Our form
   currently lists *all* domains, so it's possible. Restrict it if you'd rather.
3. Should super admin be able to create shared users at all? We removed the toggle from
   their form, but the endpoint would still accept it from them.

## Blocker

`006_add_is_shared_to_users.sql` and `007_timestamps_to_timestamptz.sql` still need running
against the database. Nothing here works end-to-end until 006 is applied.
