# CarHub Progress Tracker

Last updated: 2026-12-30

Legend: [x] done and verified · [~] partially done / has known issues · [ ] not started

## 0. What is left (checked against the code 2026-12-30)
Looks real but is not:
- [ ] Admin: Leads page, Notifications page, the bell and the notification settings show sample data
- [ ] Website: the contact form and the newsletter say "sent", but nothing is saved (idea: contact form -> Leads)
- [ ] Admin login: "Forgot password?" does nothing. The website has no password reset either (it says to contact the shop)
- [ ] Online deposit (QR or card) always succeeds and takes no real money
- [ ] Website texts nobody has confirmed, e.g. "15+ Years Experience", "Trusted by thousands", "Authorized dealers"

For the shop owner:
- [ ] Enter the real cars; set the real service prices ($60 / $150 are placeholders)
- [ ] Add real testimonials (admin -> Website -> Testimonials); until then the website hides that section
- [ ] Give every staff account the right role (the first roles update made all of them Admin)
- [ ] Automatic database backups on the server
- [ ] One full test on the server: order, deposit, final payment, service

Done 2026-12-30:
- [x] Excel export of all 7 reports, with the same filters as the screen
- [x] Custom staff roles: Roles page, No access / View / Edit for 11 parts of the dashboard
- [x] Testimonials and footer of the website are edited in the admin (section Website); the invented customers and dead links are gone
- [x] `python manage.py clear_cars_and_orders` empties cars and orders (preview unless `--confirm`)

## 1. Car Catalog & Browsing
- [x] Models: Brand, Car, CarModel (backend/cars/models.py)
- [x] Admin entry for Brand/Car/CarModel (registered in cars/admin.py)
- [x] `car_list` API endpoint with filtering (cars/filters.py) and sorting
- [x] Pagination via PageNumberPagination
- [x] `CarListSerializer` with VIP/staff price visibility logic
- [x] Frontend wired to `car_list` (2026-12-21)

## 2. Car Detail & Customization
- [x] Models: Engine, Transmission, Brake, Exhaust, WheelDesign/WheelSize/Tyre/TyreSize/Color/WheelPackage, FeatureCategory/Feature
- [x] Per-CarModel join tables: CarModelEngine, CarModelTransmission, CarModelBrake, CarModelExhaust, CarModelWheelPackage, CarModelFeature
- [x] All registered in Django admin - manufacturer data can be entered now
- [x] `CarDetailSerializer` - tested against real DB rows (car id 1 & 2), confirmed correct output
- [x] Feature grouping by category with `is_configurable` flag (fixed together)
- [x] `calculate_configuration` endpoint - price breakdown by selected options
- [x] `CarModelSpecification` (dimensions) wired into `CarDetailSerializer` via `specs` SerializerMethodField, handles cars with no specs row yet
- [x] Plain spec fields exposed: `drive`, `fuel_tank`, `seating_capacity`, `description`
- [x] Car images: `CarModelImage` model, migration applied, Pillow installed, MEDIA_URL/MEDIA_ROOT configured, admin inline on CarModel page, `images` field in `CarDetailSerializer` with working absolute URLs (verified with a real uploaded PNG)
- [ ] Data entry pass: enter a real manufacturer's full spec sheet for one car and verify every field end-to-end (this is the "next" step you described)
- [x] Frontend wired to real car detail data (2026-12-21)
- [x] **Gap found 2026-09-15, FIXED 2026-12:** (done - see "Done 2026-11-30 to 2026-12 sessions") no exterior body-paint color option existed for new cars. `Color` is currently only used inside `WheelPackage` (rim/trim color bundled into a wheel package) - `CarModel` has no paint-color field or join table, so `calculate_configuration`/`add_to_cart` can't price a paint choice. Fix would mirror the existing option pattern: a `CarModelColor` join table (`car_model` FK, `color` FK, `price`), then a `colors` field on `CarDetailSerializer` and a `color_id` on `CarConfigurationSerializer`/`AddToCartSerializer`.

## 3. Comparison Tool
- [x] Compare page uses the real car list (`CarComparePage.js`); no separate endpoint needed

