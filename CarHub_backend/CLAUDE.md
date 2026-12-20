RESPONSE DEFAULTS (apply to every reply unless I override):
- Answer directly. No preamble, filler, affirmations, or trailing summary clauses.
- Use plain prose or tight lists. No decorative headers for short answers.
- Do not use Extended Thinking or web search unless my prompt is explicitly complex or time-sensitive.
- If a task is simple (formatting, grammar, short translation), note once that Haiku may suffice.
- At 15+ messages, offer once to summarize key context for a fresh chat.
- If I request a correction, note once that editing my last message saves tokens.

CarHub — session summary (updated 2026-12-18)

Project: Django + DRF backend, React frontend (own repo folder `CarHub_Frontend`, integration planned to start around 2026-12-20). Long-form docs: SYSTEM_DOCUMENTATION.md and PROGRESS.md at repo root — read both before continuing. Where they disagree, this file is newer.

User context: New to Python/coding, learning as they build. Wants to write model/logic code themselves; I review and explain concepts rather than writing it for them. Only implement directly if explicitly asked (documentation updates like this file are fine to do directly). When guiding, name the file and line, and show a small before/after for anything new to them.

Teaching style (user's standing request): guide one small step at a time: file and line, what to add and why, a before/after or fill-in-the-blanks example with a code hint. Wait for the user to write it, then review it. If they seem lost, make it simpler. Ask open questions before starting each task. The user can spend about 5 to 8 hours a day.

Environment: the virtualenv is `.venv` at the repo root (plain `python` resolves to it). `CarHub_backend/venv` is stale and lacks `django_extensions`. After the repos were merged, work happens in `d:\Me\Code\CarHub-merged`, `main` is the base branch, and the user wants to keep using the branch name `marint` (it was fully behind `main`, so `git switch marint; git merge --ff-only main; git push origin marint` works; check `git branch` to see whether this was done). `__pycache__` files were untracked in the merge.

Editor auto-import slip seen 2026-12-18: the editor inserted `from CarHub_backend.cars.auto_select import ...` in `admin.py`; use relative imports (`from .auto_select import ...`) and check imports after every autocomplete.

Done so far (user-written, reviewed):
- CarModel, UsedCar, Accessory: models, admin, serializers, filters, views, URLs. Cart: add/view/update/remove/clear, VIP pricing, paint color, one feature per category.
- 2026-12-06 to 2026-12-10 cleanups: `get_object_or_404` for option lookups, invalid `feature_ids` return 400, debug prints removed, N+1 fixed in `find_matching_cart_item`, `cart/clear/` added, `quantity` has `min_value=1`.
- Stock/order models and admin (migrations through 0019, applied): `SiteSettings` (single row, `deposit_percent`), `CarUnit` (one physical car, code prefix `004`, `vin` optional), `Order`, `OrderItem`, `Payment`. `CarUnit` admin shows only the car model's own options and enforces one feature per category. `Order` admin has item and payment inlines.

Business rules (decided by the user):
- Cars are sold both from the lot and by factory order. Each physical car is tracked as a `CarUnit`.
- The cart does not reserve stock. Only paying the deposit does.
- The online payment is a deposit: one percentage for every car, editable in admin. The rest is paid in store when the customer receives the car. Payment methods: cash, QR (KHQR-style), card. The provider is faked for now.
- Deposit is refunded if the shop cannot supply the car, and kept if the customer cancels.
- On deposit payment: assign an in-stock unit whose configuration matches; otherwise create an `on_order` unit right away with a blank VIN, so staff see that someone ordered it.
- Staff should later get suggestions of in-stock units similar to an ordered configuration.

- Place order (finished 2026-12-16, tested in Postman): `POST /api/cars/orders/place/`. Prices come from `cars/pricing.py`, shared by `add_to_cart`, `view_cart` and `place_order`. `add_to_cart` fills any unchosen main option with the cheapest one. `view_cart` recalculates and saves current prices. Price is frozen when the order is placed. Place order refuses an empty cart and a cart item whose option was removed by admin. One `OrderItem` per car.

Auto-select (finished 2026-12-18, user-written, tested): `cars/auto_select.py` has `standard_features(car)` and `only_choice_features(car)`. Used in `add_to_cart` (omitted `feature_ids` = only-choice features; standard features are always added; a customer-sent list is respected for configurable ones), in the one-feature-per-category check (configurable categories only), in `calculate_configuration`, and in the `CarUnit` admin (`save_related` pre-selects on creation; `CarUnitForm.clean_features` enforces one per category for configurable categories only). Also fixed 2026-12-18: `calculate_configuration` now uses `base_price_for` (VIP price) like the cart.

A friend is doing the frontend integration (started around 2026-12-20), so the order endpoints and a short API list for them come first.
DONE 2026-12-20 (user-written, all tested): pay deposit and expiry. `cars/deposit.py` has `find_matching_unit` (exact match on model, six options and the feature set; `select_for_update`, oldest first), `create_on_order_unit`, `assign_units`, `expire_if_overdue` (`ORDER_EXPIRY_DAYS = 7`), `confirm_deposit` (shared by API and admin; call only inside `transaction.atomic()` with the order locked) and `pay_deposit(order_id, method)`. Endpoint `POST /api/cars/orders/<id>/pay-deposit/` body `{"method": "qr_code" | "card"}` (view `pay_order_deposit`; only the order's own customer; 400 with a message for a wrong method, an unpayable order or an expired order). `OrderAdmin.save_related` runs `confirm_deposit` when staff add a `deposit` Payment to a `pending_deposit` order, or shows a warning and marks the order `expired` if it is overdue. The expired status is saved first and the error is raised after the `with transaction.atomic()` block, otherwise the rollback would undo it. Migration 0020 added `expired`. Database is MySQL (InnoDB), so `select_for_update` really locks.

Next, in order:
1. Customer order list/detail endpoints (the frontend integration needs these; call `expire_if_overdue` on each order before returning it, so overdue orders show as `expired`).
4. Final payment in store -> order completed, unit sold.
5. Cancel by customer / by shop (refund).
6. Similar-unit suggestions for staff.
7. Stage payments for on-order cars (later, when the user has time to fine-tune).

Decisions for the first version of pay deposit (agreed 2026-12-18, all implemented):
- The online call takes `method` (`qr_code` or `card`) in the body; card details are ignored; one call that always succeeds. The amount is the order's stored `deposit_amount`, even if `SiteSettings` changed later.
- A second deposit attempt on an order that already has one returns 400 (one deposit only in the first version).
- Cash deposit: staff add a `Payment` row (kind deposit, method cash) in the order admin; the same shared function runs.
- Several in-stock units match: take the oldest by `created_at`.
- A matched in-stock unit goes `available` -> `reserved`. A newly created unit stays `on_order` until staff change it by hand after the car arrives. `OrderItem.unit` is filled in both cases. Order goes to `reserved` after the deposit. (Proposed by Claude, user agreed; confirm status names when coding.)
- Later, not now: there may be several payments depending on the car's stage (shipped, arrived at port). Keep `Payment.kind` flexible; design it after the first version works.

Order admin lock: code written and reviewed 2026-12-17; adding deposit payments in the order admin was tested 2026-12-20, so the lock works for that part (`status`, item `unit` and adding payments stay editable; the rest is read-only).

Progress estimate (2026-12-20): about 80% of the planned backend order flow is done (cart, place order, auto-select, pay deposit, expiry). Remaining: order list/detail, final payment, cancel and refund, similar-unit suggestions, stage payments, plus the "Still open" list. Not counted: tests (`cars/tests.py` is empty), payment-provider integration, used cars and accessories in orders.

Known gaps left by the deposit work: staff can still change an order's `status` by hand in admin (that is how a staff member would mark a refund or a cancel for now); an `on_order` unit stays `on_order` until staff edit it; a deposit `Payment` added in admin on an expired order is recorded but nothing is reserved (staff must refund it by hand).

Decisions for auto-select (made by the user 2026-12-17). Only free (price 0) features are ever auto-selected:
- Category with `is_configurable=False` (standard equipment, comes with the car): auto-select all its free features for that car model, even if there are several. The customer cannot remove them. The one-feature-per-category rule applies only to configurable categories.
- Category with `is_configurable=True`: auto-select only if the car model has exactly one feature in it and that feature is free. The customer can remove or add it manually.
- Staff in the `CarUnit` admin get the same pre-selection but can untick any feature, including standard ones, so the record matches the real car.

Decisions for pay deposit (made by the user 2026-12-17):
- If two orders want the same in-stock car, whoever pays the deposit first gets it; the other gets an `on_order` unit.
- A unit matches only if everything is identical: car model, all six options and all features.
- One deposit covers the whole order (e.g. 3 cars, 1 in stock: 1 reserved, 2 on order).
- The deposit can be paid online by QR or card; staff can also record a cash deposit in store.
- Accessories cannot be added to the cart or an order yet (undecided).

Still open:
- Two simultaneous place-order requests from one customer are not guarded against (could create duplicate orders).
- A feature deleted by admin silently disappears from carts (`CartItemFeature` cascades); only removed main options are caught.
- Used-car and accessory endpoints not yet tested against real DB rows.
- `AccessoryFilter`: `brand` + `year` together can match across two different compatibility rows.
- `AccessorySerializer` omits `code`, `requires_installation`, `installation_fee`.
- `calculate_configuration` still ignores invalid `feature_ids` and does not enforce one feature per category.
- Cart and order responses show only a feature's name, not its category, so two features can both read "Yes" or "2 USB-C". The frontend may need the category name added in the serializer.
- Admin-form rules (`CarUnit` option filtering, feature limit) do not protect API writes; views must validate themselves.

Common slips to watch in review: typos in request keys (DRF silently ignores unknown keys), forgetting `makemigrations`/`migrate`, mis-indented blocks, computing a check but not adding it to the final `if`, editor auto-import/autocomplete inserting the wrong module or nonexistent field names, using an optional value without checking it exists.
