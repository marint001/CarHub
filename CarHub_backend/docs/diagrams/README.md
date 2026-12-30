# CarHub diagrams

Drawn from the Django models and API code on 2026-12-27. Each diagram is a PNG (for Word or slides) and an SVG (stays sharp when you zoom or print).

| File | What it shows |
|---|---|
| `1-context-diagram` | The whole system as one box, who uses it, and what goes in and out |
| `2-data-flow-diagram-level-1` | The same system opened up: 8 processes and 9 data stores |
| `3-er-diagram` | The main things the business keeps records of (27 entities) and how they relate |
| `4-database-1` to `4-database-6` | The real tables, one area per picture: columns, types, keys |
| `4-database-0-all-tables` | All 62 tables in one picture. Large: zoom in or print as a poster |

## Reading the lines (ER and database)

- Two bars: exactly one
- Bar and circle: zero or one
- Circle and crow's foot: zero or many

`PK` = primary key, `FK` = foreign key, `U` = unique, `null` = may be empty. A grey dashed box is a table drawn in full in another picture.

## What was simplified

- **ER diagram:** "Car option" stands for engine, transmission, brake, exhaust, wheel package, colour and feature, which are separate tables in the database. Join tables are drawn as many-to-many lines. Links that only record which staff member did something, or who referred an order, are left out.
- **Database diagrams:** Django's own tables are left out, except `auth_user`, `auth_group` and `auth_user_groups`.
- **Suppliers** are not in the context diagram because they never use the system; staff type in their data. There is no payment provider because online payment is not connected to one yet.

## Changing a diagram

The files are in `editable/`.

| Diagram | File | Open it with |
|---|---|---|
| Context, data flow | `.drawio` | https://app.diagrams.net, File > Open |
| Database | `carhub.dbml` | https://dbdiagram.io, paste the text in |
| ER | `3-er-diagram.dot` | https://dreampuf.github.io/GraphvizOnline, paste the text in |

After a new migration, update the database diagrams.
