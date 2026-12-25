# The AI builder

Visitors describe a model on the Create page. The owner approves the request on the Review page. This program then builds the model on the owner's computer and sends it back for review. Nothing goes on the site by itself.

1. **Planner.** An agent with no tools reads the visitor's words and writes a prompt for the [Visualize](https://github.com/Aaryan1524/Visualize) skill. It can also decline.
2. **Builder.** A second agent gets only that prompt. It runs the skill in a new Docker container: sources, model, tests, browser check.
3. **Check.** `check.ts` applies the same rules as the contribution form. The runner sets the author, licence and review note, so the agent cannot.

## Set it up

You need Docker and Node 24 or newer.

1. Build the image. This is slow the first time:
   ```sh
   npm run runner:image
   ```
2. Put `RUNNER_TOKEN=` and the same 32 or more random characters in `.dev.vars` and in `runner/.env`. Restart `npm run dev`.
3. Add **one** sign-in to `runner/.env`:

   | Line | Pays with | Builds |
   |---|---|---|
   | `ANTHROPIC_API_KEY=...` | Claude Console credits | Everyone's approved requests |
   | `CLAUDE_CODE_OAUTH_TOKEN=...` | Your own Claude plan | Only requests from accounts in `ADMIN_IDS` |

   [Anthropic's rules](https://code.claude.com/docs/en/legal-and-compliance) do not let you use a Pro, Max or Ultra plan to serve other people. To get the token for your own plan, run:
   ```sh
   docker run --rm -it tripledm-runner claude setup-token
   ```
4. Start it, and leave it on:
   ```sh
   npm run runner
   ```

For the online site, set the same token with `npx wrangler secret put RUNNER_TOKEN` and set `SITE=https://<your site>` in `runner/.env`.

## Settings in `runner/.env`

| Name | Default | Meaning |
|---|---|---|
| `SITE` | `http://localhost:5173` | The website to work for |
| `MAX_USD` | `10` | Stop a build near this cost. It is an estimate and can be passed by a little. |
| `MAX_MINUTES` | `90` | Stop a build after this time |
| `MODEL` | `claude-opus-5-6` | The Claude model. This one needs 30-day data retention at Anthropic. |

The prompt and output of each build stay in `runner/jobs/`.

## What the container does and does not protect

The builder sees none of your files, has no extra system rights, and the container is removed after each build. It does have internet access, and it holds your API key or plan token while it works. A web page that tricks the agent could try to steal it. Use an API key made only for this, with a low spend limit in the Claude Console, and read each request before you approve it.
