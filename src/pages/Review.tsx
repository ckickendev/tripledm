import { useState } from "react";
import { api, messageOf, useApi, type Me, type Submission } from "../api.ts";
import { CodeView } from "../CodeView.tsx";
import { Icon } from "../Icon.tsx";
import { ModelArticle } from "../ModelArticle.tsx";
import { ModelViewer } from "../ModelViewer.tsx";
import type { ModelRequest } from "../../shared/request.ts";
import { RequestStatus } from "./Create.tsx";

const STATUS = { pending: "Waiting for review", approved: "On the site", rejected: "Changes asked" };

/** Sends a decision, and keeps the buttons off while it is on its way. */
function useDecision(path: string, reload: () => void) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const decide = async (status: "approved" | "rejected", message: string) => {
    setBusy(true);
    try { await api(path, { json: { status, message } }); setError(""); reload(); } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  };
  return { error, busy, decide };
}

function Item({ s, reload }: { s: Submission; reload: () => void }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState(s.message);
  const { error, busy, decide } = useDecision(`/review/${s.id}`, reload);
  return (
    <div className="panel stack">
      <p className={`status ${s.status}`}>{STATUS[s.status]}</p>
      <h3>{s.model.title}</h3>
      <p>Sent by {s.by} on {s.createdAt.slice(0, 10)}.</p>
      <dl className="facts"><dt>Question</dt><dd>{s.model.question}</dd><dt>Answer</dt><dd>{s.model.correct}</dd><dt>Test</dt><dd>{s.model.tryIt}</dd></dl>
      <div className="row"><button type="button" className="button second" onClick={() => setOpen(true)}><Icon name="cube" />Open the model</button></div>
      <CodeView src={s.model.file} />
      <details><summary>Read the page text, sources and licence</summary><div className="inset"><ModelArticle model={s.model} /></div></details>
      <div className="field">
        <label htmlFor={`message-${s.id}`}>Message to the author</label><small>Required when you ask for changes.</small>
        <textarea id={`message-${s.id}`} value={message} maxLength={1000} onChange={(e) => setMessage(e.target.value)} />
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        {s.status !== "approved" && <button type="button" className="button" disabled={busy} onClick={() => decide("approved", message)}>Approve and publish</button>}
        {s.status !== "rejected" && <button type="button" className="button second" disabled={busy} onClick={() => decide("rejected", message)}>{s.status === "approved" ? "Take off the site" : "Ask for changes"}</button>}
      </div>
      {open && <ModelViewer title={s.model.title} hint={s.model.tryIt} src={s.model.file} onClose={() => setOpen(false)} />}
    </div>
  );
}

function RequestItem({ r, reload }: { r: ModelRequest; reload: () => void }) {
  const [message, setMessage] = useState("");
  const { error, busy, decide } = useDecision(`/requests/${r.id}`, reload);
  return (
    <div className="panel stack">
      <RequestStatus r={r} />
      <h3>{r.description}</h3>
      <p>Asked by {r.by} on {r.createdAt.slice(0, 10)}.{r.costUsd !== null && ` Estimated cost so far: $${r.costUsd.toFixed(2)}.`}</p>
      {r.brief && <details><summary>Read the plan the AI wrote</summary><pre>{r.brief}</pre></details>}
      {r.status !== "running" && r.status !== "done" && (
        <>
          {r.status !== "rejected" && (
            <div className="field">
              <label htmlFor={`reason-${r.id}`}>Reason</label><small>Required when you say no.</small>
              <input id={`reason-${r.id}`} value={message} maxLength={500} onChange={(e) => setMessage(e.target.value)} />
            </div>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row">
            {r.status !== "approved" && <button type="button" className="button" disabled={busy} onClick={() => decide("approved", message)}>{r.status === "failed" ? "Build again" : "Approve and build"}</button>}
            {r.status !== "rejected" && <button type="button" className="button second" disabled={busy} onClick={() => decide("rejected", message)}>Say no</button>}
          </div>
        </>
      )}
    </div>
  );
}

export function Review({ me }: { me: Me | null }) {
  const list = useApi<Submission[]>(me?.user?.admin ? "/review" : null);
  const requests = useApi<ModelRequest[]>(me?.user?.admin ? "/requests" : null);
  const [tab, setTab] = useState<"requests" | "models">("models");
  const [all, setAll] = useState(false);
  if (!me) return <section className="wrap space"><p role="status">Loading…</p></section>;
  if (!me.user?.admin) return <section className="wrap space stack center"><h1>Reviewers only</h1><p>Sign in with a reviewer’s account to see this page.</p></section>;

  const models = list.data ?? [], wishes = requests.data ?? [];
  const waiting = { models: models.filter((s) => s.status === "pending"), requests: wishes.filter((r) => ["waiting", "approved", "running", "failed"].includes(r.status)) };
  const current = tab === "models" ? list : requests;
  const empty = current.data && !(all ? current.data : waiting[tab]).length;
  return (
    <>
      <title>Review | TRIPLEDM</title>
      <section className="wrap stage pagetop">
        <h1>Review</h1>
        <div className="tabs" role="group" aria-label="What to review">
          <button type="button" aria-pressed={tab === "models"} onClick={() => setTab("models")}>Models <b>{waiting.models.length}</b></button>
          <button type="button" aria-pressed={tab === "requests"} onClick={() => setTab("requests")}>Requests for AI <b>{waiting.requests.length}</b></button>
        </div>
      </section>
      <section className="wrap space">
        <div className="between">
          <p>{tab === "models"
            ? "Open the model, read its code, open every source, and check the licence before you publish."
            : <>Each approval spends money on your account. The runner must be on: <code>npm run runner</code></>}</p>
          <div className="row">
            <label className="check"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /><span>Show finished ones</span></label>
            <button type="button" className="plain" onClick={() => { requests.reload(); list.reload(); }}>Refresh</button>
          </div>
        </div>
        {current.error && <p className="error gap" role="alert">{current.error}</p>}
        {empty && <p className="empty">Nothing is waiting here.</p>}
        <div className="items">
          {tab === "models"
            ? (all ? models : waiting.models).map((s) => <Item key={`${s.id}${s.status}`} s={s} reload={list.reload} />)
            : (all ? wishes : waiting.requests).map((r) => <RequestItem key={`${r.id}${r.status}`} r={r} reload={requests.reload} />)}
        </div>
      </section>
    </>
  );
}
