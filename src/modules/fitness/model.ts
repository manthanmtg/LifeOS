import { z } from "zod";

export const FITNESS_WORKOUT = "fitness_workout";
export const FITNESS_WEIGH_IN = "fitness_weigh_in";
export const FITNESS_BCA = "fitness_bca";
export const FITNESS_CONTENT_TYPES = [
  FITNESS_WORKOUT,
  FITNESS_WEIGH_IN,
  FITNESS_BCA,
] as const;

export function isFitnessContent(type: string) {
  return FITNESS_CONTENT_TYPES.some((fitnessType) => fitnessType === type);
}

export const activities = {
  strength: "Strength",
  run: "Running",
  cycle: "Cycling",
  walk: "Walking",
  swim: "Swimming",
  mobility: "Mobility",
  sport: "Sport",
  other: "Other",
} as const;

const activityKeys = Object.keys(activities) as (keyof typeof activities)[];

const date = z.iso.date();
const notes = z.string().trim().max(2000).optional();
const positive = z.number().positive();
const nonnegative = z.number().nonnegative();
const weight = positive.max(1000);
const shortText = z.string().trim().min(1).max(160);

export const FitnessWeighInSchema = z.strictObject({
  date,
  weight_kg: weight,
  notes,
});

const SetSchema = z.strictObject({
  reps: z.number().int().positive().max(999),
  weight_kg: nonnegative.max(1000).optional(),
});
const ExerciseSchema = z.strictObject({
  name: shortText,
  sets: z.array(SetSchema).min(1).max(50),
});

export const FitnessWorkoutSchema = z.strictObject({
  date,
  activity: z.enum(activityKeys),
  title: shortText,
  duration_minutes: positive.max(1440).optional(),
  distance_km: positive.max(10_000).optional(),
  notes,
  exercises: z.array(ExerciseSchema).max(50).optional(),
});

export const regions = {
  right_arm: "Right arm",
  left_arm: "Left arm",
  trunk: "Trunk",
  right_leg: "Right leg",
  left_leg: "Left leg",
} as const;
export const regionKeys = Object.keys(regions) as (keyof typeof regions)[];

const SegmentSchema = z.strictObject({
  lean_kg: nonnegative.optional(),
  fat_kg: nonnegative.optional(),
});

const impedanceRow = z.strictObject({
  frequency_khz: positive,
  right_arm: nonnegative.optional(),
  left_arm: nonnegative.optional(),
  trunk: nonnegative.optional(),
  right_leg: nonnegative.optional(),
  left_leg: nonnegative.optional(),
});

const metric = (label: string, unit: string, schema = nonnegative) => ({
  label,
  unit,
  schema: schema.optional(),
});

const textMetric = (label: string) => ({
  label,
  unit: "",
  schema: shortText.optional(),
});

