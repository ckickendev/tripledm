import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { LICENSES, MAX_GZIP_BYTES, MAX_HTML_BYTES, validateModel, type Source } from "../../shared/model.ts";
import { api, messageOf, useApi, type Me, type Submission } from "../api.ts";
import { REPO_URL } from "../config.ts";
import { ModelViewer } from "../ModelViewer.tsx";
import { SignIn } from "../SignIn.tsx";

const lines = (v: FormDataEntryValue | null) => String(v ?? "").split("\n").map((s) => s.trim()).filter(Boolean);

function Field({ name, label, help, long, ...rest }: { name: string; label: string; help?: string; long?: boolean } & React.ComponentProps<"input">) {
  return (
    <label className="field">
      <b>{label}</b>
      {help && <small>{help}</small>}
      {long ? <textarea name={name} required /> : <input name={name} required {...rest} />}
    </label>
  );
}

function SubmitForm({ name, onSent }: { name: string; onSent: () => void }) {
  const [sources, setSources] = useState([0]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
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
    const file = f.get("file") as File;
    const errors = validateModel(info);
    if (file.size > MAX_HTML_BYTES) errors.push("the model file is over 10 MB");
    if (errors.length) return setError(errors.join("; "));
    setBusy(true);
    setError("");
    try {
      const zipped = await new Response(file.stream().pipeThrough(new CompressionStream("gzip"))).blob();
      if (zipped.size > MAX_GZIP_BYTES) throw new Error("The model is over 1.5 MB after compression. Make its images or data smaller.");
      const body = new FormData();
      body.set("info", JSON.stringify(info));
      body.set("rights", f.get("rights") ? "yes" : "no");
      body.set("file", zipped, "model.html.gz");
      await api("/submissions", { form: body });
      form.reset();
      setSources([0]);
      onSent();
    } catch (err) { setError(messageOf(err)); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit}>
      <fieldset>
        <legend>The model</legend>
        <Field name="title" label="Name" help="For example: Espresso machine" maxLength={80} />
        <label className="field">
          <b>Model file</b>
          <small>One HTML file with everything inside. It runs with no internet access and no saved data.</small>
          <input name="file" type="file" accept=".html,.htm,text/html" required />
        </label>
      </fieldset>
      <fieldset>
        <legend>The guess</legend>
        <Field name="question" label="Question" help="It must have a yes or no answer." maxLength={160} />
        <label className="field"><b>Correct answer</b><select name="correct" defaultValue="" required><option value="" disabled>Choose</option><option value="yes">Yes</option><option value="no">No</option></select></label>
        <Field name="tryIt" label="How to test it" help="Which control should people move, and what should they watch?" maxLength={300} />
        <Field name="answerTitle" label="The answer in one sentence" maxLength={160} />
        <Field name="answer" label="Explanation" help="Start a new line for each paragraph." long />
      </fieldset>
      <fieldset>
        <legend>The honest part</legend>
        <Field name="aiMistakes" label="What the AI got wrong" help="And how you found it. One per line. If you found nothing, say what you checked." long />
        <Field name="limits" label="Limits" help="What the model leaves out, simplifies or assumes. One per line." long />
        <Field name="reviewNote" label="Who checked it" help="You, another AI, an expert? What has not been checked?" maxLength={1000} />
        {sources.map((id, i) => (
          <div className="source" key={id} role="group" aria-label={`Source ${i + 1}`}>
            <b>Source {i + 1}</b>
            <input name="sourceTitle" aria-label="Title" placeholder="Title" maxLength={200} required />
            <input name="sourceUrl" aria-label="Web address" type="url" placeholder="https://" required />
            <input name="sourceNote" aria-label="What you used it for" placeholder="What you used it for" maxLength={300} required />
            {sources.length > 1 && <button type="button" className="plain" onClick={() => setSources(sources.filter((x) => x !== id))}>Remove source {i + 1}</button>}
          </div>
        ))}
        {sources.length < 12 && <button type="button" className="plain" onClick={() => setSources([...sources, Math.max(...sources) + 1])}>Add another source</button>}
      </fieldset>
      <fieldset>
        <legend>Author and licence</legend>
        <Field name="author" label="Author name to show" defaultValue={name} maxLength={80} />
        <Field name="authorUrl" label="Author link (optional)" type="url" required={false} placeholder="https://" />
        <label className="field"><b>Licence for this model</b><select name="license" defaultValue="" required><option value="" disabled>Choose</option>{LICENSES.map((l) => <option key={l}>{l}</option>)}</select></label>
        <Field name="thirdParty" label="Work by other people" help="Libraries, fonts, images and tools inside the file, with their licences. Write “None” if there are none." long />
        <label className="check"><input type="checkbox" name="rights" required /><span>I made this model or have the right to share it under this licence. The site may show it after review.</span></label>
      </fieldset>
      {error && <p className="error gap" role="alert">{error}</p>}
      <p className="gap"><button className="button" disabled={busy}>{busy ? "Sending…" : "Send for review"}</button></p>
    </form>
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
  if (error) return <p className="error">{error}</p>;
  if (!list?.length) return null;
  return (
    <section className="wrap stage space">
      <h2>Your models</h2>
      {problem && <p className="error" role="alert">{problem}</p>}
      <div className="gap">
        {list.map((s) => (
          <div className="item stack" key={s.id}>
            <h3>{s.model.title}</h3>
            <p className={`status ${s.status}`}>{STATUS[s.status]}</p>
            {s.message && <p>Reviewer: {s.message}</p>}
            <div className="row">
              <button type="button" className="button second" onClick={() => setPreview(s)}>Preview</button>
              <button type="button" className="plain" onClick={() => remove(s)}>Delete</button>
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
  const signOut = async () => { await api("/auth/logout", { method: "POST" }).catch(() => {}); reload(); };
  return (
    <>
      <title>Contribute | TRIPLEDM</title>
      <section className="wrap stage space stack">
        <h1>Add your model</h1>
        <p>Every model needs its sources, its limits and an honest note about what the AI got wrong. A person looks at each one before it goes on the site.</p>
        <p>No model yet? <Link to="/create">Describe one and let AI build it</Link>.</p>
        {REPO_URL && <p>Do you use Git? You can also <a href={REPO_URL}>open a pull request</a>.</p>}
        {me?.user && <p>Signed in as <strong>{me.user.name}</strong>. <button type="button" className="plain" onClick={signOut}>Sign out</button></p>}
      </section>
      {!me && <section className="wrap space">{error ? <p className="error">{error}</p> : <p>Loading…</p>}</section>}
      {me && !me.user && <SignIn me={me} reload={reload} title="Sign in to send a model" next="/contribute" />}
      {me?.user && (
        <>
          <Mine list={mine.data} error={mine.error} reload={mine.reload} />
          <section className="wrap space">
            {sent
              ? <div className="stack" role="status"><h2>Sent for review</h2><p>You can follow it in the list above.</p><button type="button" className="button second" onClick={() => setSent(false)}>Send another model</button></div>
              : <SubmitForm name={me.user.name} onSent={() => { setSent(true); mine.reload(); scrollTo(0, 0); }} />}
          </section>
        </>
      )}
    </>
  );
}
