import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { MAX_DESCRIPTION, MIN_DESCRIPTION, STEPS, type ModelRequest, type Step } from "../../shared/request.ts";
import { api, messageOf, useApi, type Me } from "../api.ts";
import { ModelViewer } from "../ModelViewer.tsx";
import { Icon } from "../Icon.tsx";
import { SignIn } from "../SignIn.tsx";

export const DRAFT = "wish";
const IDEAS = [
  "How does a lock know the right key?",
  "Why does a spinning top not fall over?",
  "How does a zipper hold together?",
];
const STATUS = {
  waiting: "Waiting for the owner to approve it", approved: "Approved. It starts when the builder is free", running: "Building",
  done: "Built. A person checks it before it goes on the site", failed: "The build failed", rejected: "Not approved",
};

export function RequestStatus({ r }: { r: ModelRequest }) {
  const steps = Object.keys(STEPS) as Step[];
  return (
    <>
      <p className={`status ${r.status}`}>{r.status === "done" && <Icon name="check" />}{r.status === "failed" && <Icon name="cross" />}{STATUS[r.status]}</p>
      {r.status === "running" && (
        <ol className="steps">
          {steps.map((s, i) => {
            const now = steps.indexOf(r.step as Step);
            return <li key={s} className={i < now ? "past" : undefined} aria-current={i === now ? "step" : undefined}>{i < now && <Icon name="check" />}{STEPS[s]}</li>;
          })}
        </ol>
      )}
      {r.message && <p className="reply">{r.message}</p>}
    </>
  );
}

export function Create({ me, error, reload }: { me: Me | null; error: string; reload: () => void }) {
  const user = me?.user;
  const mine = useApi<ModelRequest[]>(user ? "/requests/mine" : null);
  // Kept in this tab, so the text survives the trip to GitHub and back.
  const [wish, setWish] = useState(() => sessionStorage.getItem(DRAFT) ?? "");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [askSignIn, setAskSignIn] = useState(() => new URLSearchParams(location.search).has("signin"));
  const [preview, setPreview] = useState<ModelRequest | null>(null);

  const open = mine.data?.some((r) => ["waiting", "approved", "running"].includes(r.status));
  const refresh = mine.reload;
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => { if (!document.hidden) refresh(); }, 5000);
    return () => clearInterval(timer);
  }, [open, refresh]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      setAskSignIn(true);
      requestAnimationFrame(() => document.getElementById("sign-in")?.scrollIntoView({ block: "center" }));
      return;
    }
    setBusy(true);
    setProblem("");
    try {
      await api("/requests", { json: { description: wish } });
      setWish("");
      sessionStorage.removeItem(DRAFT);
      refresh();
    } catch (err) { setProblem(messageOf(err)); } finally { setBusy(false); }
  };

  const write = (text: string) => { setWish(text); sessionStorage.setItem(DRAFT, text); };
  const missing = MIN_DESCRIPTION - wish.trim().length;

  return (
    <>
      <title>Create with AI | TRIPLEDM</title>
      <section className="wrap stage pagetop">
        <h1>Describe it. AI builds it.</h1>
        <p>Say what you want to understand. You get a 3D model that you can move, with its sources.</p>
      </section>
      <section className="wrap space">
        <div className="two main">
          <div className="stack">
            <form onSubmit={send}>
              <div className="field">
                <label htmlFor="wish">What should the model show?</label>
                <small id="wish-help">One question works best. Any language is fine.</small>
                <textarea id="wish" className="wish" value={wish} minLength={MIN_DESCRIPTION} maxLength={MAX_DESCRIPTION} required aria-describedby="wish-help wish-count"
                  onChange={(e) => write(e.target.value)} />
                <small id="wish-count" className="count">{wish && missing > 0 ? `${missing} more characters needed` : `${wish.length} / ${MAX_DESCRIPTION}`}</small>
              </div>
              {!wish && (
                <div className="ideas" role="group" aria-label="Example questions">
                  {IDEAS.map((idea) => <button type="button" key={idea} onClick={() => { write(idea); document.getElementById("wish")?.focus(); }}>{idea}</button>)}
                </div>
              )}
              {problem && <p className="error" role="alert">{problem}</p>}
              <p className="row gap"><button className="button" disabled={busy || !me}>{busy ? "Sending…" : "Create the model"}<Icon name="arrow" /></button></p>
            </form>
            {error && <p className="error" role="alert">{error}</p>}
            {me && !user && askSignIn && <SignIn me={me} reload={reload} title="Sign in to send your request" next="/create" />}
          </div>
          <aside className="panel">
            <h2>What happens next</h2>
            <ol className="path">
              <li><b>{user?.admin ? "It starts by itself" : "The owner approves it"}</b>{user?.admin ? "Your own requests need no approval." : "Every build costs money, so a person reads each request first."}</li>
              <li><b>One AI agent makes a plan</b>It turns your words into one question that a model can test.</li>
              <li><b>A second agent builds it</b>It reads sources, builds the model and tests it in a browser.</li>
              <li><b>A person checks the result</b>Then it can go on the site, under the MIT licence with your name on it.</li>
            </ol>
          </aside>
        </div>
      </section>
      {user && (mine.error || Boolean(mine.data?.length)) && (
        <section className="wrap stage space">
          <h2>Your requests</h2>
          {mine.error && <p className="error gap">{mine.error} <button type="button" className="plain" onClick={refresh}>Try again</button></p>}
          <div className="items" aria-live="polite">
            {mine.data?.map((r) => (
              <div className="panel stack" key={r.id}>
                <h3>{r.description}</h3>
                <RequestStatus r={r} />
                {r.submissionId && (
                  <div className="row">
                    <button type="button" className="button" onClick={() => setPreview(r)}><Icon name="cube" />Open the model</button>
                    {user.admin && <Link className="button second" to="/review">Review it</Link>}
                  </div>
                )}
                {r.brief && <details><summary>Read the plan the AI wrote</summary><pre>{r.brief}</pre></details>}
              </div>
            ))}
          </div>
        </section>
      )}
      {preview && <ModelViewer title={preview.description} src={`/api/files/${preview.submissionId}`} onClose={() => setPreview(null)} />}
    </>
  );
}