export const bcaSections = {
  "Scan details": {
    height_cm: metric("Height", "cm", positive),
    age_years: metric("Age", "years"),
    gender: textMetric("Gender"),
  },
  "Body composition": {
    body_water_l: metric("Body water", "L"),
    intracellular_water_l: metric("Intracellular water", "L"),
    extracellular_water_l: metric("Extracellular water", "L"),
    ecw_ratio: metric("ECW ratio", ""),
    ecw_ratio_recheck: metric("ECW ratio (recheck)", ""),
    protein_kg: metric("Protein", "kg"),
    minerals_kg: metric("Minerals", "kg"),
    soft_lean_mass_kg: metric("Soft lean mass", "kg"),
    fat_free_mass_kg: metric("Fat-free mass", "kg"),
    body_fat_mass_kg: metric("Body fat mass", "kg"),
    skeletal_muscle_mass_kg: metric("Skeletal muscle mass (SMM)", "kg"),
    body_fat_percent: metric("Body fat (PBF)", "%"),
    body_cell_mass_kg: metric("Body cell mass", "kg"),
  },
  "Indices and measurements": {
    bmi: metric("BMI", ""),
    whr: metric("Waist-to-hip ratio (WHR)", ""),
    abdominal_circumference_cm: metric("Abdominal circumference", "cm"),
    visceral_fat_level: metric("Visceral fat level", ""),
    visceral_fat_area_cm2: metric("Visceral fat area", "cm²"),
    visceral_fat_mass_kg: metric("Visceral fat mass", "kg"),
    smi: metric("SMI", "kg/m²"),
    ffmi: metric("FFMI", "kg/m²"),
    asmi: metric("ASMI", ""),
    asmi_unit: textMetric("ASMI unit"),
    phase_angle_deg: metric("Phase angle", "°"),
  },
  "Device assessment": {
    body_type: textMetric("Body type"),
    biological_age_years: metric("Biological age", "years"),
    obesity_degree_percent: metric("Obesity degree", "%"),
    bmr_kcal: metric("Basal metabolic rate (BMR)", "kcal"),
    tdee_kcal: metric("Total daily energy expenditure (TDEE)", "kcal"),
    total_score: metric("Total score", ""),
    upper_body_balance: textMetric("Upper body balance"),
    lower_body_balance: textMetric("Lower body balance"),
    target_weight_kg: metric("Target weight", "kg"),
    weight_control_kg: metric("Weight control", "kg", z.number()),
    muscle_control_kg: metric("Muscle control", "kg", z.number()),
    fat_control_kg: metric("Fat control", "kg", z.number()),
  },
};

const bcaMetrics = {
  ...bcaSections["Scan details"],
  ...bcaSections["Body composition"],
  ...bcaSections["Indices and measurements"],
  ...bcaSections["Device assessment"],
};

const bcaShape = Object.fromEntries(
  Object.entries(bcaMetrics).map(([key, field]) => [key, field.schema]),
) as { [K in keyof typeof bcaMetrics]: (typeof bcaMetrics)[K]["schema"] };

export const bcaAttachmentTypes = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export const BCA_ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;

const attachment = z
  .strictObject({
    filename: shortText
      .refine(
        (filename) => filename !== "." && filename !== "..",
        "Filename cannot be '.' or '..'",
      )
      .refine(
        (filename) => !/[\\/\u0000-\u001F\u007F]/.test(filename),
        "Filename cannot contain path separators or control characters",
      ),
    content_type: z.enum(bcaAttachmentTypes),
    data: z
      .string()
      .max(4 * Math.ceil(BCA_ATTACHMENT_MAX_BYTES / 3))
      .base64(),
  })
  .refine(({ data }) => {
    const padding = data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0;
    const bytes = (data.length * 3) / 4 - padding;
    return bytes > 0 && bytes <= BCA_ATTACHMENT_MAX_BYTES;
  }, "Report must be between 1 byte and 5 MB");

export const FitnessBcaSchema = z.strictObject({
  date,
  weight_kg: weight,
  device: shortText.optional(),
  notes,
  ...bcaShape,
  segments: z.partialRecord(z.enum(regionKeys), SegmentSchema).optional(),
  impedance: z
    .array(impedanceRow)
    .max(30)
    .refine(
      (rows) =>
        new Set(rows.map(({ frequency_khz }) => frequency_khz)).size ===
        rows.length,
      "Each impedance frequency must appear once",
    )
    .optional(),
  custom_metrics: z
    .array(
      z.strictObject({
        label: shortText,
        value: z.union([z.number(), shortText]),
        unit: z.string().trim().max(40).optional(),
      }),
    )
    .max(60)
    .optional(),
  attachment: attachment.nullable().optional(),
});

export type Workout = z.infer<typeof FitnessWorkoutSchema>;
export type WeighIn = z.infer<typeof FitnessWeighInSchema>;
export type Bca = z.infer<typeof FitnessBcaSchema>;
export type BcaAttachment = z.infer<typeof attachment>;
export type BcaSummary = Omit<Bca, "attachment"> & {
  attachment?: Omit<BcaAttachment, "data"> | null;
};
