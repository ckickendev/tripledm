---
description: Run every check, with the API tests when the dev server is up
---
1. Run `npm run check`.
2. If `worker/`, `shared/` or `migrations/` changed, the API tests are needed too. See if http://localhost:5173 answers.
   - It answers: run `npm run test:api`.
   - It does not: start `npm run dev` in the background, wait for it, run the tests, then stop only the server you started.
3. If something fails, find the cause and fix it when it belongs to the current work. Never weaken or skip a test to make it pass.
4. Report what ran, what passed, what failed and what was skipped.
