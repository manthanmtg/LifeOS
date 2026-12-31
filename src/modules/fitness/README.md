# Fitness Module

The Fitness module tracks workouts, standalone weigh-ins, and body composition analysis (BCA) scans. It persists records in the shared `content` collection using the **discriminator pattern** across three private `module_type`s (`fitness_workout`, `fitness_weigh_in`, and `fitness_bca`) and renders as:

- Admin workspace at `/admin/fitness` (`adminOnly: true`, `defaultPublic: false`) with three URL-synced tabs (`dashboard`, `workout`, `health`)
- Admin bento-grid dashboard widget on `/admin`

## Runtime surface

| Surface               | Location                                                            | Notes                                                                                                 |
| --------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Registry entry        | `src/registry.ts`                                                   | `fitness` slug -> primary `contentType: "fitness_workout"`, `adminOnly: true`                         |
| Domain models & Zod   | `src/modules/fitness/model.ts`                                      | Schemas for `fitness_workout`, `fitness_weigh_in`, `fitness_bca`, activities, regions, BCA sections   |
| Date & weight helpers | `src/modules/fitness/history.ts`                                    | `sortWeightHistory()`, `localFitnessDate()`, `fitnessWeek()`, `formatFitnessDate()`                   |
| Record helpers        | `src/modules/fitness/records.ts`                                    | `newestFirst()`, `latestBcaMetric()`, `matchingWorkout()`                                             |
| Admin shell & forms   | `src/modules/fitness/AdminView.tsx`                                 | Tabbed workspace, `WeighInForm`, `If-Match` edits/deletes, attachment download                        |
| Dashboard tab         | `src/modules/fitness/Dashboard.tsx`                                 | Weekly activity, BCA deltas, recent workouts and weight trend                                         |
| Workouts tab          | `src/modules/fitness/Workouts.tsx`, `WorkoutForm.tsx`               | Search/activity filter, repeat-session shortcut, dynamic exercises & sets                             |
| Health Tracker tab    | `src/modules/fitness/Tracker.tsx`, `BcaForm.tsx`                    | Unified weight history, BCA scan list, side-by-side `ScanComparison`, report uploads                  |
| Dashboard widget      | `src/modules/fitness/Widget.tsx`                                    | Weekly workout count + latest workout highlight (`WidgetCard` -> `/admin/fitness`)                    |
| Weight history API    | `src/app/api/fitness/weight-history/route.ts`                       | `GET` unified weight series from `health_profile`, `fitness_weigh_in`, and `fitness_bca`              |
| Content CRUD APIs     | `src/app/api/content/route.ts`, `src/app/api/content/[id]/route.ts` | Admin-only reads, `is_public: false` enforcement, `If-Match` optimistic locking                       |
| Widget summary API    | `src/app/api/widgets/summary/route.ts`                              | Computes Monday–Sunday workout count and latest workout for `fitness_workout`                         |
| CLI adapters          | `src/lib/cli/adapters/fitness.ts`                                   | `fitness`, `fitness.bca`, and `fitness.weigh-ins` resources (`list`/`get`/`create`/`update`/`delete`) |
| Module info copy      | `src/modules/fitness/info.md`                                       | Concise admin UI guide served via `/api/module-info/fitness`                                          |

## Data model

All three payloads use `z.strictObject(...)` in `src/modules/fitness/model.ts` and are registered in `SchemaRegistry` (`src/lib/schemas.ts`). Dates must be valid `YYYY-MM-DD` calendar dates (`z.iso.date()`).

### 1. Workouts (`module_type: "fitness_workout"`)

Validated by `FitnessWorkoutSchema`:

| Field              | Type          | Constraints / Notes                                                                                                    |
| ------------------ | ------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `date`             | `string`      | Required `YYYY-MM-DD`                                                                                                  |
| `activity`         | `enum`        | Required: `strength`, `run`, `cycle`, `walk`, `swim`, `mobility`, `sport`, `other`                                     |
| `title`            | `string`      | Required trimmed string, 1–160 chars (`WorkoutForm` defaults blank titles to the activity label)                       |
| `duration_minutes` | `number?`     | Positive number `<= 1440`                                                                                              |
| `distance_km`      | `number?`     | Positive number `<= 10000`                                                                                             |
| `notes`            | `string?`     | Optional trimmed string, max 2000 chars                                                                                |
| `exercises`        | `Exercise[]?` | Max 50 exercises; each has `name` (1–160 chars) and `sets` (1–50 items of `{ reps: int 1..999, weight_kg?: 0..1000 }`) |