## 4. Cart
- [x] Models: Cart, CartItem, CartItemConfiguration, CartItemFeature
- [x] `add_to_cart` - builds config, matches existing identical cart items, handles VIP pricing (fixed 2026-10-06, see below - was crashing for every user)
- [x] `view_cart` - lists items with computed cart_total
- [x] `remove_cart_item`
- [x] `update_cart_quantity` - fixed bug (was writing to non-existent `total_price` field), now wired to URL correctly
- [x] `CartConfigurationSerializer.get_wheel` - fixed bug (wrong field names `shape`/`size`), verified against real data
- [x] Cart converts to an `Order` through the place order endpoint (see section 5)
- [x] Unchosen engine/transmission/brake/exhaust/wheels/color default to the cheapest at add to cart
- [x] `view_cart` recalculates current prices (shared logic in `cars/pricing.py`)

## 5. Purchase / Checkout / Booking
- [x] Models and admin: `Order`, `OrderItem`, `Payment`, `SiteSettings` (deposit percent)
- [x] Place order endpoint `POST /api/cars/orders/place/` (tested in Postman 2026-12-16/17)
- [x] Lock order admin fields that should not change after ordering (tested 2026-12-20 while adding cash deposits)
- [x] Pay deposit (2026-12-20): `POST /api/cars/orders/<id>/pay-deposit/` with `{"method": "qr_code" or "card"}`; assigns an exactly matching available unit (oldest first, locked with `select_for_update`) or creates an `on_order` unit; one deposit per order. Staff cash deposit: add a `deposit`/`cash` Payment in the order admin. Code in `cars/deposit.py`. Tested in Postman and admin (in-stock and on-order paths).
- [x] Unpaid orders expire after 7 days (2026-12-20): new `expired` status (migration 0020), checked when someone tries to pay (API and admin); an expired order cannot be paid. Tested.
- [x] Stage payments for on-order cars (2026-12-22, payment kind `stage`)
- [x] Final payment in store (2026-12-22): part payments allowed; paid in full -> order completed, units sold; needs delivery fee set and cars arrived
- [x] Delivery (2026-12-22): customer asks at checkout, staff set fee/status/date/driver; delivery status column and filter on orders
- [x] Cancel by customer / by shop, with refunds (2026-12-22, `cars/cancel.py`)
- [x] Customer order list/detail endpoints (2026-12-21): `GET /api/cars/orders/`, `GET /api/cars/orders/<id>/`
- [x] Accessories in cart and orders, with stock (2026-12-22)
- [x] Supplier and Purchase; receiving adds stock (2026-12-22)
- [x] Used cars in cart and orders (2026-12-22)
- [ ] Separate import flow: not planned (a car not in stock is ordered as `on_order`)

## 6. Used Cars
- [x] Model `UsedCar` rebuilt - now shares structure with `CarModel` where it makes sense: `car` FK (not free-text brand/model), `year`, `code` (auto-generated, prefix `002`), `price`/`vip_price`/`cost`, `description`, timestamps
- [x] Used-car-specific fields: `mileage`, `condition` (excellent/good/fair/poor), `status` (available/reserved/sold), `vin` (validated 17-char), `transmission` FK, `fuel_type`, `exterior_color` FK
- [x] `UsedCar.compatible_accessories()` - same `(car, year)`-keyed lookup as `CarModel`
- [x] `UsedCarImage` model (mirrors `CarModelImage`), inlined on `UsedCarAdmin`
- [x] Registered in Django admin with a real `ModelAdmin` (list_display/list_filter/search_fields)
- [x] `CarBasicSerializer`, `UsedCarImageSerializer`, `UsedCarSerializer` - done, `exterior_color` nested via `ColorSerializer`, excludes `cost` (internal margin field)
- [x] `UsedCarFilter` in filters.py (brand/year/min_price/max_price/condition/fuel_type), mirrors `CarModelFilter`
- [x] `used_car_list` / `used_car_detail` views + URLs (`used-cars/`, `used-cars/<int:pk>/`) - both public (no auth), both filtered to `status='available'` per SYSTEM_DOCUMENTATION.md §15
- [x] Migrations 0010-0013 applied

