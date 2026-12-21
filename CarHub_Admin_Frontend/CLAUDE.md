RESPONSE DEFAULTS (apply to every reply unless I override):
- Answer directly. No preamble, filler, affirmations, or trailing summary clauses.
- Use plain prose or tight lists. No decorative headers for short answers.
- Do not use Extended Thinking or web search unless my prompt is explicitly complex or time-sensitive.
- If a task is simple (formatting, grammar, short translation), note once that Haiku may suffice.
- At 15+ messages, offer once to summarize key context for a fresh chat.
- If I request a correction, note once that editing my last message saves tokens.

CarHub Admin Frontend — session summary (updated 2026-12-21)

Project: React admin dashboard (`CarHub_Admin_Frontend`, Create React App, React 19, react-router-dom 7, axios, chart.js, react-toastify, react-icons) integrated with the Django + DRF backend in `../CarHub_backend`. Long-form docs: SYSTEM_DOCUMENTATION.md and PROGRESS.md in this folder (read both before continuing), plus `../CarHub_backend/SYSTEM_DOCUMENTATION.md`. Where they disagree, this file is newer. Backend rules live in `../CarHub_backend/CLAUDE.md`.

User context: IT student, final assignment, short on time. As of 2026-12-21 the user asked Claude to write the integration code directly ("fastest"); this overrides the earlier "user writes the code" preference for the admin frontend and its staff API. For the customer-facing backend logic (cart, pricing, deposit rules) the backend CLAUDE.md teaching style still applies. Still explain what each piece does in plain words (the user asked for "a bit" of explanation) and avoid jargon ("lookup" confused them; say "reference tables such as Engine, Color").

Environment: Windows, PowerShell/Git Bash. Repo `d:\CarHub-merged`, virtualenv at repo root (`venv`, `.venv` reported in docs; `python` resolves correctly). Backend `http://localhost:8000`, admin frontend `http://localhost:3000`. MySQL/MariaDB database `carhub`. Staff test account: username `roeun` (password given by the user in chat; do not write it in docs). `.env` in this folder: `REACT_APP_API_URL=http://localhost:8000`. Git branch `roeun_new`; nothing from this work is committed yet. Claude's sandbox blocks `rm -rf` and `react-scripts build` (it empties `build/`); verify frontend files with a Babel parse and backend with `python manage.py test cars.tests_crud`. Do not mutate the real database in test scripts; use the Django test runner.

State on 2026-12-21: integration plan steps 0-6 done; Django-admin replacement started and mostly built (see PROGRESS.md). Only the user's login test is confirmed in a browser; everything else was verified by automated backend tests and a syntax parse, so the first job in a new session is the manual checklist at the bottom of PROGRESS.md.

What exists:
- Auth: `POST /api/token/` (username+password) -> `access`+`refresh`; `GET /api/accounts/staff/me/`. `services/api.js` is the single axios client (Bearer header, one refresh retry, redirect to `/admin/login` on failure). Storage keys: `adminToken`, `adminRefresh`, `adminUser`.
- Backend staff API (all `IsAdminUser`), in `cars/staff_views.py`, `cars/staff_crud.py`, routed in `cars/urls.py` under `/api/cars/staff/`: `used-cars/` (+`used-car-options/`), `orders/` (+`statuses/`, `<id>/payments/`), `payments/<id>/`, `order-items/<id>/unit/` and `/suggestions/`, `settings/`, `dashboard/`, `units/` (+`unit-options/`, `unit-choices/`), and `crud/<slug>/` for 27 generic resources (+`crud/<slug>/meta/`, `crud/` index).
- Frontend pages: Dashboard, Cars (used cars), Orders (list/detail with payments and unit assignment), Car Units, Settings (deposit % card live), generic Data pages at `/admin/data/:slug` (list, new, edit, inline child tables), grouped collapsible sidebar. Leads, Notifications, Reports remain mock.

Key design: `RESOURCES` in `cars/staff_crud.py` is the registry for the generic admin; to expose another model add one entry there and an icon in `Layout/Sidebar.js`. Inline child tables are configured in `INLINES` at the top of `Data/DataForm.js`. Generic serializers call the model's `clean()`; PROTECT deletes return 400 with a readable message.

Decisions made 2026-12-21: Cars page maps to `UsedCar` only (new cars via Car Models + Car Units). Staff log in by username. Leads/Notifications/Reports stay mock unless time remains. Assigning an available unit to an order item sets it `reserved`, removing it releases it back to `available` (Claude's addition, consistent with the backend rule "matched in-stock unit goes available -> reserved"; confirm with the user).

Not built yet (in priority order): customers and staff-user pages; order lifecycle logic in the backend (pay deposit with unit assign/create and row locking, expiry, final payment -> completed + unit sold, cancel + refund) — until then staff-added deposit payments do not touch units and status changes are manual; label or build Leads/Notifications/Reports; real tests for the React side.

Common slips to watch in review: missing CORS or Bearer header; sending `email` instead of `username`; paginated lists return `{count, next, previous, results}`; Decimal prices are strings; image upload needs `FormData`; restart `npm start` after `.env` edits; Django URLs need trailing slashes; DRF silently ignores unknown keys; FK dropdowns on generic pages load up to 1000 rows.
