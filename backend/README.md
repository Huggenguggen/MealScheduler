# Backend

## Env
Copy `.env.example` to `.env` and fill `JWT_SECRET`, `DATABASE_URL`, etc.

## Run
- `npm install`
- `npm run dev` — watches and restarts
- `npm start` — production
- `npm run migrate` — ensure DB schema + seed roles
- `npm test` — regression suite (mocked PG, no DB needed)
