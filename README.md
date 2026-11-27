# Public Meal Scheduling Web App

Families/groups coordinate weekly meals (breakfast/lunch/dinner) per day for the whole week.

## Features

**1. Auth & Tiers** — POC: `POST /auth/mock-login {email,name}` → JWT (`Bearer`); prod swaps to Google OAuth (`/auth/google/callback`) via same `authMiddleware`. Roles table `roles(name, max_groups)`: Free 2, Premium 10, Admin ∞ (DB join check, no hardcode). Limit counts created+joined; enforced before INSERT (`403 TIER_LIMIT`); leaving frees slot. `ADMIN_EMAIL` bootstraps Admin. JWT 7d, `localStorage`.

**2. Groups** — Name 3–50 chars (duplicates allowed). Server generates 6-char uppercase code (`A3F9K2`, unique, case-insensitive). Creator auto-joins as owner. Join requires **name + code** AND validation (`404` vs `400 CODE_MISMATCH`), idempotent. `My Groups` shows member count + copy code; `Leave` with confirm. Only members can view schedules. Selected group persists across refresh via `localStorage(selectedGroupId)` and re-hydrates after groups load.

**3. Scheduler Grid** — 7×3 = 21 slots/week/user. Header `Mon 5 Aug – Sun 11 Aug` with Prev/Today/Next (±12 weeks, past read-only). Toggle start day Mon/Sun (`getWeekStart(date, firstDay)`, context + `localStorage` + `user_settings.first_day`). Click cycles `– → ✓In → ✗Out → –` (`null` = no DB row, `aria-pressed`). Optimistic `PATCH /groups/:id/schedules {date, meal, status|null}` + `GET ?weekStart=YYYY-MM-DD`; per-slot footer `3 In · 1 Out · 2 Not set`.

**4. Infra & Security** — Target serverless (Cloud Run/Lambda + managed Postgres). `terraform/` provisions a Google Cloud VM; the POC uses `docker-compose`. `express-rate-limit` 100/15 min on auth/schedules (`429`); `geoBlock` checks `cf-ipcountry`/`x-verified-country==SG` (`GEO_BLOCK_ENABLED=false` locally, `403 GEO_BLOCKED` in prod). All input via `zod` + parameterized `pg`.

**5. Appearance & Branding** — The app follows the system color scheme until a user chooses light or dark mode; that choice is saved in the browser. A meal-themed favicon with an integrated “L” appears in the browser tab.

**Stack** — React (Vite) + Express + `pg` + `zod` + `jsonwebtoken` + PostgreSQL 16.

## Running

**Prereqs:** Node 20+, Docker & Compose. No Google creds needed for POC.

**Dev (hot-reload):**
```bash
docker compose up -d postgres
cp backend/.env.example backend/.env
cd backend && npm install && npm run dev   # :4000  curl /health
cd frontend && npm install && npm run dev  # :5173 proxies /auth /groups
```
Open `:5173` → Mock Google Login. `npm run migrate` to re-init DB.

**Live:**
```bash
docker compose up --build -d        # :80 nginx + :4000
# or
cd backend && NODE_ENV=production node src/server.js
cd frontend && npm run build && npm run preview  # :4173
```
Live env: `NODE_ENV=production`, strong `JWT_SECRET`, `DATABASE_URL`, `GEO_BLOCK_ENABLED=true`, `GOOGLE_CLIENT_ID/SECRET`, `FRONTEND_URL`.

### Updating an existing VM deployment

Production Compose requires Docker Compose 2.24.4+ (including v5) for the `!override` tag, which replaces the base backend port binding instead of merging two bindings for port 4000.

Push the desired version to the branch deployed on the VM. SSH into the existing instance (substitute its name and zone if different):

```bash
gcloud compute ssh meal-scheduler --zone=us-central1-a
```

On the VM, check the branch and working tree, then pull and rebuild the application containers:

```bash
cd /opt/MealScheduler
git status --short --branch
git pull --ff-only
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build backend frontend
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
docker compose -f docker-compose.yml -f docker-compose.prod.yml logs --tail=50 backend
curl --fail --show-error -H 'cf-ipcountry: SG' http://localhost:4000/health
```

Resolve any local changes or branch mismatch before pulling, and use appropriate Git and Docker permissions on the VM. Compose builds the frontend and backend images from the checked-out source, so `docker compose pull` alone does not update them. Do not use `--no-deps` for routine updates: Compose needs to reconcile PostgreSQL and wait for its health check before starting the backend. An unchanged PostgreSQL container normally stays running, but changes to its effective configuration can cause Compose to recreate it. Expect brief application downtime and possible database downtime.

Use the same Compose project name, files, and environment as the existing deployment so it continues using the existing `pgdata` volume. Do not run `docker compose down -v` or remove that volume. The health-check header allows the request through the configured geo-block when enabled.

This update does not require Terraform or stopping the VM, so its external IP stays unchanged. The Terraform configuration uses an **ephemeral** external IP, however: stopping or replacing the VM can change it. Reserve and configure a static IP if the address must remain stable.

#### Google login redirects to localhost

`FRONTEND_URL` is the browser destination after successful Google login. Production Compose explicitly sets it to `https://meals.leeyuheng.com`, overriding the base Compose development value `http://localhost:5173`. Compose `environment` entries take precedence over `env_file`, so changing only `backend/.env` cannot override that base value.

