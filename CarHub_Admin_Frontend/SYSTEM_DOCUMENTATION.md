# CarHub Admin Frontend System Documentation

Last updated: 2026-12-21 (code inspected and written 2026-12-17 to 2026-12-21; backend facts from `CarHub_backend/SYSTEM_DOCUMENTATION.md` and the code). Only login was confirmed in a browser; other features are covered by backend tests and a syntax parse (see section 13).

## 1. Purpose of this document

Living technical guide for the CarHub admin dashboard and its integration with the Django backend. It describes the code as it exists. Planned behavior is labelled **Planned**; incomplete or unsafe behavior is labelled **Known issue**.

Update it whenever a change affects an API call or response shape, authentication, routing, a major page flow, environment configuration, or the status of a planned feature. `PROGRESS.md` is the task tracker and manual test checklist. `CLAUDE.md` is the session summary. Backend docs: `../CarHub_backend/SYSTEM_DOCUMENTATION.md`.

## 2. Purpose of the admin frontend

CarHub is a digital car dealership system. The customer site (`CarHub_Frontend`) is for browsing, configuring and ordering cars. This admin dashboard is the staff interface. The goal (set 2026-12-21) is to **replace Django admin** for daily work: manage catalogue and options, used cars, physical new-car units, orders and payments, settings, and see summary numbers. Django admin (`/admin/`) still exists as a fallback.

## 3. Repository structure

```text
CarHub_Admin_Frontend/
|-- src/
|   |-- App.js                         Routes
|   |-- context/AuthContext.js         Real login (JWT) + staff check
|   |-- styles/admin.css               Main styles (sidebar collapse and inline-table styles at the end)
|   `-- components/
|       |-- admin/
|       |   |-- Layout/                Layout, Header (sidebar toggle), Sidebar (grouped, icons, collapsible)
|       |   |-- Login/AdminLogin.js    Username + password
|       |   |-- Dashboard/             Live stats + 12-month chart
|       |   |-- Cars/                  Used cars: list, form, detail (real data)
|       |   |-- Orders/                OrderList, OrderDetail (status, payments, unit assignment)
|       |   |-- Units/                 UnitList, UnitForm (physical new cars)
|       |   |-- Data/                  DataList, DataForm, InlineTable (generic admin pages)
|       |   |-- Settings/              AdminSettings (deposit % live; rest local)
|       |   |-- Leads/, Notifications/, Reports/   Still mock data
|       |   `-- services/              api.js (axios), usedCars.js, orders.js, units.js,
|       |                              settings.js, dashboard.js, crud.js
|       `-- common/                    ProtectedRoute, ConfirmDialog, LoadingSpinner, NotificationDropdown
|-- .env                               REACT_APP_API_URL=http://localhost:8000 (not committed)
|-- CLAUDE.md, PROGRESS.md, SYSTEM_DOCUMENTATION.md
```

Backend files added for staff (in `../CarHub_backend/cars/`): `staff_views.py` (used cars, orders, units, payments, settings, dashboard), `staff_crud.py` (generic registry), `tests_crud.py` (9 tests). `accounts/views.py` has `staff_me`. `config/settings.py` has CORS.

## 4. Architecture

```text
Staff browser
     |
React admin SPA (localhost:3000)
     |  JSON / FormData + "Authorization: Bearer <access>"   (services/api.js, one axios instance)
     v
Django REST Framework (localhost:8000/api/...)   all staff routes use IsAdminUser
     |
