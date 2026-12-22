RESPONSE DEFAULTS (apply to every reply unless I override):
- Answer directly. No preamble, filler, affirmations, or trailing summary clauses.
- Use plain prose or tight lists. No decorative headers for short answers.
- Do not use Extended Thinking or web search unless my prompt is explicitly complex or time-sensitive.
- If a task is simple (formatting, grammar, short translation), note once that Haiku may suffice.
- At 15+ messages, offer once to summarize key context for a fresh chat.
- If I request a correction, note once that editing my last message saves tokens.

CarHub customer frontend (`CarHub_Frontend`) — handoff summary (written 2026-12-21)

UPDATE 2026-12-22: the backend is now complete (pay deposit, order list/detail, cancel/refund, used cars and accessories in the backend cart, delivery, referral, my-cars/service booking). Lines below saying these are "not built yet" are out of date. The current task list is in FRONTEND_PLAN.md in this folder: read it first.

Project: the customer-facing website of CarHub, a digital car dealership. React 19, Create React App (`react-scripts` 5), react-router-dom 7, framer-motion, react-icons. It is a separate app from the staff admin (`../CarHub_Admin_Frontend`) and from the Django + DRF backend (`../CarHub_backend`). Repo is a merged monorepo, git branch `roeun_new` (main branch `main`).

User context: IT student, final assignment, short on time, new to coding. In the admin frontend the user let Claude write the code directly to save time (2026-12-21); assume the same here unless told otherwise, but explain each change in plain words and avoid jargon. The user will test the admin work later and report back in a separate chat, so do not touch `CarHub_Admin_Frontend` or the backend unless this task needs it (and say so).

Environment: Windows, PowerShell or Git Bash. Backend `http://localhost:8000` (needs MySQL/MariaDB database `carhub`). Customer site runs on port 3000 by default; the admin also uses 3000, so run only one at a time or start this one with `$env:PORT=3001; npm start`, then add `http://localhost:3001` to `CORS_ALLOWED_ORIGINS` in `CarHub_backend/config/settings.py` (it currently allows only 3000). Claude's sandbox blocks `rm -rf` and `react-scripts build`; verify files with a Babel parse (`NODE_ENV=development node -e "require('@babel/core').transformFileSync(f,{presets:['babel-preset-react-app']})"`) and ask the user to run `npm start`.

State found on 2026-12-21 (code read, nothing run; no docs or CLAUDE.md existed before this file):
- The site is essentially a static demo. Cars come from `src/data/carsData.js` (892 lines, hard-coded, prices as strings like "$89,990", split new/used by `year >= 2020`), not from the API.
- `src/context/AuthContext.js` is fake: users are stored in `localStorage` (`carHubUsers`, `carHubUser`, `carHubToken`) with `setTimeout` delays; no call to the backend. `src/context/CartContext.js` keeps the cart in `localStorage` (`cart`) only.
- `src/services/api.js` creates an axios instance with base URL `http://localhost:8000/api`, but `axios` is NOT listed in `package.json` dependencies (run `npm install axios` before any service works). `carService.js`, `dealerService.js`, `bookingService.js` call endpoints that do not exist in the backend (`/cars/featured/`, `/cars/search/`, `/dealers/`, `/test-drives/`, `/contact/`, ...). Only `pages/BookTestDrive.js` imports a service (and it is not routed). The services are placeholders from an earlier design.
- Routes (`src/AppRouter.js`): `/`, `/new-cars`, `/used-cars`, `/car/:id`, `/checkout` (+ `/:step`, `/success`), `/compare`, `/accessories`, `/features`, `/contact`, `/settings`, `/purchases`, `/my-vehicles`. Components live in `src/components` (CarCard, CarCatalog, CarDetailPage, CheckoutPage, CartSidebar, AuthModal, CustomizePage, AccessoriesPage, ...) and `src/pages` (HomePage, About, BookTestDrive). `CustomizePage.js` exists but has no route. `App.test.js` is the default CRA test.
- Detail links use `window.location.href` instead of the router (full page reloads).

