# Frontend Refactoring Report — 2026-12-04

Scope: `frontend/` only. Backend, database models and server-side code were **not modified**.
A full copy of the frontend before the refactoring is in `C:\City-of-Code-frontend-backup-2026-12-04`.

---

## 1. New folder structure

```
frontend/
├── index.html                 → loads src/app/app.js
├── API_INTEGRATION.md         → every future backend request (all UNCONFIRMED)
├── public/assets/             → unchanged (images served by URL)
└── src/
    ├── app/                   application shell
    │   ├── app.js             entry: global styles, routes, startup
    │   ├── router.js          screen switching, role guard, cleanup between screens
    │   ├── auth.js            session (token, role, user) in localStorage
    │   ├── permissions.js     which role sees which route / dashboard section
    │   └── dev-tools.js       DEV ROLE SWITCH (only in `npm run dev`)
    ├── shared/                genuinely shared UI
    │   ├── styles/base.css    reset, body, page-corner logo, .sr-only
    │   ├── topbar/            topbar.js · topbar.css · topbar.api.js
    │   └── authentication/    login/registration/welcome: .js · .css · .api.js
    ├── modules/
    │   ├── landing/           public start page: landing.js · landing.css
    │   ├── student/
    │   │   ├── student.js · student.css     page layout (city | workspace)
    │   │   ├── game/          city map placeholder + system message (Phaser goes here)
    │   │   ├── editor/        CodeMirror 6 (editor.js) + monitor (monitor.js/.css)
    │   │   ├── sandbox/       code execution (Pyodide + Web Worker go here)
    │   │   ├── tasks/         task area (quests, objectives, hints go here)
    │   │   ├── profile/       city info bar (level, progress, coins …)
    │   │   └── api/           student.api.js — documented placeholders
    │   └── management/        ONE dashboard for teachers + admins
    │       ├── management.js · management.css · ui.js
    │       ├── overview/ classes/ students/ progress/ activity/ statistics/ teachers/
    │       └── api/           management.api.js — documented placeholders
    └── core/
        ├── language/          language.js + locales/de.js, en.js
        ├── configuration/     config.js (storage keys, API base URL), api-placeholder.js
        └── utilities/         html.js (escapeHTML), format.js (formatDate)
```

Each module imports its own CSS. Vite bundles everything into one CSS file in a fixed order.

**Differences from the target structure in the prompt, and why**
- `modules/landing/` was added because the public start page belongs to neither the student nor the management environment.
- Login and registration are in `shared/authentication/` (as in the prompt). Their API placeholders sit next to them.
- The monitor (editor + terminal) lives in `modules/student/editor/`. The management dashboard's slide-out drawer imports it from there, because it is the same student workspace.
- Assets stayed in `public/assets/`. Moving them to `src/assets/` would change every image URL without any benefit.

---

## 2. What was moved and changed

| Before | After | Change |
|---|---|---|
| `src/main.js` | `app/app.js` | The dev role switch moved to `app/dev-tools.js`, loaded only in dev mode |
| `core/router.js` | `app/router.js` | Role guard, aliases for old saved routes (`teacher`/`admin` → `management`), cleanup function per screen |
| `core/session.js` (unused) | `app/auth.js` | Now *the* session store. The separate `localStorage.token` is gone. |
| — | `app/permissions.js` | New: route and section visibility per role |
| `components/topbar.js` | `shared/topbar/` | Shows the profile of the **actual role** (it always showed the student demo before). The account menu is hidden when signed out. Document listeners are registered once instead of on every render. |
| `registration/registration.js` | `shared/authentication/` | The `fetch` calls became documented placeholders (`authentication.api.js`) |
| `start/start.js` | `modules/landing/landing.js` | The keydown listener is removed when you leave the page |
| `student/student.js` | `modules/student/` | Split into profile / game / editor / sandbox / tasks |
| `components/codemirror.js`, `components/monitor.js` | `modules/student/editor/` | Run output is HTML-escaped (typed code used to be injected as HTML). Texts are translated. |
| `teacher/teacher.js` + `admin/admin.js` | `modules/management/` | **One** dashboard. Admins see the extra *Teachers* section and admin wording. New sections: Progress, Activity, Statistics, Student Details (as "not connected" placeholders). |
| `teacher/teacherApi.js` | `management/api/management.api.js` | Real `fetch` calls → documented placeholders |
| `locales/*.js` | `core/language/locales/` | Duplicate keys removed, 67 unused keys removed, missing keys added, grouped by module |
| `styles/*.css` (5 files, about 4,100 lines) | CSS next to each module (13 files, about 2,870 lines) | See section 4 |
| — | `index.html` | Favicon added (it was a 404 before) |

---

## 3. Removed files

| File | Why |
|---|---|
| `src/admin/admin.js` | Replaced by the unified management dashboard. It also showed hard-coded accounts (real first names) and "deleted" them only locally. |
| `src/core/.js` | Leftover copy of an old router. It was never imported. |
| `src/core/appState.js` | Imported but never used |
| `src/styles/interfaces.css`, `main.css`, `registration.css`, `start.css`, `student.css` | Split into the module CSS files |

No assets were deleted. `public/assets/registration/reg_city.png` is **unused**, but it was kept.

---

## 4. CSS cleanup

Everything was done with a script and verified (see section 7).

