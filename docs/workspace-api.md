# Workspaces, rooms & room members — backend request

## What we built

A **Create Workspace** page at `/:role/workspace-setup` (SP and AM), reached from the `+`
beside **Workspace** in the sidebar. It is a four-step wizard:

1. **Workspace Details** — name, workspace code, status, description
2. **Projects & Rooms** — pick **one** project, then create the rooms (teams) inside it
3. **Assign Users** — drag people into rooms
4. **Review & Create** — confirm, then **Create Workspace**

Nothing is written until step 4's button. The whole draft lives in component state, so
abandoning the wizard leaves nothing behind.

> **Status: live.** Everything in sections 1–7 below shipped on the backend on
> 3 Sep 2026 and the frontend is wired to it — the wizard reads the real project and user
> lists and writes through `POST /role-user/workspaces`. Those sections are kept as the
> record of what was agreed. **What is still outstanding is in "Round 2" at the bottom.**

---

## Assumptions to confirm

1. **Which prefix.** Both SP and AM can open the page, so we assumed these live on
   **`/role-user`** — the same prefix as the recently added `/task-groups` and
   `/list-projects` — with the role check done server-side. Say the word if you would
   rather mirror them under `/role-sp` and `/role-am` and we will branch by role.
2. **Owner.** The frontend does **not** send a creator. Take it from the session, the way
   the other endpoints do. The Review step displays the signed-in user as "Created by",
   read from our own Redux user, not from the API.
3. **Scope of `GET`.** A list request just asks for "the workspaces I should see". Whatever
   rule you pick, please have `GET` return only those.
4. **One project per workspace.** That is the current rule in the UI: picking a different
   project card discards the rooms built under the previous one. See "If a workspace should
   hold several projects" at the bottom if that is wrong.

---

## 1. New table: `workspaces`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | same id type as other tables | PK |
| `name` | string | **required**, the only field the UI insists on. Please pick a max — we suggest 60 — and we will enforce it in the input |
| `code` | string, nullable | The "Workspace Key", e.g. `PD-2026`. The UI uppercases as you type. Tell us if it must be unique and we will validate before submit |
| `status` | enum, default `planning` | Exactly `planning` \| `active` \| `on_hold` \| `completed` — see the note on values below |
| `description` | text, nullable | Free text |
| `project_id` | nullable FK → `projects.id` | The one project this workspace covers. Nullable so a workspace can outlive a deleted project |
| `created_by` | FK → users | From the session, not the payload |
| `created_at` / `updated_at` | timestamp | |

### Status values — please store these strings verbatim

`planning`, `active`, `on_hold`, `completed`. The UI maps them to the labels "Planning",
"Active", "On Hold", "Completed". If you would rather store different tokens, tell us the
list and we will map to it — the important thing is that we agree, because the Review step
and the status chip both render off this value.

**`completed` is new — please add it to the enum.** It is the end of a workspace's life: the
work is finished. It is reachable only through `PATCH` (a workspace is never *created*
finished), and unlike the other two closed states it stays **open to its members** — a
finished workspace nobody can open is a record nobody can read. So whatever read rule you
apply for `active`, apply for `completed` too.

## 2. New table: `rooms`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | same id type as other tables | PK |
| `workspace_id` | FK → `workspaces.id` | `ON DELETE CASCADE` — a room has no meaning without its workspace |
| `project_id` | FK → `projects.id` | Denormalised today (derivable from the workspace), but keep it: it is what lets a workspace hold several projects later without a migration |
| `name` | string | **required**. We suggest max 40, matching the room name input |
| `position` | int | Display order, ascending. Send `0,1,2…` in creation order; we will use it to order rooms in the UI |
| `created_at` / `updated_at` | timestamp | |

## 3. New table: `room_members`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | same id type as other tables | PK |
| `room_id` | FK → `rooms.id` | `ON DELETE CASCADE` |
| `user_id` | FK → `users.id` | `ON DELETE CASCADE` |
| `created_at` | timestamp | |

**The constraint we rely on:**

- `UNIQUE (room_id, user_id)` — nobody twice in the same room.
- ~~**A user is in at most one room per workspace.**~~ **RETRACTED — see Round 4.**
  A person may be in several rooms of one workspace. Do **not** add
  `UNIQUE (workspace_id, user_id)`; it would block the intended behaviour.

---

## 4. `POST /role-user/workspaces` — the call the wizard makes

**This is the important one.** The wizard writes once, at the end, so we want the whole
tree created in a single transaction. If any part fails, nothing should be left behind — a
half-created workspace with no rooms is worse than an error, because the user has no way to
finish it from the UI.

### Request

```json
{
  "name": "Product Delivery",
  "code": "PD-2026",
  "status": "planning",
  "description": "Everything shipping in Q3.",
  "project_id": "68b1f0c2d4a1e5f7a9b3c210",
  "rooms": [
    {
      "name": "Design Team",
      "position": 0,
      "member_ids": [
        "68a2b1c3d4e5f6a7b8c9d011",
        "68a2b1c3d4e5f6a7b8c9d012"
      ]
    },
    {
      "name": "Backend Team",
      "position": 1,
      "member_ids": ["68a2b1c3d4e5f6a7b8c9d013"]
    }
  ]
}
```

**Field notes**

| Field | Required | Notes |
| --- | --- | --- |
| `name` | yes | Trimmed before sending |
| `code` | no | Omitted (not sent as `""`) when blank |
| `status` | yes | Always sent; defaults to `planning` in the UI |
| `description` | no | Omitted when blank |
| `project_id` | yes | Exactly one. The UI will not enable **Continue** without it |
| `rooms` | yes, ≥ 1 | The UI will not enable **Continue** past step 2 with zero rooms |
| `rooms[].member_ids` | yes, ≥ 1 | The UI will not enable **Continue** past step 3 until every room has at least one member |

The last three are already gated in the frontend, so you should not see them empty — but
please validate anyway rather than trusting us.

### Response

Same envelope as the other endpoints (`{ success, message, data }`). Return the created
tree with **server ids**, because the wizard's ids (`r_ab12cd`, from `demoId()`) are
throwaway client-side ids:

