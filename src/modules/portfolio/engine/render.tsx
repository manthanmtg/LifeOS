import type { Layout, Selection } from "./contract";
import type { Content } from "./content";
import { fallback, installed } from "./registry";
import { initial, resolve } from "./state";
import base from "./base.module.css";
import Instrumentation from "./Instrumentation";
export function compose(
  layout: Layout,
  data: Content,
  selection: Selection,
  preview = false,
) {
  const { settings, id } = selection;
  return (
    <main
      id="top"
      data-portfolio={id}
      className={base.page}
      data-mode={settings.appearance}
      data-motion={settings.motion}
    >
      <link
        rel="stylesheet"
        precedence="portfolio"
        href={`/portfolio/${id}.css?v=${selection.version}`}
      />
      {!preview && <Instrumentation />}
      {layout({
        data: {
          ...data,
          order: selection.order.filter((section) =>
            data.order.includes(section),
          ),
        },
        settings,
      })}
    </main>
  );
}
export async function renderTheme(
  data: Content,
  value: unknown,
  preview = false,
) {
  const selection = resolve(value);
  try {
    const { default: layout } = await (
      installed(selection.id) ?? fallback
    ).load();
    return compose(layout, data, selection, preview);
  } catch {
    console.error("Portfolio theme failed", selection.id);
    const { default: layout } = await fallback.load();
    return compose(
      layout,
      data,
      { ...initial(), order: selection.order },
      preview,
    );
  }
}