- **Split by owner:** every rule moved to the module that renders the element.
- **Removed:** 112 selectors that target classes no code uses, such as the old sidebar, quest cards, progress cards and `.auth-status.success`. Also removed: 56 admin-only selectors (that interface was replaced).
- **Merged:** declarations that are always overridden by a later identical selector (63 rules became empty and disappeared), plus 22 duplicate rules merged where this cannot change the cascade.
- **`!important`:** all 57 in the registration CSS were removed. The rendering stayed identical at 3 widths.
- **Simplified:** `.teacher-page button:not(.teacher-nav-item):not(.teacher-terminal-button):not(…)` became `.management-page button:not(.monitor-close)`. The `cursor: wait` it used to override never applied, so it was removed.
- **Renamed:** `teacher-*` classes → `management-*` (the dashboard now serves both roles).
- **Translatable:** the nav heading `content: 'LEHRERBEREICH'` became `content: attr(data-heading)`, so it is translated and says "Administration" for admins.
- **One fix:** `flex-shrink: 0` on the mobile navigation. A long error message used to squash the nav buttons (41 px → 26 px).

---

## 5. Preserved functionality

- Landing page: sections, "continue" buttons, ArrowDown navigation, link to registration
- Login / registration forms, role cards, class-code / access-key switching, welcome screen markup
- Language selection DE/EN (reload-based, as before), stored in localStorage
- Topbar: logo, language menu, account card, closing on outside click and Escape
- Student screen: city info bar (cached values), system message, map placeholder, workspace
- CodeMirror 6 Python editor with the terminal theme; the Run button echoes the code (unchanged behaviour)
- Teacher dashboard: stats, class cards, create-class dialog, students table with class filter, remove-students dialog, slide-out monitor
- DEV ROLE SWITCH (now dev-only, and it creates a dev session so the role guard works)
- Phaser 3 stays installed for the game module; nothing was removed from `package.json`

---

## 6. Incomplete or not-yet-existing functionality

These did **not** exist before the refactoring either. Placeholders and clear TODOs are in place.

- **Backend API:** no routes exist. All 22 requests are documented placeholders (`API_INTEGRATION.md`). Login and registration therefore always show "Backend not connected yet". Today you can only reach protected screens with the dev role switch.
- **Phaser / Tiled / grid / buildings:** *update 2026-12-10:* implemented after this report with **Phaser 4.2.1** on a TEMPORARY test map — isometric map, camera, grid, module zones (A08), buildings from data (A04). Still missing: real Tiled maps and art, placement by mouse (`modules/student/game/`)
- **Pyodide / Web Worker:** *update 2026-12-10:* implemented (`modules/student/sandbox/`) — Pyodide 314.0.8 from the jsDelivr CDN (move to self-hosted before deploying), output/errors with line numbers (A02, A07), 5 s limit (A12). Still missing: task validation (AP10a) and the trigger "correct solution → building".
- **Tasks / quests / hints / rewards:** a placeholder text only (`modules/student/tasks/`)
- **Management sections Progress, Activity, Statistics, Teachers and Student Details:** placeholders until their requests exist
- **Editor start code:** it contains `request_registr[...]` lines left over from an earlier concept. This was kept unchanged; it is the students' starting code and up to you.
- **Imprint / Privacy / Help links** in the welcome footer go nowhere (as before)
- **Bundle size:** 523 kB of JS (CodeMirror). Vite warns above 500 kB. It could be split later with a dynamic import.
- **`@codemirror/state`** is imported but not listed in `package.json`. It works as a dependency of `codemirror` (as before). Add it explicitly when convenient.
- **`vite.config.js` has `server.watch: null`**, so the dev server does **not** pick up file changes. Restart `npm run dev` after editing (unchanged).

Open backend questions (Q1–Q7) are listed in `API_INTEGRATION.md`, section 2.

---

## 7. Build and verification results

All checks below were actually run, in headless Chrome 1440×900 unless noted.

**Build:** `npx vite build` succeeds, with no unresolved imports and no missing-asset warning (`city-background.jpg` used to be one).
- CSS 56.6 kB → 36.7 kB.
- `DEV ROLE SWITCH` is not in the production bundle.

**Visual comparison:**
- Method: computed styles (46 properties) of every element on 21 screens and states, at 1440 / 800 / 390 px, compared before vs after.
- CSS-only check: the reorganised CSS on the **original** code gave **0 differences** on all non-admin screens.
- The full refactor leaves only content-driven differences:
  - The account menu is no longer shown when signed out.
  - The account button shows the right role (e.g. "Anna Schneider / Lehrer").
  - The system message shows real text instead of the raw key `student_system_ready`.
  - The error banner says "Backend nicht verbunden…" instead of "Failed to fetch".
- The admin screen now uses the shared dashboard layout. This is intentional: there is one dashboard.

**Functional checks:** 21 scripted checks, all passing in **dev** and on the **production build** (`vite preview`):
- routing, the role guard and legacy routes
- the login/registration "not connected" state, the welcome screen staying hidden
- the role-card switch
- the profile bar, CodeMirror typing and Run (output escaped)
- topbar menus (outside click, Escape)
- DE→EN language switch
- teacher (6 sections) and admin (7 sections) navigation, every section rendering
- the create-class error path, the students filter, the slide-out monitor with its editor
- dev switch present in dev and absent in production
- no extra document listeners after repeated route changes

**Network:** no request to the backend (`:5000`) was sent in any check.

**Not verified** (it needs real backend data): rendering of class cards, student rows, Student Details with data, and the remove-student flow with real students.
