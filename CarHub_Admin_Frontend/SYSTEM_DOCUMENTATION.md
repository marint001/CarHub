# CarHub Admin Frontend System Documentation

Last updated: 2026-12-17 (frontend code inspected 2026-12-17; backend facts taken from `CarHub_backend/SYSTEM_DOCUMENTATION.md` and the code)

## 1. Purpose of this document

Living technical guide for the CarHub admin dashboard and its integration with the Django backend. It describes the code as it exists. Planned behavior is labelled **Planned**; incomplete or unsafe behavior is labelled **Known issue**.

Update it whenever a change affects: an API call or response shape, authentication, routing, a major page flow, environment configuration, or the status of a planned feature.

`PROGRESS.md` is the phased task tracker. `CLAUDE.md` is the session summary. The backend's own documentation is `../CarHub_backend/SYSTEM_DOCUMENTATION.md`.

## 2. Purpose of the admin frontend

CarHub is a digital car dealership system. The customer site (`CarHub_Frontend`) is for browsing, configuring and ordering cars. This admin dashboard is for dealership staff: manage vehicles, see orders and deposits, change shop settings, and see summary numbers.

Today staff do all of this through Django admin at `http://localhost:8000/admin/`. This dashboard is intended to become the friendlier staff interface for the parts that matter most, backed by new staff-only API endpoints.

## 3. Repository structure

```text
CarHub_Admin_Frontend/
|-- public/
|-- src/
|   |-- index.js                      App entry
|   |-- App.js                        Routes
|   |-- context/AuthContext.js        Login state (currently simulated)
|   |-- styles/admin.css              Main styles
|   `-- components/
|       |-- admin/
|       |   |-- Layout/               Layout, Header, Sidebar
|       |   |-- Login/AdminLogin.js
|       |   |-- Dashboard/            Dashboard, StatsCard, ChartWidget, RecentActivity
|       |   |-- Cars/                 CarList, CarFilters, CarTableRow, CarForm, CarDetail
|       |   |-- Leads/                LeadList, LeadDetails, LeadStatusBadge
|       |   |-- Notifications/        NotificationsPage
|       |   |-- Reports/              Reports (1023 lines)
|       |   |-- Settings/             AdminSettings
|       |   `-- services/api.js       API layer (currently a mock)
|       `-- common/                   ProtectedRoute, ConfirmDialog, LoadingSpinner, NotificationDropdown
|-- CLAUDE.md
|-- PROGRESS.md
|-- SYSTEM_DOCUMENTATION.md           This document
`-- package.json
```

## 4. Architecture

```text
Staff browser
     |
React admin SPA (localhost:3000)
     |  HTTP/JSON + "Authorization: Bearer <access>"   (PLANNED; today: mock data)
     v
Django REST Framework API (localhost:8000/api/)
     |
Django ORM --- MySQL (database "carhub")
     ^
Django admin (/admin/) - used by staff today
```

## 5. Technology stack

- React 19, Create React App (`react-scripts` 5)
- `react-router-dom` 7 (BrowserRouter)
- `axios` (installed, not yet used)
- `chart.js` + `react-chartjs-2` (dashboard and reports charts)
- `react-toastify` (notifications), `react-icons` and `@heroicons/react`, `@headlessui/react`
- Plain CSS (`styles/admin.css`, `index.css`, `App.css`)

## 6. Routing

Defined in `src/App.js`. Everything under `/admin` is wrapped in `ProtectedRoute`; unknown paths redirect to `/admin`.

| Path | Component | Data today |
|---|---|---|
| `/admin/login` | `AdminLogin` | Mock login |
| `/admin/dashboard` | `Dashboard` | Hard-coded stats and chart arrays |
| `/admin/cars` | `CarList` | Sample array inside the component |
| `/admin/cars/new` | `CarForm` | Local form state |
| `/admin/cars/edit/:id` | `CarForm` | Fake fetch via `setTimeout` |
| `/admin/cars/:id` | `CarDetail` | Mock |
| `/admin/leads`, `/admin/leads/:id` | `LeadList`, `LeadDetails` | Sample array inside the component |
| `/admin/reports` | `Reports` | Mock |
| `/admin/notifications` | `NotificationsPage` | Mock |
| `/admin/settings` | `AdminSettings` | Local state |

