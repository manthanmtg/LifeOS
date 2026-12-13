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
function Print() {
  return (
    <svg viewBox="0 0 420 490" aria-hidden="true">
      <rect width="420" height="490" fill="#ede6d7" />
      <circle cx="240" cy="182" r="118" fill="currentColor" />
      {Array.from({ length: 85 }, (_, i) => (
        <path
          key={i}
          d={`M-10 ${194 + i * 4} C175 ${90 + i * 7} 190 ${470 + i * 2} 440 ${148 + i * 4.7}`}
          fill="none"
          stroke="#26271e"
          strokeWidth={1 + i * 0.04}
        />
      ))}
    </svg>
  );
}
export default function Signature({ data: d, settings }: ThemeProps) {
  return (
    <div className="pf-signature-root" data-print={settings.print}>
      <header>
        <strong>
          {d.name}
          <i>.</i>
        </strong>
        <Navigation data={d} />
      </header>
      <div className="pf-signature-hero">
        <div>
          <Available data={d} />
          <h1>{d.title}</h1>
          <p>{d.intro}</p>
          <Actions data={d} />
        </div>
        <figure>
          {d.photo ? <Media src={d.photo} alt={d.name} hero /> : <Print />}
        </figure>
      </div>
      <Chapters data={d}>
        {(id, label, n) => (
          <>
            <h2 id={id + "-label"}>
              <small>{n} / </small>
              {label}
            </h2>
            {id === "projects" ? (
              <div>
                {d.projects.map((item, i) => (
                  <article key={i}>
                    <small>№ {number(i)}</small>
                    <div>
                      {item.image && <Media src={item.image} alt={item.alt} />}
                      <Project item={item} />
                    </div>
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