### 2. Weigh-ins (`module_type: "fitness_weigh_in"`)

Validated by `FitnessWeighInSchema`:

| Field       | Type      | Constraints / Notes                     |
| ----------- | --------- | --------------------------------------- |
| `date`      | `string`  | Required `YYYY-MM-DD`                   |
| `weight_kg` | `number`  | Required positive number `<= 1000`      |
| `notes`     | `string?` | Optional trimmed string, max 2000 chars |

### 3. Body composition scans (`module_type: "fitness_bca"`)

Validated by `FitnessBcaSchema`:

| Field group           | Fields / Constraints                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core fields           | `date` (`YYYY-MM-DD`), `weight_kg` (`> 0`, `<= 1000`), `device?` (1–160 chars), `notes?` (max 2000 chars)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `bcaSections` metrics | Optional fields across `"Scan details"` (`height_cm`, `age_years`, `gender`), `"Body composition"` (`body_water_l`, `intracellular_water_l`, `extracellular_water_l`, `ecw_ratio`, `ecw_ratio_recheck`, `protein_kg`, `minerals_kg`, `soft_lean_mass_kg`, `fat_free_mass_kg`, `body_fat_mass_kg`, `skeletal_muscle_mass_kg`, `body_fat_percent`, `body_cell_mass_kg`), `"Indices and measurements"` (`bmi`, `whr`, `abdominal_circumference_cm`, `visceral_fat_level`, `visceral_fat_area_cm2`, `visceral_fat_mass_kg`, `smi`, `ffmi`, `asmi`, `asmi_unit`, `phase_angle_deg`), and `"Device assessment"` (`body_type`, `biological_age_years`, `obesity_degree_percent`, `bmr_kcal`, `tdee_kcal`, `total_score`, `upper_body_balance`, `lower_body_balance`, `target_weight_kg`, `weight_control_kg`, `muscle_control_kg`, `fat_control_kg`) |
| `segments`            | Optional partial record keyed by `right_arm`, `left_arm`, `trunk`, `right_leg`, `left_leg`, each with optional non-negative `lean_kg` and `fat_kg`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `impedance`           | Optional array (max 30 rows) with unique positive `frequency_khz` and optional non-negative resistance per region                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `custom_metrics`      | Optional array (max 60) of `{ label: string (1–160), value: number \| string (1–160), unit?: string (<= 40) }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `attachment`          | Optional nullable `{ filename, content_type, data }`; `filename` (1–160 chars, trimmed, no path separators or control characters, and not `.` or `..`); `content_type` in `application/pdf`, `image/jpeg`, `image/png`, `image/webp`; base64 `data` decoded size `1 B` to `5 MB` (`BCA_ATTACHMENT_MAX_BYTES`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

### Privacy, projection & optimistic locking

```mermaid
flowchart LR
  AdminUI["AdminView (/admin/fitness)"] -->|"GET /api/content?module_type=fitness_bca"| ContentList["/api/content (strips attachment.data)"]
  AdminUI -->|"GET /api/content/[id]"| ContentItem["/api/content/[id] (returns full payload + version)"]
  AdminUI -->|"PUT / DELETE + If-Match: version"| ContentItem
  AdminUI -->|"GET /api/fitness/weight-history"| WeightAPI["/api/fitness/weight-history"]
  WeightAPI -->|"Merges health_profile (self) + fitness_weigh_in + fitness_bca"| DB[("MongoDB content")]