```json
{
  "success": true,
  "message": "workspace created successfully",
  "data": {
    "id": "68c9a1b2c3d4e5f6a7b80001",
    "name": "Product Delivery",
    "code": "PD-2026",
    "status": "planning",
    "description": "Everything shipping in Q3.",
    "created_by": "68a2b1c3d4e5f6a7b8c9d000",
    "created_at": "2026-09-03T09:14:22.000Z",
    "project": {
      "id": "68b1f0c2d4a1e5f7a9b3c210",
      "name": "Effort Tracker"
    },
    "rooms": [
      {
        "id": "68c9a1b2c3d4e5f6a7b80002",
        "name": "Design Team",
        "position": 0,
        "members": [
          {
            "id": "68a2b1c3d4e5f6a7b8c9d011",
            "fullName": "Mayookh",
            "role": "Developer"
          }
        ]
      }
    ]
  }
}
```

`rooms[].members[]` embedded like this is what the Review step and any later workspace
screen need. Returning only ids would mean a second round of lookups to render a name.

---

## 5. Endpoints for editing an existing workspace

The wizard only creates. These are what any "manage workspace" screen will need, and they
follow the `?id=` convention already used by `/task-groups`:

| Method & path | Body | Notes |
| --- | --- | --- |
| `GET /role-user/workspaces` | — | List. Same shape as above per row; `rooms` may be omitted here and fetched per workspace |
| `GET /role-user/workspaces?id=<id>` | — | One workspace, with `project` and `rooms[].members[]` embedded |
| `PATCH /role-user/workspaces?id=<id>` | any of `name`, `code`, `status`, `description`, `project_id` | Partial |
| `DELETE /role-user/workspaces?id=<id>` | — | Cascades to rooms and room members |
| `POST /role-user/rooms` | `{ workspace_id, project_id, name, position }` | |
| `PATCH /role-user/rooms?id=<id>` | `{ name?, position? }` | |
| `DELETE /role-user/rooms?id=<id>` | — | Cascades to its members |
| `POST /role-user/room-members` | `{ room_id, user_id }` | **Plain insert — see Round 4.** An earlier version of this doc asked for a move; that is retracted. A person may be in several rooms of one workspace |
| `DELETE /role-user/room-members?room_id=<id>&user_id=<id>` | — | The `×` on a member, and the "drag here to remove" strip |

---

## 6. Two endpoints we need for the pickers

The wizard currently reads both from seed data. Swapping to the real ones is the only
frontend change needed once these are confirmed.

| Picker | Endpoint | Status |
| --- | --- | --- |
| The project cards on step 2 | `GET /role-user/list-projects` | **Already exists** — we use it in the Create Task modal. No change needed |
| The people on step 3 | `GET /role-sp/list-users` | Exists, but see below |

For the user picker we need, per user, **at minimum**: `id`, `fullName`, `role`. The
avatars are initials derived from `fullName`, and the role shows under the name on every
card and in the Review list. If `list-users` is SP-only, we need an AM-reachable
equivalent, since AM can open this page too.

---

## 7. Error responses

Please return real error codes — `400` for validation, `403` for a role that may not create
a workspace, `409` for a duplicate `code` if you make it unique, `500` for a failure.

Flagging this because of the wart we hit on tasks: `HTTP_statusCode.TaskFailed` is **304**,
and a `304` carries no body, so the frontend cannot show the server's message and axios
does not treat it as an error. If any of these new endpoints reuse that enum, the same
thing will happen here.

---

## Why each piece is needed

| # | What is missing today | What breaks without it |
| --- | --- | --- |
| 1 | No `workspaces` table | The name, code, status and description exist only in component state. Clicking **Create Workspace** shows a success summary and then the data is gone on refresh — it never reaches another device or teammate |
| 2 | No `rooms` table | Rooms are the whole point of steps 2 and 3. Without them there is nothing to assign users to |
| 3 | No `room_members` table | Step 3 is a drag-and-drop that writes nowhere |
| 3 | ~~No "one room per workspace per user" constraint~~ | **Retracted — see Round 4.** Several rooms per person is the intended behaviour, and the Review step now lists all of them |
| 4 | No create endpoint | The one thing the page exists to do |
| 4 | Not transactional | A partial write leaves a workspace the user cannot finish or find, with no UI to repair it |
| 4 | Response without server ids | We would have to re-fetch immediately to learn the real ids of everything we just created |
| 4 | Response without `rooms[].members[]` | The Review step and any later workspace view would need an N+1 of lookups just to show names |
| 6 | `list-users` may be SP-only | AM can reach this page; the user picker would be empty for them |
| 7 | `304` used for failures | The user sees a generic error instead of the server's message, and a failed create can look like it succeeded |

---

## If a workspace should hold several projects

Say so and we will change the UI back — the project step was multi-select two revisions
ago. On your side that means dropping `workspaces.project_id` and adding a join table:

```
workspace_projects (workspace_id, project_id)  UNIQUE (workspace_id, project_id)
```

`rooms.project_id` already anticipates this, which is why we kept it. The `POST` payload
would become `"project_ids": [...]` and each room would carry its own `project_id`.

---

# Round 2 — what the new workspace UI needs

The wizard is wired to the live API and works end to end. The **workspace page**
and the **sidebar tree** are built on top of it, and three things in the design
have no data behind them yet. Each is listed with what we do today instead, so
nothing is blocked — these are improvements, not blockers.

## 1. `rooms.description` — a line about what the room is for

The design gives every room card a sentence: *"Handles user interface and
client-side development."* There is nowhere to put it.

| | |
| --- | --- |
| **Add** | `rooms.description` — text, nullable. Suggest max 200 |
| **Accept on** | `POST /role-user/rooms`, `PATCH /role-user/rooms?id=`, and each entry of `rooms[]` in `POST /role-user/workspaces` |
| **Return on** | every room object, wherever rooms are embedded |
| **Today** | the card shows the name only, and the space is closed up |

## 2. Task counts per room, and per workspace

