# City of Code — API Integration Points (Frontend)

> **Status (2026-12-12):** login, registration, the account profile, the student info bar and
> the management basics (classes, students, deleting, teachers, server log) are **connected**
> to the Flask backend (`backend/api/*.py`). Everything marked "not connected" in the
> [overview](#7-overview) still uses the placeholder described below. Endpoints of
> not-connected requests are still **proposals (UNCONFIRMED)**.

This document lists every request the frontend needs, module by module. For each request:
what data the module needs, which user action triggers it, a proposed method and endpoint,
the request and response shapes, authentication, and how the frontend uses the response.

---

## 1. How the placeholders work

Each request is one exported function in the module's API file:

| Module | API file |
|---|---|
| Authentication (shared) | `src/shared/authentication/authentication.api.js` |
| Topbar / account (shared) | `src/shared/topbar/topbar.api.js` |
| Student environment | `src/modules/student/api/student.api.js` |
| Management dashboard | `src/modules/management/api/management.api.js` |

A function that isn't implemented yet calls `notConnected("REQUEST NAME")`
(`src/core/configuration/api-placeholder.js`):

- **Nothing is sent** to the network.
- The promise **rejects** with `ApiNotConnectedError`. The UI shows
  *"Backend noch nicht verbunden"* / *"Backend not connected yet"*.
- **No success is simulated.** For example, a student is only removed from the list after the
  backend confirms it.

Connected requests go through **one helper**, `apiRequest()` in `src/app/api-client.js`:

- base URL `/api` (`API_BASE_URL`); in development Vite forwards `/api` to Flask on
  `localhost:5000` (`vite.config.js`), on the server Nginx will do the same
- sends `Authorization: Bearer <token>` from the session
- timeout 15 s; offline / server unreachable / timeout become errors with the codes
  `offline`, `network`, `timeout` — **never a simulated success**
- every backend error is JSON `{ "error": "<German text>", "code": "<code>" }`; the frontend
  translates by `code` (`api_error_<code>` in the locale files, `apiErrorText()`)
- `401` on a request with a token → session cleared, back to the login screen with a notice
- there are no demo accounts: without a token nobody is signed in

### Connecting one more request

1. Agree on the endpoint with the backend (Flask route, together with Khalil).
2. In the API file, replace `return notConnected("…")` with `return apiRequest("/path", { method, body })`.
3. Add translations for new error codes (`api_error_<code>` in `de.js` and `en.js`).
4. Update the status in the [overview table](#7-overview) at the end of this file.

### Authentication (all requests)

- After **LOGIN** or **REGISTER**, the frontend stores `{ token, role, user }` as the session
  (`src/app/auth.js`, localStorage key `cityOfCode_session`).
- Every other request sends `Authorization: Bearer <JWT>`.
- **The user is identified by the JWT on the backend.** The frontend never sends its own
  user id in order to say who it is.
- The backend is authoritative for permissions. The frontend only hides navigation
  (`src/app/permissions.js`). The role stored in the browser can be edited by anyone
  (DevTools → localStorage), so **every protected endpoint checks the role** and answers
  `403` otherwise. Implemented in `backend/api/security.py` (`roles_required`): the role is
  read **from the database** on every request, not from the token; a deleted account's
  token is rejected with `401` at once.
- On start the app calls `GET /api/auth/me` and replaces the stored role with the server's
  (`app/app.js` → `verifySession`), so an edited role is corrected immediately.
- `401` (token missing, invalid, expired, account deleted) → session cleared, login page
  with a notice. `403` → "Kein Zugriff" (Pflichtenheft A11), no data.
- Tokens are valid for 8 hours (one school day). Signing out = forgetting the token in the
  browser (JWT is stateless; there is no server-side logout).

---

## 2. Backend models these requests relate to (unchanged)

`User`, `SchoolClass`, `Level`, `BuildingType`, `LevelUnlock`, `BuildingInstance`, `LevelProgress`
(see `backend/models.py`). Field names below follow these models wherever a model exists.

### Open questions found while reading the models

These must be decided on the backend side. The frontend does **not** assume an answer.

| # | Question | Why it matters |
|---|---|---|
| Q1 | ~~Which name does the API use?~~ **Answered:** requests send `name`, responses use `username` (student lists: `name`). | LOGIN, REGISTER, all lists of students |
| Q2 | ~~Is `admin` a valid role?~~ **Answered:** yes, `role = "admin"` (a value, no schema change). The three admin accounts are created by `backend/seed.py` from `.env`; nobody can register as admin. | The admin parts of the management dashboard |
| Q3 | ~~How is a teacher registration verified?~~ **Answered:** one shared key `TEACHER_REGISTRATION_KEY` in `backend/.env` (no table, so a used key cannot be invalidated; change the key to revoke it). Empty = teacher registration closed. | REGISTER (teacher) |
| Q4 | No model stores **activity logs**. Security events (logins, failures, 403, deletions) now go to a log **file** `backend/logs/audit.log`, readable by admins (`GET /api/admin/logs`). Student learning activity is still open. | LOG STUDENT ACTIVITY, LOAD ACTIVITY LOGS |
| Q5 | `BuildingInstance.tile_x/tile_y = null` means "unlocked, not placed yet". When placing, should the frontend send `building_code` (backend picks the next unplaced instance) or a `building_instance_id`? | PLACE BUILDING |
| Q6 | ~~Student "progress %"?~~ **Answered:** completed levels / all levels (`backend/api/classes.py`). | LOAD STUDENTS OF A CLASS, LOAD STATISTICS |
| Q7 | Residents and missions are shown in the student city bar, but no model stores them. Are they derived or planned? | LOAD STUDENT PROFILE |

---

## 3. Shared — Authentication (connected)

File: `src/shared/authentication/authentication.api.js` · backend `backend/api/auth.py`

### LOGIN — `POST /api/auth/login`

| | |
|---|---|
| Request body | `{ "name": string, "password": string }` (name is case-insensitive) |
| Response 200 | `{ access_token, role, user: { id, username, role, class? } }` |
| Errors | `400 missing_fields`, `401 invalid_credentials`, `429 too_many_attempts` (+ `retry_after` s): 5 failures in 10 min per (IP, name) → 5 min block |
| Frontend | Only one request at a time (double click / Enter), then `startSession()` (clears the previous user's cached data) and the home screen. |

### REGISTER — `POST /api/auth/register`

| | |
|---|---|
| Request body | `{ name, password, role: "student" \| "teacher", class_code (student), access_key (teacher) }` |
| Rules | name 3–30 characters (letters, digits, `_ . -`), unique ignoring case; password 6–128. Student: `class_code` must exist. Teacher: `access_key` must equal `TEACHER_REGISTRATION_KEY`; 5 wrong keys in 10 min per IP → 15 min block. `admin` is rejected. |
| Response 201 | `{ id, username, role, access_token, user }` |
| Errors | `400 invalid_username / invalid_password / invalid_role`, `404 class_code_invalid`, `403 teacher_key_invalid / teacher_registration_disabled`, `409 username_taken` (also for two simultaneous requests), `429 too_many_attempts` |
| Frontend | Same checks before sending; one request at a time; welcome screen only after `201`. |

---

## 4. Shared — Topbar (account menu)

File: `src/shared/topbar/topbar.api.js`

### LOAD ACCOUNT PROFILE — `GET /api/auth/me` (connected)

| | |
|---|---|
| Response | `{ id, username, role, class: { id, name } \| null (students), class_id, city_name, coin_balance, created_at, last_active_at }`; teachers also `managed_classes`, `total_students` |
| Frontend | The topbar renders at once with the name from the session, then fills the card. The card has the **Sign out** button. |

---

## 5. Student environment

File: `src/modules/student/api/student.api.js`

### LOAD STUDENT PROFILE

| | |
|---|---|
| Needed for | The city info bar: city name, level, city progress, residents, coins, missions |
| Triggered by | Opening the student screen (`profile/profile.js` → `initProfileBar`) |
| Endpoint | `GET /api/student/city` — **connected** (`backend/api/student.py`) |
| Auth | Bearer JWT (student) |
| Response | `{ name (city_name), level, progress (0–100), residents, coins (coin_balance), completedMissions, totalMissions }` (`residents` is 0 until buildings exist, see Q7) |
| Frontend uses it | Fills the bar and caches it in localStorage (`cityOfCode.studentCity.v1`, cleared on sign-in/out). While loading or offline the bar shows the cached values of this user or the starting values. |

### LOAD LEVEL PROGRESS

| | |
|---|---|
| Needed for | Which levels are unlocked, completed or in progress (tasks / quests) |
| Triggered by | Opening the student screen (planned, not called yet) |
| Proposed | `GET` `/api/student/progress` — **UNCONFIRMED** |
| Auth | Bearer JWT (student) |
| Response | `[{ level: { id, number, title, chapter, python_week, coin_reward }, attempts, hints_used, reward_claimed, code_passed_at, completed_at }]` (`Level` + `LevelProgress`) |
| Frontend uses it | Planned for the tasks module (level list, current level). The city also needs from it **which learning modules (1–4) are unlocked**, to open the map zones (A08): `setUnlockedModules([...])` in `modules/student/game/game.js`. How a module counts as unlocked (e.g. via `Level.chapter` + `LevelUnlock`) is an open point for the backend. Until connected, only module 1 is open (state of a new account). |

### LOAD BUILDINGS — `GET /api/student/buildings` (connected)

Response `{ buildings: [{ id, building_code, level_id, instance_number, tile_x, tile_y }], building_types: [BuildingType rows] }`.
`tile_x = tile_y = null`: unlocked, but not placed yet. `asset_key` = file name in `game/assets/buildings/`;
without a file a coloured block is drawn.

### PLACE OR MOVE BUILDING — `PATCH /api/student/buildings/{id}` (connected)

Body `{ tile_x, tile_y }` = the corner with the smallest coordinates (the building covers
`tile_x … tile_x + width − 1`). Response `{ building, level_completed, coins }`.
Errors: `404 building_not_found` (also for other students' buildings), `400 invalid_position`,
`409 outside_map`, `409 tiles_occupied`. When the last building of a solved level is placed, the
server completes the level and pays the coins once. Locked zones and roads are only checked in the
frontend, because the map is still temporary.

### REMOVE BUILDING

| | |
|---|---|
| Triggered by | Removing a placed building (planned) |
| Proposed | `DELETE` `/api/student/buildings/{id}` — **UNCONFIRMED**. It needs a decision: does "remove" delete the instance, or set `tile_x/tile_y` back to `null` (back to the inventory)? |
| Response | `204 No Content` or the updated instance |

### LOAD CURRENT TASK (no request needed)

The task texts (story, steps, hints, starter code, model solution) are in the frontend:
`src/modules/student/tasks/levels.json`, keyed by `Level.number`. Which level is current comes
from `GET /api/student/city` (`level`); the open map zones follow from that level's chapter.
The solution is checked in the browser by `src/modules/student/sandbox/validators.py`, one
function per `Level.validator_key`. Tests: `python frontend/tests/test_validators.py`.

### SOLVE LEVEL — `POST /api/student/levels/{number}/solve` (connected)

Sent when `validators.py` accepts the solution. Body `{ city_name }` (level 2 only, 1–40 characters), otherwise `{}`.
Response `{ level, level_completed, buildings: [unlocked by this level] }`. Errors: `409 level_locked`,
`404 level_not_found`, `400 invalid_city_name`. Calling it twice creates nothing twice.
**Known limit:** the server trusts the browser's check and does not run the code itself.

### LOG STUDENT ACTIVITY

| | |
|---|---|
| Triggered by | Code runs, task submissions, building changes (planned) |
| Proposed | `POST` `/api/student/activity` — **UNCONFIRMED** (see Q4: no table exists) |
| Request body | `{ "type": string, "details": object }` |
| Response | `204 No Content` |
| Frontend uses it | Fire-and-forget; a failure must never block the student. |

---

## 6. Management environment (teachers + administrators)

File: `src/modules/management/api/management.api.js`

**One set of requests serves both roles.** The backend decides from its database:
- **Teacher:** only their own classes (`SchoolClass.teacher_id`) and the students in them.
  Foreign classes/students answer `404` (not `403`, so foreign ids are not revealed).
- **Admin:** all classes, students and teachers. Admins do not create classes (`403`).

Backend: `backend/api/classes.py` (prefix `/api/teacher`), `backend/api/admin.py` (prefix `/api/admin`).

### LOAD CLASSES — `GET /api/teacher/classes` (connected)

Response `[{ id, name, class_code, student_count, teacher (admins only) }]`.

### CREATE CLASS — `POST /api/teacher/classes` (connected, teachers only)

Body `{ name }` (1–80 characters). Response `201 { id, name, class_code, student_count }`.
`409 class_exists` if the teacher already has a class with that name (protects against double clicks).

### DELETE CLASS — `DELETE /api/teacher/classes/{id}` (connected)

Deletes the class **with all its students** and their `LevelProgress` / `BuildingInstance`
rows (the models have no cascade). Response `{ deleted, deleted_students }`.
Frontend: confirm dialog with name and number of students; the button is locked while the
request runs; the card disappears only after success; `404` = already deleted → removed with a notice.

### LOAD STUDENTS OF A CLASS — `GET /api/teacher/classes/{id}/students` (connected)

Response `[{ id, name, progress (0–100), last_active_at }]`.

### REMOVE STUDENT — `DELETE /api/teacher/students/{id}` (connected)

Deletes the student account with progress and buildings (decision 2026-12-12). The student's
token stops working at once (`401` → login with a notice). Frontend: same rules as DELETE CLASS;
the result is also shown inside the dialog.

### LOAD TEACHERS — `GET /api/admin/teachers` (connected, admins only)

Response `[{ id, name, class_count, created_at, last_active_at }]`.

### LOAD SERVER LOG — `GET /api/admin/logs?limit=&event=&level=` (connected, admins only)

Newest first, max 1000. Entry: `{ time, level, event, user_id?, username?, role?, ip?, method?, path?, details? }`.
Events: `login_success`, `login_failed`, `login_blocked`, `register_success`, `register_failed`,
`register_blocked`, `access_denied`, `token_invalid`, `token_user_missing`, `class_created`,
`class_deleted`, `student_deleted`, `server_error`. Passwords, keys and tokens are never written.
Frontend: section **Protokoll** (admins only) with event/level filter.

### LOAD STUDENT DETAILS

| | |
|---|---|
| Triggered by | The "Activities" button in the students table (opens Student Details) |
| Proposed | `GET` `/api/students/{student_id}` — **UNCONFIRMED** |
| Response | `{ id, username, class: { id, name }, city_name, coin_balance, created_at, last_active_at, progress: [LevelProgress + Level], buildings: [BuildingInstance] }` |
| Frontend uses it | The Student Details view. **Today:** it shows the student's name and a "not connected" notice. |

### LOAD CLASS PROGRESS

| | |
|---|---|
| Triggered by | Opening the **Progress** section (planned) |
| Proposed | `GET` `/api/classes/{class_id}/progress` — **UNCONFIRMED** |
| Response | `{ levels: [{ id, number, title }], students: [{ id, username, levels: { [level_id]: { attempts, hints_used, code_passed_at, completed_at } } }] }` |
| Frontend uses it | A student × level matrix. **Today:** a "not connected" notice. |

### LOAD ACTIVITY LOGS

| | |
|---|---|
| Triggered by | Opening the **Activity** section (planned) |
| Proposed | `GET` `/api/activity?class_id=&student_id=&from=&to=` — **UNCONFIRMED** (see Q4) |
| Response | `[{ student: { id, username }, type, details, timestamp }]` |

### LOAD STATISTICS

| | |
|---|---|
| Triggered by | Opening the **Statistics** section (planned) |
| Proposed | `GET` `/api/statistics` — **UNCONFIRMED** |
| Response | `{ classes, students, average_progress, completed_levels }`, plus `teachers` and `accounts` for admins |

### DELETE ACCOUNT (admin only)

| | |
|---|---|
| Triggered by | A delete button in the Teachers table (added once LOAD TEACHERS works) |
| Proposed | `DELETE` `/api/users/{id}` — **UNCONFIRMED** |
| Auth | Admin only |
| Response | `204 No Content` |
| Note | The former admin page deleted hard-coded accounts **locally only** and pretended to succeed. That was removed. |

---

## 7. Overview

| Request | Module | Method | Status |
|---|---|---|---|
| LOGIN | shared/authentication | POST | **connected** |
| REGISTER | shared/authentication | POST | **connected** |
| LOAD ACCOUNT PROFILE | shared/topbar | GET | **connected** |
| LOAD STUDENT PROFILE | student/profile | GET | **connected** |
| LOAD LEVEL PROGRESS | student/tasks | GET | not connected, not called yet |
| LOAD BUILDINGS | student/game | GET | connected |
| PLACE OR MOVE BUILDING | student/game | PATCH | connected |
| REMOVE BUILDING | student/game | DELETE | not connected, not called yet |
| LOAD CURRENT TASK | student/tasks | – | **not needed** (content in `levels.json`) |
| SOLVE LEVEL | student/game | POST | connected |
| LOG STUDENT ACTIVITY | student | POST | not connected, not called yet |
| LOAD CLASSES | management/overview, classes | GET | **connected** |
| CREATE CLASS | management/classes | POST | **connected** |
| LOAD STUDENTS OF A CLASS | management/students | GET | **connected** |
| REMOVE STUDENT | management/students | DELETE | **connected** |
| LOAD STUDENT DETAILS | management/students | GET | not connected, not called yet |
| LOAD CLASS PROGRESS | management/progress | GET | not connected, not called yet |
| LOAD ACTIVITY LOGS | management/activity | GET | not connected, not called yet |
| LOAD STATISTICS | management/statistics | GET | not connected, not called yet |
| LOAD TEACHERS | management/teachers | GET | **connected** |
| DELETE ACCOUNT | management/teachers | DELETE | not connected, not called yet |
| DELETE CLASS | management/classes | DELETE | **connected** |
| LOAD SERVER LOG | management/logs | GET | **connected** |