**Planned:** `/admin/orders`, `/admin/orders/:id`, and possibly a stock/units page.

## 7. Authentication

### Current behavior (mock)

`AuthContext` exposes `user`, `login`, `logout`, `updateUser`, `loading`, `isAuthenticated`.

- `login(email, password)` accepts only `admin@autoshow.com` / `admin123` after a 1 second delay, then stores `adminToken` (`fake-jwt-token`) and `adminUser` in `localStorage`.
- On load, a user is considered logged in if both keys exist.
- `ProtectedRoute` shows a spinner while loading, redirects to `/admin/login` when not authenticated.

**Known issue:** credentials are hard-coded in the source; there is no real verification.

### Backend authentication (what exists)

- `POST /api/token/` with `{"username", "password"}` returns `{"access", "refresh"}` (Simple JWT). Access token lifetime 60 minutes. Header type `Bearer`.
- `POST /api/token/refresh/` with `{"refresh"}` returns a new `access`.
- DRF default authentication is JWT only; default permission is open, so each view sets its own.
- `GET /api/accounts/me/` returns the customer profile and fails for users without one.

### Planned design

1. Login form sends `username` and `password` to `/api/token/`.
2. Store `access` under `adminToken` and `refresh` under `adminRefreshToken`.
3. Call a new staff identity endpoint (`IsAdminUser`) to get the user and confirm `is_staff`. Non-staff accounts are refused and tokens cleared.
4. An axios interceptor adds the Bearer header; on 401 it refreshes once, then logs out.

## 8. Backend API

