#!/usr/bin/env node
// Checks a model, takes its pictures and publishes it. The steps are explained in SKILL.md.
//
//   node models-src/tool.mjs check <slug> [--published] [--quick]
//   node models-src/tool.mjs pictures <slug> [--step 1] [--wait 5000] [--zoom 1] [--x 0] [--y 0]
//   node models-src/tool.mjs publish <slug>
//
// Drafts are in models-src/<slug>/dist/, which Git ignores.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { isHtmlPage, MAX_GZIP_BYTES, MAX_HTML_BYTES, validateModel } from "../shared/model.ts";
import { fromVisualize, VISUALIZE_DIR } from "./visualize.mjs";

const ROOT = join(import.meta.dirname, "..");
const SOURCES = ["model.mjs", "model.test.mjs", "scene.mjs", "steps.mjs", "evidence.json", "build.mjs"];
const PAGE_FILES = ["model.html", "model.json", "poster.jpg", "card.jpg"];
const PICTURES = { "poster.jpg": [1300, 975], "card.jpg": [800, 600] };
const SCREENS = { desktop: [1200, 800], phone: [390, 844] };
const SETTLE = 3000; // the camera needs about this long after a step change

const [command, slug, ...rest] = process.argv.slice(2);
const has = (name) => rest.includes(`--${name}`);
const number = (name, fallback) => {
  const at = rest.indexOf(`--${name}`), value = at < 0 ? fallback : Number(rest[at + 1]);
  if (!Number.isFinite(value)) stop(`--${name} needs a number`);
  return value;
};
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const show = (path) => relative(process.cwd(), path) || ".";

function stop(message) {
  console.error(message);
  process.exit(1);
}

if (!["check", "pictures", "publish"].includes(command) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug ?? "") || slug.startsWith("c-")) {
  stop("Usage: node models-src/tool.mjs check|pictures|publish <slug>\nA slug is lowercase words with hyphens. c-... is reserved.");
}
const source = join(ROOT, "models-src", slug), draft = join(source, "dist"), live = join(ROOT, "public", "models", slug);
if (!existsSync(source)) stop(`${show(source)} does not exist`);

async function openBrowser() {
  const { chromePath } = await fromVisualize("scripts/lib/browser.mjs");
  const puppeteer = createRequire(join(VISUALIZE_DIR, "package.json"))("puppeteer-core");
  return (puppeteer.default ?? puppeteer).launch({
    executablePath: chromePath(), headless: true, args: ["--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"],
  });
}

function run(args) {
  const { status, stdout, stderr } = spawnSync(process.execPath, args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1e8 });
  return { ok: status === 0, text: `${stdout}\n${stderr}`.trim() };
}

