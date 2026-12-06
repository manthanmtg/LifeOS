import { ObjectId } from "mongodb";
import { z } from "zod";
import { CliErrors } from "../errors";
import {
  conditionFilter,
  contentIdValid,
  projectRecord,
  recordVersion,
  versionFormatValid,
  type ContentRecord,
} from "../version";
import { createContentAdapter, type ContentActionContext } from "./content";

export const WhiteboardVisibilitySchema = z
  .object({ is_public: z.boolean() })
  .strict();

export function createWhiteboardAdapter() {
  const crud = createContentAdapter({
    resource: "whiteboard",
    contentType: "whiteboard_note",
  });
  return {
    ...crud,
    async duplicate(ctx: ContentActionContext) {
      const original = (await crud.get(ctx)).data;
      const payload = original.payload as Record<string, unknown>;
      return crud.create({
        ...ctx,
        body: {
          input: {
            ...payload,
            name: `Copy of ${payload.name}`,
            is_favorite: false,
          },
        },
      });
    },
    async "set-visibility"(ctx: ContentActionContext) {
      if (!ctx.id || !contentIdValid(ctx.id))
        throw CliErrors.invalidInput("A 24-hex record id is required.");
      if (!versionFormatValid(ctx.body?.version))
        throw CliErrors.invalidInput(
          "An observed `version` token is required for updates.",
        );
      const parsed = WhiteboardVisibilitySchema.safeParse(ctx.body?.input);
      if (!parsed.success)
        throw CliErrors.invalidInput("Provide a boolean is_public field.");
      const collection = ctx.db.collection("content");
      const record = (await collection.findOne({
        _id: new ObjectId(ctx.id),
        module_type: "whiteboard_note",
      })) as ContentRecord | null;
      if (!record)
        throw CliErrors.recordNotFound("content", "Record not found.");
      if (recordVersion(record) !== ctx.body?.version)
        throw CliErrors.conflict(
          "The record changed since it was observed. Get the current record and retry.",
        );
      const updated = await collection.findOneAndUpdate(
        conditionFilter(record),
        {
          $set: {
            is_public: parsed.data.is_public,
            updated_at: new Date().toISOString(),
          },
        },
        { returnDocument: "after" },
      );
      if (!updated)
        throw CliErrors.conflict(
          "The record changed since it was observed. Get the current record and retry.",
        );
      return { data: projectRecord(updated as ContentRecord) };
    },
  };
}
