import type { Model } from "../shared/model.ts";
import type { Guesses } from "./api.ts";
import type { Guess } from "./guess.ts";
import { Icon } from "./Icon.tsx";

const MIN_GUESSES = 20; // a percentage of three people means nothing

function Chart({ chart }: { chart: NonNullable<Model["chart"]> }) {
  const highest = Math.max(...chart.rows.map((r) => r.value));
  const top = Math.max(chart.goal, highest) * 1.05;
  return (
    <figure className="chart">
      <figcaption>{chart.intro}</figcaption>
      <div className="bars" role="list" style={{ "--goal": chart.goal / top } as React.CSSProperties}>
        {chart.rows.map((r) => (
          <div className={r.value === highest ? "bar highest" : "bar"} role="listitem" key={r.label}>
            <span>{r.label}</span>
            <div className="track"><i style={{ width: `${(r.value / top) * 100}%` }} /></div>
            <b>{r.value} {chart.unit}</b>
          </div>
        ))}
      </div>
      <p className="key">{chart.goalText}</p>
    </figure>
  );
}

function Crowd({ guesses: g, correct }: { guesses: Guesses; correct: Guess }) {
  const total = g.yes + g.no;
  if (total < MIN_GUESSES) return null;
  const yes = Math.round((g.yes / total) * 100);
  return (
    <div className="crowd">
      <p>{correct === "yes" ? 100 - yes : yes}% of {total} guesses on this site were wrong.</p>
      <div className="split" aria-hidden="true"><i className="yes" style={{ flexGrow: g.yes }} /><i className="no" style={{ flexGrow: g.no }} /></div>
      <p className="ends"><span>Yes {yes}%</span><span>No {100 - yes}%</span></p>
    </div>
  );
}

const Texts = ({ items }: { items: string[] }) => items.map((t) => <p key={t}>{t}</p>);
const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");

/** Everything below the guess: the answer, the AI's mistakes, the limits and the sources. Reviewers see it without a guess. */
export function ModelArticle({ model: m, guess, crowd }: { model: Model; guess?: Guess; crowd?: Guesses | null }) {
  const right = guess === m.correct;
  const title = (
    <>
      {guess && (
        <p className="verdict"><span className={right ? "mark right" : "mark"}><Icon name={right ? "check" : "cross"} /></span>
          {right ? `You said ${guess}. You were right.` : `You said ${guess}. Here, the answer is ${m.correct}.`}</p>
      )}
      <h2 className="big" id={guess && "answer"} tabIndex={-1}>{m.answerTitle}</h2>
    </>
  );
  const text = <div className="stack prose"><Texts items={m.answer} /></div>;
  const others = crowd && <Crowd guesses={crowd} correct={m.correct} />;
  return (
    <article>
      <section className="wrap dark space">
        {m.chart
          ? <>{title}<div className="two">{text}<div><Chart chart={m.chart} />{others}</div></div></>
          // Without a chart, the title takes its column, so half of the band is not empty.
          : <div className="two"><div>{title}</div><div>{text}{others}</div></div>}
      </section>
      <section className="wrap space">
        <h2>What the AI got wrong</h2>
        <ul className="mistakes">{m.aiMistakes.map((t) => <li key={t}>{t}</li>)}</ul>
        <div className="note">
          <h3>Who checked it</h3>
          <p>{m.reviewNote}</p>
          {m.videoUrl
            ? <a className="button" href={m.videoUrl}>Watch the video on YouTube<Icon name="arrow" /></a>
            : m.slug === "espresso" && <p>The video is coming soon. The link will be here.</p>}
        </div>
      </section>
      <section className="wrap stage space">
        <div className="two">
          <div className="stack">
            <h2>What this model can’t tell you</h2>
            <ul className="plainlist">{m.limits.map((t) => <li key={t}>{t}</li>)}</ul>
            {m.sections?.map((s) => <div className="stack more" key={s.title}><h3>{s.title}</h3><Texts items={s.text} /></div>)}
          </div>
          <div className="stack">
            <h2>Sources</h2>
            <ul className="sources">
              {m.sources.map((s) => (
                <li key={s.url}><a href={s.url} rel="nofollow noopener">{s.title}</a><p>{s.note}</p><small>{hostOf(s.url)}</small></li>
              ))}
            </ul>
            <div className="stack more">
              <h3>Author and licence</h3>
              <p>{m.authorUrl ? <a href={m.authorUrl} rel="nofollow noopener">{m.author}</a> : m.author}. Licence: {m.license}.</p>
              <p><small>{m.thirdParty}</small></p>
            </div>
          </div>
        </div>
      </section>
    </article>
  );
}