/** Opens the page the way the site does: in a sandbox, with the site's own rules. */
async function openInSandbox(html, shots) {
  const policy = readFileSync(join(ROOT, "public/_headers"), "utf8").match(/\/models\/\*\r?\n\s+Content-Security-Policy: (.+)/)?.[1].trim();
  if (!policy) return ["public/_headers has no policy for /models/*"];
  const server = http.createServer((request, response) => {
    const headers = { "content-type": "text/html; charset=utf-8" };
    if (request.url === "/model") response.writeHead(200, { ...headers, "content-security-policy": policy }).end(html);
    else if (request.url === "/") {
      response.writeHead(200, headers).end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
        <style>*{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}</style><iframe sandbox="allow-scripts" src="/model"></iframe>`);
    } else response.writeHead(404).end();
  });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  rmSync(shots, { recursive: true, force: true });
  mkdirSync(shots, { recursive: true });
  const problems = [], browser = await openBrowser();
  try {
    for (const [screen, [width, height]] of Object.entries(SCREENS)) {
      const page = await browser.newPage(), files = [];
      page.on("pageerror", (error) => problems.push(`${screen}: ${error.message}`));
      page.on("console", (message) => {
        // The player asks for focus and the sandbox refuses. This does no harm.
        if (message.type() === "error" && !/autofocus|favicon|404/i.test(message.text())) problems.push(`${screen}: ${message.text()}`);
      });
      await page.setViewport({ width, height, isMobile: screen === "phone", hasTouch: screen === "phone" });
      await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "load" });
      await sleep(SETTLE);
      const frame = page.frames().find((f) => f.url().endsWith("/model"));
      const steps = await frame?.evaluate(() => window.__studio?.steps?.length ?? 0).catch(() => 0);
      if (!steps) { problems.push(`${screen}: the model did not start`); await page.close(); continue; }
      for (let step = 0; step < steps; step++) {
        await frame.evaluate((k) => window.__studio.seekStep(k), step);
        await sleep(SETTLE);
        files.push(join(shots, `${screen}-${step + 1}.png`));
        await page.screenshot({ path: files.at(-1) });
      }
      await page.close();
      const sheet = await browser.newPage(), shown = screen === "phone" ? 390 : 780;
      await sheet.setViewport({ width: (shown + 8) * (screen === "phone" ? 4 : 2), height: 600 });
      await sheet.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;gap:8px;background:#777">${files.map((f) =>
        `<img width="${shown}" src="data:image/png;base64,${readFileSync(f, "base64")}">`).join("")}`, { waitUntil: "load" });
      await sheet.screenshot({ path: join(shots, `all-${screen}.png`), fullPage: true });
      await sheet.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  return problems;
}

async function check(folder, quick = false) {
  let failed = 0;
  const report = (name, problems) => {
    const list = [problems].flat().filter(Boolean);
    console.log(`${list.length ? "FAIL" : "ok  "} ${name}`);
    for (const line of list) console.log(`       ${line}`);
    failed += list.length ? 1 : 0;
  };

  const missing = [...SOURCES.map((f) => join(source, f)), ...PAGE_FILES.map((f) => join(folder, f))].filter((f) => !existsSync(f));
  report("all files are there", missing.map(show));
  if (missing.length) return failed;

  const extra = readdirSync(source).filter((f) => ![...SOURCES, "dist", "voice.json"].includes(f));
  const strange = extra.filter((f) => !/\.(mjs|json)$/.test(f));
  report("no papers, pictures or notes beside the source", strange.map((f) => `${show(join(source, f))}: move it to dist/`));

  const html = readFileSync(join(folder, "model.html")), text = html.toString("utf8");
  let info = null, problems;
  try {
    info = JSON.parse(readFileSync(join(folder, "model.json"), "utf8"));
    problems = validateModel(info);
  } catch (error) { problems = [error.message]; }
  report("model.json follows shared/model.ts", problems);
  if (info) {
    const twins = readdirSync(join(ROOT, "public/models")).filter((other) => other !== slug && existsSync(join(ROOT, "public/models", other, "model.json")))
      .filter((other) => JSON.parse(readFileSync(join(ROOT, "public/models", other, "model.json"), "utf8")).title === info.title);
    report("the title is new", twins.map((other) => `${other} has the same title`));
  }

  const zipped = gzipSync(html).length;
  report(`page size (${(html.length / 1e6).toFixed(2)} MB, ${(zipped / 1e6).toFixed(2)} MB zipped)`, [
    !isHtmlPage(text) && "model.html is not an HTML page",
    html.length > MAX_HTML_BYTES && "larger than 10 MB",
    zipped > MAX_GZIP_BYTES && "larger than 1.5 MB when zipped",
  ]);

  // User folders name a real person, so they must not reach the public repository.
  const user = homedir().split(/[\\/]/).pop();
  const local = new RegExp(`(Users|home)[\\\\/]+(${user.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})\\b`, "i");
  const leaks = [...SOURCES, ...extra.filter((f) => !strange.includes(f))].map((f) => join(source, f)).concat(join(folder, "model.html"), join(folder, "model.json"))
    .filter((f) => local.test(readFileSync(f, "utf8")));
  report("no path with a user name", leaks.map(show));

  const tests = run(["--test", join(source, "model.test.mjs")]);
  report("tests of the calculation", tests.ok ? [] : tests.text.split("\n").slice(-25));

  const again = join(draft, "rebuilt.html");
  const build = run([join(source, "build.mjs"), "--no-voice", "--out", again]);
  report("model.html is the result of the source", !build.ok ? build.text.split("\n").slice(-10)
    : !readFileSync(again).equals(html) && "a new build is different. Build again, or compare the Visualize version.");
  rmSync(again, { force: true });

  if (!quick) {
    const page = join(folder, "model.html");
    const studio = run([join(VISUALIZE_DIR, "scripts/check-studio.mjs"), page, "--fast", "--evidence"]);
    report("page and evidence check of Visualize", studio.ok ? [] : studio.text.split("\n").slice(-25));
    for (const line of studio.text.split("\n").filter((l) => l.includes("[lint]"))) console.log(`note ${line.trim()}`);

    const kept = join(draft, ".sources");
    if (existsSync(kept)) {
      const quotes = run([join(VISUALIZE_DIR, "scripts/evidence-sources.mjs"), page, "--sources", kept]);
      report("quotes are in the saved sources", quotes.ok ? [] : quotes.text.split("\n").slice(-15));
    } else console.log("skip quotes were not compared: dist/.sources is not there");

    const shots = join(draft, "shots");
    report("runs in the site's sandbox", [...new Set(await openInSandbox(html, shots))]);
    console.log(`LOOK ${show(join(shots, "all-desktop.png"))} and all-phone.png. This tool cannot judge a picture.`);
  }
  console.log(failed ? `\n${failed} failed` : `\nAll checks that ran have passed${quick ? ". The browser checks did not run" : ""}.`);
  return failed;
}

async function pictures() {
  const page = join(draft, "model.html");
  if (!existsSync(page)) stop(`Build the page first: ${show(page)}`);
  const step = number("step", 1), wait = number("wait", 5000), zoom = number("zoom", 1), x = number("x", 0), y = number("y", 0);
  if (zoom < 1) stop("--zoom must be 1 or more");
  const browser = await openBrowser();
  try {
    for (const [name, [width, height]] of Object.entries(PICTURES)) {
      const tab = await browser.newPage();
      // A sharper screen makes up for the part that is cut away.
      await tab.setViewport({ width, height, deviceScaleFactor: zoom });
      await tab.goto(pathToFileURL(page).href, { waitUntil: "load" });
      await tab.evaluate((k) => window.__studio.seekStep(k), step - 1);
      await tab.evaluate(() => {
        // Only the 3D picture stays, without buttons and labels.
        const style = document.createElement("style");
        style.textContent = "body *{visibility:hidden!important}#studio-canvas{visibility:visible!important}";
        document.head.append(style);
      });
      await sleep(wait);
      const w = Math.round(width / zoom), h = Math.round(height / zoom);
      const keep = (value, room) => Math.max(0, Math.min(room, Math.round(value)));
      await tab.screenshot({
        path: join(draft, name), type: "jpeg", quality: 86,
        clip: { x: keep((width - w) / 2 + x * width, width - w), y: keep((height - h) / 2 + y * height, height - h), width: w, height: h },
      });
      await tab.close();
      console.log(`${show(join(draft, name))} (${Math.round(statSync(join(draft, name)).size / 1000)} kB). Look at it.`);
    }
  } finally {
    await browser.close();
  }
}

if (command === "pictures") await pictures();
else if (command === "check") process.exitCode = (await check(has("published") ? live : draft, has("quick"))) ? 1 : 0;
else {
  // Everything is checked before the first copy, because the site build stops on a half-finished folder.
  if (await check(draft)) stop("Nothing was published.");
  mkdirSync(live, { recursive: true });
  for (const file of PAGE_FILES) copyFileSync(join(draft, file), join(live, file));
  console.log(`Copied to ${show(live)}. Now run: npm run check`);
}
