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
import { Shapes, ArrowDownRight } from "lucide-react";
export default function Bento({ data: d, settings }: ThemeProps) {
  return (
    <div className="pf-bento-root" data-tiles={settings.tiles}>
      <header>
        <strong>
          <Shapes aria-hidden />
          {d.name}
        </strong>
        <Available data={d} />
      </header>
      <div className="pf-bento-tiles">
        <div>
          <h1>{d.title}</h1>
          <Actions data={d} />
        </div>
        <figure>
          {d.photo ? (
            <Media hero src={d.photo} alt={d.name} />
          ) : (
            <svg viewBox="0 0 300 300" aria-hidden>
              {Array.from({ length: 18 }, (_, i) => (
                <ellipse
                  key={i}
                  cx="150"
                  cy="150"
                  rx="122"
                  ry="54"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="6"
                  transform={`rotate(${i * 10} 150 150)`}
                />
              ))}
            </svg>
          )}
        </figure>
        {d.intro && <p>{d.intro}</p>}
        {d.order.length > 0 && (
          <aside>
            <ArrowDownRight size={36} aria-hidden />
            <Navigation data={d} />
          </aside>
        )}
      </div>
      <Chapters data={d}>
        {(id, label) => (
          <>
            <h2 id={id + "-label"}>{label}</h2>
            {id === "projects" ? (
              <div className="pf-bento-work">
                {d.projects.map((item, i) => (
                  <article key={i}>
                    {item.image ? (
                      <Media src={item.image} alt={item.alt} />
                    ) : (
                      <b>{number(i)}</b>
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