What the real backend offers (details in `../CarHub_backend/SYSTEM_DOCUMENTATION.md` section 8 and `../CarHub_backend/CLAUDE.md`):
- Auth: `POST /api/accounts/register/` (customer registration), `POST /api/token/` (`username` + `password`, NOT email; returns `access` + `refresh`, access lasts 60 minutes), `POST /api/token/refresh/`, `GET /api/accounts/me/` (customer profile; header `Authorization: Bearer <access>`).
- Catalogue (public): `GET /api/cars/` new car models (paginated `{count,next,previous,results}`, filter/sort), `GET /api/cars/cars/<id>/` detail with options, `POST /api/cars/configurator/` price calculation for a configuration, `GET /api/cars/used-cars/` and `/<id>/` (only `available`), `GET /api/cars/accessories/` and `/<id>/`.
- Cart (JWT): `POST /api/cars/cart/add/`, `GET /api/cars/cart/`, `PATCH`-style update at `cart/item/<id>/update/`, `cart/item/<id>/remove/`, `cart/clear/`. Order: `POST /api/cars/orders/place/` (turns the cart into an order, price frozen, deposit computed from `SiteSettings.deposit_percent`).
- VIP customers see `vip_price`; prices are Decimal strings; unknown request keys are silently ignored; Django URLs need trailing slashes.
- Not built in the backend yet: pay deposit, final payment, cancel/refund, order expiry, customer order list/detail endpoints. So "My purchases" and real checkout payment cannot be fully wired yet. Customer order endpoints are next on the backend list.
- No backend models for test drives, contact messages, dealers, reviews, newsletter. Keep those pages as demo/static or label them as such.

Suggested plan (shortest path to a convincing demo; confirm with the user first):
1. Run both apps; `npm install axios`; add `.env` with `REACT_APP_API_URL=http://localhost:8000` (restart `npm start` after edits); fix `services/api.js` to use it and add the Bearer interceptor (copy the pattern from `../CarHub_Admin_Frontend/src/components/admin/services/api.js`).
2. Real auth: AuthModal register -> `/api/accounts/register/`, login -> `/api/token/` (username field; relabel the email field), store tokens, load `/api/accounts/me/`.
3. Real catalogue: New Cars from `GET /api/cars/`, detail from `cars/cars/<id>/`, Used Cars from `used-cars/`, Accessories from `accessories/`. Write one mapping helper from backend fields to the shapes the existing components expect, instead of rewriting every component.
4. Cart and checkout: configurator + cart endpoints, then `orders/place/`; show the order result with deposit amount.
5. Leave about/features/contact/test-drive/newsletter/testimonials static, clearly labelled.
Common slips to watch: calling the API from a port not in CORS; sending `email` to `/api/token/`; forgetting Bearer header; treating paginated lists as arrays; doing float math on Decimal strings; missing trailing slash; cart items whose option was deleted by admin; two ports clashing on 3000.

Related work done in the admin app (context only, do not redo): staff API under `/api/cars/staff/` and a full admin UI were built 2026-12-21; see `../CarHub_Admin_Frontend/CLAUDE.md`. Staff test account: username `roeun` (ask the user for the password; do not store it).

Progress 2026-12-21 (integration, session 1; code parse-checked only, NOT run in a browser):
- Done: `.env` + axios; `services/api.js` (Bearer + refresh); real auth in `context/AuthContext.js` (login uses USERNAME); `services/catalog.js` (fetch + map backend -> old component shape, `useLoad` cache); New/Used/Home/Compare/Detail (`/car/:id`, `/used-car/:id`)/Accessories now read the API. Backend touched: `CarListSerializer` gained image/description/drive/seating_capacity, `car_list` prefetches images, CORS allows 3001.
- Perf fixes: Navbar scroll re-render on every pixel, lazy `<img>`, hero images smaller, Google font moved from CSS @import to `<link>`.
- Still TODO: cart + checkout on real endpoints (cart items still localStorage; ids are `new-5`/`used-5`/`acc-3`), detail page options (colors/wheels still hard-coded demo), My purchases (no backend endpoint yet), remove dead `App.js`/`carsData.js`, `Contact`/test drive stay static.

Progress 2026-12-21 (session 2: cart, checkout, compare; parse-checked only, NOT run):
- `context/CartContext.js` is hybrid: NEW cars use the backend cart (`cart/add|update|remove|clear`, needs login, ids `srv-<itemId>`); used cars + accessories stay in localStorage (`local: true`) because the backend cart only knows CarModel. Not logged in + add new car -> fires window event `carhub:login` (Navbar opens AuthModal).
- `CarDetailPage.js` rewritten: real colors/wheels/engines/transmissions/brakes/exhausts/configurable features from `cars/cars/<id>/`; cheapest option preselected (matches backend default); exact price from `POST configurator/`; add-to-cart sends the option ids. Used-car detail = no customising.
- `CheckoutPage.js`: Place Order calls `POST orders/place/`; shows total + deposit from the response; tax/delivery fee removed (backend order has none); payment default is 'cod' and card fields do nothing (no payment endpoint). A copy of the order is saved in localStorage `orderHistory` for My Purchases (no backend list endpoint yet).
- `CarComparePage.js`: compares price/year/drive/seats/fuel tank (backend has no hp/0-60/top speed). Backend: `CartItemSerializer` gained car_model_id + image; `CarListSerializer` gained fuel_tank.