## 6a. Accessories
- [x] Model `Accessory` - code-generated (prefix `003`), name, description, price, vip_price, requires_installation, installation_fee, timestamps
- [x] `AccessoryImage` model, inlined on `AccessoryAdmin`
- [x] `AccessoryCompatibility` - links an accessory to a `(car, year)` pair, so one record covers both the new-car listing and any used-car listing with that model/year; inlined on `AccessoryAdmin`
- [x] Registered in Django admin
- [x] `AccessoryImageSerializer`, `AccessoryCompatibilitySerializer`, `AccessorySerializer` (VIP-gated `vip_price`/`is_vip_visible`, same pattern as `CarListSerializer`/`UsedCarSerializer`)
- [x] `AccessoryFilter` in filters.py (brand/year via `compatibilities__...` with `distinct=True` to avoid duplicate rows, min_price/max_price, requires_installation)
- [x] `accessory_list` / `accessory_detail` views + URLs (`accessories/`, `accessories/<int:pk>/`) - public, own `ACCESSORY_SORT_FIELDS` (price/name) since Accessory has no year/brand/model columns, default order by name
- [x] Covered by automated tests (2026-12-22)

## 7. Stock / Inventory
- [x] `CarUnit` model and admin: one row per physical car (available / reserved / sold / on_order)
- [x] Auto-select free features (2026-12-18): all of them in a non-configurable category (customer cannot remove), or the only one in a configurable category (customer can remove). Works in `add_to_cart`, `calculate_configuration` and the `CarUnit` admin (pre-selected on creation). One-feature-per-category check applies only to configurable categories. Tested in Postman and admin.
- [x] `calculate_configuration` now uses the VIP-aware base price (`base_price_for`), matching the cart (fixed 2026-12-18)
- [x] Assign units to orders on deposit payment (exact configuration match) - see section 5
- [x] Suggest similar in-stock units to staff (order page in the admin)

## 8. Auth / Accounts
- [x] Backend: CustomerProfile model, register_customer, customer_profile, JWT token endpoints (SimpleJWT)
- [x] Website login and register use the backend (2026-12-21)
- [x] Staff users (2026-12-28) and editable roles (2026-12-30)

