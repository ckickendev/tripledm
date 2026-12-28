---
description: Test and rebuild one model from models-src into public/models
argument-hint: <slug>
---
Rebuild the model `$ARGUMENTS`. If no slug is given, list the folders in `models-src/` and ask which one.

1. Run `node --test models-src/<slug>/model.test.mjs`. Stop if it fails.
2. Run `node models-src/<slug>/build.mjs --no-voice --out public/models/<slug>/model.html`. If Visualize is missing, follow `models-src/README.md`.
3. Use `git diff --stat` to see if the file changed. The build gives the same bytes for the same source, so an unexpected change means the source or the installed Visualize version differs. Say so.
4. If numbers or behaviour changed, compare them with `public/models/<slug>/model.json` and update the text that is now wrong.
5. Run `npm run check`.
6. Say if `poster.jpg` or `card.jpg` no longer matches the model.