`GOOGLE_REDIRECT_URI` is different: it is Google's callback to the backend, configured as `https://api.leeyuheng.com/auth/google/callback` and registered identically in Google Cloud Console. If Google login completes and then redirects to localhost with a token, correct `FRONTEND_URL`, not the Google callback.

After pulling the corrected production configuration on the VM, use the existing Compose project, files, and environment. Check that PostgreSQL is healthy, then recreate only the backend to apply this configuration-only change:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
# Continue only when PostgreSQL is healthy.
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --no-deps --force-recreate backend
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec -T backend node -e 'console.log(process.env.FRONTEND_URL)'
curl --fail --show-error -H 'cf-ipcountry: SG' http://localhost:4000/health
```

The environment check should print `https://meals.leeyuheng.com`. A simple container restart does not apply changed Compose environment values; recreation is required. This targeted command does not rebuild images or recreate PostgreSQL. Sign in again from `https://meals.leeyuheng.com` and confirm you return there with the authenticated dashboard. Do not share callback URLs containing login tokens or print the full container environment.

#### Backend restarting with `EAI_AGAIN postgres`

This error means the backend cannot resolve the Docker service hostname `postgres`; it is not an authentication error. A healthy PostgreSQL container alone does not prove the backend can reach it. On the VM, inspect both containers' networks and the database volume without printing credentials (substitute container names if your Compose project differs):

```bash
docker inspect mealscheduler-backend-1 --format '{{.HostConfig.NetworkMode}}'
docker inspect mealscheduler-backend-1 --format '{{json .NetworkSettings.Networks}}'
docker inspect mealscheduler-postgres-1 --format '{{json .NetworkSettings.Networks}}'
docker inspect mealscheduler-postgres-1 --format '{{json .Mounts}}'
```

If starting or recreating the backend reports `failed to bind host port 127.0.0.1:4000/tcp: address already in use`, first check the merged port bindings:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml config --no-env-resolution --no-interpolate --format json | python3 -c 'import json, sys; print(json.dumps(json.load(sys.stdin)["services"]["backend"]["ports"], indent=2))'
```

There should be only one binding, with `host_ip` set to `127.0.0.1`. Older production configuration merged the base `4000:4000` binding with `127.0.0.1:4000:4000`, causing a conflict during network setup. Ensure the backend's production `ports` key is `ports: !override`, then recreate the backend using the targeted command below. If a single binding still fails, inspect its actual owner with `sudo ss -ltnp 'sport = :4000'`; do not stop an unidentified process or unrelated container.

Both containers should share the Compose network (normally `mealscheduler_default`), with the `postgres` alias on PostgreSQL. An empty backend network map (`{}`) warrants investigating its attachment, but a snapshot during its restart loop is not a complete diagnosis. Record the existing database volume name (normally `mealscheduler_pgdata`) before recovery.

Test DNS from a temporary container using the current backend image and Compose network. This command does not start the API or initialize the database:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm --no-deps backend node -e 'require("node:dns").lookup("postgres", (err, address) => { if (err) { console.error(err); process.exitCode = 1; } else { console.log(address); } });'
```

If this prints an IP address and PostgreSQL is healthy, recreate only the backend to replace its network endpoint without restarting PostgreSQL:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --no-deps --force-recreate backend
docker compose -f docker-compose.yml -f docker-compose.prod.yml logs --tail=50 backend
docker inspect mealscheduler-backend-1 --format '{{json .NetworkSettings.Networks}}'
docker inspect mealscheduler-backend-1 --format 'status={{.State.Status}} restarts={{.RestartCount}}'
curl --fail --show-error -H 'cf-ipcountry: SG' http://localhost:4000/health
```

Here `--no-deps` is intentional for targeted recovery after checking the dependency, not a general update strategy. Repeat the status/restart-count check to confirm the backend stays running. Confirm the PostgreSQL volume is unchanged and existing groups and schedules remain accessible. If backend health succeeds but the frontend still cannot proxy API requests, recreate the frontend with `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --no-deps --force-recreate frontend`, then check the application again.

If the temporary DNS check or recreation fails, collect the exact error, `docker network inspect mealscheduler_default`, container state, and recent Docker daemon errors (`sudo journalctl -u docker --since "10 minutes ago" --no-pager`) before choosing another repair. Do not remove the data volume, hardcode a container IP, change the database hostname to `localhost`, or restart the host-wide Docker daemon as a first response; it can interrupt other services.

**Tests:**
```bash
cd backend && npm test              # Jest, mocked pg — no DB needed
npm run test:coverage
```
12 regression tests: auth/JWT/admin/firstDay, groups (AND join, tier 2/10/∞, leave), schedules (3-state cycle, aggregates, membership), `getWeekStart` Mon/Sun. Run before every commit.

## Structure
```text
backend/src/{config,controllers,middleware,routes,utils}  # Express API
frontend/src/{components/CalendarGrid,GroupList,LoginButton, views/Dashboard, context/Auth,Week}
terraform/{main,variables,outputs}.tf  # Google Cloud VM
docker-compose.yml  # postgres 16
```
