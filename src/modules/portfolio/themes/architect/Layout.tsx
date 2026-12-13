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
import { Box } from "lucide-react";
function Diagram() {
  return (
    <svg viewBox="0 0 440 400" fill="none" stroke="currentColor" aria-hidden>
      <path
        d="M40 116V298L220 390L400 298V116M220 200V390M220 10V302"
        strokeDasharray="4 6"
      />
      {[170, 95, 20].map((y, i) => (
        <g key={y} transform={`translate(40 ${y})`}>
          <path d="M0 96 180 4 360 96 180 188Z" fill="var(--paper)" />
          <path
            d="M0 96 180 4 360 96 180 188Z"
            fill="currentColor"
            fillOpacity={0.05 + i * 0.055}
          />
          <path d="M0 96v18l180 92 180-92V96L180 188Z" fill="var(--paper)" />
          <path d="M180 188V206L360 114V96Z" fill="currentColor" />
          {Array.from({ length: 11 }, (_, j) => (
            <path
              key={j}
              d={`M${15 + j * 15} ${96 - (23 / 3) * (j + 1)}l180 92m-180 ${(23 / 3) * (j + 1) * 2 - 92}l180 -92`}
              opacity=".5"
              strokeWidth=".65"
            />
          ))}
        </g>
      ))}
    </svg>
  );
}
export default function Architect({ data: d, settings }: ThemeProps) {
  return (
    <div className="pf-architect-root" data-grid={settings.grid}>
      <aside>
        <strong>
          <Box aria-hidden />
          {d.name}
        </strong>
        <Navigation data={d} indexed />
        <Available data={d} />
      </aside>
      <div>
        <div className="pf-architect-hero">
          <div>
            <h1>{d.title}</h1>
            <p>{d.intro}</p>
            <Actions data={d} />
          </div>
          <figure>
            {d.photo ? <Media src={d.photo} alt={d.name} hero /> : <Diagram />}
          </figure>
        </div>
        <Chapters data={d}>
          {(id, label, n) => (
            <>
              <h2 id={id + "-label"}>
                <small>[ {n} ]</small> {label}
              </h2>
              {id === "projects" ? (
                d.projects.map((item, i) => (
                  <article key={i}>
                    <small>SYS / {number(i)}</small>
                    <Project item={item} />
                    {item.image && <Media src={item.image} alt={item.alt} />}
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
    </div>
  );
}
