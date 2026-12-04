import { ASK, BUDGET, CHOICES, SCENES } from "./content";

/** The three scenes' words and their small piece of real Minnly. Shared by the scroll film and the still version. */
export function SceneOnce() {
  return (
    <>
      <h2 className="scene-word">{SCENES.once.word}</h2>
      <p className="scene-line">{SCENES.once.line}</p>
      <dl className="scene-ui scene-rows">
        {BUDGET.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
    </>
  );
}

export function SceneDay() {
  return (
    <>
      <h2 className="scene-word">{SCENES.day.word}</h2>
      <p className="scene-line">{SCENES.day.line}</p>
      <div className="scene-ui">
        <p className="scene-ask">&ldquo;{ASK}&rdquo;</p>
        <dl className="scene-rows">
          <div><dt>Friday 14 March</dt><dd>$20 to Tolu</dd></div>
          <div className="scene-sent"><dt>Link sent</dt><dd>Waiting to be opened</dd></div>
        </dl>
      </div>
    </>
  );
}

export function SceneChoice() {
  return (
    <>
      <h2 className="scene-word">{SCENES.choice.word}</h2>
      <p className="scene-line">{SCENES.choice.line}</p>
      <ol className="scene-ui choice-list">
        {CHOICES.map((c) => <li className="choice-line" key={c}><span className="choice-dot" aria-hidden="true" />{c}</li>)}
      </ol>
    </>
  );
}
