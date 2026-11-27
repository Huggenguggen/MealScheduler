# Backend Instructions

The backend is an Express API using PostgreSQL (`pg`), Zod, JWT, and rate limiting. Follow the root [instructions](../AGENTS.md) and the existing controller/middleware structure.

## Data and validation

- Validate route input with Zod, use parameterized `pg` queries, and return errors as `{error:{code,message}}`.
- Use aggregates and parameterized writes rather than loading entire tables.
- Read group limits from `roles.max_groups`, never hardcode them in application logic. Seeded limits are Free 2, Premium 10, and Admin unlimited (`null`).
- The schema and indexes are defined in `src/utils/dbInit.js`: roles, users, groups, group members, availabilities, and user settings.

## Auth, groups, and schedules

- Mock login issues a seven-day JWT; protected group routes use bearer authentication. `ADMIN_EMAIL` bootstraps the Admin role. Google OAuth is a production goal using the same authentication middleware.
- Enforce group limits before inserting membership; leaving a group frees a slot. An unlimited limit is `null`; return `403 TIER_LIMIT` when the limit is reached.
- Group names are 3-50 characters; join codes are six uppercase alphanumeric characters. Joining requires both name and code and is idempotent.
- `POST /groups` creates a group and joins its owner; `POST /groups/join`, `GET /groups`, and `POST /groups/:id/leave` manage membership.
- `GET /groups/:id/schedules?weekStart=YYYY-MM-DD` returns `{data:{YYYY-MM-DD:{breakfast:[{userId,status}]}}}`; `PATCH /groups/:id/schedules` accepts `{date,meal,status|null}`. Require membership before allowing schedule access.
- Validate dates as `YYYY-MM-DD` and meals/statuses against their enums. Preserve appropriate 400, 401, 403, 404, and 429 responses.

## Security and verification

- Rate-limit auth and schedule requests to 100 per 15 minutes. Geo-block using `cf-ipcountry` or `x-verified-country` for Singapore; `GEO_BLOCK_ENABLED=false` bypasses the check locally.
- See [backend README](README.md) for setup and commands. `npm test` runs the mocked-PostgreSQL regression suite without a database.