The design shows **"5 Tasks"** on each room card and **"18 Tasks"** in the
workspace hero. Tasks currently have no link to a room at all.

Two ways, and the first is enough for the UI:

**(a) Counts in the response** — cheapest. Add to each room object:

```json
{ "id": "RM_9fBz3kTn2Wqe", "name": "Frontend", "task_count": 5, "done_count": 2 }
```

…and `task_count` / `done_count` on the workspace itself for the hero.

**(b) `tasks.room_id`** — nullable FK → `rooms.id`, `ON DELETE SET NULL`,
accepted on `POST /task` and returned on `/task-list`. This is the real fix: it
would let the room page ask for *its* tasks instead of deriving them.

**What we do today:** the room page derives its tasks — every task on the
workspace's project that is assigned to somebody in that room. That is right in
the normal case, but **a person who is in two rooms on the same project has
their tasks counted in both**. We cannot fix that from the frontend; (b) does.
The room card and the hero simply omit the task count for now.

If you do (b), please also accept `room_id` when the room page creates a task —
it already sends `project_id`, `assigned_to`, `priority`, `status` and
`group_id`.

## 3. Rooms on the list endpoint (small, optional)

`GET /role-user/workspaces` returns each row with `project` but no rooms, so the
**sidebar tree** has to make a second call — `GET /workspaces?id=` — the first
time a workspace is expanded, just to name its rooms.

If each list row carried a slim rooms array:

```json
"rooms": [{ "id": "RM_9fBz3kTn2Wqe", "name": "Frontend" }]
```

…the tree would open instantly with no extra request. Purely a nicety — we cache
the fetched tree, so it is one call per workspace per visit either way.

## Also worth knowing

- **`POST /role-user/rooms` is now used from the UI.** The workspace page has an
  **Add Room** button that calls it with `{ workspace_id, name, position }` and
  then re-reads the workspace. It relies on `project_id` being optional and
  inherited, exactly as you documented.
- **The workspace key is copyable** on the page, so `code` is now user-facing
  text rather than an internal field. If you decide to make it unique, we will
  validate before submit and surface the `409`.
- **Room colours.** The design tints each room card differently. We are showing
  them all in the one brand violet, because that was asked for explicitly
  earlier. Nothing needed from you either way — say the word and it is a
  one-line change on our side.

---

# Round 3 — private workspaces, join keys, and room access

## What is being asked for

1. A workspace is **private or public**.
2. A private one can only be opened **with its workspace key**.
3. A user assigned to a room **can enter that room only** — not the other rooms in
   the workspace.
4. A user can enter a room **only once a manager allows it**.

All four are backend rules. The frontend cannot enforce any of them — it can only
render what the API returns and hide what it is told to hide. Below is what we
need, in the order it matters.

## Read this first: the key cannot be the authorisation

Points 2 and 4 pull in opposite directions, and 2 on its own is not safe:

- **`code` is already on screen.** The workspace page prints "Workspace Key:
  PD-43FDNJ" with a copy button. Anyone who can see the workspace can read it, so
  it is not a secret from the people already in it.
- **Keys are short and guessable.** They are user-typed, max 20, and look like
  `PD-2026`. As a credential that is brute-forceable in seconds.

So please do **not** make "correct key implies access". Make it:

> **key produces a join request. Manager approval produces access.**

That satisfies point 4 anyway, and it makes point 2 safe: guessing a key gets
someone a pending row a manager will decline, not entry. This is the model
everything below is written against.

If you would rather the key alone let someone in, then it has to become a real
secret: a separate long random `join_key` (say 24+ chars, server-generated,
rotatable), never shown to non-managers, and the page must stop printing it.
Tell us which and we will change the page to match — the copy button belongs to
one model or the other, not both.

---

## 1. `workspaces.visibility`

| Column | Type | Notes |
| --- | --- | --- |
| `visibility` | enum, default `private` | Exactly `private` or `public` |

- **Accept on** `POST /role-user/workspaces` and `PATCH /role-user/workspaces?id=`
- **Return on** every workspace object, list and detail alike
- **Same lowercase-token rule as `status`** — we keep the labels in the UI, so a
  database CHECK on those two values is welcome

What each should mean:

| | Who can read the workspace |
| --- | --- |
| `public` | any authenticated user |
| `private` | SP, the creator, and anyone with an **active** membership in one of its rooms. Everybody else gets `404` — not `403` |

**`404`, not `403`, for a private workspace someone is not in.** A `403` confirms
the workspace exists, which is a way to enumerate them by key. Please make an
unauthorised private workspace indistinguishable from one that does not exist.

`code` must stay **unique**, which you already have — the join flow looks a
workspace up by it.

## 2. `room_members.status` — approval

| Column | Type | Notes |
| --- | --- | --- |
| `status` | enum, default `active` | `pending`, `active`, `rejected` |
| `requested_at` | timestamp, nullable | Set when a user asks to join |
| `decided_by` | FK to users, nullable | The manager who approved or declined |
| `decided_at` | timestamp, nullable | |

The default is `active` on purpose — **a manager putting someone in a room is the
approval.** That keeps the wizard and the room page working exactly as they do
now:

| How the row is created | Status |
| --- | --- |
| `rooms[].member_ids` in `POST /workspaces` (the wizard) | `active` |
| `POST /room-members` by SP/AM | `active` |
| the join flow below, by the user themselves | `pending` |

**Only `active` counts.** Everywhere a room's members are returned or counted,
please include `active` rows only, so a pending request never appears as a member
or lands in a task assignee list.

## 3. Room-level scoping — the behaviour change

This one changes an endpoint that already shipped, so it needs calling out.

`GET /role-user/workspaces?id=` currently returns **every** room with **every**
member. Point 3 says it should not. Please scope `rooms[]` by the caller:

| Caller | Sees |
| --- | --- |
| SP | every room |
| AM who created the workspace | every room |
| anyone else | only the rooms they have an `active` membership in |

The same rule on `GET /role-user/rooms?id=` and any room-scoped read: a user
asking for a room they are not an active member of gets `404`.

