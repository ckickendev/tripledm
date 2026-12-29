import type { ReactNode } from "react";
import type { Model } from "../shared/model.ts";
import type { Guess } from "./guess.ts";

const LONG = 60; // letters; a longer question gets a smaller size, so the answers stay on the first screen

/** The question, the picture and the two answers. Once there is a guess, `children` take the place of the buttons. */
export function GuessHero({ model: m, lead, onGuess, children }: {
  model: Model; lead: ReactNode; onGuess: (guess: Guess) => void; children?: ReactNode;
}) {
  return (
    <>
      <section className={m.poster ? "hero" : "hero bare"}>
        <div className="ask">
          {lead}
          <h1 className={m.question.length > LONG ? "long" : undefined}>{m.question}</h1>
        </div>
        {m.poster && <img src={m.poster} width="1300" height="975" alt={`Picture of the model: ${m.title}`} fetchPriority="high" />}
      </section>
      {children ?? (
        <div className="choice" role="group" aria-label="Your guess">
          <button type="button" className="yes" onClick={() => onGuess("yes")}>Yes</button>
          <button type="button" className="no" onClick={() => onGuess("no")}>No</button>
        </div>
      )}
    </>
  );
}