```

- **Admin-only privacy**: `GET /api/content` returns `401` to unauthenticated callers querying any fitness type and omits all `FITNESS_CONTENT_TYPES` from unauthenticated general queries. `POST /api/content` and `PUT /api/content/[id]` reject `is_public: true` with `400`.
- **Attachment projection**: `GET /api/content?module_type=fitness_bca` projects out `payload.attachment.data` so list views receive lightweight `BcaSummary` metadata while full report bytes are fetched on demand via `GET /api/content/[id]`.
- **Optimistic concurrency**: `PUT` and `DELETE` on `/api/content/[id]` require an `If-Match` header equal to `recordVersion(existing)` (`409` on mismatch). Payloads pass through `stripUndefinedDeep()` before storage so digests stay consistent.

## Features

- **Dashboard overview (`Dashboard.tsx`)**: Shows workouts, logged time, and distance for the selected Monday–Sunday week (`TrainingWeek.tsx`), recent workouts, latest weight, latest `body_fat_percent` and `skeletal_muscle_mass_kg` with deltas against the prior scan from the **same device** (`latestBcaMetric()`), quick-add buttons, and a Recharts weight trend (`WeightTrend.tsx`) for 30, 90 or 365 calendar days or all history (default). Each day uses the most recent reading. The low, average and high use those daily readings for the selected range. Select a past day or today to log a workout for that date.
- **Workout logging & repeat (`Workouts.tsx`, `WorkoutForm.tsx`)**: Filter by `activity` or search across workout titles and exercise names (`matchingWorkout()`). Clicking **Repeat** opens `WorkoutForm` prefilled with the previous workout's exercises and sets on today's local date (`localFitnessDate()`).
- **Unified weight history (`Tracker.tsx`, `/api/fitness/weight-history`)**: Combines readings from the earliest `self` profile in **Health** (`health_profile`), standalone `fitness_weigh_in` entries, and `fitness_bca` scans sorted newest-first (`sortWeightHistory()`). The history list (`WeightHistory.tsx`) can be filtered by source. Changes are relative to the previous entry in the filtered list. Weigh-ins can be edited/deleted in place; `health` readings link back to `/admin/health`.
- **BCA scan comparison & reports (`Tracker.tsx`, `BcaForm.tsx`)**: The composition panel (`Composition.tsx`) shows the latest scan. Standard impedance rows default to `5`, `50`, and `250 kHz` with support for custom frequencies, custom metrics, and attached PDF/image reports. `ScanComparison` renders collapsible grouped measurement tables comparing any two scans side by side and warns when compared scans come from different devices. Opening a scan shows an interactive report with a segment map, overview, and grouped measurements. Its **Download PDF** action generates a report from the scan data; the separate attachment download retrieves the original uploaded report.
- **Dashboard widget (`Widget.tsx`)**: Queries `GET /api/widgets/summary?module_type=fitness_workout&date=<YYYY-MM-DD>` and displays the weekly workout count alongside the most recent workout inside `WidgetCard`.

## Usage examples

### HTTP API

Fetch unified weight history across Health, weigh-ins, and BCA scans:

```bash
curl -s http://localhost:3091/api/fitness/weight-history \
  -H 'Cookie: lifeos_token=<admin-jwt>'
```

Log a strength workout. Mutating requests must include an `Origin` or `Referer` whose host matches the server:

```bash
curl -X POST http://localhost:3091/api/content \
  -H 'Content-Type: application/json' \
  -H 'Origin: http://localhost:3091' \
  -H 'Cookie: lifeos_token=<admin-jwt>' \
  -d '{
    "module_type": "fitness_workout",
    "payload": {
      "date": "2026-12-14",
      "activity": "strength",
      "title": "Upper Body Push",
      "duration_minutes": 50,
      "exercises": [
        { "name": "Bench Press", "sets": [{ "reps": 8, "weight_kg": 70 }] }
      ]
    }
  }'
```

### LifeOS CLI

```bash
lifeos list fitness --filter activity strength --filter from 2026-12-01 --filter to 2026-12-31 --format json
lifeos create fitness.weigh-ins --date 2026-12-14 --weight-kg 75.8 --notes "Morning"
lifeos create fitness.bca --help
lifeos create fitness.bca --date 2026-12-05 --weight-kg 76.2 --body-fat-percent 18.4
lifeos describe fitness.bca create --format json
lifeos create fitness.bca --input scan.json --report scan.pdf --format json
lifeos list fitness.bca --filter device "InBody 270" --format json
```
