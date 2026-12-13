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
import { Orbit } from "lucide-react";
export default function Obsidian({ data: d, settings }: ThemeProps) {
  return (
    <div className="pf-obsidian-root" data-glow={settings.glow}>
      <header>
        <strong>
          <Orbit aria-hidden />
          {d.name}
        </strong>
        <Navigation data={d} />
        <Available data={d} />
      </header>
      <div className="pf-obsidian-hero">
        <Media
          hero
          src={d.photo || "/portfolio/hero-sculpture.webp"}
          alt={d.photo ? d.name : ""}
        />
        <div>
          <h1>{d.title}</h1>
          <p>{d.intro}</p>
          <Actions data={d} />
        </div>
      </div>
      <Chapters data={d}>
        {(id, label, n) => (
          <>
            <h2 id={id + "-label"}>
              {label}
              <sup> / {n}</sup>
            </h2>
            {id === "projects" ? (
              <div className="pf-obsidian-work">
                {d.projects.map((item, i) => (
                  <article key={i}>
                    {item.image ? (
                      <Media src={item.image} alt={item.alt} />
                    ) : (
                      <small>PROJECT &nbsp;—&nbsp; {number(i)}</small>
                    )}
                    <Project item={item} />
                  </article>
                ))}
              </div>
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