### Already available (customer-facing; see backend docs for details)

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/api/token/`, `/api/token/refresh/` | Public | JWT |
| POST | `/api/accounts/register/` | Public | Customer registration |
| GET | `/api/accounts/me/` | JWT | Customer profile only |
| GET | `/api/accounts/users/` | JWT | **Known issue (backend):** any logged-in user can list all users |
| GET | `/api/cars/` | Public | New car models, paginated, filter/sort |
| GET | `/api/cars/cars/<id>/` | Public | New car detail and options |
| GET | `/api/cars/used-cars/`, `/api/cars/used-cars/<id>/` | Public | Only `status=available` |
| GET | `/api/cars/accessories/`, `/<id>/` | Public | Accessories |
| POST | `/api/cars/orders/place/` | JWT | Customer cart to order |

Lists are paginated: `{count, next, previous, results}`, default page size 10, `page_size` up to 50. Money fields are Decimal strings.

### Planned staff endpoints (to be built in the backend)

All under `/api/` with `IsAdminUser`. Names are proposals; confirm when built and update this table.

| Method | Path | Purpose | Phase |
|---|---|---|---|
| GET | `accounts/staff/me/` | Staff identity after login | 1 |
| GET/POST | `staff/used-cars/` | List all statuses, create | 3 |
| GET/PATCH/DELETE | `staff/used-cars/<id>/` | Detail, edit, remove | 3 |
| GET | `staff/lookups/` | Cars, transmissions, colors for dropdowns | 3 |
| GET | `staff/orders/`, `staff/orders/<id>/` | Orders with items and payments | 4 |
| GET/PATCH | `staff/settings/` | `deposit_percent` | 5 |
| GET | `staff/dashboard/` | Counts, revenue, monthly series | 6 |

Leads, notifications and reports have no backend models yet (Phase 7).

## 9. Backend data the admin cares about

- `UsedCar`: `car` (FK to `Car`), `year`, `code` (auto, prefix `002`), `price`, `vip_price`, `cost` (internal), `mileage`, `condition` (excellent/good/fair/poor), `status` (available/reserved/sold), `vin` (17 chars, validated), `transmission`, `fuel_type`, `exterior_color`, `description`, images.
- `CarUnit`: one physical new car (code prefix `004`), `status` available/reserved/sold/on_order, `source` lot/factory, plus chosen options and features.
- `Order`: `customer`, `status` (pending_deposit, reserved, ready_for_pickup, completed, cancelled_by_customer, cancelled_by_shop), `total_price`, `deposit_percent`, `deposit_amount`. **Planned (backend):** `expired`.
- `OrderItem`: one car per row, frozen `price`, optional assigned `unit`.
- `Payment`: `kind` (deposit/final/refund), `method` (cash/qr_code/card), `amount`.
- `SiteSettings`: single row, `deposit_percent`.

Rules to respect in the UI: never show or send `cost` to non-staff; money is Decimal (display with 2 decimals, never do float math on prices); sold records are never deleted (prefer "mark sold" over delete); a used car is quantity one.

## 10. Frontend-to-backend field mapping (Cars)

| Admin form field | Backend field | Note |
|---|---|---|
| `make` | `car.brand.name` | Select from lookups, not free text |
| `model` | `car.name` | Same |
| `year` | `year` | |
| `price` | `price` | Decimal string |
| `mileage` | `mileage` | |
| `fuelType` ('Petrol') | `fuel_type` | Check the backend `FuelType` choices; map labels |
| `transmission` ('Automatic') | `transmission` (FK id) | Select from lookups |
| `status` ('Available') | `status` ('available') | Lowercase |
| `description` | `description` | |
| `images` | `UsedCarImage` rows | Upload with `FormData` |
| (missing) | `vin`, `condition`, `exterior_color`, `cost`, `vip_price` | Add to the form |

## 11. Local development

Backend (PowerShell, from repo root):

```powershell
.\.venv\Scripts\Activate.ps1
Set-Location CarHub_backend
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

Frontend:

```powershell
Set-Location CarHub_Admin_Frontend
npm install
npm start
```

Planned `.env` in `CarHub_Admin_Frontend` (do not commit):

```text
REACT_APP_API_URL=http://localhost:8000/api
```

Restart `npm start` after editing `.env`.

## 12. Known issues and risks

- Whole app runs on mock data; the mock API points at `localhost:5000`.
- Hard-coded credentials in `api.js` and `AuthContext.js`.
- Backend has no CORS configuration; browser calls from port 3000 fail until added.
- Backend has no staff endpoints; the order lifecycle (pay deposit, final payment, cancel, expiry) is not built yet, so order management is read-only at first.
- Leads, notifications, reports and several dashboard widgets (visitors, test drives, response time) have no data source.
- `src/App.test.js` is the default CRA test and does not match the app.
- `.gitignore` ignores `.env.local` variants but not plain `.env`.
- Tokens in `localStorage` are readable by any script on the page; acceptable for the assignment, note it in the report.

## 13. Testing status

No meaningful automated tests. Verify each phase manually using the **Check** in `PROGRESS.md` (browser, Network tab, Postman). Good candidates for a few tests if time allows: `ProtectedRoute` redirects when logged out; login stores the token; the status-label mapping helper.

## 14. Contributor working rules

- Read this file, `PROGRESS.md` and the backend docs before changing a subsystem.
- One phase at a time; finish its Check before moving on.
- All HTTP calls go through the single axios instance in `services/api.js`; no `fetch`/axios scattered in components.
- Keep API field-name translation in one place (the service layer), not spread across components.
- Do not hard-code URLs or credentials.
- Never display `cost` or other internal fields to customers; this is a staff app but keep the habit.
- Use Decimal strings for money from the backend; format only for display.
- Update this file's API tables and `PROGRESS.md` when behavior changes.