Django ORM --- MySQL/MariaDB ("carhub")
```

## 5. Technology stack

React 19 (CRA, `react-scripts` 5), `react-router-dom` 7, `axios`, `react-toastify`, `react-icons`, `chart.js` (some pages), plain CSS. Backend: Django, DRF, Simple JWT, `django-cors-headers`, `django-filter`.

## 6. Routing (`src/App.js`)

Everything under `/admin` is inside `ProtectedRoute`; unknown paths redirect to `/admin`.

| Path | Component | Data |
|---|---|---|
| `/admin/login` | AdminLogin | Real |
| `/admin/dashboard` | Dashboard | Real (`staff/dashboard/`) |
| `/admin/cars`, `/new`, `/edit/:id`, `/:id` | CarList, CarForm, CarDetail | Real used cars |
| `/admin/orders`, `/admin/orders/:id` | OrderList, OrderDetail | Real |
| `/admin/units`, `/new`, `/:id` | UnitList, UnitForm | Real |
| `/admin/data/:slug`, `/new`, `/:id` | DataList, DataForm (+InlineTable) | Real, generic |
| `/admin/settings` | AdminSettings | Deposit % real; profile/password/notifications/theme local |
| `/admin/leads`, `/leads/:id`, `/reports`, `/notifications` | Lead*, Reports, NotificationsPage | **Mock** |

Sidebar: fixed links (Dashboard, Cars, Orders, Car Units, Leads, Reports, Settings) plus groups fetched from `GET /api/cars/staff/crud/` (Catalogue, Options library, Car model options, Accessories). A header button collapses it to icons only (state in `localStorage.sidebarCollapsed`).

## 7. Authentication

- `AuthContext.login(username, password)`: `POST /api/token/`; stores `adminToken` (access) and `adminRefresh`; calls `GET /api/accounts/staff/me/` (403 for non-staff, then tokens are cleared); stores `adminUser` (id, name, username, email, role, avatar).
- `services/api.js`: request interceptor adds `Authorization: Bearer`; on 401 (except token calls) it tries `/api/token/refresh/` once and retries, otherwise clears storage and goes to `/admin/login`.
- Access token lifetime 60 minutes (backend setting).
- **Known issue:** tokens in `localStorage` are readable by any script on the page.

## 8. Backend API used by the admin

All paths start with `/api/cars/staff/` and require a staff token unless noted. Lists are paginated `{count, next, previous, results}`. Money fields are Decimal strings.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/accounts/staff/me/` | Staff identity |
| GET/POST/PATCH/DELETE | `used-cars/`, `used-cars/<id>/` | Used cars, images via multipart `uploaded_images`; `?status=`, `?search=` |
| DELETE | `used-cars/<id>/images/<image_id>/` | Remove one image |
| GET | `used-car-options/` | Dropdown data for the used-car form |
| GET | `orders/`, `orders/<id>/` | Orders with items, options, payments, `paid` total; `?status=`, `?search=` |
| PATCH | `orders/<id>/` | Only `status` can change |
| GET | `orders/statuses/` | Status choices |
| POST | `orders/<id>/payments/` | `{kind, method, amount}` |
| DELETE | `payments/<id>/` | Delete a payment record |
| GET | `order-items/<id>/suggestions/` | Available units, exact config matches first |
| PATCH | `order-items/<id>/unit/` | `{unit: id|null}`; rules below |
| GET/PATCH | `settings/` | `deposit_percent` (0 to 100) |
| GET | `dashboard/` | Counts, revenue, 12-month series |
| GET/POST/PATCH/DELETE | `units/`, `units/<id>/` | Car units; `?status=`, `?source=`, `?car_model=`, `?search=` |
| GET | `unit-choices/`, `unit-options/?car_model=<id>` | Dropdown data for the unit form |
| GET | `crud/` | Registry: `[{slug, label, group}]` |
| GET | `crud/<slug>/meta/` | Field definitions and list columns |
| GET/POST/PATCH/DELETE | `crud/<slug>/`, `crud/<slug>/<id>/` | Generic CRUD; `?search=`, `?<field>=<value>` exact filter, `?ordering=`, `?page_size=` (max 1000) |

Business rules enforced by the staff API:
- Units: options must belong to the unit's car model; features must belong to the model; at most one feature per configurable category; car model cannot change after creation; on create, standard and only-choice free features are pre-selected (`cars/auto_select.py`); deleting a unit assigned to an order returns 400.
- Assigning a unit to an order item: same car model, not sold, not held by another item. An `available` unit becomes `reserved`; removing it (or replacing it) releases a `reserved` unit back to `available` if no other item holds it. **New behavior, not in Django admin; confirm with the product owner.**
- Payments: kind in deposit/final/refund, method in cash/qr_code/card, amount > 0. `paid` = deposits + finals - refunds.
- Generic CRUD: runs the model's `clean()`; PROTECT/RESTRICT deletes return `{"detail": "Cannot delete: it is used by ..."}` with 400; CASCADE deletes silently remove children.
- Dashboard revenue = deposit + final payments - refunds; "Completed Sales" = orders with status `completed`; the chart counts completed orders and payments by month for the last 12 months.

