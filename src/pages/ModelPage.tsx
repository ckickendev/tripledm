import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import repoModels from "virtual:repo-models";
import type { Model } from "../../shared/model.ts";
import { api, useApi, type Guesses } from "../api.ts";
import { ModelArticle } from "../ModelArticle.tsx";
import { ModelViewer } from "../ModelViewer.tsx";

type Guess = "yes" | "no";
const MIN_GUESSES = 20; // a percentage of three people means nothing

function crowdText(g: Guesses | null, correct: Guess) {
  const total = g ? g.yes + g.no : 0;
  if (!g || total < MIN_GUESSES) return undefined;
  const wrong = total - g[correct];
  return `${Math.round((wrong / total) * 100)}% of ${total} guesses on this site were wrong.`;
}

const readGuess = (key: string): Guess | null => {
  try {
    const v = localStorage.getItem(key);
    return v === "yes" || v === "no" ? v : null;
  } catch { return null; }
};

function Play({ model: m }: { model: Model }) {
  const key = `guess:${m.slug}`;
  const [guess, setGuess] = useState<Guess | null>(() => readGuess(key));
  const [open, setOpen] = useState(false);
  const [answer, setAnswer] = useState(false);
  const [crowd, setCrowd] = useState<Guesses | null>(null);

  useEffect(() => {
    if (answer) {
      const title = document.getElementById("answer");
      title?.scrollIntoView();
      title?.focus({ preventScroll: true });
    }
  }, [answer]);

  const choose = (value: Guess) => {
    setGuess(value);
    if (readGuess(key)) return; // only the first guess from this browser counts
    try { localStorage.setItem(key, value); } catch { /* private mode */ }
    api<Guesses>(`/guesses/${m.slug}`, { json: { guess: value } }).then(setCrowd, () => {});
  };
  const show = () => {
    setAnswer(true);
    if (!crowd) api<Guesses>(`/guesses/${m.slug}`).then(setCrowd, () => {});
  };

  return (
    <>
      <title>{`${m.title} | TRIPLEDM`}</title>
      <section className="wrap stage">
        <div className={m.poster ? "hero" : "hero nopicture"}>
          <div className="stack">
            <h1>{m.question}</h1>
            <div className="guess" role="group" aria-label="Your guess">
              {(["yes", "no"] as const).map((v) => (
                <button type="button" key={v} aria-pressed={guess === v} onClick={() => choose(v)}>{v === "yes" ? "Yes" : "No"}</button>
              ))}
            </div>
            {guess && (
              <>
                <p aria-live="polite">You said {guess}. Now test it. {m.tryIt}</p>
                <button type="button" className="button" onClick={() => setOpen(true)}>Open the 3D model</button>
                <div><button type="button" className="plain" onClick={show}>Show the answer</button></div>
              </>
            )}
          </div>
          {m.poster && <img src={m.poster} width="1300" height="975" alt={`Picture of the model: ${m.title}`} />}
        </div>
      </section>
      {answer && guess && (
        <ModelArticle
          model={m}
          verdict={guess === m.correct ? `You said ${guess}. You were right.` : `You said ${guess}. Here, the answer is ${m.correct}.`}
          crowd={crowdText(crowd, m.correct)}
        />
      )}
      {open && <ModelViewer title={m.title} src={m.file + (m.startHash ? `#${m.startHash}` : "")} onClose={() => setOpen(false)} />}
    </>
  );
}

export function ModelPage() {
  const { slug } = useParams();
  const own = repoModels.find((m) => m.slug === slug);
  const community = useApi<Model[]>(own ? null : "/models");
  const model = own ?? community.data?.find((m) => m.slug === slug);
  if (model) return <Play key={model.slug} model={model} />;
  return (
    <section className="wrap space stack">
      <h1>{community.error ? "The model could not load" : community.data ? "This model does not exist" : "Loading…"}</h1>
      {community.error && <p>{community.error}</p>}
      <Link to="/">See all models</Link>
    </section>
  );
}
