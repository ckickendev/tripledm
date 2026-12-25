import type { Model } from "../shared/model.ts";

function Chart({ chart }: { chart: NonNullable<Model["chart"]> }) {
  const top = Math.max(chart.goal, ...chart.rows.map((r) => r.value)) * 1.12;
  return (
    <>
      <p className="gap">{chart.intro}</p>
      <div className="bars" role="list" style={{ "--goal": `${(chart.goal / top) * 100}%` } as React.CSSProperties}>
        {chart.rows.map((r) => (
          <div className="bar" role="listitem" key={r.label}>
            <span>{r.label}</span>
            <div className="track"><i style={{ width: `${(r.value / top) * 100}%` }} /></div>
            <span>{r.value} {chart.unit}</span>
          </div>
        ))}
      </div>
      <p className="key">{chart.goalText}</p>
    </>
  );
}

const Texts = ({ items }: { items: string[] }) => items.map((t) => <p key={t}>{t}</p>);

/** Everything below the guess: the answer, the AI's mistakes, the limits and the sources. */
export function ModelArticle({ model: m, verdict, crowd }: { model: Model; verdict?: string; crowd?: string }) {
  return (
    <>
      <section className="wrap dark space">
        {verdict && <p className="verdict">{verdict}</p>}
        <h2 id="answer" tabIndex={-1}>{m.answerTitle}</h2>
        {crowd && <p className="crowd">{crowd}</p>}
        {m.chart && <Chart chart={m.chart} />}
        <div className="stack gap"><Texts items={m.answer} /></div>
      </section>
      <section className="wrap stage space">
        <div className="two">
          <div className="stack"><h2>What the AI got wrong</h2><Texts items={m.aiMistakes} /></div>
          <div className="stack">
            <h2>Who checked it</h2>
            <p>{m.reviewNote}</p>
            {m.videoUrl
              ? <a className="button" href={m.videoUrl}>Watch the video on YouTube</a>
              : m.slug === "espresso" && <p><strong>The video is coming soon.</strong> The link will be here.</p>}
          </div>
        </div>
      </section>
      <section className="wrap space">
        <div className="two">
          <div className="stack">
            <h2>What this model can’t tell you</h2>
            <ul>{m.limits.map((t) => <li key={t}>{t}</li>)}</ul>
            {m.sections?.map((s) => <div className="stack" key={s.title}><h2 className="gap">{s.title}</h2><Texts items={s.text} /></div>)}
          </div>
          <div className="stack">
            <h2>Sources</h2>
            <dl>
              {m.sources.map((s) => (
                <div key={s.url}><dt><a href={s.url} rel="nofollow noopener">{s.title}</a></dt><dd>{s.note}</dd></div>
              ))}
            </dl>
            <h2>Author and licence</h2>
            <p>{m.authorUrl ? <a href={m.authorUrl} rel="nofollow noopener">{m.author}</a> : m.author}. Licence: {m.license}.</p>
            <p>{m.thirdParty}</p>
          </div>
        </div>
      </section>
    </>
  );
}
