import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import repoModels from "virtual:repo-models";
import type { Model } from "../../shared/model.ts";
import { useApi, type Guesses } from "../api.ts";
import { readGuess, saveGuess, type Guess } from "../guess.ts";
import { GuessHero } from "../GuessHero.tsx";
import { Icon } from "../Icon.tsx";
import { ModelArticle } from "../ModelArticle.tsx";
import { ModelCard } from "../ModelCard.tsx";
import { ModelViewer } from "../ModelViewer.tsx";

function Share({ title }: { title: string }) {
  const [text, setText] = useState("Share this question");
  const share = async () => {
    try {
      if (navigator.share) return await navigator.share({ title, url: location.href });
      await navigator.clipboard.writeText(location.href);
      setText("Link copied");
    } catch (e) {
      // Closing the phone's share menu is not a problem to report.
      if (!(e instanceof DOMException && e.name === "AbortError")) setText("Copy the address from the bar above");
    }
  };
  return <button type="button" className="button second" onClick={share}><Icon name="link" /><span aria-live="polite">{text}</span></button>;
}

function Play({ model: m }: { model: Model }) {
  // A guess made on the home page arrives with the link, in case this browser stores nothing.
  const sent = (useLocation().state as { guess?: Guess } | null)?.guess;
  const [guess, setGuess] = useState<Guess | null>(() => readGuess(m.slug) ?? sent ?? null);
  const [open, setOpen] = useState(false);
  const [tested, setTested] = useState(false);
  const [answer, setAnswer] = useState(false);
  const crowd = useApi<Guesses>(answer ? `/guesses/${m.slug}` : null);
  const next = useRef<HTMLButtonElement>(null);
  const band = useRef<HTMLElement>(null);
  // The questions after this one, and first those without a guess.
  const [others] = useState(() => {
    const at = repoModels.findIndex((x) => x.slug === m.slug);
    const rest = [...repoModels.slice(at + 1), ...repoModels.slice(0, Math.max(at, 0))];
    return [...rest.filter((x) => !readGuess(x.slug)), ...rest.filter((x) => readGuess(x.slug))].slice(0, 2);
  });

  useEffect(() => {
    if (!answer) return;
    const title = document.getElementById("answer");
    title?.closest("section")?.scrollIntoView();
    title?.focus({ preventScroll: true });
  }, [answer]);

  // On a phone the next step is taller than the two buttons, so its own buttons would be off the screen.
  const showBand = () => requestAnimationFrame(() => band.current?.scrollIntoView({ block: "nearest" }));
  // Not for a guess from an earlier visit: that page opens at the question.
  useEffect(() => { if (sent || tested) showBand(); }, [tested]);

  const choose = (value: Guess) => {
    saveGuess(m.slug, value);
    setGuess(value);
    // The pressed button is gone, so keyboard users continue on the next step.
    requestAnimationFrame(() => next.current?.focus({ preventScroll: true }));
    showBand();
  };
  const openModel = <button ref={next} type="button" className={tested ? "button second" : "button"} onClick={() => setOpen(true)}><Icon name="cube" />{tested ? "Open the model again" : "Open the 3D model"}</button>;
  const showAnswer = !answer && <button type="button" className={tested ? "button" : "button second"} onClick={() => setAnswer(true)}>Show the answer</button>;

  return (
    <>
      <title>{`${m.title} | TRIPLEDM`}</title>
      <GuessHero model={m} onGuess={choose} lead={<p className="lead"><Link to="/">All questions</Link><span>{m.title}</span></p>}>
        {guess && (
          <section ref={band} className={`next ${guess}`}>
            <div>
              <h2>{tested ? "So, were you right?" : `You said ${guess}. Now test it.`}</h2>
              {!tested && <p>{m.tryIt}</p>}
            </div>
            <div className="row">
              {tested ? <>{showAnswer}{openModel}</> : <>{openModel}{showAnswer}</>}
              {!answer && <button type="button" className="plain" onClick={() => setGuess(null)}>Change my guess</button>}
            </div>
          </section>
        )}
      </GuessHero>
      {answer && guess && (
        <>
          <ModelArticle model={m} guess={guess} crowd={crowd.data} />
          <section className="wrap space">
            <div className="between"><h2>Try another question</h2><Share title={m.question} /></div>
            <div className="cards">{others.map((x) => <ModelCard key={x.slug} model={x} />)}
              <Link className="card make" to="/create"><Icon name="plus" /><h3>Ask your own question</h3><p>Describe it, and AI builds the model.</p></Link>
            </div>
          </section>
        </>
      )}
      {open && <ModelViewer title={m.title} hint={m.tryIt} src={m.file + (m.startHash ? `#${m.startHash}` : "")} onClose={() => { setOpen(false); setTested(true); }} />}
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
    <section className="wrap space stack center">
      <h1>{community.error ? "The model could not load" : community.data ? "This model does not exist" : "Loading…"}</h1>
      {community.error && <><p>{community.error}</p><button type="button" className="button" onClick={community.reload}>Try again</button></>}
      <p><Link to="/">See all questions</Link></p>
    </section>
  );
}
