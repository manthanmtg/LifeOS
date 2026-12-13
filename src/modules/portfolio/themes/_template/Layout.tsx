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
} from "../../engine/shared";
export default function Starter({ data }: ThemeProps) {
  return (
    <div className="pf-starter-root">
      <header>
        <strong>{data.name}</strong>
        <Navigation data={data} />
      </header>
      <Available data={data} />
      {data.photo && <Media src={data.photo} alt={data.name} hero />}
      <h1>{data.title}</h1>
      <p>{data.intro}</p>
      <Actions data={data} />
      <Chapters data={data}>
        {(id, label) => (
          <>
            <h2 id={id + "-label"}>{label}</h2>
            {id === "projects" ? (
              data.projects.map((item, i) => (
                <article key={i}>
                  {item.image && <Media src={item.image} alt={item.alt} />}
                  <Project item={item} />
                </article>
              ))
            ) : (
              <Entries id={id} data={data} />
            )}
          </>
        )}
      </Chapters>
      <End data={data} />
    </div>
  );
}