**What this does to the UI, so you know what to expect:** the sidebar tree and
the workspace page both render whatever `rooms[]` contains, so a member will
simply see their own room and nothing else — no frontend change needed, which is
the point of doing it server-side. Two knock-ons:

- The hero counts ("Rooms 4", "Users 6") are computed from what we receive, so a
  member would see "Rooms 1". If you want them to see the true totals, add
  `room_count` and `member_count` to the workspace object and we will use those
  instead. Either is fine — tell us which you intend.
- The **copy-key button** should only show to people who may hand the key out.
  Send `can_manage: true` on the workspace object for SP and the creating AM, and
  we will gate on that rather than guessing from `user.role`.

## 4. New endpoints for the join flow

### `POST /role-user/workspaces/join`

> **Superseded by Round 5.** The decision is now "checked against the database
> on every open, nothing kept in the browser". Read Round 5 for the version to
> build; this subsection is kept for the reasoning behind it.

```json
{ "key": "PD-43FDNJ", "room_id": "RM_9fBz3kTn2Wqe" }
```

`room_id` optional — omitted means "let a manager pick the room".

| Case | Response |
| --- | --- |
| key matches, caller not a member | `201` plus the pending request |
| key matches, caller already `active` | `200`, a no-op, return the workspace |
| key matches, request already `pending` | `200`, no duplicate row |
| key does not match | `404` — never "wrong key for workspace X" |
| workspace is `public` | your call: grant `active` at once, or still queue it. We follow whichever you pick |

Please rate-limit this one. It is the only endpoint where a wrong guess is cheap,
so it is the only one worth hammering.

### `GET /role-user/room-members?workspace_id=<id>&status=pending`

The manager's approval queue. Should return the requester (`id`, `fullName`,
`role`), the room asked for, and `requested_at`. SP/AM only.

### `PATCH /role-user/room-members?room_id=<id>&user_id=<id>`

```json
{ "status": "active" }
```

Approve, or `"rejected"` to decline. SP/AM only, and it should stamp
`decided_by` and `decided_at`. There is no "one room per workspace" rule to
re-check on approval — see Round 4 — so approving is simply flipping the row to
`active`.

### Optional: `POST /role-user/workspaces/rotate-key?id=<id>`

Only if you go with a real secret `join_key`. Returns the new key; the old one
stops working immediately.

---

## What we will build once this lands

None of it is started — it is all waiting on the shape above. In order:

1. **Visibility back in the wizard.** A Private / Public select on step 1. It was
   there and I removed it when it had nothing behind it; putting it back is a few
   lines.
2. **A "Join with key" entry point** beside the `+` in the sidebar — key field,
   optional room, then a "waiting for approval" state.
3. **A pending-requests view for managers** on the workspace page: the queue from
   `GET /room-members?status=pending`, with Approve and Decline per row.
4. **`404` handling** on the workspace and room pages — they already show
   "Workspace not found" and "Room not found", which is the right thing for a
   private workspace someone is not in, so that part is already done.

## The four decisions we need from you

1. **Key produces a request needing approval**, or **key grants access directly
   with a real secret `join_key`**? Everything above assumes the first.
2. Do **public** workspaces still queue a request, or admit at once?
3. Should a room member see the **true** `room_count` / `member_count`, or only
   what they can access?
4. Will you send **`can_manage`** on the workspace object? Without it we have to
   infer manage rights from the user's role, which will be wrong for an AM
   looking at another AM's workspace.

---

# Round 4 — a correction, and two small asks

Dated 4 Sep 2026. **This section overrides anything earlier that conflicts with
it.** Two statements in Rounds 1 and 3 have been retracted; they are struck
through where they appear above and explained here.

## 1. RETRACTED: a user is *not* limited to one room per workspace

An earlier version of this doc asked for two things that must now **not** be
built:

| Retracted ask | What to do instead |
| --- | --- |
| `POST /role-user/room-members` should **move** the user — deleting their membership of any other room in that workspace | **Plain insert.** Leave every other membership alone |
| `UNIQUE (workspace_id, user_id)` on `room_members` | **Do not add it.** It would block the intended behaviour |

**The intended behaviour**, confirmed with the product owner:

> Three rooms, one user each. The manager then adds room 2's person to room 1.
> Result: **room 1 = 2 members, room 2 = 1, room 3 = 1** — four memberships
> across three people. One user can belong to several rooms.

**Nothing to do on your side.** Your current implementation already inserts
without moving, which is why the "duplicate" was reported in the first place —
that turned out to be the wanted behaviour, not a bug. The only action here is
to *not* implement the move or the constraint.

**Keep `UNIQUE (room_id, user_id)`.** That still matters: it stops the same
person being added twice to the *same* room.

### What changed on the frontend

- The wizard's drag and the room page's `+` both **add** rather than move. The
  client-side workaround that deleted the previous membership is gone.
- A candidate already placed elsewhere is labelled "**also in** Backend Team"
  rather than "will be moved".
- The wizard's user pool no longer drops people once placed — it lists everyone,
  with "N not yet placed" as a hint.
- The Review step lists **every** room a person is in, comma-separated, instead
  of picking one.
- The "drag here to remove" strip now says it takes them out of *every* room in
  the workspace, which is what it does.

### One consequence, so it does not look like a bug

Per-room member counts now **sum to more than the workspace's user count** —
2 + 1 + 2 = 5 memberships across 3 people. The hero's "Users" figure counts
unique people, so it correctly reads 3 while the rooms add up to 5.

## 2. Who may change membership: the creator, not the role

Also confirmed: **only the manager who created the workspace** may add or remove
room members. SP can do anything.

The frontend now derives this from `created_by` rather than from the role, so an
AM cannot manage a workspace another AM created:

```
workspace created by am1
  AM am1        can manage      (the creator)
  AM am2        read-only
  SP sp1        can manage
  DEVLOPER u1   read-only
```

**Please enforce the same rule server-side** on `POST`/`DELETE /room-members`,
`POST`/`PATCH`/`DELETE /rooms` and `PATCH`/`DELETE /workspaces`. A hidden button
is not a permission — an AM can still call the endpoint directly.

