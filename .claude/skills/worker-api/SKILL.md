---
name: worker-api
description: Patterns for the TRIPLEDM API and database. Use when adding or changing a route in worker/, a table or migration, sign-in, rate limits, or tests/api.test.ts.
---
# API and database

## A route that changes something

Follow this order, as `POST /requests` in `worker/requests.ts` does:

1. `c.var.user` is missing: 401 `Sign in first.` For reviewers: `!c.var.user?.admin`, 403 `Reviewers only.`
2. Rate limit: `WRITE_LIMIT` keyed by user id, `GUESS_LIMIT` keyed by address for visitors who are not signed in.
3. Read the body with `readJson(c)` from `worker/body.ts` and treat every field as `unknown`. Check type and length.
4. Limit open items per user, where one person could fill the queue. Count inside the `INSERT ... SELECT ... WHERE`, not in a query before it, or parallel calls pass the limit.
5. Write with `.bind()`. Put the expected state in `WHERE` and look at `meta.changes`. Do not read first and write later.

Errors are always `c.json({ error: "Plain sentence." }, status)`. The website shows that sentence to the visitor. When someone may not know an item exists, answer 404, not 403.

Number parameters use `:id{[0-9]+}`. Mount new route files in `worker/index.ts` after the origin check.

## States

- `submissions`: `pending` to `approved` or `rejected`. A reviewer can change it again.
- `requests`: `waiting`, `approved`, `running`, then `done` or `failed`; or `rejected`. An admin's own request starts as `approved`.
- Runner calls must match `attempt` and `status = 'running'`, so an old runner cannot write over a newer try. A build with no sign of life for 10 minutes becomes `failed`. It is not retried by itself, because each try costs money.

## Database

- Add `migrations/000N_name.sql`. Never change a committed one. `npm run dev` applies it locally.
- SQLite cannot change a `CHECK` in place. A new status value means making a new table and copying the rows.
- The old Worker runs for a moment after `db:remote`, so a migration must work with both versions.
- D1 returns a BLOB as an array of numbers. See `/files/:id`.

## Bindings and secrets

Add the type to `worker/env.ts`. Settings that are not secret go in `wrangler.jsonc`. For secrets, add an empty, commented line to `.dev.vars.example` and a line in `README.md`.

## Tests

`tests/api.test.ts` talks to a running dev server and signs in with new random names, so rate limits and quotas do not mix. For each new route test the good case, no sign-in, wrong user and wrong origin.
