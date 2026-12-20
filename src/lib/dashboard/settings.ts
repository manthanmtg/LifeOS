import { z } from "zod";

const key = z.string().regex(/^[a-z][a-z0-9-]{0,59}$/);
const order = z
  .array(key)
  .max(80)
  .refine((items) => new Set(items).size === items.length);
export const DashboardSettingsSchema = z.object({
  name: z.string().trim().max(40),
  views: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(32),
        items: order,
        mobile: order,
        sizes: z.record(key, z.enum(["small", "medium", "large", "wide"])),
        headings: z.record(key, z.string().trim().max(50)),
      }),
    )
    .min(1)
    .max(12)
    .refine(
      (views) =>
        new Set(views.map((v) => v.name.toLowerCase())).size === views.length,
    ),
});
export type DashboardSettings = z.infer<typeof DashboardSettingsSchema>;
export type View = DashboardSettings["views"][number];
