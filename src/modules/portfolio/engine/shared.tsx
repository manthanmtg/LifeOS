import Markdown from "react-markdown";
import { ArrowUpRight, ArrowUp, ArrowDownRight } from "lucide-react";
import { labels, link, type Content, type Section } from "./content";
import type { ReactNode } from "react";
export function number(n: number) {
  return String(n + 1).padStart(2, "0");
}
export function Media({
  src,
  alt = "",
  hero = false,
}: {
  src: string;
  alt?: string;
  hero?: boolean;
}) {
  // Owner-hosted media isn't restricted to a Next image domain.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={hero ? "eager" : "lazy"}
      fetchPriority={hero ? "high" : "auto"}
      decoding="async"
    />
  );
}
export function Rich({ text }: { text: string }) {
  return (
    <div data-prose>
      <Markdown
        skipHtml
        disallowedElements={["h1", "h2", "script", "iframe"]}
        unwrapDisallowed
        components={{
          a: ({ href, children }) =>
            link(href) ? (
              <a href={link(href)} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            ) : (
              <>{children}</>
            ),
          img: ({ src, alt }) =>
            typeof src === "string" && /^https?:/i.test(src) ? (
              <Media src={src} alt={alt} />
            ) : null,
        }}
      >
        {text}
      </Markdown>
    </div>
  );
}
export function Navigation({
  data,
  indexed = false,
}: {
  data: Content;
  indexed?: boolean;
}) {
  return data.order.length ? (
    <nav aria-label="Portfolio sections">
      {data.order.map((id, i) => (
        <a key={id} href={"#" + id}>
          {indexed && <small>{number(i)} </small>}
          {labels[id]}
        </a>
      ))}
    </nav>
  ) : null;
}
export function Available({ data }: { data: Content }) {
  return data.available ? (
    <span data-availability>Available for work</span>
  ) : null;
}
export function Actions({ data }: { data: Content }) {
  return data.resume || data.order.includes("contact") ? (
    <div data-actions>
      {data.resume && (
        <a href={data.resume} target="_blank" rel="noopener noreferrer">
          View Résumé <ArrowUpRight aria-hidden size={17} />
        </a>
      )}
      {data.order.includes("contact") && (
        <a href={data.contact[0].url} target="_blank" rel="noopener noreferrer">
          Get in touch <ArrowUpRight aria-hidden size={17} />
        </a>
      )}
    </div>
  ) : null;
}
export function Project({
  item,
  open = false,
}: {
  item: Content["projects"][number];
  open?: boolean;
}) {
  return (
    <div data-project>
      <h3>{item.title}</h3>
      <Rich text={item.summary} />
      {item.study &&
        (open ? (
          <Rich text={item.study} />
        ) : (
          <details>
            <summary>
              Case study <ArrowDownRight aria-hidden size={16} />
            </summary>
            <Rich text={item.study} />
          </details>
        ))}
      {item.url && (
        <a href={item.url} target="_blank" rel="noopener noreferrer">
          Visit project <ArrowUpRight aria-hidden size={16} />
        </a>
      )}
    </div>
  );
}
export function Entries({
  data,
  id,
}: {
  data: Content;
  id: Exclude<Section, "projects">;
}) {
  switch (id) {
    case "about":
      return <Rich text={data.about} />;
    case "experience":
      return (
        <div data-jobs>
          {data.experience.map((item, i) => (
            <article key={i}>
              <small>{item.period}</small>
              <div>
                <h3>{item.title}</h3>
                <Rich text={item.summary} />
              </div>
            </article>
          ))}
        </div>
      );
    case "skills":
      return (
        <ul data-skills>
          {data.skills.map((skill, i) => (
            <li key={i}>{skill}</li>
          ))}
        </ul>
      );
    case "highlights":
      return (
        <div data-stats>
          {data.highlights.map((item, i) => (
            <div key={i}>
              <strong>{item.title}</strong>
              <Rich text={item.summary} />
            </div>
          ))}
        </div>
      );
    case "contact":
      return (
        <div data-links>
          {data.contact.map((item, i) => (
            <a
              key={i}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {item.platform} <ArrowUpRight aria-hidden />
            </a>
          ))}
        </div>
      );
  }
}
export function Chapters({
  data,
  children,
}: {
  data: Content;
  children: (id: Section, label: string, index: string) => ReactNode;
}) {
  return data.order.map((id, i) => (
    <section key={id} id={id} aria-labelledby={id + "-label"}>
      {children(id, labels[id], number(i))}
    </section>
  ));
}
export function End({ data }: { data: Content }) {
  return (
    <footer>
      <strong>© {data.name}</strong>
      {data.modules.map((m) => (
        <a
          key={m.slug}
          href={"/" + m.slug}
          target="_blank"
          rel="noopener noreferrer"
        >
          {m.name}
        </a>
      ))}
      <a href="/admin/login" target="_blank" rel="noopener noreferrer">
        Admin
      </a>
      <a href="#top">
        Back to top <ArrowUp aria-hidden size={15} />
      </a>
    </footer>
  );
}
