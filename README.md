# CarHub

A digital car dealership: customers browse and configure new cars, see used cars and accessories, put cars in a cart, place an order and pay a deposit. Staff manage stock and orders.

This repository holds three applications:

| Folder | What it is | Status |
|---|---|---|
| `CarHub_backend/` | Django + Django REST Framework API, MySQL, Django admin for staff | Catalog, configurator, cart, orders and deposit work. See below. |
| `CarHub_Frontend/` | React customer website | Still static demo data. Integration with the API started around 2026-12-20. |
| `CarHub_Admin_Frontend/` | React admin dashboard | Still mock data. Integration plan is in its `PROGRESS.md`. |

Each folder has its own `CLAUDE.md` (newest notes), `PROGRESS.md` (task tracker) and `SYSTEM_DOCUMENTATION.md` (long-form explanation). Where they disagree, `CLAUDE.md` is the newest.

## What works today (backend)

- New-car catalog, car detail and price calculator (engine, transmission, brakes, exhaust, wheels, paint color, features), with VIP pricing.
- Used cars and accessories: models, admin, list/detail endpoints (not yet tested against real data).
- Cart: add, view, update quantity, remove, clear. Free features are auto-selected.
- Orders: place order from the cart, pay the deposit (QR or card, fake provider), staff cash deposit in admin, unpaid orders expire after 7 days.
- Stock: each physical new car is a `CarUnit`. Paying the deposit reserves an exactly matching in-stock unit, or creates an `on_order` unit.
- Accounts: registration, JWT login, customer profile.

## Not built yet (backend)

- Customer order list/detail endpoints (next task).
- Final payment in store, cancel and refund, similar-unit suggestions for staff, stage payments for cars that are on order.
- Accessories and used cars in the cart and in orders.
- Reports, maintenance/service, purchasing from suppliers, suppliers, referrals and commissions, delivery. None of these have models yet.
- Staff API for the admin dashboard (staff manage data in Django admin for now), CORS setup, automated tests.

## Run it locally (Windows PowerShell)

Requirements: Python 3.12, Node.js, MySQL running with an empty database named `carhub` (user `root`, empty password, see `CarHub_backend/config/settings.py`).

Backend, from the repository root:

```powershell
.\.venv\Scripts\Activate.ps1
Set-Location CarHub_backend
pip install -r requirements.txt
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

The API is at `http://localhost:8000/api/` and Django admin at `http://localhost:8000/admin/`.

Customer website or admin dashboard (each in its own terminal):

```powershell
Set-Location CarHub_Frontend        # or CarHub_Admin_Frontend
npm install
npm start
```

Both start on port 3000, so run one at a time or accept the prompt to use another port.

## Git

`main` is the base branch. Day-to-day work happens on feature branches (for example `marint`) and is merged into `main` through pull requests.

## Documentation

- API list, data model and rules: `CarHub_backend/SYSTEM_DOCUMENTATION.md`
- What is done and what is next: `CarHub_backend/PROGRESS.md` and `CarHub_backend/CLAUDE.md`
- Admin dashboard integration plan: `CarHub_Admin_Frontend/PROGRESS.md`
