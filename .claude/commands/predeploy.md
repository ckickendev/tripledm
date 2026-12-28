---
description: Check that the site is ready to go online. Does not deploy.
disable-model-invocation: true
---
Go through this list and report each point as ready, not ready or not checked. Do not deploy, and do not change remote data.

1. `git status` is clean and the branch is right.
2. `/check` passes, with the API tests.
3. `wrangler.jsonc`: `name` is the wanted Worker name (it becomes part of the workers.dev address), and `database_id` is the real database. Ask the owner to confirm both.
4. New files in `migrations/` must be applied with `npm run db:remote` before the deploy. Say if a migration would break the version that is online now.
5. With the owner's approval, run `npx wrangler secret list`. It shows names only. Needed: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `ADMIN_IDS`, and `RUNNER_TOKEN` if the AI builder is used. `DEV_LOGIN` must not be there.
6. The GitHub OAuth callback is `https://<site>/api/auth/callback`. The owner must check this on GitHub.
7. `REPO_URL` in `src/config.ts` is set if the repository is public.
8. No secrets in tracked files: `git ls-files` must not list `.dev.vars` or `runner/.env`.

Finish with the exact commands left to run, in order, and ask the owner before running any of them.
