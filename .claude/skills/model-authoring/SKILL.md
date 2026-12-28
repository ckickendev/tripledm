---
name: model-authoring
description: How to add or change a TRIPLEDM 3D model and its model.json. Use when working in models-src/ or public/models/, writing a question, answer, limits, sources or aiMistakes, or changing the rules in shared/model.ts.
---
# Models

To make a new model, follow `models-src/SKILL.md` from start to end. This page is the short reference.

Two parts: the page (`model.html`) and the text around it (`model.json`). The fields and length limits are in `shared/model.ts`. Read that file instead of trusting memory. Copy `public/models/espresso/model.json` as a start.

## Source layout: `models-src/<slug>/`

- `model.mjs`: the calculation only, no drawing. It is tested alone.
- `model.test.mjs`: checks the calculation against published values.
- `scene.mjs`: the 3D scene. It shows what `model.mjs` returns and holds no numbers of its own that carry meaning.
- `steps.mjs`: guided steps. `evidence.json`: claims, sources, limits.
- `build.mjs`: makes the single HTML file with the Visualize skill (`~/.claude/skills/visualize`, or `VISUALIZE_DIR`).

To build a new model, use the `visualize` skill, then copy the sources here. Its `build.mjs` must import `../visualize.mjs`, as the two existing models do. To rebuild, use `/rebuild-model <slug>`.

## Order of work

1. Find primary sources and write `evidence.json`.
2. Write `model.mjs` and its tests.
3. Draw the scene.
4. Write `model.json` last. Get every number by running `model.mjs`, not from memory.
5. Run `npm run check`. The build stops on a bad `model.json` and names the field. `npm test` alone checks only the espresso model.
6. Open the model from the site, on a phone-sized screen too. The sandbox can break things that work when the file is opened directly.

## The text

- `question` must have a yes or no answer that the control in the model can show. Best is one where the common first guess is wrong.
- `tryIt` names the control and the values to try.
- `aiMistakes` holds real mistakes from this build and how they were found. If there were none, say what was checked.
- `sources` lists only pages that were opened. `note` says what each was used for.
- `limits` says what is left out, simplified or assumed. If experts disagree, say it.

## The file

One HTML file, no network, cookies, `localStorage`, pop-ups or downloads. At most 10 MB, and 1.5 MB after gzip for submitted models, because one D1 row holds 2 MB.

## Changing a rule in `shared/model.ts`

Also update: `pickSubmission` (fields it does not list are dropped), the form in `src/pages/Contribute.tsx`, `src/ModelArticle.tsx`, the field list in `runner/prompts.ts`, `CONTRIBUTING.md` and the tests. Models already in the database are not checked again, so new fields must be optional or have a fallback. Then rebuild the Docker image, because it holds a copy of this file.
