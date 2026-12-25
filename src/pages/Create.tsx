import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { MAX_DESCRIPTION, MIN_DESCRIPTION, STEPS, type ModelRequest, type Step } from "../../shared/request.ts";
import { api, messageOf, useApi, type Me } from "../api.ts";
import { ModelViewer } from "../ModelViewer.tsx";
import { SignIn } from "../SignIn.tsx";

const DRAFT = "wish";
const STATUS = {
  waiting: "Waiting for the owner to approve it", approved: "Approved. It starts when the builder is free", running: "Building",
  done: "Built. A person checks it before it goes on the site", failed: "The build failed", rejected: "Not approved",
};

export function RequestStatus({ r }: { r: ModelRequest }) {
  const steps = Object.keys(STEPS) as Step[];
  return (
    <>
      <p className={`status ${r.status}`}>{STATUS[r.status]}</p>
      {r.status === "running" && (
        <ol className="steps">
          {steps.map((s, i) => {
            const now = steps.indexOf(r.step as Step);
            return <li key={s} className={i < now ? "past" : undefined} aria-current={i === now ? "step" : undefined}>{STEPS[s]}</li>;
          })}
        </ol>
      )}
      {r.message && <p>{r.message}</p>}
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
  const [askSignIn, setAskSignIn] = useState(false);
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
    if (!user) return setAskSignIn(true);
    setBusy(true);
    setProblem("");
    try {
      await api("/requests", { json: { description: wish } });
      setWish("");
      sessionStorage.removeItem(DRAFT);
      refresh();
    } catch (err) { setProblem(messageOf(err)); } finally { setBusy(false); }
  };

  return (
    <>
      <title>Create with AI | TRIPLEDM</title>
      <section className="wrap stage space stack">
        <h1>Describe it. AI builds it.</h1>
        <p>Say what you want to understand. One AI agent turns your words into a plan. A second one reads sources and builds the 3D model.</p>
        <form onSubmit={send}>
          <label className="field">
            <b>What should the model show?</b>
            <small>Any language works. For example: How does a bicycle stay upright when it moves?</small>
            <textarea className="wish" value={wish} minLength={MIN_DESCRIPTION} maxLength={MAX_DESCRIPTION} required
              onChange={(e) => { setWish(e.target.value); sessionStorage.setItem(DRAFT, e.target.value); }} />
          </label>
          {problem && <p className="error" role="alert">{problem}</p>}
          <p className="row wishrow">
            <button className="button" disabled={busy || !me}>{busy ? "Sending…" : "Create the model"}</button>
            <span>{wish.length} / {MAX_DESCRIPTION}</span>
          </p>
        </form>
        <p>{user?.admin ? "Your own requests start without approval." : "The owner approves each request first, because every build costs money."} If the model goes on the site, it is shared under the MIT licence with your name on it.</p>
        {error && <p className="error">{error}</p>}
      </section>
      {me && !user && askSignIn && <SignIn me={me} reload={reload} title="Sign in to send your request" next="/create" />}
      {user && (mine.error || Boolean(mine.data?.length)) && (
        <section className="wrap space">
          <h2>Your requests</h2>
          {mine.error && <p className="error">{mine.error}</p>}
          <div className="gap" aria-live="polite">
            {mine.data?.map((r) => (
              <div className="item stack" key={r.id}>
                <h3>{r.description}</h3>
                <RequestStatus r={r} />
                <div className="row">
                  {r.submissionId && <button type="button" className="button second" onClick={() => setPreview(r)}>Open the model</button>}
                  {r.submissionId && user.admin && <Link to="/review">Review it</Link>}
                </div>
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
