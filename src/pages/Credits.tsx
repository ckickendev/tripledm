import three from "../licenses/Three.js-MIT.txt?raw";
import visualize from "../licenses/Visualize-MIT.txt?raw";

const FONTS = [
  ["Archivo", "Copyright 2020 The Archivo Project Authors", "Archivo"],
  ["Manrope", "Copyright 2018 The Manrope Project Authors", "Manrope"],
  ["IBM Plex Mono", "Copyright © 2017 IBM Corp. with Reserved Font Name “Plex”", "IBMPlexMono"],
  ["Instrument Serif", "Copyright 2022 The Instrument Serif Project Authors", "InstrumentSerif"],
  ["Ballet", "Copyright 2020 The Ballet Project Authors", "Ballet"],
];

export function Credits() {
  return (
    <>
      <title>Credits | TRIPLEDM</title>
      <section className="wrap stage pagetop">
        <h1>Credits and licences</h1>
        <p>Each model from this channel is one HTML file. It includes the open source work below. The people who made these tools and fonts did not make or check this site. Models from viewers list their own licences on their pages.</p>
      </section>
      <section className="wrap space stack prose">
        <h2>Visualize</h2>
        <p>The models from this channel were made with <a href="https://github.com/Aaryan1524/Visualize">Visualize</a>, a skill for AI agents by Aaryan. The model files contain its viewer code.</p>
        <details><summary>Read the licence</summary><pre>{visualize}</pre></details>
        <h2 className="gap">Three.js</h2>
        <p><a href="https://threejs.org/">Three.js</a> draws the 3D scene.</p>
        <details><summary>Read the licence</summary><pre>{three}</pre></details>
        <h2 className="gap">Fonts</h2>
        <p>This site uses Archivo and Manrope. Manrope and the other fonts are inside the models. All of them use the SIL Open Font License 1.1.</p>
        <ul className="plainlist">{FONTS.map(([name, notice, file]) => <li key={name}>{name}. {notice}. <a href={`/licenses/${file}-OFL.txt`}>Full licence</a></li>)}</ul>
      </section>
    </>
  );
}
