# TRIPLEDM

Interactive 3D models from the TRIPLEDM YouTube channel, and from its viewers. Each page asks a yes or no question. You guess, test the guess on the model, and then read the answer, the sources, the limits and what the AI got wrong.

## Run it on your computer

You need Node 24 or newer. You do not need a Cloudflare account.

```sh
npm install
cp .dev.vars.example .dev.vars
npm run dev
```

Open the address that Vite prints. On your own computer you can sign in with any name on the Contribute page. The name `admin` can also review.

## What is where

| Folder | What it holds |
|---|---|
| `src/` | The React website |
| `worker/` | The API (Hono on Cloudflare Workers) |
| `shared/model.ts` | The rules every model must follow |
| `migrations/` | The database tables (Cloudflare D1) |
| `public/models/` | Models in this repository, one folder each |
| `runner/` | The AI builder. It turns a visitor's description into a model. [How to set it up](runner/README.md) |
| `tests/` | Tests for the rules and the API |

## Commands

| Command | What it does |
|---|---|
| `npm run check` | Types, rule tests and build. Run it before a pull request. |
| `npm run runner` | Builds approved requests with AI. Costs money or plan usage. |
| `npm run test:api` | API tests. Needs `npm run dev` in another terminal. |

To add a model or change the site, read [CONTRIBUTING.md](CONTRIBUTING.md).

## Put it online

For the owner of the site:

1. `npx wrangler login`
2. `npx wrangler d1 create tripledm`, then replace `database_id` in `wrangler.jsonc` with the printed id.
3. `npm run db:remote`
4. Create a GitHub OAuth app. Its callback address is `https://<your site>/api/auth/callback`.
5. Run `npx wrangler secret put` for each of `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` and `ADMIN_IDS`. `ADMIN_IDS` is a comma-separated list such as `github:1234567`. The number is the `id` shown at `https://api.github.com/users/<name>`.
6. `npm run deploy`

To let visitors create models with AI, follow [runner/README.md](runner/README.md) too.

Never set `DEV_LOGIN` online. The API also ignores it on any address that is not localhost.

## Licence

The code is under the [MIT License](LICENSE). Each model has its own licence, named in its `model.json` or on its page. Third-party notices are in `public/licenses/` and `src/licenses/`.
"# tripledm" 
