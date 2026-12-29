import { Link } from "react-router";
import type { Model } from "../shared/model.ts";
import { readGuess } from "./guess.ts";
import { Icon } from "./Icon.tsx";

export function ModelCard({ model: m }: { model: Model }) {
  const guess = readGuess(m.slug);
  return (
    <Link className="card" to={`/m/${m.slug}`}>
      {m.card
        ? <img src={m.card} width="800" height="600" alt="" loading="lazy" />
        : <span className="blank" aria-hidden="true"><Icon name="cube" />{m.title}</span>}
      <div>
        <h3>{m.question}</h3>
        <p>{m.title}{m.slug.startsWith("c-") && `. By ${m.author}`}</p>
        <span className={`tag ${guess ?? ""}`}>{guess ? `You said ${guess}` : "Make your guess"}<Icon name="arrow" /></span>
      </div>
    </Link>
  );
}
