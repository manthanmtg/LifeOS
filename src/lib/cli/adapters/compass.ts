import { z } from "zod";
import { CliErrors, zodDetails } from "../errors";
import { createContentAdapter, type ContentActionContext } from "./content";

export const CompassMoveSchema = z
  .object({
    status: z.enum(["backlog", "in_progress", "review", "done"]),
  })
  .strict();

export function createCompassAdapter() {
  const crud = createContentAdapter({
    resource: "compass",
    contentType: "compass_task",
  });
  return {
    ...crud,
    async move(ctx: ContentActionContext) {
      const parsed = CompassMoveSchema.safeParse(ctx.body?.input);
      if (!parsed.success)
        throw CliErrors.validationFailed(
          "Invalid board status.",
          zodDetails(parsed.error),
        );
      return crud.update({ ...ctx, body: { ...ctx.body, input: parsed.data } });
    },
  };
}
