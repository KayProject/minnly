import { StartCta } from "./Cta";
import { SceneChoice, SceneDay, SceneOnce } from "./Scenes";
import { HERO, LIGHT } from "./content";

/** Reduced-motion version: the hero and the three scenes as still sections. */
export function StillFilm() {
  return (
    <div className="still-film">
      <section className="still still-hero">
        <img src="/gift/closed.webp" alt="" width={1000} height={1000} />
        <div className="still-copy">
          <h1 className="hero-q">{HERO}</h1>
          <p>Set a budget once.</p>
          <StartCta />
        </div>
      </section>
      <section className="still"><div className="still-copy"><SceneOnce /></div></section>
      <section className="still"><div className="still-copy"><SceneDay /></div></section>
      <section className="still">
        <img src="/gift/open.webp" alt="" width={1000} height={1000} />
        <div className="still-copy"><SceneChoice /></div>
      </section>
      <section className="light light-still" aria-label="What Minnly does">
        <div className="light-body">
          <p className="light-text">{LIGHT}</p>
          <div className="light-cta"><StartCta /></div>
        </div>
      </section>
    </div>
  );
}
