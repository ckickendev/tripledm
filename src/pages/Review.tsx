import { useState } from "react";
import { api, messageOf, useApi, type Me, type Submission } from "../api.ts";
import { CodeView } from "../CodeView.tsx";
import { ModelArticle } from "../ModelArticle.tsx";
import { ModelViewer } from "../ModelViewer.tsx";
import type { ModelRequest } from "../../shared/request.ts";
import { RequestStatus } from "./Create.tsx";

function Item({ s, reload }: { s: Submission; reload: () => void }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState(s.message);
  const [error, setError] = useState("");
  const decide = async (status: "approved" | "rejected") => {
    try { await api(`/review/${s.id}`, { json: { status, message } }); setError(""); reload(); } catch (e) { setError(messageOf(e)); }
  };
  return (
    <div className="item stack">
      <h3>{s.model.title}</h3>
      <p>Sent by {s.by} on {s.createdAt.slice(0, 10)}. <span className={`status ${s.status}`}>{s.status}</span></p>
      <p>{s.model.question} Answer: {s.model.correct}. Test: {s.model.tryIt}</p>
      <div className="row">
        <button type="button" className="button second" onClick={() => setOpen(true)}>Open the model</button>
      </div>
      <CodeView src={s.model.file} />
      <details><summary>Read the page text, sources and licence</summary><ModelArticle model={s.model} /></details>
      <label className="field"><b>Message to the author</b><small>Required when you ask for changes.</small><textarea value={message} maxLength={1000} onChange={(e) => setMessage(e.target.value)} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        {s.status !== "approved" && <button type="button" className="button" onClick={() => decide("approved")}>Approve and publish</button>}
        {s.status !== "rejected" && <button type="button" className="button second" onClick={() => decide("rejected")}>{s.status === "approved" ? "Take off the site" : "Ask for changes"}</button>}
      </div>
      {open && <ModelViewer title={s.model.title} src={s.model.file} onClose={() => setOpen(false)} />}
    </div>
  );
}

function RequestItem({ r, reload }: { r: ModelRequest; reload: () => void }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const decide = async (status: "approved" | "rejected") => {
    try { await api(`/requests/${r.id}`, { json: { status, message } }); setError(""); reload(); } catch (e) { setError(messageOf(e)); }
  };
  return (
    <div className="item stack">
      <h3>{r.description}</h3>
      <p>Asked by {r.by} on {r.createdAt.slice(0, 10)}.{r.costUsd !== null && ` Estimated cost so far: $${r.costUsd.toFixed(2)}.`}</p>
      <RequestStatus r={r} />
      {r.brief && <details><summary>Read the plan the AI wrote</summary><pre>{r.brief}</pre></details>}
      {r.status !== "running" && r.status !== "done" && (
        <>
          {r.status !== "rejected" && <label className="field"><b>Reason</b><small>Required when you say no.</small><input value={message} maxLength={500} onChange={(e) => setMessage(e.target.value)} /></label>}
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row">
            {r.status !== "approved" && <button type="button" className="button" onClick={() => decide("approved")}>{r.status === "failed" ? "Build again" : "Approve and build"}</button>}
            {r.status !== "rejected" && <button type="button" className="button second" onClick={() => decide("rejected")}>Say no</button>}
          </div>
        </>
      )}
    </div>
  );
}

export function Review({ me }: { me: Me | null }) {
  const list = useApi<Submission[]>(me?.user?.admin ? "/review" : null);
  const requests = useApi<ModelRequest[]>(me?.user?.admin ? "/requests" : null);
  if (!me) return <section className="wrap space"><p>Loading…</p></section>;
  if (!me.user?.admin) return <section className="wrap space"><h1>Reviewers only</h1></section>;
  return (
    <>
    <section className="wrap stage space stack">
      <h1>Review</h1>
      <h2>Requests for AI models</h2>
      <p>Each approval spends money on your account. The runner must be on: <code>npm run runner</code></p>
      <p><button type="button" className="plain" onClick={() => { requests.reload(); list.reload(); }}>Refresh</button></p>
      {requests.error && <p className="error">{requests.error}</p>}
      {requests.data?.length === 0 && <p>No requests yet.</p>}
      {requests.data?.map((r) => <RequestItem key={`${r.id}${r.status}`} r={r} reload={requests.reload} />)}
    </section>
    <section className="wrap space stack">
      <title>Review | TRIPLEDM</title>
      <h2>Models</h2>
      <p>Open the model, read its code, open every source, and check the licence before you publish.</p>
      {list.error && <p className="error">{list.error}</p>}
      {list.data?.length === 0 && <p>Nothing to review.</p>}
      {list.data?.map((s) => <Item key={`${s.id}${s.status}`} s={s} reload={list.reload} />)}
    </section>
    </>
  );
}