This also raises the priority of **`can_manage` on the workspace object**
(decision 4 in Round 3). We are comparing ids to guess at it, which is fragile:
if you ever let a second manager co-own a workspace, our guess is wrong and the
user sees controls that 403.

## 3. Small ask: `is_shared` filter on `list-users`

Shared users now appear in the room pool for every project, alongside the
project's own team — that was asked for and is built.

`GET /role-sp/list-users` has no `is_shared` filter, so the shared half of that
list needs an **unscoped** read capped at 100 rows. In a large organisation,
shared users beyond the first 100 would silently not appear.

```
GET /role-sp/list-users?is_shared=true&limit=100
```

With that we would drop the unscoped read entirely. Low priority — correct
today, just not scalable.

## Still open from Round 3

Unchanged and still waiting, in priority order:

1. **`visibility` column** — the wizard already sends `private` | `public` in the
   create payload. Nothing stores it, so private is private in name only. Worth
   confirming your validator does not reject the unknown key, or creation will
   start returning 400.
2. **Scope the reads** — a private workspace should be `404`, not `403`, to
   anyone who is not SP, its creator, or an active room member.
3. **The join-with-code flow** — `POST /workspaces/join`, the pending queue, and
   `room_members.status`. Still needs the decision on whether the code produces a
   request needing approval (our recommendation, since the code is printed on the
   workspace page) or grants access directly via a separate secret `join_key`.
4. **`rooms.description`** and **task counts** (`tasks.room_id` or a `task_count`
   per room) — Round 2, both still omitted from the UI rather than faked.

---

# Round 5 — private workspaces, checked server-side on every open

Dated 4 Sep 2026. **This replaces the join-key parts of Round 3.** The rule is
now settled: a private workspace is checked **against the database on every
request**. Nothing about an unlock is kept in the browser — no token, no
session flag — so revoking someone's access takes effect on their next page
load rather than whenever their tab happens to close.

## How long an unlock lasts: the login session

Confirmed with the product owner: **the key is asked for once per login.**

- Enter the key → the workspace opens, and stays open while they are signed in,
  however much they navigate around.
- **Log out** → the unlock is gone. Signing back in and opening that workspace
  asks for the key again.

So the unlock is **not** a permanent membership row — it belongs to the
session. The natural place is the session record behind the httpOnly cookie:
a set of workspace ids this session has unlocked, dropped when the session
ends. `POST /workspaces/join` adds to it; `GET /workspaces?id=` consults it.

If you would rather store it in a table, it needs a session id and to be
cleared on logout — the requirement is only that logging out re-locks it.

**This is separate from room membership.** A user the manager has actually put
into a room is a member and should never be asked for a key at all; unlocking
by key is how someone who is *not* a member gets in. Keeping the two apart is
what stops "typed the key once" turning into "is on the team forever".

The frontend is built and waiting. Two things are needed.

## 1. `workspaces.visibility` — DONE, and I was wrong to keep asking

**Correction.** This shipped in migration 015 — VARCHAR + CHECK on
`('private','public')`, default private, accepted on POST/PATCH, returned
everywhere, with a round-trip test. It was never outstanding.

I listed it as the blocker in Rounds 3, 4 and 5 without ever verifying it
against the API. That was an assertion, not a finding. The lock was not
working for a different reason — see "What actually broke" below.

## 2. `locked` on the workspace read

Needed on **both** reads, because the sidebar tree is gated on it as well as
the page:

- `GET /role-user/workspaces` — each row carries `locked`, so the tree can show
  a locked workspace without opening it.
- `GET /role-user/workspaces?id=<id>` — the stub or the full tree, below.

`GET /role-user/workspaces?id=<id>` decides, per request, whether the caller
may see the workspace:

| Caller | Response |
| --- | --- |
| `public` workspace | the full tree, as today |
| SP, or the workspace's creator | the full tree — they hand the code out |
| has an **active** room membership | the full tree |
| anyone else, workspace is `private` | the **locked stub** below |
| no such workspace | `404` |

### The locked stub

```json
{
  "success": true,
  "message": "workspace is private",
  "data": {
    "id": "WS_a7Kd92mQx1Lp",
    "name": "Beatx",
    "visibility": "private",
    "locked": true
  }
}
```

**`200` with a stub, not `403`.** The lock screen needs the workspace's name to
say which one it is asking about, and a `403` carries nothing to render. Send
**only** those four fields — no code, no project, no rooms, no member list, no
`created_by`. That stub is the whole disclosure surface, and it is what someone
sees if they guess an id.

**Never include `code` in the stub.** It is the credential being asked for.

`locked` should be **absent or `false`** on every unlocked response. The
frontend treats it as a plain boolean and shows the page whenever it is falsy.

## 3. `POST /role-user/workspaces/join`

```json
{ "key": "PD-2026", "room_id": "RM_9fBz3kTn2Wqe" }
```

`room_id` optional — omitted means "let a manager decide the room".

| Case | Response |
| --- | --- |
| key matches, caller not yet in | `201` — record the access |
| key matches, caller already has access | `200`, a no-op |
| key does not match any workspace | `404` — never "wrong key for workspace X" |
| workspace is `public` | your call; the UI never reaches this |

**Please rate-limit this endpoint.** It is the only place in the API where a
wrong guess is cheap, so it is the only one worth hammering. A short lockout
after a handful of failures per user is enough.

**The `404` wording matters.** Confirming that a key belongs to a real
workspace — or naming it — turns the endpoint into a way to enumerate
workspaces by guessing keys.

### What "record the access" should mean

Whatever you store, the next `GET /workspaces?id=` from that user must come
back **without** `locked`. A row in `room_members` is the obvious choice, since
that is already how membership is expressed — which also means it shows up in
the room's member list, and the manager can remove them again with the existing
`DELETE /room-members`.

If you would rather keep "unlocked the workspace" separate from "is in a room",
that works too — it just needs its own table and its own check in the read
above.

## The one decision left

**Does a correct key admit them straight away, or create a request a manager
approves?**

