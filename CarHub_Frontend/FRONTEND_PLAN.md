# CarHub customer website: plan to finish it (written 2026-12-22)

Read this file first, then `CarHub_Frontend/CLAUDE.md` (the state of the site on 2026-12-21) and `CarHub_backend/CLAUDE.md` (all backend rules; newest information).

## The user and how to work

- The user is an IT student finishing a final assignment, with the deadline close. They want this finished in one day.
- You write the code and the user reviews it. Explain each change in plain words and avoid jargon.
- Ask about business logic only when this file and the backend CLAUDE.md don't answer it.
- The backend API is finished and tested (71 tests). Do not change the backend or `CarHub_Admin_Frontend` unless a screen really needs it. If one does, say so first.
- Backend tests use only the Django test runner (`python manage.py test cars`), never the real database.
- To check React files: run a Babel parse and eslint. `react-scripts build` and `rm -rf` are blocked in Claude's sandbox. Use this eslint command, run from `CarHub_Frontend`:
  `npx eslint --no-eslintrc --parser-options=ecmaVersion:2022,sourceType:module,ecmaFeatures:{jsx:true} -c node_modules/eslint-config-react-app/index.js <files>`
- Then ask the user to run the site. The admin app uses port 3000, so start this one with `$env:PORT=3001; npm start` (CORS already allows 3001).
- Nothing is committed. Commit only if the user asks.

## The state today

These parts already work with the real API: login and register, the new-car, used-car and accessory lists, the detail pages, the configurator price, and the new-car cart.

These parts are still fake or missing:

1. `context/CartContext.js` is hybrid. New cars use the backend cart. **Used cars and accessories are only saved in localStorage** (`local: true`), so they never reach the order.
2. `CheckoutPage.js` places the order, but:
   - It has no delivery choice and no referral code.
   - It doesn't pay the deposit.
   - It saves a fake copy in localStorage `orderHistory`.
3. `MyPurchasesPage.js` and `MyVehiclesPage.js` read localStorage `orderHistory` (with demo orders). They don't use the API.
4. There's no screen for the customer's referral code, for cancelling an order, or for booking a service.
5. These files are dead code: `src/App.js`, `src/data/carsData.js`, `services/carService.js`, `services/dealerService.js` and `services/bookingService.js`. Their endpoints don't exist.

## What to build, in order

### 1. Cart: everything goes through the backend

- **Used car:**
  - Add: `POST /api/cars/cart/used-cars/add/` with `{"used_car_id"}`. Only `available` cars can be added, once per cart.
  - Remove: `DELETE /api/cars/cart/used-cars/<line_id>/remove/`.
- **Accessory:**
  - Add: `POST /api/cars/cart/accessories/add/` with `{"accessory_id", "quantity"}`. Check the exact keys in `cars/views.py` `add_accessory_to_cart`.
  - Change quantity: `PATCH /api/cars/cart/accessories/<line_id>/update/`.
  - Remove: `DELETE /api/cars/cart/accessories/<line_id>/remove/`.
  - The backend refuses more than the stock.
- `GET /api/cars/cart/` returns three lists: `items` (new cars), `used_cars` (each with `available`) and `accessories` (each with `unit_price`, `subtotal` and `stock_quantity`).
  - Prices are VIP-aware and come back as strings.
  - A new-car line whose feature was removed by staff shows `removed: true` on that feature. Show a warning, because place order will refuse it.
- Remove the localStorage path. A visitor who isn't logged in and adds anything gets the same `carhub:login` event that new cars already use.
- Clearing the cart (`DELETE cart/clear/`) clears all three lists.

### 2. Checkout

`POST /api/cars/orders/place/` takes this body:

```json
{"referral_code": "K7Q2M9XA", "delivery": true, "delivery_address": "...", "delivery_phone": "..."}
```

Every field is optional.

- **Referral code:**
  - Add a text box. On blur, call `GET /api/cars/referral/check/?code=` to show the discount before the customer places the order.
  - Someone else's code gives 2% off the cars. The customer's own code gives 3%. Accessories and delivery get no discount.
  - The percentages come from settings, so show the values the API returns. Don't hard-code 2 or 3.
