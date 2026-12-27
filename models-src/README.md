# Model source

The editable source of the models in `public/models/`. Do not edit `model.html` there by hand.

To make a new model, follow [SKILL.md](SKILL.md). `tool.mjs` checks a model, takes its pictures and publishes it.

You need the [Visualize skill](https://github.com/Aaryan1524/Visualize) with its packages installed. The build looks in `~/.claude/skills/visualize`. Set `VISUALIZE_DIR` if yours is somewhere else.

```sh
node --test models-src/bicycle/model.test.mjs
node models-src/bicycle/build.mjs --no-voice --out public/models/bicycle/model.html
```

Use `espresso` in place of `bicycle` for the other model. Without `--out`, the page goes to a `dist/` folder that Git ignores.

| File | What it holds |
|---|---|
| `model.mjs` | The calculation |
| `scene.mjs` | The 3D scene |
| `steps.mjs` | The guided steps |
| `evidence.json` | Claims, sources and limits |
| `build.mjs` | Puts it all in one HTML file |

The full text of the papers is not in this repository, because it belongs to other people. `evidence.json` links to each one.
