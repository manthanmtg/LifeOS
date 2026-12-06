import { createContentAdapter, type ContentActionContext } from "./content";

export function createBlogAdapter() {
  const crud = createContentAdapter({
    resource: "blog",
    contentType: "blog_post",
    publicOnCreate: true,
  });

  async function update(ctx: ContentActionContext) {
    const input = ctx.body?.input;
    if (input?.status !== "published") return crud.update(ctx);
    const current = (await crud.get(ctx)).data.payload as Record<
      string,
      unknown
    >;
    return crud.update({
      ...ctx,
      body: {
        ...ctx.body,
        input: {
          ...input,
          published_at:
            input.published_at ??
            current.published_at ??
            new Date().toISOString(),
        },
      },
    });
  }

  return {
    ...crud,
    create(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (input?.status !== "published" || input.published_at)
        return crud.create(ctx);
      return crud.create({
        ...ctx,
        body: {
          ...ctx.body,
          input: { ...input, published_at: new Date().toISOString() },
        },
      });
    },
    update,
    publish(ctx: ContentActionContext) {
      return update({
        ...ctx,
        body: { ...ctx.body, input: { status: "published" } },
      });
    },
    unpublish(ctx: ContentActionContext) {
      return update({
        ...ctx,
        body: { ...ctx.body, input: { status: "archived" } },
      });
    },
  };
}