- **Delivery:** choose pickup or delivery. Delivery needs an address and a phone number. The fee is set later by staff, so show the `fee_note` from the order, not a price.
- The response has the order id, the total, the deposit and the discount. Clear the cart afterwards, which the backend already does, and refresh the cart context.
- **Pay the deposit right after placing:**
  - Call `POST /api/cars/orders/<id>/pay-deposit/` with `{"method": "qr_code" | "card"}`. This is a fake provider that always succeeds. Card fields are only for show.
  - The call can return 400 with `error`, for example when an accessory ran out or a used car was taken by someone else. Show that message.
  - The customer can also pay later from My Purchases: they have 7 days (`pay_by`), after which the order expires.
- Delete the fake `orderHistory` localStorage writes. The success screen links to the order's detail page.

### 3. My Purchases: orders

- **List:** `GET /api/cars/orders/` is paginated (`{count, next, previous, results}`) and accepts `?status=`.
  - Each row has `first_car` (with a thumbnail), `car_count`, `accessory_count` and `delivery_status` (null means pickup).
- **Detail:** `GET /api/cars/orders/<id>/`. Show these fields:
  - `items`: new cars with their options, using `feature_details` (category + name) for features, plus the unit status.
  - `used_cars` and `accessories`.
  - `payments` and `balance_due` (still to pay in store).
  - The deposit, plus `pay_by` while `status` is `pending_deposit`.
  - `delivery`: status, fee or `fee_note`, address.
  - The referral discount.
  - When cancelled: `cancel_reason`, `cancelled_at`, `kept_amount` and `refund_due`.
- **Buttons:**
  - "Pay deposit" while the order is `pending_deposit`.
  - "Cancel order" while it's `pending_deposit`, `reserved` or `ready_for_pickup`. First call `GET /api/cars/orders/<id>/cancel/`, which returns `{can_cancel, message, paid, kept, refund}`. Show its `message` in a confirm dialog; it says, for example, that the deposit is kept. Then call `POST` to the same URL with an optional `{"reason"}`.
- **Status labels:**

  | Status | Label |
  |---|---|
  | `pending_deposit` | Waiting for deposit |
  | `reserved` | Reserved |
  | `ready_for_pickup` | Ready for pickup |
  | `completed` | Completed |
  | `cancelled_by_customer` | Cancelled by you |
  | `cancelled_by_shop` | Cancelled by the shop (show the reason) |
  | `expired` | Expired (deposit not paid in time) |

### 4. My Vehicles: warranty and service

- **Cars:** `GET /api/cars/my-cars/` returns the customer's cars (created when an order is completed). Each one has:
  - the warranty status and end date (new cars get 3 years, used cars none)
  - free service credits left (regular and big) and their end date
  - the next service due (date and km)
  - service history
- **Booking:** load the choices from `GET /api/cars/service-types/`. Book with `POST /api/cars/services/book/` and the body `{"car", "requested_date", "note"}`. This creates a request that staff confirm.
- **Service jobs:** `GET /api/cars/services/` lists them with status, lines, total and paid. Cancel one with `POST /api/cars/services/<id>/cancel/`, which only works before work starts.
- The exact response fields are in `cars/service_views.py` and its serializers. Read them before mapping.

### 5. Referral code in the profile

- `GET /api/cars/referral/` returns the customer's code, the percentages and their earnings (commissions, unpaid or paid).
- Show it on the Settings or profile page with a "copy code" button. Commission is paid out by staff, in cash, outside the site.

### 6. Accessories page details

`AccessorySerializer` now has these fields: `brand` (the maker), `warranty_months`, `in_stock`, `stock_quantity`, `code`, `requires_installation` and `installation_fee`.

- Show the brand and the warranty.
- Disable "add" when the accessory is out of stock.
- Filters: `?brand=`, `?in_stock=true`. To show accessories that fit a car, use `?car_model=<id>` or `?used_car=<id>`. A "fits this car" list on the car detail page is a nice extra.

### 7. Cleanup

- Delete the dead files listed in "The state today", but only after a grep shows they aren't imported.
- Leave Contact, test drive, newsletter and testimonials as static pages.
- Update `CarHub_Frontend/CLAUDE.md` with what was done.

## Common mistakes to watch for

- Login uses `username`, not email.
- Paginated lists are objects, not arrays.
- Money values are strings: use `Number()` only for display, and never add prices up in the browser. Show the totals the API returns.
- Django URLs need the trailing slash.
- DRF silently ignores misspelled keys, so check every body key against the view.
- A 400 response carries `error` (or field errors). Show it instead of a generic message.
- Restart `npm start` after editing `.env`.
- Check the exact field names in `CarHub_backend/cars/serializers.py`. This file gives the shape, not every key.