Our recommendation is still **approval**, because the code is short,
human-typed, and printed on the workspace page for anyone already inside — so
it is not really a secret. With approval, a guessed key gets someone a pending
row a manager declines, not entry.

The UI works either way and the change is one line: on `201` we currently say
"Unlocked {name}". If you go with approval, return something that says so and
keep sending `locked: true` until the manager acts, and we will show
"Request sent — waiting for your manager" instead.

If you choose **immediate access**, the code should stop being displayed on the
workspace page, and `can_manage` becomes the thing that decides who may see it.

## What the frontend does today

- The lock screen lives on the **workspace page**, not on the links into it, so
  a pasted URL is gated the same as a click.
- It renders whenever the read comes back with `locked` — there is no local
  copy of that decision, and the creator/SP case is handled entirely by you
  never sending them `locked`.
- Submitting the code calls `POST /workspaces/join`, then **re-reads the
  workspace**. That re-read is what opens the page: if it still comes back
  `locked`, the prompt stays and the user sees your message.
- The sidebar shows a small lock beside a private workspace's status pill, from
  `visibility` alone.
- **The tree stays shut while locked.** Expanding a locked workspace does not
  list Overview and Rooms — it shows a single "Enter workspace key" row that
  leads to the page. It reads `locked` from the list row, and again from the
  per-workspace read once expanded, so a stub response is never mistaken for a
  workspace with no rooms.
- Once unlocked, the same reads come back without `locked` and the branch fills
  in normally — until the user logs out.

---

# Round 6 — corrections on the frontend side

Dated 4 Sep 2026, after the backend delivered Round 5.

## What actually broke

The key prompt was unreachable, and `visibility` had nothing to do with it.
Two of my own checks could not survive the four-field stub:

1. **Guard order.** `WorkspaceDetail` ran the status gate *before* the
   `locked` check. A stub carries no `status`, so the gate saw `undefined`,
   concluded the workspace was not active, and rendered "Not open yet" —
   the prompt sat behind a screen that could never be passed. `locked` is now
   checked first, before anything reads `status`.

2. **The sidebar filter.** `visibleWorkspaces` kept only
   `status === "active"` for non-managers. A stub has no `status`, so every
   private workspace was dropped from a member's tree — taking the "Enter
   workspace key" row with it. Locked rows are now kept whatever their status,
   since the server has already decided the row is theirs to see.

`workspaceGate` also no longer judges a row with no `status`.

```
PAGE, locked stub, member    -> KEY PROMPT        (was "Not open yet")
SIDEBAR list for a member    -> Beatx [locked], Effort   (was just Effort)
```

## On `locked` in the list rows, and the disclosure

Understood and accepted: every authenticated user can now see the id and name
of every private workspace. That is the trade the sidebar requirement forces —
a filtered list cannot contain a locked row, so there was no third option.

Worth knowing it is narrower than the raw endpoint suggests: the tree also
applies its own rule, so a non-manager is shown a row only if it is `locked`
**or** `status === "active"`. A private workspace still in planning is not
listed to them at all.

If you would rather revert to a filtered list, say so — the tree falls back to
listing only reachable workspaces and the "Enter workspace key" row goes away
with it. It is your one-line change and my zero-line change.

## On the split grant

The split is right and the contradiction was mine — I asked for a
session-scoped unlock and manager-persisted approval in the same sentence.
Session unlock buys sight of the shell; `room_members` buys the rooms. Nothing
to change here: `outcome: "unlocked"` on 201 keeps "Unlocked {name}" correct.

One consequence handled on this side: an unlocked non-member gets the shell
with `rooms: []`, and the page used to say "This workspace has no rooms." —
wrong, since there may be plenty they cannot see. It now reads *"You can see
this workspace, but not any rooms yet — a manager needs to add you to one."*

If you later switch to strict approval, the only change here is that message.

## The two bugs you found

Both were real and both were mine to have caused:

- **Room scope applied once per query instead of per row** — a creator who had
  not joined their own rooms saw `rooms: []`. That is exactly the shape my
  `canManage` check assumes is impossible.
- **`/auth/logout` returning "Login successful"** — noted, thank you.

## Still open

Nothing on the private-workspace flow. The remaining asks are unchanged and
unrelated: `rooms.description` and task counts (Round 2), and `can_manage` on
the workspace object (Round 3, decision 4) — we still infer manage rights by
comparing `created_by` to the signed-in user, which breaks the moment a
workspace can have more than one manager.

## One thing to tighten: `code` on the detail read

Seen live: a **developer** who is a member of one room was shown
`Workspace Key: FDFSAFAS-43$%65` with a copy button on the workspace page.

That was fine while the key was a label. It is not fine now the key grants a
session unlock to non-members — printing it to every member makes each of them
a way to pass access outside the workspace, and a member has no use for it
because they are already in.

**Frontend, done:** the key and its copy button are now shown only when the
caller can manage the workspace; a member sees the project name in its place.

**Backend, please:** leave `code` out of `GET /role-user/workspaces?id=` for
callers who are not SP and not the creator. Hiding it in the UI stops it being
displayed, not being sent — it is still in the JSON that any member can read
from the network tab.

This is the same argument as keeping `code` out of the locked stub, which you
already assert against; it just needs to extend to non-manager members of an
unlocked workspace.

It also makes the outstanding **`can_manage`** ask (Round 3, decision 4) the
thing that decides it, rather than us comparing `created_by` to the signed-in
user.

---

# Round 7 — private means locked, members included

Dated 4 Sep 2026. **One-line change to the `locked` decision.**

## The rule

Confirmed with the product owner: **private means locked.** An active room
membership no longer exempts anyone. Only the people who hand the key out skip
the prompt.

So `GET /role-user/workspaces` and `GET /role-user/workspaces?id=` should send
`locked: true` whenever the workspace is `private` and the caller is **not**:

- SP, or
- the workspace's creator, or
- someone who has unlocked it **this session** (`workspace_unlocks`)

Dropping "has an active room membership" from that list is the whole change.

```
                              before        after
public workspace              open          open
private + SP                  open          open
private + creator             open          open
private + room member         open          LOCKED
private + unlocked session    open          open
private + anyone else         LOCKED        LOCKED
```

