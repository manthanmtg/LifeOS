import type { ThemeProps } from "../../engine/contract";
import {
  Actions,
  Available,
  Chapters,
  End,
  Entries,
  Media,
  Navigation,
  Project,
  number,
} from "../../engine/shared";
export default function Editorial({ data: d, settings }: ThemeProps) {
  return (
    <div className="pf-editorial-root" data-ink={settings.ink}>
      <header>
        <small>Personal edition</small>
        <Available data={d} />
      </header>
      <div className="pf-editorial-mast">{d.name}</div>
      <Navigation data={d} />
      <div className="pf-editorial-cover">
        <figure>
          <Media
            hero
            src={d.photo || "/portfolio/range.webp"}
            alt={d.photo ? d.name : ""}
          />
          <figcaption>
            Fig. 01 &nbsp; / &nbsp; {d.photo ? d.name : "Still landscape"}
          </figcaption>
        </figure>
        <div>
          <small>In profile</small>
          <h1>{d.title}</h1>
          <p>{d.intro}</p>
          <Actions data={d} />
        </div>
      </div>
      <Chapters data={d}>
        {(id, label, n) => (
          <>
            <h2 id={id + "-label"}>
              <em>{n}.</em> {label}
            </h2>
            {id === "projects" ? (
              d.projects.map((item, i) => (
                <article key={i}>
                  <aside>
                    <small>Story {number(i)}</small>
                    {item.image && <Media src={item.image} alt={item.alt} />}
                  </aside>
                  <Project item={item} open />
                </article>
              ))
            ) : (
              <Entries id={id} data={d} />
            )}
          </>
        )}
      </Chapters>
      <End data={d} />
    </div>
  );
}
