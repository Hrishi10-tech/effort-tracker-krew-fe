# Edit User modal — backend request

## What we built

User Management (SP) and Team Management (AM) now have a pencil icon on every row that
opens an **Edit User** modal, with two tabs: **User Details** and **Change Password**.

Wired against what exists today:

| Field in the modal | How it is saved now |
| --- | --- |
| Full Name, Email, Role | `PATCH /role-sp/edit-user` |
| Projects | `PATCH /role-sp/edit-user`, comma-separated ids (`projects: "1,4,9"`) |
| Shared across managers (SP only) | `PATCH /role-sp/edit-user`, `is_shared` |
| Phone Number, Designation | `PATCH /role-sp/edit-user` as `contactNumber` / `jobTitle` |
| Employee ID, DOB, Blood Group, Joining Date | `PATCH /role-sp/edit-user`, camelCase |
| New password | `PATCH /role-sp/edit-user` with `{ id, password }` — **unconfirmed**, see 3 |
| User ID, Created On, Last Active | Read-only, from `GET /role-sp/user-details` |
| Domains (shared users only) | Read-only, from `GET /role-sp/user-details` |

Everything below is what we need from the API to finish it.

## 1. `PATCH /role-sp/edit-user` — accept a partial payload

The modal sends only what the manager touched, e.g.

```json
{ "id": "USR-10023", "fullName": "Pradeep Intern", "projects": "1,4,9" }
```

Please confirm that omitted fields are **left unchanged** rather than nulled. In
particular a details-tab save carries no `password`, and a password-tab save carries no
`fullName`/`email`/`role`.

## 2. `contactNumber` and `jobTitle` — done, via a new endpoint

**Resolved.** `GET /role-sp/user-details?id=` is live and returns the whole
record, including `contactNumber`, `jobTitle`, `createdAt` and the six
employment fields. Spec and follow-ups: `user-details-api.md`. The original ask
is kept below for history.

### Original ask

`POST /role-sp/add-user` already takes both. Two asks:

- `PATCH /edit-user` should accept and persist them under the same names.
- `GET /role-sp/list-users` should **return** them per user. Right now it does not, so the
  modal opens with Phone Number and Designation blank even when the user has them — the
  manager has to retype or risk blanking a value. The frontend already reads
  `contactNumber` / `jobTitle` off the row and will populate the moment they appear.

Same request for **`createdAt`**: the design has a "Created On" box in Account
Information. Until `list-users` returns it we are showing **Last Active** there instead.

## 3. Password reset — we would rather not use `edit-user`

The Change Password tab currently sends `{ id, password }` to `edit-user`, because
`password` is already part of that payload's shape. Please confirm it is **hashed** on
that path, not stored raw.

A dedicated endpoint would be better, and we will switch to it:

```
PATCH /role-sp/reset-user-password
{ "id": "USR-10023", "password": "..." }
```

- Should only work on users the caller manages (an AM on their own team, SP on anyone).
- Should it force a password change on next login, the way `requirePasswordChange` does on
  create? Say the word and we will send that flag.
- Does anything need to happen to the user's existing session/token? Today we tell the
  manager to pass the password on manually; the user is not notified.

## 4. Permissions / Access Level — dropped

The design had a Standard / Limited / Full Access select. Nothing backs it — no column, no
payload, no enforcement — so the field has been **removed from the modal**. Nothing needed
from you. If access levels ever become real, add `accessLevel` (`standard` | `limited` |
`full`) to `user-details` and `edit-user` and we will put the select back.

`workSchedule` was dropped from the modal for the same reason — it is collected on create
and nobody edits it. The endpoint can keep returning it; we just do not render it.

## 5. Status — dropped from the modal

The Active / Blocked select is gone, so the modal no longer calls `block-user` /
`unBlock-user`. Those two endpoints now have **no caller anywhere in the frontend** —
blocking a user is not reachable from any screen. Leaving this noted in case that was not
the intent.

`department` was dropped from the modal at the same time; the endpoint can keep returning
it.
