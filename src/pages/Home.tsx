import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import repoModels from "virtual:repo-models";
import { MAX_DESCRIPTION } from "../../shared/request.ts";
import type { Model } from "../../shared/model.ts";
import { useApi } from "../api.ts";
import { saveGuess, type Guess } from "../guess.ts";
import { GuessHero } from "../GuessHero.tsx";
import { Icon } from "../Icon.tsx";
import { ModelCard } from "../ModelCard.tsx";
import { DRAFT } from "./Create.tsx";

const SEARCH_FROM = 7; // below this, a search box is only in the way
const featured = repoModels.find((m) => m.slug === "espresso") ?? repoModels[0];

export function Home() {
  const community = useApi<Model[]>("/models");
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const models = [...repoModels.filter((m) => m !== featured), ...(community.data ?? [])];
  const words = search.trim().toLowerCase();
  const shown = models.filter((m) => `${m.title} ${m.question} ${m.author}`.toLowerCase().includes(words));

  const guess = (value: Guess) => {
    saveGuess(featured.slug, value);
    navigate(`/m/${featured.slug}`, { state: { guess: value } });
  };
  const ask = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    sessionStorage.setItem(DRAFT, String(new FormData(e.currentTarget).get("wish")));
    navigate("/create");
  };

  return (
    <>
      <title>TRIPLEDM: try the 3D models</title>
      <GuessHero model={featured} onGuess={guess} lead={<p className="lead"><b>Don’t trust me. Try it yourself.</b><span>Make a guess, then test it on a 3D model.</span></p>} />

      <section className="wrap space" id="questions">
        <div className="between">
          <h2>More questions to test</h2>
          {models.length >= SEARCH_FROM && <input type="search" aria-label="Search the questions" placeholder="Search the questions" value={search} onChange={(e) => setSearch(e.target.value)} />}
        </div>
        <div className="cards">
          {shown.map((m) => <ModelCard key={m.slug} model={m} />)}
          {!community.data && !community.error && <div className="card loading" role="status"><span className="hidden">Loading models from viewers</span></div>}
          <Link className="card make" to="/contribute"><Icon name="plus" /><h3>Add a model you made</h3><p>Send one HTML file with its sources. A person checks it first.</p></Link>
        </div>
        {words && !shown.length && <p className="gap">No question matches “{search}”.</p>}
        {community.error && <p className="gap">Models from viewers could not load. <button type="button" className="plain" onClick={community.reload}>Try again</button></p>}
      </section>

      <section className="wrap yes space">
        <div className="two">
          <div className="stack">
            <h2 className="big">I ask AI to build it. Then I check what it got wrong.</h2>
            <p>Every model comes with its sources, its limits and the mistakes that were found.</p>
          </div>
          <ul className="caught">
            {repoModels.map((m) => (
              <li key={m.slug}><p>{m.aiMistakes[0]}</p><Link to={`/m/${m.slug}`}>{m.title}</Link></li>
            ))}
          </ul>
        </div>
      </section>

      <section className="wrap no space">
        <form className="askbar" onSubmit={ask}>
          <label htmlFor="home-wish"><h2 className="big">What do you want to understand?</h2></label>
          <p>Say it in any language. AI plans a 3D model, reads the sources and builds it.</p>
          <div>
            <input id="home-wish" name="wish" required maxLength={MAX_DESCRIPTION} placeholder="How does a lock know the right key?" />
            <button className="button">Continue<Icon name="arrow" /></button>
          </div>
        </form>
      </section>
    </>
  );
}