## What it does to the two grants

Nothing — they stay exactly as you split them, and this is what makes the split
pay off:

- A **member** who unlocks gets the shell *and* their rooms, because
  `room_members` already grants those. The key is the door; their membership is
  what is behind it.
- A **non-member** who unlocks still gets the shell and `rooms: []`, plus the
  queued request.

Same code path, different outcome, decided by data that already exists.

## Frontend: no change needed

The page and the sidebar branch key off `locked` alone — neither asks who the
caller is, so locking a member is already handled:

```
server locks a room member  ->  page: KEY PROMPT   tree: "Enter workspace key"
after they unlock           ->  page: opens        tree: Overview / Rooms / …
```

## The cost, stated once

Every member now types the key **once per login**, including the people who
work in the workspace daily. That is the intended meaning of private, but it is
real friction and it lands on the most active users. Two things follow from it:

1. **The key has to be shared out of band.** It is no longer shown to
   non-managers on the workspace page (see the previous section), so a member
   cannot go and look it up — the manager has to give it to them.
2. **`sid` surviving refresh matters more than ever.** You already carry it
   through the refresh path; without that a member would be re-prompted every
   15 minutes rather than once per login.

If the friction turns out to be too much, the softer version is to keep members
exempt and lock only non-members — which is what you built first. Reverting is
the same one line.

---

# Round 8 — `GET /workspaces` is not scoped to the manager who created it

Dated 7 Sep 2026. One bug, and it is the one that matters most in this round.

## The problem

`GET /role-user/workspaces` returns **every workspace to every AM**. So a
manager opening the app sees the workspaces other managers created, in their
sidebar, alongside their own.

