RESPONSE DEFAULTS (apply to every reply unless I override):
- Answer directly. No preamble, filler, affirmations, or trailing summary clauses.
- Use plain prose or tight lists. No decorative headers for short answers.
- Do not use Extended Thinking or web search unless my prompt is explicitly complex or time-sensitive.
- If a task is simple (formatting, grammar, short translation), note once that Haiku may suffice.
- At 15+ messages, offer once to summarize key context for a fresh chat.
- If I request a correction, note once that editing my last message saves tokens.

CarHub — session summary (updated 2026-12-17)

Project: Django + DRF backend, React frontend (own repo folder `CarHub_Frontend`, integration planned to start around 2026-12-20). Long-form docs: SYSTEM_DOCUMENTATION.md and PROGRESS.md at repo root — read both before continuing. SYSTEM_DOCUMENTATION.md does not yet cover the stock/order work below; where they disagree, this file is newer.

User context: New to Python/coding, learning as they build. Wants to write model/logic code themselves; I review and explain concepts rather than writing it for them. Only implement directly if explicitly asked (documentation updates like this file are fine to do directly). When guiding, name the file and line, and show a small before/after for anything new to them.

Environment: the virtualenv is `.venv` at the repo root (plain `python` resolves to it). `CarHub_backend/venv` is stale and lacks `django_extensions`. Branch `marint`. `__pycache__` files are tracked by git, so they show up as noise in `git status`.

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

Next, in order:
1. Auto-select a feature when the car model has only one feature in that category (cart and `CarUnit` admin). It can still be added or removed manually. Only when that feature is free (price 0); a paid one is never auto-selected (decided 2026-12-17).
2. Order admin lock: code written and reviewed 2026-12-17, not yet confirmed tested in admin (`status`, item `unit` and adding payments stay editable; the rest is read-only).
3. Pay deposit (fake provider, always succeeds): assign or create units; lock rows with `select_for_update` inside `transaction.atomic()`.
4. Unpaid orders expire one week after being placed; an expired order cannot be paid.
5. Final payment in store -> order completed, unit sold.
6. Cancel by customer / by shop (refund).
7. Similar-unit suggestions for staff.
8. Customer order list/detail endpoints.

Decisions for pay deposit (made by the user 2026-12-17):
- If two orders want the same in-stock car, whoever pays the deposit first gets it; the other gets an `on_order` unit.
- A unit matches only if everything is identical: car model, all six options and all features.
- One deposit covers the whole order (e.g. 3 cars, 1 in stock: 1 reserved, 2 on order).
- Accessories cannot be added to the cart or an order yet (undecided).

Questions to ask the user when the work reaches them:
- Auto-select: does it also apply to categories with `is_configurable=False` (standard equipment)?
- Pay deposit: which methods are allowed for the deposit (QR and card only, or cash in store too)?
- Expiry: should an expired order get its own `expired` status, or reuse a cancelled status?

Still open:
- Two simultaneous place-order requests from one customer are not guarded against (could create duplicate orders).
- A feature deleted by admin silently disappears from carts (`CartItemFeature` cascades); only removed main options are caught.
- Used-car and accessory endpoints not yet tested against real DB rows.
- `AccessoryFilter`: `brand` + `year` together can match across two different compatibility rows.
- `AccessorySerializer` omits `code`, `requires_installation`, `installation_fee`.
- `calculate_configuration` still ignores invalid `feature_ids` and does not enforce one feature per category.
- Admin-form rules (`CarUnit` option filtering, feature limit) do not protect API writes; views must validate themselves.

Common slips to watch in review: typos in request keys (DRF silently ignores unknown keys), forgetting `makemigrations`/`migrate`, mis-indented blocks, computing a check but not adding it to the final `if`, editor auto-import/autocomplete inserting the wrong module or nonexistent field names, using an optional value without checking it exists.
