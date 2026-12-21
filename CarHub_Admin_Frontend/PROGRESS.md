# CarHub Admin Frontend Progress Tracker

Last updated: 2026-12-21

Legend: [x] done · [~] done with known gaps · [ ] not started

Nothing below has been click-tested in a browser by Claude except where stated. Backend behaviour is covered by 9 automated tests in `CarHub_backend/cars/tests_crud.py` (`python manage.py test cars.tests_crud`). Frontend files were syntax-checked with Babel only (`npm run build` was blocked in the Claude session, so run `npm start` and watch for compile errors).

## Original integration plan (steps 0 to 6) - code written

- [x] 0. Run both apps. Staff user `roeun` exists.
- [x] 1. Backend groundwork: CORS (`CORS_ALLOWED_ORIGINS = ['http://localhost:3000']`), `GET /api/accounts/staff/me/` (`IsAdminUser`). Verified by the user (login works).
- [x] 2. Axios client with Bearer header and one-shot refresh (`services/api.js`), real login in `AuthContext` (username + password, staff only), `.env` with `REACT_APP_API_URL=http://localhost:8000`. Verified by the user.
- [~] 3. Used cars: staff CRUD with images (`/api/cars/staff/used-cars/`), Cars list/form/detail on real data. Gaps: first 50 only, filters run in the browser, Make filter is a hard-coded list, detail page shows `-` for engine/horsepower.
- [~] 4. Orders: list, detail, status change. See "Orders" below for payments and units. Gap: status change does not touch units, refunds or payments.
- [x] 5. Settings: `deposit_percent` card (`/api/cars/staff/settings/`). Profile, password, notifications and theme cards are still local-only.
- [x] 6. Dashboard: `/api/cars/staff/dashboard/` (used cars, orders by status, revenue, units, 12-month series). Fake visitors/test-drive/response-time widgets removed. `RecentActivity.js` is still mock and unused.
- [ ] 7. Leads, Notifications, Reports: no backend models. Still mock data. Decision pending: leave and label as sample data.

## Full Django-admin replacement (started 2026-12-21)

- [x] Generic engine: `cars/staff_crud.py` has one registry (`RESOURCES`); each entry gets a staff-only CRUD API plus a `meta/` description. Frontend `Data/DataList.js` and `Data/DataForm.js` draw any resource from that description. Add a model = add one registry line (and an icon in `Sidebar.js`).
- [x] 27 resources registered: Brands, Cars, Car Models, Engines, Transmissions, Brakes, Exhausts, Colors, Feature categories, Features, Wheel designs/sizes, Tyres, Tyre sizes, Wheel packages, the nine "Model ..." option tables, Accessories, accessory images, accessory compatibility.
- [x] Inlines (`Data/InlineTable.js`, config at top of `DataForm.js`): Car Model edit page shows editable tables for colors, engines, transmissions, brakes, exhausts, wheel packages, features, specifications, images. Accessories, Feature categories and Brands also have inlines.
- [x] Car Units: custom pages (`Units/UnitList.js`, `Units/UnitForm.js`) and API (`/api/cars/staff/units/`). Keeps the Django-admin rules: options must belong to the car model, one feature per configurable category, standard and only-choice features pre-selected on create, car model locked after creation, delete refused when assigned to an order.
- [x] Orders: record and delete payments (deposit/final/refund; cash/qr_code/card); assign an in-stock unit to an order item with exact-match suggestions first. Assigning an available unit sets it `reserved`; removing it sets it back to `available` if nothing else holds it. This is new behaviour (Django admin never did it), see "Decisions to confirm".
- [x] Sidebar: grouped sections, icons for every link, collapse to icons only (header button, remembered in localStorage), footer no longer overlaps the menu.
- [ ] Customers (`CustomerProfile` + `User`) and staff users/permissions pages. Passwords need special handling.
- [ ] Order lifecycle logic (backend, not UI): pay deposit (assign or create units, `select_for_update`), unpaid expiry (`expired` status), final payment -> completed and unit sold, cancel + refund. Until then, staff-added deposit payments do NOT assign or create units, and status changes are manual.
- [ ] Used cars and CarUnit still use their own pages, not the generic ones, by design (rules / images).

## Decisions to confirm
- Assign sets unit `reserved` / remove releases it (see above). Say if you want it manual.
- Cars page = used cars only; new cars live under Catalogue, Car Models and Car Units.
- Leads/Notifications/Reports stay mock.

## Known issues
- [~] Delete on generic pages cascades to children (Django behaviour); only PROTECT relations are refused. The confirm dialog says so.
- [~] `calculate_configuration` and CarUnit API writes: staff API now validates, but the customer cart still has open items listed in `../CarHub_backend/CLAUDE.md`.
- [~] Lists on generic pages page at 20 rows; FK dropdowns load up to 1000 options (fine for now, will need search if data grows).
- [~] Generic forms do not enforce rules that live only in Django admin forms (none known beyond CarUnit, which has its own page).
- [~] `src/App.test.js` is the default CRA test and fails.
- [~] `package-lock.json` shows as modified (npm touched it); review before committing.
- [~] Old docs/plan said `REACT_APP_API_URL` ends in `/api`; it is now the bare host `http://localhost:8000` and call sites include `/api/...`.
- [~] Tokens in `localStorage` (`adminToken`, `adminRefresh`, `adminUser`); acceptable for the assignment, mention in the report.

## Manual test checklist (do this first)
1. Backend: `python manage.py runserver`; frontend: `npm start` (restart after `.env` edits).
2. Log in as a staff user. Customer accounts must be refused.
3. Cars: add a used car (17-char uppercase VIN, one image), edit, delete.
4. Orders: open an order, change status, record a cash payment, assign a unit, delete the payment.
5. Settings: change deposit %, reload, set it back.
6. Dashboard: numbers match Django admin.
7. Data pages: add an engine, then a Car Model, then fill its inline tables; delete a color used by a used car and see the refusal message.
8. Car Units: create, edit options/features, try two features from one configurable category (must be refused).
9. Sidebar: collapse, click icons, reload.
