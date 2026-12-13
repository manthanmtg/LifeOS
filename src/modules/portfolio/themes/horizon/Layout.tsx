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
import { Sunset } from "lucide-react";
export default function Horizon({ data: d, settings }: ThemeProps) {
  return (
    <div className="pf-horizon-root" data-landscape={settings.landscape}>
      <div className="pf-horizon-sky">
        <header>
          <strong>
            {d.photo ? (
              <Media src={d.photo} alt="" hero />
            ) : (
              <Sunset aria-hidden />
            )}
            {d.name}
          </strong>
          <Available data={d} />
        </header>
        <div>
          <h1>{d.title}</h1>
          <p>{d.intro}</p>
          <Actions data={d} />
        </div>
        <Navigation data={d} indexed />
      </div>
      <Chapters data={d}>
        {(id, label, n) => (
          <>
            <h2 id={id + "-label"}>
              <small>Chapter {n}</small>
              {label}
            </h2>
            {id === "projects" ? (
              d.projects.map((item, i) => (
                <article key={i}>
                  {item.image ? (
                    <Media src={item.image} alt={item.alt} />
                  ) : (
                    <span aria-hidden>{number(i)}</span>
                  )}
                  <Project item={item} />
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