That was reported from the UI ("one manager create a workspace but that
workspace is showing all manager"), and it has a second consequence that is
worse than the clutter: each row carries `code`. `code` is the key a member
types to get into a private workspace. So today **every AM already holds the
key to every private workspace in the system**, without ever being given it.

## What we changed on the frontend, and why it is not the fix

`visibleWorkspaces` now filters the list by role before rendering:

| Caller | Sees |
| --- | --- |
| SP | every workspace |
| AM | only rows whose `created_by` is them — at any status, since setting one Active is their job |
| USER / DEVLOPER | rows with `status: "active"`, plus any locked stub |

This makes the sidebar correct. It does **not** make the data private: the rows
still arrive in the response, `code` included, and anyone can read them in the
network tab. Please scope the query.

## The ask

`GET /role-user/workspaces` should return, per caller:

| Caller | Rows |
| --- | --- |
| SP | all |
| AM | `WHERE created_by = <session user>` |
| USER / DEVLOPER | workspaces they have a room membership in, plus any they have unlocked this session |

Two notes on the last row. Members already only receive workspaces they belong
to as far as we can tell — this is mostly writing down what you do. And a
private workspace a member has **not** unlocked should come back as the same
four-field stub the `?id=` read uses (`id`, `name`, `visibility`, `locked`), so
the sidebar can still offer them the "Enter workspace key" row.

## And the same omission as Round 6

While you are in there: **omit `code` from any row the caller does not manage.**
Round 6 asked for this on `GET /workspaces?id=`; the list endpoint needs it
too, and with the scoping above it becomes almost automatic — an AM only gets
their own rows, and a member's rows should never carry it.

Our rule for "manages", which we would rather get from you than derive:
`role === 'SP' || created_by === <session user>`. A `can_manage` boolean on the
workspace object would replace it and would survive co-owners (still decision 4
in Round 3).

## Does AM membership exist?

We assume **no**: an AM cannot be added to a room — `NON_MEMBER_ROLES` excludes
them from the assignable-people pool, per your Round 4 confirmation that room
members are USER/DEVLOPER. So ownership is the whole rule for an AM, with no
"but they're also a member of that one" case to handle.

If that is wrong and an AM can hold a `room_members` row, say so and both the
query above and our filter need `OR has a room membership`.

## Unrelated, small: `project_id` on `/task-list`

The room member's task page fetches with `?assigned_to=<member>&project=<name>`
— matching the project by **name**, because that is what `/task-list` accepts.
It works, but renaming a project breaks the view until a reload, and two
projects sharing a name would collide.

If `/task-list` also accepted `project_id=<id>` we would send that instead. The
workspace object already gives us `project.id`, so it is a one-line change on
our side. Purely a robustness ask — nothing is broken today.

---

# Round 9 — `GET /workspaces` must be scoped by membership, not just by role

Dated 7 Sep 2026. This is the same endpoint as Round 8 and the same root cause,
but a second symptom that we **cannot fix on the frontend at all**. Round 8 is
still outstanding; please treat the two as one change.

## What we see

Two accounts, side by side:

| Account | Sidebar shows | Correct? |
| --- | --- | --- |
| `TestManagerweb` (AM) — created `testworkspaceweb` | `testworkspaceweb` only | **yes** |
| `TestUser` (DEVLOPER) — member of `frontend` in `testworkspaceweb` | `testworkspaceweb` **and `Beatx`** | **no** |

`Beatx` is a **private workspace created by a different manager**. `TestUser`
has no room in it, was never given its key, and has no business knowing it
exists. It arrives in their `GET /role-user/workspaces` response as a locked
stub, and the sidebar lists it with a padlock and an "Enter workspace key"
branch.

## Why the frontend cannot fix this one

Our filter keeps every row with `locked: true`, deliberately — Round 7 made
private mean locked **for members too**, so a genuine member's first sight of
their own workspace is a locked stub, and that stub is what carries the row
they click to type the key.

The stub is four fields:

```json
{ "id": "WS_…", "name": "Beatx", "visibility": "private", "locked": true }
```

There is nothing in it that separates **"your workspace, go and unlock it"**
from **"someone else's workspace, none of your business"**. So any rule we
write does one of two wrong things:

- keep locked stubs → strangers see `Beatx` (what you are looking at now)
- drop locked stubs → **every member of every private workspace loses the key
  row and can never get in**

We chose the first, because the second breaks the feature outright. The
information needed to choose correctly only exists on your side.

## The ask — preferred

**Do not return a private workspace to a caller with no claim on it.**
`GET /role-user/workspaces` returns, per caller:

| Caller | Rows |
| --- | --- |
| SP | all |
| AM | `WHERE created_by = <session user>` (Round 8) |
| USER / DEVLOPER | workspaces where they have a `room_members` row — full row if public or already unlocked this session, else the locked stub |

With that, a locked stub can only ever mean "yours, not yet unlocked", which is
exactly what our filter already assumes. **No frontend change needed.**

## The ask — minimal alternative

If scoping the query is awkward right now, one boolean on the stub is enough:

```json
{ "id": "WS_…", "name": "Beatx", "visibility": "private",
  "locked": true, "member": false }
```

`member: true` when the caller has a room membership in it. We would then keep
only `member !== false` stubs, and `Beatx` disappears from `TestUser`'s sidebar
on the next load.

This is strictly worse than scoping — the row still discloses that a workspace
called `Beatx` exists — but it fixes the reported symptom and is a smaller
change. Tell us which you are doing and we will match it.

## Still open from Round 8, and it is the sharp one

Every row carries `code`. `code` is the key. So today **every AM holds the key
to every private workspace**, and a member holds the key to workspaces they
were never admitted to — visible in the network tab regardless of what the
sidebar renders. Omitting `code` for any caller who does not manage the
workspace is the part of this worth doing first, even before the scoping.

## Unrelated, and already handled our side

`GET /list-users` does not return `manager_id`. We now filter the
workspace member picker so a manager can only assign **their own** users, but
without that field the filter passes everyone, so it is a no-op today. Adding
`manager_id` to the list rows switches it on with no frontend change.

The real scoping belongs on `list-users` too: for an AM it should return their
own users plus `is_shared` ones, and nothing else. Same reasoning as above —
what we filter is presentation, what you return is the boundary.


---

# Round 10 — announcing a finished workspace

## The feature

A workspace set to `completed` grows a strip under its hero: *"This workspace is finished —
marking it completed does not notify anybody"*, with an **Announce it** action. That opens a
picker of account managers (from `notify-targets`, below), the reader ticks one or more, and
sends. Each of them gets a notification saying the workspace is finished.

This is deliberately **not** a side effect of the status change. Who needs to hear that a piece
of work is done is a judgement the person finishing it makes — a status change cannot guess it,
and firing at everybody would make the notification worthless.

## What we need: one endpoint

```
POST /role-user/workspaces/notify-completed
{
  "workspace_id": "WS_abc123",
  "user_ids": ["USR_mgr1", "USR_mgr2"]
}
```

This is the **only** place the frontend raises a notification rather than reading one — every
other notification is a side effect of something the API already does. So this route's whole
job is: validate, then write one notification row per id in `user_ids`.

**Please validate:**

| Check | Response |
| --- | --- |
| The workspace exists | `404` |
| The caller may manage it — its creator, or SP | `403` |
| Its status is actually `completed` | `409`, message shown as-is |
| Every `user_ids` entry is a real user the caller may notify — i.e. one `notify-targets` would have returned | `400`, naming the bad id |

`user_ids` capped at, say, 50. Sending twice should be allowed — a reminder is a legitimate
thing to want — so no uniqueness constraint on it.

### The rows it writes

One per recipient, in the existing notifications table, with a **new type**:

```json
{
  "user_id": "USR_mgr1",
  "type": "workspace_completed",
  "title": "Workspace Completed",
  "message": "\"Product Delivery\" (Checkout) has been marked completed by Ravi Menon.",
  "reference_id": "WS_abc123"
}
```

Three things about that row:

1. **`reference_id` is the WORKSPACE id**, not a task id. We open
   `/{role}/workspace?ws=<reference_id>` from it.
2. **`type` is `workspace_completed`** — already handled in our renderer, with a teal award
   icon matching the Completed status chip.
3. **`message` is rendered verbatim.** Please name the workspace, its project if it has one,
   and who sent it — the dialog shows the reader a preview of roughly that wording before they
   send, so the closer you are to it the better.

### One thing we would like, but can live without

An `announced_at` (and ideally `announced_to`) on the workspace, set by this route and returned
by `GET /workspaces`. Without it the page cannot know on load whether anybody has been told, so
after a refresh the strip goes back to asking. Today it only remembers a send that happened in
front of it, and its wording is careful not to claim otherwise.

### Response

`200` with whatever you like in `data`; we only check that it did not fail. A count would be
useful if it is cheap:

```json
{ "success": true, "message": "Notified 2 managers", "data": { "notified": 2 } }
```

## The picker — resolved, using `notify-targets`

```
GET /role-user/workspaces/notify-targets
→ [{ id, fullName, email, role, is_my_manager }]
```

This is what we call. It works for an SP or an AM caller, already excludes the caller, and
flags their own manager — which the picker sorts to the top and badges "Your manager", since
they are usually the point of sending it.

**We narrow it to `role === "AM"`.** This announcement is for the account manager who owns the
work; SP administers the system rather than waiting to hear that a workspace finished. So SP
rows are dropped client-side — keep returning them if they are useful elsewhere, we simply do
not show them here. If you would rather the endpoint did that narrowing, say so and we will
drop our filter.

### Why not `list-users?role=AM`

Recording this so nobody tries it again — it looks like it would do the job and does not:

- Guarded `AdminOrSuperAdmin`, so a plain USER/DEVLOPER gets `401`.
- For an **AM** caller the server ANDs `manager_id = <caller>` onto the query. AMs manage
  developers, not other AMs, so an AM asking for AMs gets **zero rows**. That is the rule that
  stops one AM reading another's team, and we are not asking for it to be lifted.
- `?role=SP` is ignored outright — SP accounts are excluded from that list globally.

### One thing we read defensively

`list-users` nests its payload one level deeper than the rest of the API (`data.users`, not
`data`). Because of that we accept the targets array at `data`, `data.targets` or `data.users`
rather than assuming which convention this route follows. Tell us which it actually is and we
will pin it.