Generic registry (`cars/staff_crud.py`, `RESOURCES`): brands, cars, car-models, engines, transmissions, brakes, exhausts, colors, feature-categories, features, wheel-designs, wheel-sizes, tyres, tyre-sizes, wheel-packages, model-engines, model-transmissions, model-brakes, model-exhausts, model-wheel-packages, model-colors, model-features, model-specs, model-images, accessories, accessory-images, accessory-compatibility. Read-only fields: `code` (auto-generated), timestamps.

## 9. Frontend behaviour worth knowing

- Used cars: `services/usedCars.js` converts backend records to the UI shape (status capitalised, `fuel_type` labelled, first image or placeholder). The form sends `FormData`; VIN must be 17 uppercase characters without I, O, Q.
- Generic pages: `DataList` shows columns from `meta.columns`; FK cells use the `<field>_label` the API adds; `DataForm` draws inputs from `meta.fields` (text, textarea, integer, decimal, boolean, select, fk, image; read-only fields shown on edit). Query-string values (e.g. `?car_model=3`) prefill the new-record form and filter the list.
- Inlines: `INLINES` (top of `Data/DataForm.js`) maps a parent slug to child tables; `InlineTable` loads children with `?<parentField>=<id>`, edits each row independently (per-row Save and Delete), and forces the parent id on save. Creating a record that has inlines redirects to its edit page.
- Units: custom pages because options depend on the car model and features are grouped by category (configurable category = one dropdown; standard equipment = checkboxes).

## 10. Local development

```powershell
# backend (repo root)
.\venv\Scripts\Activate.ps1      # or .venv, whichever exists
Set-Location CarHub_backend
python manage.py migrate
python manage.py createsuperuser  # superusers are staff
python manage.py runserver

# frontend
Set-Location CarHub_Admin_Frontend
npm install
npm start                         # restart after editing .env
```

`.env`: `REACT_APP_API_URL=http://localhost:8000` (host only; call sites include `/api/...`).

## 11. Order lifecycle status

Built: staff can view orders, change status by hand, record and delete payments, assign or remove units. **Not built (backend):** pay-deposit function that assigns or creates units under row locks, deposit hook on staff-added payments, `expired` status and one-week expiry, final payment -> completed with unit sold, cancel with refund, similar-unit suggestions beyond "same model". Until then these are manual steps.

## 12. Known issues and risks

- Leads, notifications, reports and `RecentActivity.js` have no backend; they are mock.
- Customers and staff users/permissions are not in the admin yet.
- Generic delete cascades to children; only PROTECT relations are refused.
- FK dropdowns on generic pages load up to 1000 options; lists show 20 per page.
- Used-car list loads only the first 50 rows and filters in the browser; Make filter is hard-coded.
- `src/App.test.js` is the default CRA test and fails.
- `package-lock.json` is modified (npm); review before committing.
- Backend (separate, not mine): `GET /api/accounts/users/` lets any logged-in user list all users.

## 13. Testing status

- Backend: `cd CarHub_backend; python manage.py test cars.tests_crud` runs 9 tests on a throwaway test database (staff-only access, brand create/update/delete, protected delete, FK filter and labels, child rows filtered by parent, unit create/validation/lock, unit assign/release, payments, suggestions). All pass as of 2026-12-21.
- Frontend: no automated tests. New files were parsed with Babel; a full build was not run in the Claude session. Use the manual checklist in `PROGRESS.md`.
- Browser-confirmed: login only.

## 14. Contributor working rules

- Read this file, `PROGRESS.md` and the backend docs before changing a subsystem.
- All HTTP calls go through `services/api.js`; keep field-name translation in the service layer.
- New generic admin page: add one entry to `RESOURCES` and an icon in `Sidebar.js`; add inlines in `INLINES` if needed. Only write a custom page when business rules need it (as for units).
- Do not hard-code URLs or credentials; do not write passwords in docs.
- Money is a Decimal string; format only for display. Never show `cost` to customers.
- Update the API table and `PROGRESS.md` when behavior changes.