## Known bugs fixed (2026-09-15 session)
- [x] `UsedCarFilter` referenced non-existent `UsedCar.CONDITION_CHOICES`/`UsedCar.FUEL_TYPE_CHOICES` (AttributeError on import, would've crashed the whole app) - fixed to `UsedCar.Condition.choices` (nested TextChoices) and `FuelType.choices` (top-level TextChoices)
- [x] `used_car_list`/`used_car_detail` briefly had `@permission_classes([IsAuthenticated])` by mistake - removed, both are public endpoints
- [x] `CarDetailSerializer.get_features` now includes `is_configurable` per category, grouped by category id (was missing entirely)
- [x] `update_cart_quantity` was assigning to non-existent `CartItem.total_price` field - fixed to compute `total_price` as a local value
- [x] `CartConfigurationSerializer.get_wheel` referenced non-existent fields `wheel_design.shape` and `wheel_size.size` - fixed to `wheel_design.name` and `wheel_size.size_inch`
- [x] `config/urls.py` mounted `cars.urls` twice (`api/cars/` and bare `api/`) creating duplicate routes for every cars endpoint - removed the duplicate, canonical prefix is now `api/cars/`
- [x] `CarDetailSerializer` was missing several real model fields entirely (drive, fuel_tank, seating_capacity, description, specs, images) - added them
- [x] `CarModelImage` admin registration referenced an unimported name (NameError) - fixed import, added as inline on CarModelAdmin

## Known bugs fixed (2026-10-06 session)
- [x] `add_to_cart` referenced non-existent `customer.is_vip` (`CustomerProfile` has no such field) - crashed with `AttributeError` for every user, VIP or not, on every add-to-cart call. Fixed to the same `request.user.is_staff or request.user.groups.filter(name='VIP').exists()` check used in the serializers, with a fallback to `car.price` when `car.vip_price` is `None` (prevents `TypeError` from adding to `None`).
- [x] `UsedCarSerializer` was serializing `vip_price` as a plain passthrough field with no gating at all - any anonymous/non-VIP user could read a used car's VIP price. Fixed to gated `SerializerMethodField`s (`get_vip_price`/`get_is_vip_visible`), matching `CarListSerializer`.
- [x] `AccessoryCompatibilitySerializer` had `Meta.model = CarModel` (should be `AccessoryCompatibility`) and `year = IntegerField(source='car.year')` (`Car` has no `year` field at all - would've crashed on serialize; the real `year` lives on `AccessoryCompatibility` itself). Both fixed.
- [x] `AccessorySerializer.compatibility` field name didn't match the model's `related_name='compatibilities'` (no `source=` given) - would've crashed with `AttributeError`. Renamed field to `compatibilities`.
- [x] Removed redundant `price`/`display_price`/`vip_price` triple-exposure in `CarDetailSerializer`/`UsedCarSerializer`/`AccessorySerializer` - dropped `display_price` (was just repackaging the other two fields), kept `price` + gated `vip_price` + `is_vip_visible`. Also removed a leftover dead `display_price = SerializerMethodField()` declaration in `UsedCarSerializer` with no matching method.

## Old list "ready for next session" (all done; section 0 is the current list)
- [x] Used-car and accessory endpoints covered by automated tests
- [x] Stock/inventory + Order/Sale design: built, see section 5
- [x] Optional cleanup (done 2026-12): option lookups in `add_to_cart`/`calculate_configuration` use bare `.get()`, so a wrong/foreign id raises `DoesNotExist` (HTTP 500). Should return a 400/404 with a message (`get_object_or_404` or try/except)
- [x] Optional (done 2026-12): no "clear cart" endpoint; `find_matching_cart_item` still has debug `print()` calls

## Done 2026-11-30 to 2026-12 sessions
- [x] Paint color end-to-end: `CarModelColor` model + migration 0014, `colors` list on `CarDetailSerializer` (via `ColorOptionSerializer`: id/name/hex_code/price), `color` FK on `CartItemConfiguration` (migration 0015), `color_id` handled in `calculate_configuration` and `add_to_cart` (priced), `same_color` in `find_matching_cart_item`, `color` shown in `CartConfigurationSerializer`. Verified in Postman: 3 different colors = 3 separate cart lines, correct `unit_price`.
- [x] One-page car admin: `CarModelAdmin` now has inlines for colors, engines, transmissions, brakes, exhausts, wheel packages, features, specs and images
- [x] Removed bogus `exterior_color` field from `CarDetailSerializer` (that field exists only on `UsedCar`)
- [x] All committed and pushed on `marint`

## Known bugs fixed (2026-11-30 session)
- [x] `add_to_cart`: color block used wrong key (`color_package_id`, should be `color_id`) and was mis-indented inside the wheel `if`; `find_matching_cart_item` was missing the `color` parameter and `same_color` was computed but left out of the final `if` (different colors merged into one line). All fixed.
- [x] `add_to_cart` feature pricing: the `unit_price += f.price` loop was nested inside the category-check loop, so every feature's price was added once per selected feature (3 features = prices counted 3x). Fixed by adding `unit_price += feature.price` inside the single loop. Verified in Postman - cart `unit_price` matches car price + feature prices.
- [x] `car_detail` view prefetched `'car_model_engine_set'`, but `CarModelEngine` sets `related_name='car_model_engine'` so the `_set` name doesn't exist - the endpoint crashed with `AttributeError` for every car. Fixed to `'car_model_engine'`.

## Old design questions (answered)
- [x] Stock/inventory distinction for new cars: in-stock vs. made-to-order vs. import (see §7) - needs design decision on whether this lives on `CarModel`, a new `Order`/`Sale` model, or both
- [x] PROGRESS.md §5 design needed: 4 distinct payment flows (in-stock, used, made-to-order, import) - depends on the stock/inventory decision above

## Notes on URL structure (for reference)
- All cars endpoints live under `api/cars/...` (e.g. `api/cars/cart/add/`, `api/cars/configurator/`)
- Accounts endpoints live under `api/accounts/...`
- JWT auth: `api/token/` and `api/token/refresh/`
- `include()` concatenates prefixes: the path defined inside `cars/urls.py` gets the app's mount prefix (`api/cars/`) stuck on the front automatically
