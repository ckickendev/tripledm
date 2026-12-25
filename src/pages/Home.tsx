import { Link } from "react-router";
import repoModels from "virtual:repo-models";
import type { Model } from "../../shared/model.ts";
import { useApi } from "../api.ts";

const Card = ({ model: m }: { model: Model }) => (
  <Link className="card" to={`/m/${m.slug}`}>
    {m.card ? <img src={m.card} width="800" height="600" alt="" loading="lazy" /> : <span className="blank" aria-hidden="true">{m.title}</span>}
    <div className="stack"><h3>{m.title}</h3><p>{m.question}</p><p>By {m.author}</p><b>Make your guess</b></div>
  </Link>
);

export function Home() {
  const community = useApi<Model[]>("/models");
  return (
    <>
      <title>TRIPLEDM: try the 3D models</title>
      <section className="wrap stage">
        <div className="hero">
          <div className="stack">
            <h1>Don’t trust me. Try it yourself.</h1>
            <p>On this channel, I ask AI to build a model of how something works. Then I check what it got wrong. Here you can play with the models, or add your own.</p>
            <Link className="button" to="/m/espresso">Try the espresso machine</Link>
          </div>
          <img src="/models/espresso/poster.jpg" width="1300" height="975" alt="Cutaway 3D espresso machine with a water tank, pump, boiler, coffee bed and cup" />
        </div>
      </section>
      <section className="wrap space">
        <h2>Models from this channel</h2>
        <div className="cards gap">{repoModels.map((m) => <Card key={m.slug} model={m} />)}</div>
      </section>
      <section className="wrap space stage">
        <h2>Models from viewers</h2>
        {community.data?.length ? (
          <div className="cards gap">{community.data.map((m) => <Card key={m.slug} model={m} />)}</div>
        ) : (
          <p className="gap">{community.error ? "The list could not load. Refresh the page to try again." : community.data ? "Nobody has added one yet. Yours could be the first." : "Loading…"}</p>
        )}
        <p className="gap row"><Link className="button" to="/create">Create one with AI</Link><Link className="button second" to="/contribute">Add your own</Link></p>
      </section>
    </>
  );
}
