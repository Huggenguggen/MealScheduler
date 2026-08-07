# Coding Agent Instructions

Full-stack JS (Node + PostgreSQL + serverless). Build/test/deploy the meal scheduler with clean, cost-aware, secure code.

## Directives
1. **Clean JS** — modern ES, Controller/Middleware pattern.
2. **Serverless-ready** — lightweight queries, no full-table loads into memory.
3. **Strict validation** — `zod` + parameterized `pg ($1)`; error shape `{error:{code,message}}`.
4. **Tier limits via DB** — never hardcode; join `roles.max_groups` (Free 2, Premium 10, Admin null).

## Stack
Frontend: React Vite + Router + Context (`frontend/src/...`). Backend: Express + `pg` + `zod` + `jwt` + `rate-limit` (`backend/src/...`). DB: Postgres 16 via `docker-compose` (Terraform stub only).

## Database
Schema: `roles(id,name,max_groups)`, `users(id,email,name,role_id,google_sub)`, `groups(id,name,join_code UNIQUE,owner_id)`, `group_members(PK group+user)`, `availabilities(id,user,group,date,meal, status UNIQUE(user,group,date,meal))`, `user_settings(user_id PK, first_day 0/1)`.
Indexes: `groups(join_code)`, `availabilities(group_id,date)`, `(user_id,group_id)`, `group_members(user_id)`. Use aggregates, parameterized writes.

## Backend Middleware
- **Auth:** `POST /auth/mock-login` → JWT 7d; prod adds `GET /auth/google` + callback, same `authMiddleware` (Bearer) for `/groups/*`. Bootstrap `ADMIN_EMAIL` → Admin.
- **Tier:** `enforceGroupLimit` before INSERT (count `group_members` vs `roles.max_groups`; null=∞ → `403 TIER_LIMIT`). Leave frees slot.
- **Validation:** `zod` per route (name 3–50, code 6 alnum uppercase, date YYYY-MM-DD, meal/status enums; 400/401/403/404/429).
- **Security:** `rateLimit` 100/15 min on auth/schedules; `geoBlock` (`cf-ipcountry`/`x-verified-country`==SG, bypass `GEO_BLOCK_ENABLED=false`); membership check before schedules.

## Frontend
- **Week:** `getWeekStart(date, firstDay 0/1, default 1)`; ±12 weeks, Today, past read-only; `firstDay` in context → `localStorage` + `user_settings`; flips recalculates and re-fetches.
- **Group selection:** `localStorage(selectedGroupId)` persists across refresh; placeholder re-hydrated via `GroupList onGroupsLoaded`; cleared on leave/logout or stale id.
- **Grid:** 7×3, cycle `null→in→out→null`, optimistic `PATCH .../schedules`, `Saved` indicator + rollback, `aria-pressed`, aggregation `X In · Y Out · Z Not set` from `GET ?weekStart`.

## Groups API
`POST /groups {name}` (+auto-join), `POST /groups/join {name,code}` AND check, idempotent, `GET /groups`, `POST /groups/:id/leave`. Schedules: `GET /:id/schedules?weekStart` → `{data:{YYYY-MM-DD:{breakfast:[{userId,status}]}}}`, `PATCH /:id/schedules {date,meal,status|null}`.

## Infra
`terraform/` stub (`Provider TBD`); `docker-compose` for local Postgres. Env: `DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL`, `GEO_BLOCK_ENABLED`, `GOOGLE_CLIENT_ID` placeholder.

## Workflow
1. Analyze (`/frontend|/backend|/terraform`), 2. Plan briefly, 3. Execute complete code (no placeholders), 4. Verify against `README` bullets.
