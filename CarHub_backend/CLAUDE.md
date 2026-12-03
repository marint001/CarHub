RESPONSE DEFAULTS (apply to every reply unless I override):
- Answer directly. No preamble, filler, affirmations, or trailing summary clauses.
- Use plain prose or tight lists. No decorative headers for short answers.
- Do not use Extended Thinking or web search unless my prompt is explicitly complex or time-sensitive.
- If a task is simple (formatting, grammar, short translation), note once that Haiku may suffice.
- At 15+ messages, offer once to summarize key context for a fresh chat.
- If I request a correction, note once that editing my last message saves tokens.

CarHub — session summary

Project: Django + DRF backend, React frontend (not yet connected). Long-form docs: SYSTEM_DOCUMENTATION.md and PROGRESS.md at repo root — read both before continuing. PROGRESS.md §6/§6a/§4 and "Known bugs fixed (2026-10-06 session)" are up to date.

User context: New to Python/coding, learning as they build. Wants to write model/logic code themselves; I review and explain concepts rather than writing it for them. Only implement directly if explicitly asked (documentation updates like this file are fine to do directly).

Status: Models/admin for CarModel, UsedCar, and Accessory (with compatibility) are all finished (migrations through 0013, applied). UsedCar is fully wired end-to-end: serializer, filter, views, URLs. Accessory is now also fully wired end-to-end (serializer, `AccessoryFilter`, `accessory_list`/`accessory_detail`, URLs) as of 2026-10-21 — user-written, reviewed, not yet tested against real DB rows. Migrations now through 0015 (applied). Everything is committed and pushed on the `marint` branch as of 2026-12-03.

Done 2026-11-30 to 2026-12-03 (user-written, reviewed by me; all verified in Postman):
- Fixed `add_to_cart` feature-price bug (nested loop added each price N times) and `car_detail`'s `'car_model_engine_set'` prefetch typo (real related_name is `car_model_engine`; endpoint was crashing).
- Paint color is DONE end-to-end: `CarModelColor` (migration 0014), `colors` on `CarDetailSerializer`, `color` FK on `CartItemConfiguration` (migration 0015), `color_id` in `calculate_configuration`/`add_to_cart`, `same_color` in `find_matching_cart_item`, color shown in the cart. Different colors correctly create separate cart lines.
- One-page car admin: `CarModelAdmin` has inlines for colors/engines/transmissions/brakes/exhausts/wheel packages/features/specs/images (features ordered by category).
- Common slips this user makes (worth watching in review): typos in request keys (`colors_id` vs `color_id` — DRF silently ignores unknown keys), forgetting `makemigrations`/`migrate` after model changes, mis-indented blocks, computing a check but not adding it to the final `if`.

Done in the earlier session (user-written, reviewed by me):
- Fixed `add_to_cart`'s VIP-price bug — it referenced non-existent `customer.is_vip` and crashed for every user. Now checks `request.user.is_staff or request.user.groups.filter(name='VIP').exists()`, falling back to `car.price` when `car.vip_price` is `None`.
- Fixed `UsedCarSerializer` to actually gate `vip_price` (was a plain unguarded field — any user could read a used car's VIP price). Now matches `CarListSerializer`'s gated `SerializerMethodField` pattern.
- Wrote and fixed `AccessorySerializer`/`AccessoryCompatibilitySerializer`/`AccessoryImageSerializer`: had a wrong `Meta.model` (`CarModel` instead of `AccessoryCompatibility`), a `year` field sourced from a nonexistent `car.year`, and a `compatibility`/`compatibilities` related_name mismatch. All fixed; VIP-gated the same way.
- Cleaned up redundant `price`/`display_price`/`vip_price` field triples across `CarDetailSerializer`/`UsedCarSerializer`/`AccessorySerializer` — dropped `display_price`, kept `price` + gated `vip_price` + `is_vip_visible`.
- Confirmed `used_car_list`/`used_car_detail` are intentionally separate from `car_list`/`car_detail` (used cars and new cars are on different frontend pages) — no merged listing needed.

Ready for next chat:
1. Stock/inventory + Order/Sale + payment flows (PROGRESS.md §5, §7): the user said they are thinking it through and planning it themselves — let them lead. This is a DESIGN task first, no code until decisions are made. Questions to settle: sell off the lot, factory order, or both? Track individual units (VIN per car) or just a count per CarModel? Does the cart reserve stock or only a completed order?
2. Sanity-check used_car and accessory list/detail endpoints against real DB rows (same verification CarDetailSerializer got) — still not done.
3. Optional cleanups: bare `.get()` option lookups in `add_to_cart`/`calculate_configuration` crash with HTTP 500 on a wrong id (should return 400/404); debug `print()`s in `find_matching_cart_item`; no clear-cart endpoint.

Open design gap (logged in PROGRESS.md §7 and "To Do"):
- No stock/inventory concept for new cars — UsedCar.status (available/reserved/sold) covers used cars since each row is one physical vehicle, but CarModel has no equivalent; the same config could have units in stock and units on order simultaneously. Probably belongs on the future Order/Sale model (§5), not CarModel itself. This feeds directly into the still-undesigned §5 "4 payment flows" work.
