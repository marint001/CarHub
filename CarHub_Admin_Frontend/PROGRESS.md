# CarHub Admin Frontend Progress Tracker

Last updated: 2026-12-17

Legend: [x] done and verified · [~] partially done / has known issues · [ ] not started

Each phase ends with a **Check**: a concrete thing to see in the browser, Network tab or Postman. Do not start the next phase until the check passes.

## Phase 0. Run both apps (start here)
- [ ] Backend runs: from repo root `.\.venv\Scripts\Activate.ps1`, then `cd CarHub_backend`, `python manage.py runserver`. MySQL must be running.
- [ ] A staff user exists: `python manage.py createsuperuser` (superusers are `is_staff=True`). Note the username.
- [ ] Admin frontend runs: `cd CarHub_Admin_Frontend`, `npm install`, `npm start` (port 3000).
- [ ] Get a token in Postman: `POST http://localhost:8000/api/token/` with JSON `{"username": "...", "password": "..."}` returns `access` and `refresh`.
- **Check:** token request works in Postman, and the admin login page opens at `/admin/login` using the old mock login (`admin@autoshow.com` / `admin123`).

## Phase 1. Backend groundwork (small, in `CarHub_backend`)
- [ ] CORS: add `'corsheaders'` to `INSTALLED_APPS`, `'corsheaders.middleware.CorsMiddleware'` at the top of `MIDDLEWARE`, and `CORS_ALLOWED_ORIGINS = ['http://localhost:3000']` in `config/settings.py`. (Package is already installed; add it to the requirements file too.)
- [ ] Staff permission: use DRF `IsAdminUser` on every staff endpoint. Customers must get 403.
- [ ] Staff identity endpoint (e.g. `GET /api/accounts/staff/me/`, `IsAdminUser`) returning `id`, `username`, `email`, `first_name`, `last_name`, `is_superuser`. Reason: `/api/token/` returns no user info and `/api/accounts/me/` crashes for staff without a customer profile.
- **Check:** in the browser console on `localhost:3000`, `fetch('http://localhost:8000/api/cars/')` returns data (no CORS error). Staff endpoint returns 200 with a staff token and 403 with a customer token.

## Phase 2. API client and real login
- [ ] `.env` in `CarHub_Admin_Frontend` with `REACT_APP_API_URL=http://localhost:8000/api`, and `.env` added to `.gitignore` (only `.env.local` variants are ignored today).
- [ ] Replace the mock in `src/components/admin/services/api.js` with an axios instance: `baseURL` from the env var, request interceptor adds `Authorization: Bearer <adminToken>`, response interceptor on 401 tries `/token/refresh/` once, otherwise logs out.
- [ ] `AuthContext.login(username, password)`: `POST /token/`, store `access` as `adminToken` and `refresh`, call the staff identity endpoint, store the user. Reject non-staff.
- [ ] `AdminLogin.js`: field becomes username; show backend error message on failure.
- [ ] Logout clears both tokens.
- **Check:** wrong password shows an error toast; right password reaches the dashboard; Network tab shows `/api/token/` then the staff endpoint; refreshing the page keeps you logged in; a customer account is refused.

## Phase 3. Cars page on real data (`UsedCar`)
- [ ] Backend: staff endpoints for used cars (list including reserved/sold, create, update, delete or mark sold). Public `used-cars/` only returns `available`, so staff need their own. Never expose via the public serializer: `cost` is internal.
- [ ] Backend: lists of `Car` (brand + model family), `Transmission`, `Color` for the form dropdowns.
- [ ] Frontend `CarList.js`: load from API, handle `{count, results}` pagination, map field names (`make`/`model` -> `car.brand`/`car.name`, status casing).
- [ ] Frontend `CarFilters.js`: send filters as query params instead of filtering in memory.
- [ ] Frontend `CarForm.js`: create and edit; validate VIN (17 chars, uppercase, no I/O/Q); image upload with `FormData`.
- [ ] Frontend `CarDetail.js` and `CarTableRow.js`: real data, confirm dialog before delete.
- **Check:** create a used car in the admin UI, see it in Django admin and in `GET /api/cars/used-cars/`; edit it; mark it sold and it disappears from the public list.

## Phase 4. Orders
- [ ] Backend: staff `GET orders/` (filter by status, customer) and `GET orders/<id>/` with items, payments, assigned unit.
- [ ] Backend (depends on backend "Next" list): record cash deposit, mark final payment, cancel by shop. These need the backend pay-deposit and cancel logic first. Show orders read-only until then.
- [ ] Frontend: Orders list and detail pages, a Sidebar link, and a route in `App.js` (these do not exist yet).
- **Check:** an order placed through the customer API (`POST /api/cars/orders/place/`) appears in the admin list with correct totals and deposit.

## Phase 5. Settings
- [ ] Backend: staff `GET/PATCH` for `SiteSettings.deposit_percent` (single row, pk 1).
- [ ] Frontend `AdminSettings.js`: the deposit percentage field saves to the backend. Other settings (theme, profile) stay local.
- **Check:** change the percentage in the UI, place a new order, and its `deposit_percent` uses the new value.

## Phase 6. Dashboard
- [ ] Backend: one staff endpoint returning counts and totals (cars, orders by status, revenue from completed orders, monthly series).
- [ ] Frontend `Dashboard.js`, `StatsCard.js`, `ChartWidget.js`: replace `stats` and chart arrays with API data; drop or label fake footer stats (visitors, test drives, response time) that no backend data supports.
- **Check:** numbers match what you count in Django admin.

## Phase 7. Pages with no backend (decide, then do or label)
- [ ] Leads (`Leads/*`): needs a lead/inquiry model. Option: reuse a test-drive booking model if the customer site gets one. Otherwise keep mock and add a visible "demo data" note.
- [ ] Notifications (`NotificationsPage.js`, `common/NotificationDropdown.js`): could derive from new orders; otherwise keep mock.
- [ ] Reports (`Reports/Reports.js`, 1023 lines): could build from order data after Phase 6; otherwise keep mock.

## Cross-cutting
- [ ] Central error handling: toast on network failure and 403.
- [ ] Loading and empty states on every list.
- [ ] Remove dead mock data once each page is live.
- [ ] Update SYSTEM_DOCUMENTATION.md after each phase.
- [ ] Final: remove hard-coded credentials, test a production build (`npm run build`), write the demo walkthrough for the assignment.

## Known issues (existing code)
- [~] `api.js` mock points at `localhost:5000`, a port nothing listens on.
- [~] Mock credentials `admin@autoshow.com` / `admin123` and fake token are hard-coded in both `api.js` and `AuthContext.js`.
- [~] Sidebar/routes cover Dashboard, Cars, Leads, Reports, Notifications, Settings only; no Orders or Stock pages yet.
- [~] `src/App.test.js` is the default CRA test and will fail until it is updated.
- [~] CarForm fields (`make`, `model`, `mileage`, `fuelType`) do not match backend field names.

## Done
- [x] Admin UI shell: layout, sidebar, header, routing with `ProtectedRoute`, toasts, charts, and all pages built against mock data (before 2026-12-17).
- [x] 2026-12-17: documentation created (CLAUDE.md, PROGRESS.md, SYSTEM_DOCUMENTATION.md) and integration gap analysis done.
