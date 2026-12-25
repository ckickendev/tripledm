import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { validateModel } from "./shared/model.ts";

/** Reads public/models/<slug>/model.json and stops the build if one breaks the rules. */
function repoModels(): Plugin {
  const id = "virtual:repo-models";
  const root = new URL("./public/models/", import.meta.url);
  return {
    name: "repo-models",
    resolveId: (source) => (source === id ? "\0" + id : undefined),
    load(source) {
      if (source !== "\0" + id) return;
      const models = readdirSync(root).map((slug) => {
        const folder = new URL(`${slug}/`, root);
        this.addWatchFile(fileURLToPath(new URL("model.json", folder)));
        const model = JSON.parse(readFileSync(new URL("model.json", folder), "utf8"));
        const errors = validateModel(model);
        if (!existsSync(new URL("model.html", folder))) errors.push("model.html is missing");
        if (!/^[a-z0-9-]+$/.test(slug) || /^c-\d+$/.test(slug)) errors.push("folder name must be lowercase words with hyphens");
        if (errors.length) throw new Error(`public/models/${slug}: ${errors.join("; ")}`);
        const has = (f: string) => (existsSync(new URL(f, folder)) ? `/models/${slug}/${f}` : null);
        return { ...model, slug, file: `/models/${slug}/model.html`, poster: has("poster.jpg"), card: has("card.jpg") ?? has("poster.jpg") };
      });
      return `export default ${JSON.stringify(models)}`;
    },
  };
}

export default defineConfig({ plugins: [repoModels(), react(), cloudflare()] });
