import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { isHtmlPage, LICENSES, MAX_GZIP_BYTES, MAX_HTML_BYTES, validateModel, type Source } from "../../shared/model.ts";
import { api, messageOf, useApi, type Me, type Submission } from "../api.ts";
import { REPO_URL } from "../config.ts";
import { Icon } from "../Icon.tsx";
import { ModelViewer } from "../ModelViewer.tsx";
import { SignIn } from "../SignIn.tsx";

const PARTS = { model: "The model", guess: "The guess", honest: "The honest part", rights: "Author and licence" };
const LABELS: Record<string, string> = {
  title: "Name", file: "Model file", question: "Question", correct: "Correct answer", tryIt: "How to test it",
  answerTitle: "The answer in one sentence", answer: "Explanation", aiMistakes: "What the AI got wrong", limits: "Limits",
  reviewNote: "Who checked it", sources: "Sources", author: "Author name to show", authorUrl: "Author link (optional)",
  license: "Licence for this model", thirdParty: "Work by other people", rights: "Permission",
};
/** Clearer than the general rule text, where a person has to choose or fill in several boxes. */
const MESSAGES: Record<string, string> = {
  correct: "Choose yes or no.", license: "Choose a licence.",
  sources: "Each source needs a title, a full web address and what you used it for.",
};
type Errors = Record<string, string>;

const lines = (v: FormDataEntryValue | null) => String(v ?? "").split("\n").map((s) => s.trim()).filter(Boolean);

// A long form: what was typed stays in this browser until it is sent. The file cannot be kept.
const DRAFT = "contribute-draft";
type Draft = Record<string, string[]>;
const readDraft = (): Draft => { try { return JSON.parse(localStorage.getItem(DRAFT) ?? "{}") ?? {}; } catch { return {}; } };
function saveDraft(form: HTMLFormElement) {
  const draft: Draft = {};
  for (const [key, value] of new FormData(form)) if (typeof value === "string" && key !== "rights") (draft[key] ??= []).push(value);
  try { localStorage.setItem(DRAFT, JSON.stringify(draft)); } catch { /* private mode */ }
}

