RESPONSE DEFAULTS (apply to every reply unless I override):
- Answer directly. No preamble, filler, affirmations, or trailing summary clauses.
- Use plain prose or tight lists. No decorative headers for short answers.
- Do not use Extended Thinking or web search unless my prompt is explicitly complex or time-sensitive.
- If a task is simple (formatting, grammar, short translation), note once that Haiku may suffice.
- At 15+ messages, offer once to summarize key context for a fresh chat.
- If I request a correction, note once that editing my last message saves tokens.

CarHub Admin Frontend — session summary (updated 2026-12-17)

Project: React admin dashboard (`CarHub_Admin_Frontend`, Create React App, React 19, react-router-dom 7, axios, chart.js, react-toastify, react-icons) being integrated with the Django + DRF backend in `../CarHub_backend`. Long-form docs: SYSTEM_DOCUMENTATION.md and PROGRESS.md in this folder (read both before continuing), plus `../CarHub_backend/SYSTEM_DOCUMENTATION.md` for the API. Where they disagree, this file is newer. Backend rules live in `../CarHub_backend/CLAUDE.md`.

User context: IT student, final assignment, new to coding, learning as they build. Wants to write the code themselves; I guide and review, explain concepts, and only implement directly if explicitly asked (documentation updates like this file are fine to do directly). When guiding: name the file and line, show a small before/after for anything new, and give one small step at a time with a way to check it worked (browser, Network tab, Postman).

Environment: Windows, PowerShell. Backend virtualenv is `.venv` at the repo root. Backend runs at `http://localhost:8000`, admin frontend at `http://localhost:3000`. MySQL database `carhub` must be running. Repo is a merged monorepo on branch `main`; `CarHub_Frontend` (customer site) is a separate app, not part of this task.

State on 2026-12-17: the admin frontend is 100% mock data. `src/components/admin/services/api.js` is a fake `setTimeout` API (points at `localhost:5000`, which does not exist). `src/context/AuthContext.js` logs in with hard-coded `admin@autoshow.com` / `admin123`. Cars, Leads, Notifications, Dashboard and Reports pages all use sample data inside the component. axios is installed but never used. No `.env` file.

The backend has NO staff/admin API yet. Staff manage data through Django admin (`/admin/`). Existing API is customer-facing (see backend SYSTEM_DOCUMENTATION.md §8). Missing for integration:
- CORS: `django-cors-headers` is installed in the venv but not configured in `config/settings.py`. The browser will block every call from port 3000 until it is.
- Staff permission: only `IsVIPUser` exists in `accounts/permissions.py`. DRF's built-in `IsAdminUser` (checks `is_staff`) is what staff endpoints need.
- Login: `POST /api/token/` takes `username` + `password` (not email) and returns only `access` and `refresh`, with no user info. `GET /api/accounts/me/` reads `user.customer_profile` and crashes for staff users who have no profile.
- No endpoints for: orders list/detail/update, car units, used-car create/update/delete, dashboard stats, `SiteSettings.deposit_percent`.
- No models for Leads, Notifications or Reports. These pages have no backend counterpart.
- `Order.Status` has no `expired` yet; pay deposit, final payment and cancel are not built (backend "Next" list).

Decisions (proposed 2026-12-17, confirm with user before relying on them):
- Scope for the assignment: get real data on login, used cars, orders, settings, and dashboard stats. Leads, Notifications and Reports stay mock and are labelled as such, unless time remains.
- Admin "Cars" page maps to backend `UsedCar` first: the form fields (mileage, fuel type, transmission, status, description, images) match it. New-car configuration (engines, colors, features, `CarUnit`) stays in Django admin because the options form is too large for the assignment.
- Staff log in with username; relabel the email field on the login page.
- Status values: backend uses lowercase (`available`, `sold`); frontend currently uses `Available`. Translate in one helper, do not change the backend.
- Base URL comes from `REACT_APP_API_URL` in `.env` (not committed). Tokens: `access` in localStorage as `adminToken` (keep the key, `ProtectedRoute` and `AuthContext` already use it) plus `refresh`.

Order of work: see PROGRESS.md. Summary: 0 run both apps, 1 backend CORS + staff permission + staff identity endpoint, 2 axios client + real login, 3 used-car CRUD, 4 orders, 5 settings, 6 dashboard stats, 7 decide what to do with Leads/Notifications/Reports.

Common slips to watch in review: calling `localhost:3000` APIs from the browser without CORS; sending `email` instead of `username` to `/api/token/`; forgetting the `Authorization: Bearer <access>` header; paginated lists return `{count, next, previous, results}` not a bare array; Decimal prices arrive as strings; DRF silently ignores unknown request keys (typos); image upload needs `FormData`, not JSON; restarting `npm start` after editing `.env`; backend `makemigrations`/`migrate` forgotten after model changes; trailing slashes on Django URLs (missing one causes a redirect or 404).