function SubmitForm({ name, onSent }: { name: string; onSent: () => void }) {
  const [draft] = useState(readDraft);
  const [sources, setSources] = useState(() => (draft.sourceTitle ?? [""]).map((_, i) => i));
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const summary = useRef<HTMLDivElement>(null);
  const wrong = Object.keys(LABELS).filter((k) => errors[k]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const f = new FormData(form.current!);
    const text = (key: string) => String(f.get(key) ?? "").trim();
    const all = (key: string) => f.getAll(key).map((v) => String(v).trim());
    const urls = all("sourceUrl"), notes = all("sourceNote");
    const info = {
      title: text("title"), question: text("question"), correct: text("correct"), tryIt: text("tryIt"),
      answerTitle: text("answerTitle"), answer: lines(f.get("answer")), aiMistakes: lines(f.get("aiMistakes")),
      limits: lines(f.get("limits")), reviewNote: text("reviewNote"),
      sources: all("sourceTitle").map((title, i): Source => ({ title, url: urls[i], note: notes[i] })),
      author: text("author"), authorUrl: text("authorUrl") || undefined, license: text("license"), thirdParty: text("thirdParty"),
    };
    const found: Errors = {};
    // Every rule message starts with the name of its field.
    for (const message of validateModel(info)) {
      const [key, ...rest] = message.split(" ");
      const empty = key !== "sources" && !text(key);
      found[key] = MESSAGES[key] ?? `“${LABELS[key] ?? key}” ${empty ? "is empty" : rest.join(" ")}.`;
    }
    if (!file) found.file = "Choose the HTML file of your model.";
    else if (file.size > MAX_HTML_BYTES) found.file = "The file is over 10 MB. Make its images or data smaller.";
    else if (!isHtmlPage(await file.text())) found.file = "This is not a complete HTML page. It must start with <!doctype html> or <html>.";
    if (!f.get("rights")) found.rights = "Confirm that you may share this model.";
    setErrors(found);
    setFailure("");
    if (Object.keys(found).length || !file) return requestAnimationFrame(() => summary.current?.focus());

    setBusy(true);
    try {
      const zipped = await new Response(file.stream().pipeThrough(new CompressionStream("gzip"))).blob();
      if (zipped.size > MAX_GZIP_BYTES) throw new Error("The model is over 1.5 MB after compression. Make its images or data smaller.");
      const body = new FormData();
      body.set("info", JSON.stringify(info));
      body.set("rights", "yes");
      body.set("file", zipped, "model.html.gz");
      await api("/submissions", { form: body });
      try { localStorage.removeItem(DRAFT); } catch { /* private mode */ }
      onSent();
    } catch (err) { setFailure(messageOf(err)); } finally { setBusy(false); }
  };

  const clear = (key: string) => setErrors(({ [key]: _, ...rest }) => rest);
  const edited = (e: FormEvent<HTMLFormElement>) => {
    saveDraft(e.currentTarget);
    const key = (e.target as HTMLInputElement).name;
    clear(key.startsWith("source") ? "sources" : key);
  };
  const jump = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    const target = document.getElementById(id);
    target?.scrollIntoView({ block: "center" });
    target?.focus({ preventScroll: true });
  };

  const bind = (key: string) => ({
    id: key, name: key, defaultValue: draft[key]?.[0], "aria-invalid": errors[key] ? true : undefined, "aria-describedby": `${key}-help ${key}-error`,
  });
  const field = (key: string, control: ReactNode, help?: string) => (
    <div className="field">
      <label htmlFor={key}>{LABELS[key]}</label>
      {help && <small id={`${key}-help`}>{help}</small>}
      {control}
      {errors[key] && <p className="error" id={`${key}-error`}>{errors[key]}</p>}
    </div>
  );
  const line = (key: string, max: number, help?: string) => field(key, <input {...bind(key)} maxLength={max} />, help);
  const long = (key: string, help?: string) => field(key, <textarea {...bind(key)} />, help);

  return (
    <div className="two formpage">
      <nav className="parts" aria-label="Parts of the form">
        {Object.entries(PARTS).map(([id, title]) => <a key={id} href={`#part-${id}`}>{title}</a>)}
        <p>Your text is saved in this browser while you type.</p>
      </nav>
      <form ref={form} onSubmit={submit} onInput={edited} noValidate>
        {wrong.length > 0 && (
          <div className="summary" ref={summary} tabIndex={-1} role="alert" aria-labelledby="summary-title">
            <h2 id="summary-title">{wrong.length === 1 ? "One thing to fix" : `${wrong.length} things to fix`}</h2>
            <ul>{wrong.map((k) => <li key={k}><a href={`#${k}`} onClick={jump(k)}>{errors[k]}</a></li>)}</ul>
          </div>
        )}
        <fieldset id="part-model">
          <legend>{PARTS.model}</legend>
          {line("title", 80, "For example: Espresso machine")}
          {field("file", (
            <div className={file ? "drop full" : "drop"}>
              <Icon name="file" />
              <span>{file ? <><b>{file.name}</b> {(file.size / 1e6).toFixed(2)} MB</> : <><b>Choose a file</b> or drop it here</>}</span>
              <input id="file" type="file" accept=".html,.htm,text/html" aria-invalid={errors.file ? true : undefined} aria-describedby="file-help file-error"
                onChange={(e) => { setFile(e.target.files?.[0] ?? null); clear("file"); }} />
            </div>
          ), "One HTML file with everything inside, 10 MB at most. It runs with no internet access and no saved data.")}
        </fieldset>
        <fieldset id="part-guess">
          <legend>{PARTS.guess}</legend>
          {line("question", 160, "It must have a yes or no answer.")}
          {field("correct", <select {...bind("correct")} defaultValue={draft.correct?.[0] ?? ""}><option value="" disabled>Choose</option><option value="yes">Yes</option><option value="no">No</option></select>)}
          {line("tryIt", 300, "Which control should people move, and what should they watch?")}
          {line("answerTitle", 160)}
          {long("answer", "Start a new line for each paragraph.")}
        </fieldset>
        <fieldset id="part-honest">
          <legend>{PARTS.honest}</legend>
          {long("aiMistakes", "And how you found it. One per line. If you found nothing, say what you checked.")}
          {long("limits", "What the model leaves out, simplifies or assumes. One per line.")}
          {line("reviewNote", 1000, "You, another AI, an expert? What has not been checked?")}
          <div className="field" id="sources" tabIndex={-1}>
            <b>Sources</b>
            <small>The reviewer will open each one.</small>
            {errors.sources && <p className="error">{errors.sources}</p>}
            {sources.map((id, i) => (
              <div className="source" key={id} role="group" aria-label={`Source ${i + 1}`}>
                <label>Title<input name="sourceTitle" maxLength={200} defaultValue={draft.sourceTitle?.[id]} /></label>
                <label>Web address<input name="sourceUrl" type="url" placeholder="https://" defaultValue={draft.sourceUrl?.[id]} /></label>
                <label>What you used it for<input name="sourceNote" maxLength={300} defaultValue={draft.sourceNote?.[id]} /></label>
                {sources.length > 1 && <button type="button" className="plain" onClick={() => setSources(sources.filter((x) => x !== id))}>Remove source {i + 1}</button>}
              </div>
            ))}
            {sources.length < 12 && <button type="button" className="button second" onClick={() => setSources([...sources, Math.max(...sources) + 1])}><Icon name="plus" />Add another source</button>}
          </div>
        </fieldset>
        <fieldset id="part-rights">
          <legend>{PARTS.rights}</legend>
          {field("author", <input {...bind("author")} defaultValue={draft.author?.[0] ?? name} maxLength={80} />)}
          {field("authorUrl", <input {...bind("authorUrl")} type="url" placeholder="https://" />)}
          {field("license", <select {...bind("license")} defaultValue={draft.license?.[0] ?? ""}><option value="" disabled>Choose</option>{LICENSES.map((l) => <option key={l}>{l}</option>)}</select>)}
          {long("thirdParty", "Libraries, fonts, images and tools inside the file, with their licences. Write “None” if there are none.")}
          <label className="check"><input type="checkbox" id="rights" name="rights" aria-describedby="rights-error" /><span>I made this model or have the right to share it under this licence. The site may show it after review.</span></label>
          {errors.rights && <p className="error" id="rights-error">{errors.rights}</p>}
        </fieldset>
        {failure && <p className="error gap" role="alert">{failure}</p>}
        <p className="gap"><button className="button" disabled={busy}>{busy ? "Sending…" : "Send for review"}<Icon name="arrow" /></button></p>
      </form>
    </div>
  );
}

const STATUS = { pending: "Waiting for review", approved: "On the site", rejected: "Needs changes" };

function Mine({ list, error, reload }: { list: Submission[] | null; error: string; reload: () => void }) {
  const [preview, setPreview] = useState<Submission | null>(null);
  const [problem, setProblem] = useState("");
  const remove = async (s: Submission) => {
    if (!confirm(`Delete “${s.model.title}”? This cannot be undone.`)) return;
    try { await api(`/submissions/${s.id}`, { method: "DELETE" }); reload(); } catch (e) { setProblem(messageOf(e)); }
  };
  if (!error && !list?.length) return null;
  return (
    <section className="wrap stage space" id="mine">
      <h2>Your models</h2>
      {(error || problem) && <p className="error gap" role="alert">{error || problem}</p>}
      <div className="items">
        {list?.map((s) => (
          <div className="panel stack" key={s.id}>
            <h3>{s.model.title}</h3>
            <p className={`status ${s.status}`}>{s.status === "approved" && <Icon name="check" />}{STATUS[s.status]}</p>
            {s.message && <p className="reply"><b>Reviewer:</b> {s.message}</p>}
            <div className="row">
              <button type="button" className="button second" onClick={() => setPreview(s)}><Icon name="cube" />Preview</button>
              {s.status === "approved" && <Link className="button second" to={`/m/${s.model.slug}`}>See its page</Link>}
              <button type="button" className="plain danger" onClick={() => remove(s)}>Delete</button>
            </div>
          </div>
        ))}
      </div>
      {preview && <ModelViewer title={preview.model.title} src={preview.model.file} onClose={() => setPreview(null)} />}
    </section>
  );
}

export function Contribute({ me, error, reload }: { me: Me | null; error: string; reload: () => void }) {
  const mine = useApi<Submission[]>(me?.user ? "/submissions/mine" : null);
  const [sent, setSent] = useState(false);
  return (
    <>
      <title>Contribute | TRIPLEDM</title>
      <section className="wrap stage pagetop">
        <h1>Add your model</h1>
        <p>Every model needs its sources, its limits and an honest note about what the AI got wrong. A person looks at each one before it goes on the site.</p>
        <p>No model yet? <Link to="/create">Describe one and let AI build it</Link>.{REPO_URL && <> Do you use Git? You can also <a href={REPO_URL}>open a pull request</a>.</>}</p>
      </section>
      {!me && <section className="wrap space">{error ? <p className="error">{error} <button type="button" className="plain" onClick={reload}>Try again</button></p> : <p role="status">Loading…</p>}</section>}
      {me && !me.user && <section className="wrap space"><SignIn me={me} reload={reload} title="Sign in to send a model" next="/contribute" /></section>}
      {me?.user && (
        <>
          <section className="wrap space">
            {sent
              ? <div className="panel stack" role="status"><h2><span className="mark right"><Icon name="check" /></span>Sent for review</h2><p>You can follow it in the list below.</p><button type="button" className="button second" onClick={() => setSent(false)}>Send another model</button></div>
              : <SubmitForm name={me.user.name} onSent={() => { setSent(true); mine.reload(); scrollTo(0, 0); }} />}
          </section>
          <Mine list={mine.data} error={mine.error} reload={mine.reload} />
        </>
      )}
    </>
  );
}
