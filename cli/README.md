# lifeos

Command line client for the LifeOS personal-access-token API (`/api/cli/v1`).

## Install

**From a running server** (Settings → CLI also shows these commands) — the
wheel ships with the app, so nothing external is involved. Note pipx requires
the URL to end in `.whl`, so it targets the served asset directly:

```sh
pipx install https://lifeos.example/cli/lifeos-1.1.0a1-py3-none-any.whl
```

`/api/cli/wheel` is a redirect entrypoint for curl-based flows (it always
points at the current build):

```sh
curl -fsSL https://lifeos.example/api/cli/wheel -o lifeos.whl
```

Check it against the published checksum first, if you like:

```sh
curl -fsSL https://lifeos.example/api/cli/install-info | python3 -m json.tool
```

**Development** (from the repository):

```sh
python3.11 -m venv .venv
pip install --editable '.[dev]'
```

**Releasing a new client version** — rebuild and refresh the app-served
artifacts, then commit them:

```sh
cd cli && python -m build && cp dist/* ../public/cli/
```

A test pins `public/cli/` against `cli/pyproject.toml`, so a version bump
without a refreshed artifact fails CI instead of serving a stale wheel.

Wheels are built in CI from a release tag, verified in an empty environment and published with recorded checksums. No installer service is required.

## Requirements

- Python 3.11+
- A LifeOS server with the CLI feature enabled (on by default; set `LIFEOS_CLI_ENABLED=false` to disable)
- An OS credential store (keyring) where available. Machines without one
  fall back to a `chmod 600` local credential file automatically; there is
  no scenario that requires printing a token to save it. Headless CI can
  also use environment variables directly.

## Create a token

1. Open the LifeOS admin **Settings → CLI** tab.
2. Name the token (for example `backup-cron`), choose **Read-only** or
   **Read/write** (write also includes read) and a lifetime (30 or 90 days).
3. Copy the token when it is shown once — it cannot be displayed again.

You can keep up to 10 named tokens at once — one per cron job, laptop or
script — and rotate, revoke or delete each independently. Revoking
invalidates only that token; the others keep working. A token's row stays
visible (as `revoked`) after revocation so you can audit it, and deleting
the row frees its slot. `lifeos auth status` shows which named token each
profile is using.

One thing to know: tokens bind to the installation, not to you — every
token can do whatever its mode allows against the same data.

Revoking or rotating a token immediately invalidates every copy of it,
including terminals and CI jobs that hold it.

## Sign in

```sh
lifeos auth login --server https://lifeos.example
lifeos auth status
```

Login prompts with echo disabled and validates the token against `GET /api/cli/v1/session` before saving. For headless use, set both variables from your job's secret store:

```sh
export LIFEOS_SERVER=https://lifeos.example
export LIFEOS_TOKEN=lifeos_pat_...
```

Never pass a token as a command-line argument. `auth login --token-stdin` accepts one line from an explicitly chosen pipe.

**Browser device approval** (`auth login --browser`, same machine): the CLI opens `<server>/admin/cli/link`; you click Approve and a fresh named token is delivered over loopback — never displayed.

**Device login** (`auth login --device`, any machine): for cloud boxes where the browser runs elsewhere. The CLI shows a short code (`ABC-123`), you open `<server>/admin/cli/device`, enter it, pick name/mode/lifetime, and Approve — the CLI polls over HTTPS and receives its own credential. Deny stops the CLI cleanly. The code expires after 10 minutes.

**Where the credential is stored:** the OS keyring when available. Machines without a working keyring fall back to a permissions-restricted local file (`credentials.json`, `chmod 600`, under the lifeos config directory) — `auth status` shows the layer in use (`source: keyring` or `file`), and `lifeos auth logout` removes from both. The token is never displayed on screen in any path.

## Walkthrough

```sh
lifeos modules --format json
lifeos describe expenses
lifeos create expenses --amount 180 --currency INR --description "Lunch" --category Food --date 2026-12-05
lifeos list expenses --filter from 2026-12-01 --filter to 2027-01-01 --format json
lifeos get expenses "$expense_id"
lifeos update expenses "$expense_id" --category Dining --version "$version"
lifeos delete expenses "$expense_id" --version "$version" --yes
```

## Using the CLI as an automation or agent

The CLI is designed to be driven by scripts and AI agents, not just humans.
Follow this order and nothing requires reading source code:

1. **Install** — `pipx install https://<server>/cli/lifeos-<version>-py3-none-any.whl`
   (pipx requires the `.whl` extension, so target the asset directly), or read
   `GET /api/cli/install-info` for the version, checksum and exact commands.
2. **Discover before acting** — `lifeos modules` shows every module's
   status (`available` / `planned`) and `lifeos describe RESOURCE [ACTION]`
   shows the method, required flags (`--version`, `--parent-id`), declared
   filters, JSON Schema of the input and examples. `GET /api/cli/v1/capabilities`
   returns the same contract as one machine-readable document.
3. **Always use `--format json`** — success envelopes go to stdout, error
   envelopes to stderr with empty stdout. Never parse the human tables.
4. **Branch on exit codes** — 0 success (empty results are success), 2 bad
   input or unknown name (the `hint` carries closest-name suggestions),
   3 token, 4 scope/module, 5 not found, 6 conflict, 7 planned/ineligible,
   8 server disabled or incompatible, 9 transport/5xx, 130 interrupt. A
   rejected operation (exit 7) is different from a failed write (exit 6).
5. **Handle writes safely** — updates and deletes need the observed
   `version` token: `get` the record, then pass `--version` (or embed a
   `version` key in `--input`). On exit 6, re-read and retry — never repeat
   the mutation blindly. On a transport failure during a write, the CLI says
   _"The server may have saved this change"_: list or get before repeating.
   POSTs are never auto-retried; idempotent reads retry twice with backoff
   on 429/502/503/504.
6. **Headless rules** — when stdin or stdout is redirected, `--version` (or a
   `version` key in `--input`) is mandatory for versioned mutations and
   `--yes` is mandatory for destructive commands. Confirmation prompts can
   never substitute for a write-capable token.
7. **Authenticate from the environment** — set both `LIFEOS_SERVER` and
   `LIFEOS_TOKEN` from your secret store; they must agree on the origin or
   the client refuses to send. Tokens come from Settings → CLI; rotation
   invalidates every copy immediately.

## Grammar

- `lifeos auth login|status|logout`
- `lifeos modules`
- `lifeos describe RESOURCE [ACTION]`
- `lifeos list RESOURCE [--filter KEY VALUE ...] [--limit N] [--cursor C]`
- `lifeos get RESOURCE ID`
- `lifeos create|update|delete RESOURCE [ID]` — typed flags for all editable LifeOS modules (`expenses`, `binge`, `fitness`, `fitness.bca`, `fitness.weigh-ins`, `wishlist`, `wishlist.items`, `rain-tracker`, `rain-tracker.entries`, `bookshelf`, `health`, `whiteboard`, `compass`, `journal`, `ideas`, `reading`, `todo`, `people`, `blog`, `maintenance`, `crop-history`, `portfolio`, `recurring-expenses`, `expense-spaces`, `expense-spaces.entries`, `emi-tracker`, `lending`, `analytics`, `shopping-list`, `ai-usage`, `vehicle`, `slides`, `bills`, `bills.folders`, `warranty`), or `--input FILE|-` with a JSON object for any resource
- `lifeos run RESOURCE ACTION [ID]` — named actions, including eligibility reasons
- `lifeos fuzzy` — interactive command finder (see below)
- `lifeos tui` — interactive full-screen app (see below)

Updates and deletes use the observed `version` token. Interactive sessions fetch and confirm it; headless scripts must pass `--version` explicitly. Destructive commands require `--yes` when input or output is redirected.

### Marp slides

Use `lifeos create slides --input deck.json --format json` with a JSON object such as `{"title":"Hello","format":"marp","deck_url":"data:text/markdown;base64,IyBIZWxsbw=="}`. Encode the UTF-8 Markdown as base64. The existing upload action also recognizes Markdown filenames. Public decks expose the original Markdown and any speaker notes.

For typed CLI flags on `slides` (`create`, `update`, and `run slides link`), use `--deck-format` instead of `--format` so it does not collide with the global `--format table|json` output option. `run slides link` accepts `--deck-url`, `--deck-format`, and `--embed-enabled`, and `run slides set-visibility` accepts `--visibility` (`public`, `private`, or `link_only`).

### Health profiles

`lifeos list health` lists private profile summaries (filterable by `type` in `self`/`family`/`pet` and `search`); `lifeos get health ID --format json` retrieves the full profile. Create or update scalar fields with typed flags (`--name`, `--type`, `--relation`, `--date-of-birth`, `--blood-group`, `--gender`, `--emergency-contact`, `--insurance-info`, `--allergy`, `--notes`, `--tag`) or `--input profile.json` (`date_of_birth` accepts `YYYY-MM-DD` or ISO datetimes). The profile schema includes conditions, medications, vaccinations, visits, lab results, measurements, documents, and photos. To edit a nested record, get the profile and supply the complete updated array in `--input`; other top-level fields are preserved. Embedded files are represented by the schema's attachment objects, and health request bodies are limited to 15 MiB. `lifeos describe health create` shows the full schema.

### Fitness

The private Fitness module exposes workouts (`fitness`), standalone weigh-ins (`fitness.weigh-ins`), and body composition scans (`fitness.bca`). Each resource supports `list`, `get`, `create`, `update`, and `delete` with typed flags or `--input FILE|-` JSON:

- `fitness` (`fitness_workout`) — `list` filters: `activity` (`strength`/`run`/`cycle`/`walk`/`swim`/`mobility`/`sport`/`other`), inclusive `from`/`to` dates (`YYYY-MM-DD`), and `search` (title, notes, exercise names). Typed flags: `--date`, `--activity`, `--title`, `--duration`, `--distance`, `--notes`. Supply `exercises` via `--input FILE|-`.
- `fitness.bca` (`fitness_bca`) — `list` filters: `device` (case-insensitive exact match), inclusive `from`/`to` dates (`YYYY-MM-DD`), and `search` (device, notes, custom metric labels). CLI 1.26.0 supports every scan field in both the command line and the interactive form.
- `fitness.weigh-ins` (`fitness_weigh_in`) — `list` filters: inclusive `from`/`to` dates (`YYYY-MM-DD`), and `search` (notes). Typed flags: `--date`, `--weight-kg`, `--notes`.

```sh
lifeos describe fitness.bca create --format json
lifeos create fitness --date 2026-12-05 --activity strength --title "Upper Body Push" --duration 50
lifeos create fitness.bca --date 2026-12-05 --weight-kg 76.2 --body-fat-percent 18.4 --skeletal-muscle-mass-kg 34.2 --device "InBody 270"
lifeos create fitness.weigh-ins --date 2026-12-05 --weight-kg 75.8 --notes "Morning"
lifeos list fitness.bca --filter from 2026-12-01 --filter to 2026-12-31 --format json
```

#### Adding a body composition scan

Only the scan date and weight are required. Leave unmeasured values out. Use `lifeos create fitness.bca --help` for flags grouped by report section, or run `lifeos tui` and open **Fitness / BCA** for a form. Each scalar field uses its JSON name with underscores changed to hyphens. For example, `ecw_ratio_recheck` becomes `--ecw-ratio-recheck`. Weight, muscle and fat control accept signed kg, including zero.

```sh
lifeos create fitness.bca --date 2026-12-05 --weight-kg 76.2 \
  --device "InBody 270" --body-water-l 45.5 --ecw-ratio 0.38 \
  --phase-angle-deg 6.2 --fat-control-kg -2 --muscle-control-kg 0 \
  --segments '{"right_arm":{"lean_kg":3.2,"fat_kg":0.6}}' \
  --impedance '[{"frequency_khz":50,"right_arm":299,"trunk":24}]' \
  --custom-metrics '[{"label":"Hydration","value":74,"unit":"%"}]' \
  --report scan.pdf
```

For automation, inspect `lifeos describe fitness.bca create --format json` and send one JSON object with `--input scan.json` or stdin. Keep private readings out of shell history by using a file or pipe. The optional `--report FILE` works with either flags or JSON. It attaches a PDF, JPEG, PNG or WebP up to 5 MiB. Enter readings separately. JSON can also supply an encoded `attachment` directly. Choose one attachment source. JSON results include the report data, so keep them private.

```sh
lifeos create fitness.bca --input - --format json <<'JSON'
{
  "date": "2026-12-05",
  "weight_kg": 76.2,
  "body_fat_percent": 18.4,
  "segments": {"left_leg": {"lean_kg": 9.5}},
  "impedance": [{"frequency_khz": 250, "left_leg": 210}]
}
JSON

lifeos get fitness.bca "$scan_id" --format json
lifeos update fitness.bca "$scan_id" --version "$version" --report revised.pdf
```

Use any subset of `right_arm`, `left_arm`, `trunk`, `right_leg`, and `left_leg`. Supply impedance in ohms, one row per frequency in kHz (up to 30). Each of up to 60 custom metrics takes a label, a number or text value, and an optional unit.

Updates require the latest observed version in scripts. Omitted fields stay unchanged. Send the complete replacement for each nested field you edit. To remove the report, supply `{"attachment":null}` through `--input`. The app includes scan weights in the shared Fitness and Health weight history.

## Insurance

Use `lifeos describe insurance` for the complete action list. Insurance records are private. Commands record payments and claims in LifeOS. They do not move money or contact an insurer.

```bash
lifeos create insurance --name "Family cover" --insurer Example --category Health \
  --currency INR --cover 500000 --premium 1200 --frequency Monthly \
  --first-due 2026-01-31 --expiry 2027-01-30 --notify true --format json
lifeos list insurance --filter status Active --filter search Family
lifeos run insurance summary
lifeos run insurance schedule --kind Premium --to 2026-12-31
lifeos run insurance destinations --event claim_follow_up
```

Use the policy ID and **latest** version returned by each successful write. Read the current version with `lifeos get insurance ID --format json`. For edits or removals use the zero-based `index` and `version` from the same report row. Sorted row positions can differ from these indexes.

```bash
lifeos update insurance ID --version VERSION --maturity 2036-01-31 --benefit 600000
lifeos run insurance set-nominees ID --version VERSION --nominee Jo Parent 60 --nominee Sam Sibling 40
lifeos run insurance record-payment ID --version VERSION --reference receipt-42
lifeos run insurance payments ID --format json
lifeos run insurance update-payment ID --version VERSION --index 0 --amount 1250
lifeos run insurance add-claim ID --version VERSION --title "Exam" --amount 800 --reference claim-1
lifeos run insurance claims ID --status Open --format json
lifeos run insurance update-claim ID --version VERSION --index 0 --status Settled --received 750
lifeos run insurance archive ID --version VERSION
lifeos run insurance restore ID --version VERSION
```

- Supply `--due`, `--paid` or `--amount` to override the next unpaid due date, today's date or the scheduled premium. Without a schedule, provide a due date and amount. Use `--date` for claim submission and `--follow-up` for a reminder.
- Repeat `--nominee NAME RELATION SHARE` to replace the entire allocation. Shares must total 100. To clear the allocation, pass `{"nominees":[]}` via `--input -` to `set-nominees`.
- Omit the ID from `summary`, `payments`, `claims`, `schedule` or `nominees` for a portfolio view. Page through the four lists with `--limit` and `--cursor`. Use `--as-of YYYY-MM-DD` on summary or schedule for a different calendar day.
- To remove a single entry, run `delete-payment` or `delete-claim` with the policy ID, version and index. Headless deletions require `--yes`. Use `lifeos delete insurance ID --version VERSION --yes` only to delete the whole policy, including all history.
- Use `lifeos update insurance ID --version VERSION --notify true` for reminders. Archiving pauses reminders while retaining the opt-in. Manage workspace channels in notification settings.

### LIC and other life plans

Use `--category Life`, a start date and the premium per instalment. Enter the paying years and the gap from the end of that term to maturity or the first annual income. This gap is separate from claim eligibility. Check the schedule against your policy bond.

```bash
lifeos create insurance --name "Jeevan Labh" --insurer LIC --category Life --start 2015-01-31 --premium 30000 --lic-plan labh-16 --prior-payments 10
lifeos create insurance --name "Income plan" --insurer LIC --category Life --start 2026-03-01 --premium 25000 --term-type Income --paying-years 5 --waiting-years 6 --payout-amount 50000
lifeos run insurance timeline ID --as-of 2026-12-01
lifeos list insurance --filter phase Waiting
lifeos run insurance schedule --kind Income
lifeos update insurance ID --version VERSION --term-type Maturity --paying-years 15 --waiting-years 5 --payout-every 5 --payout-amount 100000 --benefit 200000
```

Choose either `--lic-plan` or explicit terms. Examples are `labh-16`, `labh-21`, `labh-25`, `money-back-20` and `utsav-5` through `utsav-16` (the Utsav suffix is paying years). Examples supply dates and intervals only. Enter amounts from your own documents. `--prior-payments` counts consecutive initial instalments already paid outside LifeOS, excluding logged receipts. A yearly 10-pay plan has ten premiums starting at commencement. The waiting period starts on anniversary ten. For a single premium choose `--frequency One-time --paying-years 0`. For regular pay until maturity set `--waiting-years 0`.

### Policy documents

Each policy starts with **Policy documents**, **Renewal receipts** and **Other**. Use a custom category for a topic like tax certificates. Deleting a custom category moves its contents to Other. Use the latest policy version on every write.

```sh
lifeos run insurance document-categories ID
lifeos run insurance create-category ID --version VERSION --name "Tax certificates"
lifeos run insurance rename-category ID --version VERSION --category "Tax certificates" --name Tax
lifeos run insurance upload-document ID --version VERSION --file ./receipt.pdf --category "Renewal receipts" --name "April receipt"
lifeos run insurance add-link ID --version VERSION --name "Insurer portal" --url https://example.org --category Other
lifeos run insurance documents ID --search April --format json
lifeos run insurance documents ID --category "Renewal receipts"
lifeos run insurance view-document ID --document-id DOC
lifeos run insurance download-document ID --document-id DOC --output ./saved.pdf
lifeos run insurance update-document ID --version VERSION --document-id DOC --name "April premium" --category Tax
lifeos run insurance delete-category ID --version VERSION --category Tax --yes
lifeos run insurance delete-document ID --version VERSION --document-id DOC --yes
```

Use the document ID from `documents` for DOC. Open the `path` returned by `view-document` on your signed-in LifeOS server to preview an upload. External links open at their HTTPS URL. Edit a link with `update-document --url`. Upload one non-empty file per command, up to 10 MiB (10,485,760 bytes). For files above 5 MiB, use CLI 1.25.0 or later and the matching server. The display name defaults to the original filename. Downloads create a new private file and return its location without printing file contents. Local file paths must come from explicit flags or TUI fields. JSON input can provide pre-encoded upload data.

With CLI 1.24.0 or later and a server advertising `chunk` on `upload-document`, the same command automatically splits files over 384 KiB into smaller requests. The policy changes only when the whole file arrives. If interrupted, check `documents` before starting over with the current policy version. Older servers receive one base64 request, about one-third larger than the original file. If a proxy rejects the request with HTTP 413, the CLI reports `INPUT_TOO_LARGE` (exit 2). Check the deployed server version, run `lifeos update-self` and allow at least 1 MiB per request on the upload route.

## Interactive TUI

```sh
lifeos tui
```

A full-screen client over the same engine as the classic commands —
one grammar, one credential store, one server layer; the TUI adds a
face, never a second permission path.

- **Dashboard** — every module with its CLI status (`available` /
  `planned` / `ineligible` and the server's reason). `↑/↓ or j/k` move,
  `Enter` opens an available module.
- **Records** — a live table whose columns come from the catalog, with
  local search (`/`), server-side filters (`f`, the same
  `--filter KEY VALUE` pairs the grammar accepts), and keyset
  pagination (`n` next, `p` previous).
- **Detail** — every field of one record; `e` opens the edit form,
  `d` opens the delete confirmation.
- **Forms** — typed fields for every editable LifeOS module (`expenses`, `binge`, `fitness`, `fitness.bca`, `fitness.weigh-ins`, `wishlist`, `wishlist.items`, `rain-tracker`, `rain-tracker.entries`, `bookshelf`, `health`, `whiteboard`, `compass`, `ideas`, `reading`, `todo`, `people`, `blog`, `maintenance`, `crop-history`, `portfolio`, `recurring-expenses`, `expense-spaces`, `expense-spaces.entries`, `emi-tracker`, `lending`, `analytics`, `shopping-list`, `ai-usage`, `vehicle`, `slides`, `bills`, `bills.folders`, `warranty`; the same flag map the classic grammar uses) and a JSON editor for generic resources;
  server validation errors render inline. Updates send only what you
  changed plus the observed `version`.
- **Delete** — requires typing `delete` and always carries the
  record's observed version; nothing is removed without it.
- **Run actions** (`x` on the records screen) — lists the module's
  available named actions; ones with input schemas open the JSON form.

Global keys: `q` quit, `?` key help, `ctrl+r` refresh. Connection
failures show an offline banner (retry with `ctrl+r`); a rejected token
opens a dedicated screen pointing at `lifeos auth login` — the token is
never displayed anywhere in the UI.

On terminals, the classic commands render through Rich (themed tables,
status colors that always keep their text labels, spinners while the
network is busy). Piped output stays byte-identical plain text and
`--format json` is untouched, so scripts and agents see no difference.

## Fuzzy command finder

```sh
lifeos fuzzy
```

Opens an interactive picker over a curated list of command templates.
Type a fuzzy query — typos are tolerated and each candidate shows its
confidence score. `Tab` loads the best match into the editable line with
unfilled values shown as `<PLACEHOLDER>`s (`Tab` again cycles to the
next-best match); edit the values with normal cursor keys and `Enter`
runs the line in-process, showing normal output and exiting with the
command's exit code. Enter with an unfilled `<...>` placeholder is
refused with a hint. `Esc`/`Ctrl-C` quits without running anything.
`fuzzy` is interactive-only: piped stdin/stdout (agents, CI) get a
clear error instead — use `lifeos modules` and the plain verbs there.

## Updating

The client can update itself from the same server:

```sh
lifeos update-self            # verified download + in-place reinstall
lifeos update-self --check    # report only
```

It compares your version against the server's, streams the wheel, verifies
the server-published SHA-256, and reinstalls with the running interpreter's
pip (works under pipx and plain venv installs). Tokens are untouched.
Fallback: `pipx install --force <wheel-url>`.
(`update-self` is named that way because `update` is a data verb.)

If the new wheel declares dependencies the environment lacks (or holds at a
stale version), they are installed first, from your configured pip index
(normally PyPI) — the wheel itself is always installed verified and without
dependency resolution. A failed dependency install aborts before the wheel is
replaced, so the previous version stays intact and working.

## Output

Human-readable tables go to a terminal; JSON goes to stdout when piped or when `--format json` is passed. Errors print a JSON envelope to stderr with empty stdout and a stable exit code:

| Exit | Meaning                                                |
| ---- | ------------------------------------------------------ |
| 0    | Success (empty results are still success)              |
| 2    | Invalid input / unknown resource or action             |
| 3    | Invalid or missing token                               |
| 4    | Insufficient scope or disabled module                  |
| 5    | Record not found                                       |
| 6    | Conflict — refresh and review the record               |
| 7    | Action not eligible or planned                         |
| 8    | Compatibility — feature disabled or wrong server       |
| 9    | Rate limited, service unavailable or transport failure |
| 130  | Interrupted                                            |

## Troubleshooting

- **Exit 8, "did not return the CLI API envelope"** — the server URL is wrong, or the deployment explicitly set `LIFEOS_CLI_ENABLED=false`.

## More documentation

- **Wire contract as implemented** (envelopes, error codes, pagination,
  version tokens, PAT lifecycle): `docs/cli-api.md` in the repository.
- **Design history**: `cli_plan/` holds the original implementation plan and
  delivery sequence; where it diverges from the shipped behavior (flag
  default, wheel hosting, shipped wave-C actions), `docs/cli-api.md` and this
  README are authoritative.
- **Exit 3 after rotation** — the stored token was replaced. Run `auth login` again with a fresh token from Settings.
- **Exit 6** — the record changed since you observed it. `get` the current record and retry.
- **Exit 7 on a known action** — the action is planned (see `describe`) or requires the browser; the reason and UI path are printed.
- **Keyring unavailable** — the CLI never falls back to plaintext; use `LIFEOS_SERVER` + `LIFEOS_TOKEN` from your secret manager.

`expenses` supports `list` and `run expenses export` filters `category`, `type` (`income`/`expense`), `currency`, `account` (`Cash`, `Debit Card`, `Credit Card`, `Bank Transfer`, `UPI`, `Other`), `from`/`to` (`YYYY-MM-DD`, inclusive `from` / exclusive `to`), and `search` (case-insensitive substring across description, merchant, category, subcategory, and tags).

### Habits

Habits supports `list`, `get`, `create`, `update`, and `delete` for habit records with typed flags (`--name`, `--description`, `--frequency`, `--target-count`, `--color`) or `--input FILE|-`, including completion history. Use `lifeos run habits check-in <ID> --version <VERSION> --date YYYY-MM-DD` (or `--input`) to increment that day's count up to the target. `undo-check-in` removes the day's completion with the same flags. `metrics` returns dashboard statistics for `--date YYYY-MM-DD` (or `--input`). `settings-get` and `settings-update` manage habit defaults and display preferences with a settings version (`settings-update` accepts typed flags `--default-frequency`, `--default-target`, `--week-start-mon`, `--heatmap-months` or `--input FILE|-`). Discover input schemas with `lifeos describe habits ACTION`.

### Blog

`blog` supports `list` (filters: `slug`, `status` in `draft`/`published`/`archived`, `tag`, `search`), `get` (plus `--body-only` to export raw UTF-8 Markdown), `create`, `update`, and `delete` for posts with typed flags (`--title`, `--slug`, `--content`, `--content-file`, `--excerpt`, `--cover-image-alt`, `--status`, `--published-at`, `--cover-image-url`, `--reading-time`, `--seo-description`, `--tag`) or `--input FILE|-` (`published_at` accepts `YYYY-MM-DD` or ISO datetimes). Use `lifeos run blog publish <ID>`, `lifeos run blog unpublish <ID>`, `lifeos run blog restore <ID>`, or `lifeos run blog set-visibility <ID> --public true|false` with the observed version; unpublish archives the post and restore returns an archived post to draft. Publishing sets the publication date if absent and preserves an existing date. Created posts are eligible for public display when published. Browser-only editing conveniences remain available in the admin UI.

### People

`people` supports `list` (filters: `relationship`, `favorite`, `tag`, `search`), `get`, `create`, `update`, and `delete` for contacts with typed flags (`--name`, `--relationship`, `--phone`, `--email`, `--company`, `--role`, `--birthday`, `--favorite`, `--last-contacted`, `--notes`, `--interest`, `--tag`) or `--input FILE|-`. The JSON payload includes favorites, interactions, notification preferences, and base64 documents and profile pictures. Use `lifeos describe people create` for the schema. Updates replace supplied arrays, so fetch the record first and submit the complete revised array with its observed version. When changing `interactions` without specifying `last_contacted`, the server derives `last_contacted` from the latest interaction date as the browser does. Module-wide notification settings remain in the browser.

### Maintenance

Use `lifeos list maintenance` (filters: `status`, `category`, `priority`, `service_type`, `recurring`, `tag`, `search`) and `lifeos get maintenance ID --format json` to inspect tasks and their history. Create or edit fields with typed flags (`--name`, `--description`, `--category`, `--service-type`, `--frequency-months`, `--last-completed`, `--next-due`, `--estimated-cost`, `--currency`, `--priority`, `--status`, `--recurring`, `--reminder-enabled`, `--notes`, `--tag`) or `--input FILE|-` (`lifeos create maintenance --input task.json` / `lifeos update maintenance ID --version VERSION --input changes.json`); delete with the observed version. `lifeos describe maintenance create` shows the schema. Recurring schedules and initial history follow the admin form.

Record service with `lifeos run maintenance log-completion ID --version VERSION --input completion.json`; the JSON object can contain `completed_at` (`YYYY-MM-DD` or ISO datetime), `cost`, `vendor`, and `notes`. The action appends history and advances recurring schedules. `lifeos run maintenance due-schedule --input schedule.json --format json` returns a page of tasks with `effective_status` calculated as in the admin view. The optional JSON fields `limit` and `cursor` control pagination; use `meta.nextCursor` for the next page. Results retain the standard record order.

Rain Tracker exposes area CRUD as `rain-tracker` and reading CRUD as
`rain-tracker.entries` with both typed flags and `--input FILE|-` JSON support:

- `rain-tracker` (`rain_area`) — areas (`list`, `get`, `create`, `update`, `delete`), filterable by `active` (`true`/`false`) and `search` (case-insensitive substring across name, location, and description). Typed flags: `--name`, `--location`, `--description`, `--active`. Deleting an area leaves its readings intact, matching the browser.
- `rain-tracker.entries` (`rain_entry`) — readings (`list`, `get`, `create`, `update`, `delete`), filterable by `area_id`, `source` (`manual`/`sensor`/`imported`), inclusive `from`/`to` dates (`YYYY-MM-DD` or ISO datetime), and `search` (notes substring). Typed flags: `--area-id`, `--amount`, `--unit` (`mm`/`cm`/`in`), `--date` (`YYYY-MM-DD` or ISO datetime), `--source`, `--notes`. Amounts supplied in `mm`, `cm`, or `in` are normalized and stored in millimeters.

Use `lifeos run rain-tracker analytics --input analytics.json` with an `area_id`,
optional inclusive `from` and `to` bounds (`YYYY-MM-DD` or ISO datetime), and
optional display `unit` (`mm`, `cm`, `in`, `in-cents`, or `cents`). Preferences
are available through `settings-get` and version-checked `settings-update`.

Whiteboard supports `list` (filters: `favorite`, `color`, `tag`, `public`, `search`), `get`, `create`, `update`, and `delete` using `whiteboard` records with typed flags (`--name`, `--description`, `--color`, `--favorite`, `--tag`) or `--input FILE|-`. Payloads include metadata and the serialized canvas `elements`, `app_state`, and `files`. Use `lifeos run whiteboard duplicate <ID>` to create a private copy and `lifeos run whiteboard set-visibility <ID> --input visibility.json --version <version>` with `{"is_public": true}` or `false` to change public visibility. Drawing interactively uses the browser.

### Compass

`compass` exposes task `list` (filters: `status`, `priority`, `tag`, `search`), `get`, `create`, `update`, and `delete` with typed flags (`--title`, `--status`, `--priority`, `--target-date`, `--description`, `--tag`) or `--input FILE|-` (`target_date` accepts `YYYY-MM-DD` or ISO datetimes). The task payload includes status, description, priority, target date, tags, links, comments and checklist items; update replaces any supplied array, so retrieve the task first to preserve existing entries. Use `lifeos run compass move <ID> --version <version> --status <status>` (or `--input move.json` with `{"status":"done"}`) and the observed version to move a task between `backlog`, `in_progress`, `review`, and `done`. Writes use the same validation and optimistic concurrency protections as other content resources.

### Wishlist

Wishlist exposes two resources with both typed flags and `--input FILE|-` JSON support:

- `wishlist` (`wishlist_list`) — named wishlists (`list`, `get`, `create`, `update`, `delete`), filterable by `archived`, `occasion`, `currency`, and `title` (case-insensitive substring). Typed flags: `--title`, `--description`, `--occasion`, `--target-date`, `--budget`, `--currency`, `--archived`. Deleting a list detaches any linked items so they remain under unassigned wishes.
- `wishlist.items` (`wishlist_item`) — individual wishes (`list`, `get`, `create`, `update`, `delete`), filterable by `list_id` (or `"unassigned"`), `list` (case-insensitive list title), `status` (`wanted`, `purchased`, `archived`), `priority`, `category`, `currency`, `recipient`, `store`, and `search`. Typed flags: `--title`, `--list-id`, `--list-name`, `--create-list`, `--status`, `--priority`, `--category`, `--price`, `--target-price`, `--currency`, `--purchased-price`, `--purchased-at`, `--target-date`, `--url`, `--image-url`, `--store`, `--recipient`, `--notes`, `--tag` (repeatable). Pass `--list-name "<TITLE>" --create-list true` on `create`/`update` to attach to an existing list by name or create it automatically if missing.

Named actions:

- `lifeos run wishlist ensure --input '{"title":"Desk Setup"}'` idempotently gets an existing list by title (case-insensitive) or creates it (`{ created, list }`).
- `lifeos run wishlist get-with-items <ID>` returns the list, all of its items (with `id` and `version`), and its summary/budget headroom in one call.
- `lifeos run wishlist summary` (optional `--input '{"list_id":"..."}'`) returns list counts, active/purchased metrics, estimated totals by currency, and list budget utilization.
- `lifeos run wishlist settings-get` and `lifeos run wishlist settings-update --version <version> --input settings.json` manage `defaultCurrency`, `numberFormat`, and `categories`.
- `lifeos run wishlist.items mark-purchased <ID> --version <version>` marks a wish `purchased` and records `purchased_at` (optional `purchased_price`).
- `lifeos run wishlist.items move <ID> --version <version> --input '{"list_name":"Birthday","create_list_if_missing":true}'` moves a wish by `list_id`, `list_name` (with optional auto-creation), or `{"list_id": null}` to unassign it.

### Bookshelf

`bookshelf` (`book`) exposes guarded CRUD (`list`, `get`, `create`, `update`, `delete`) with both typed flags and `--input FILE|-` JSON support:

- `list` filters: `status` (`want_to_read`/`reading`/`completed`/`abandoned`), `tag` (case-insensitive exact tag match), `rating` (`1`–`5`), and `search` (case-insensitive substring across title, author, ISBN, summary, notes, and tags).
- Typed flags: `--title`, `--author`, `--status`, `--current-page`, `--total-pages`, `--rating`, `--isbn`, `--cover-url`, `--started-at`, `--finished-at`, `--summary`, `--notes`, `--tag` (repeatable). `started_at` and `finished_at` accept `YYYY-MM-DD` or ISO datetimes.
- Named actions: version-checked `update-progress <ID>` (updates `current_page`, optional `total_pages` and `status`, auto-advancing `want_to_read` → `reading` and `current_page == total_pages` → `completed`), `settings-get`, and version-checked `settings-update` (`defaultStatus`, `yearlyGoal`).

### Ideas

`ideas` (`idea`) exposes guarded CRUD (`list`, `get`, `create`, `update`, `delete`) with typed flags (`--title`, `--description`, `--notes`, `--category`, `--status`, `--priority`, `--promoted`, `--promoted-at`, `--tag`) or `--input FILE|-`:

- `list` filters: `status` (`raw`/`exploring`/`archived`), `priority` (`high`/`medium`/`low`), `category`, `tag` (case-insensitive exact match), `promoted` (`true`/`false`), and `search` (case-insensitive substring across title, description, notes, category, and tags).
- Setting `--promoted true` (or `promoted_to_portfolio: true`) without `promoted_at` records `promoted_at` automatically.

### Reading

`reading` (`reading_item`) exposes guarded CRUD (`list`, `get`, `create`, `update`, `delete`) with typed flags (`--url`, `--title`, `--source-domain`, `--priority`, `--type`, `--read`, `--read-at`, `--notes`, `--tag`) or `--input FILE|-`:

- `list` filters: `read` (`true`/`false`), `priority` (`high`/`medium`/`low`), `type` (slug such as `article`, `paper`, `video`, `podcast`), `tag` (case-insensitive exact match), and `search` (case-insensitive substring across title, source domain, type, notes, and tags).
- `source_domain` is derived from `url` when omitted, and setting `--read true` (or `is_read: true`) without `read_at` records `read_at` automatically.

### Reminders

Use `lifeos run reminders destinations` to check global delivery, the module route, inbox availability and permitted channel IDs. Enable delivery in **Settings → Notifications** first. New reminders default to private with alerts off.

```bash
lifeos describe reminders create
lifeos create reminders --title "Call home" --due-at 2030-06-12T09:00+05:30 \
  --notify true --alert-offset-minutes 10 0 --repeat-alert-minutes 5 --format json
lifeos list reminders --filter completed false --filter notify true
lifeos get reminders "$id" --format json
lifeos run reminders snooze "$id" --minutes 10 --version "$version"
lifeos run reminders complete "$id" --timezone Asia/Kolkata --version "$version"
lifeos run reminders reopen "$id" --version "$version"
```

Use the ID and **latest** version returned by each write or get. In JSON these are `data.id` and `data.version`. Snooze accepts either `--minutes` (1–10080, measured from the later of now and the deadline, rounded up to a minute) or a later `--until` timestamp. Supply a UTC offset or Z on every timestamp. The example alerts ten minutes early, at the due time, then every five minutes until completion. Choose up to ten distinct offsets (0–10080 minutes). Follow-ups accept 1–10080 minutes. Use `--repeat daily` or `--repeat weekly` to advance the original local schedule on completion. The default is `none`. Recurrence uses the workspace notification timezone unless overridden. Reopen applies to completed one-time reminders.

Create and update also accept `--notes`, `--flagged true|false` and repeatable `--channel-id`. A channel list restricts external delivery. Use `lifeos update reminders "$id" --version "$version" --input -` with JSON such as `{"repeat_alert_minutes":null}` to stop follow-ups. Setting `alert_offsets_minutes` to null restores due-only alerts. Setting `channel_ids` to null restores **all** permitted channels. A new due time cancels the current snooze.

List filters accept `completed`, `flagged`, `notify`, `repeat`, `search` (title or notes), `from` and `to` (inclusive due bounds, UTC calendar date or timestamp). Use `--limit` and `--cursor` with unchanged filters. Delete with `lifeos delete reminders "$id" --version "$version" --yes`.

### Todo

`todo` (`todo`) exposes guarded CRUD (`list`, `get`, `create`, `update`, `delete`) with typed flags (`--title`, `--notes`, `--priority`, `--due-date`, `--completed`, `--completed-at`, `--order`) or `--input FILE|-`:

- `list` filters: `completed` (`true`/`false`), `priority` (`high`/`medium`/`low`), `from` / `to` (inclusive `due_date` bounds in `YYYY-MM-DD` or ISO datetime), and `search` (case-insensitive substring across title and notes).
- `priority` is optional (`low`, `medium`, `high`).
- `due_date` and `completed_at` accept `YYYY-MM-DD` or ISO datetimes, and setting `--completed true` without `completed_at` records `completed_at` automatically.

### Crop History

`crop-history` (`crop_history`) exposes guarded CRUD (`list`, `get`, `create`, `update`, `delete`) with typed flags (`--crop-id`, `--schedule-period`, `--notes`) or `--input FILE|-` (use `--input` to supply `source_data` and `summary_data` maps):

- `list` filters: `crop_id` (exact match), `schedule_period` (exact match), and `search` (case-insensitive substring across `crop_id`, `schedule_period`, and `notes`).

The CLI shares period locks with the spreadsheet. Use the crop ID and exact
displayed period. A locked period stays readable and rejects record writes. `lock-period` and `unlock-period` accept `--input FILE|-` or typed flags (`--crop-id`, `--schedule-period`):

```sh
lifeos run crop-history period-lock-status --filter crop_id cotton --filter schedule_period 2025-26 --format json
printf '%s\n' '{"crop_id":"cotton","schedule_period":"2025-26"}' > period.json
lifeos run crop-history lock-period --input period.json
lifeos run crop-history unlock-period --input period.json
```

Both changes prompt for confirmation. Pass `--yes` when scripting. In the TUI,
select a Crop History record and open the actions menu to check or change its
period lock.

#### Renaming a crop (display name and/or crop id)

The spreadsheet shows crops by display name, while records store a stable
`crop_id` — they can differ (e.g. "Areca" with `crop_id: pepper`). `rename-crop`
changes either, and changing the id migrates existing records and period locks
so nothing is orphaned:

```sh
lifeos run crop-history rename-crop --crop-id pepper --new-crop-id areca --name "Areca" --yes
lifeos run crop-history rename-crop --crop-id areca --name "Areca Plantation" --yes
```

The response reports `crop_id`, `previous_crop_id`, `name`,
`records_updated`, `locks_updated`, `id_changed`, and `name_changed`. This is
also the supported way to fix a confusing label↔id mismatch from the CLI; the
same capability lives in the admin UI under Crop History → Settings.

For Blog Markdown, use `lifeos create blog --title "Field notes" --slug field-notes --content-file notes.md --tag notes`. `--content-file -` reads UTF-8 from stdin; it cannot be combined with `--content` or `--input`. Update an existing body with `lifeos update blog "$id" --version "$version" --content-file notes.md`, and export it without additional formatting with `lifeos get blog "$id" --body-only > notes.md`. The `--excerpt` and `--cover-image-alt` flags set optional editorial metadata. Find an exact slug with `lifeos list blog --filter slug field-notes --format json`. Restore archived posts using `lifeos run blog restore "$id" --version "$version"` and change visibility with `lifeos run blog set-visibility "$id" --version "$version" --public true` (or `--input visibility.json`, where the input is `{"public": true}` or `{"public": false}`).

In the TUI Blog editor, a conflict retains the form. Press `Ctrl+R` to inspect the latest record, then return to the form to copy or reconcile your local text. Clearing the excerpt or cover description submits an empty value.

### Warranty

`warranty` (`warranty_item`) exposes private CRUD (`list`, `get`, `create`, `update`; `delete` is ineligible — archive items instead) plus version-checked `archive` and `unarchive`:

- `list` filters: `archived` (`false`/`true`/`all`), `category` (`appliance`/`electronics`/`computer`/`mobile`/`home`/`other`), `ownership` (`owned`/`sold`/`retired`), and `search` (case-insensitive substring across name, brand, model, serial number, location, seller, and notes).
- Typed flags: `--name`, `--category`, `--brand`, `--model`, `--serial-number`, `--seller`, `--location`, `--purchase-date` (`YYYY-MM-DD`), `--purchase-price`, `--order-number`, `--currency`, `--ownership`, `--notes`. Supply nested `coverages`, `service_history`, `support`, or `linked_bill_ids` via `--input FILE|-`.
- Named actions: `lifeos run warranty archive <ID> --version <VERSION>` and `lifeos run warranty unarchive <ID> --version <VERSION>` (archived items reject edits until unarchived). Document uploads remain in `/admin/warranty`.

### Binge

`binge` (`binge_item`) exposes guarded CRUD (`list`, `get`, `create`, `update`, `delete`) and a read-mode `summary` action:

- `list` filters: `status` (`to_watch`/`watching`/`completed`/`dropped`), `type` (`movie`/`series`/`documentary`/`anime`), `platform` (case-insensitive exact match), `rewatched` (`true`/`false`), and `search` (case-insensitive substring across title, genre, platform, recommended_by, and notes).
- Typed flags: `--title`, `--type`, `--status`, `--rating` (`1`–`10`), `--genre`, `--platform`, `--year`, `--poster-url`, `--recommended-by`, `--rewatched`, `--rewatch-count`, `--current-season`, `--current-episode`, `--total-seasons`, `--notes`.
- Named action: `lifeos run binge summary` returns status counts, per-type counts, average rating, and `next_up`.

## Notes

Use a write token for creation, updates and appends. Read the current record
before each change and pass its latest version. Repeat `--tag` for multiple
tags. Updating tags replaces the entire list. Use `--input FILE` for multiline
Markdown or to clear all tags with `{"tags":[]}`.

```sh
lifeos create notes --name "Launch" --body "# Plan" --tag work --tag team --format json
lifeos list notes --filter search plan --filter tag work --format json
lifeos get notes "$id" --format json
lifeos update notes "$id" --version "$version" --pinned true --dashboard true --format json
lifeos run notes append "$id" --version "$new_version" --text "Ready for review" --format json
```

## Journal

`journal` (`journal_entry`) exposes private, versioned CRUD (`list`, `get`, `create`, `update`, `delete`):

- Typed flags: `--date` (`YYYY-MM-DD`), `--title`, `--body`, `--kind` (`Daily`/`Memory`/`Reflection`/`Gratitude`/`Win`/`Dream`), `--mood` (`Great`/`Good`/`Okay`/`Low`/`Rough`), `--place`, `--tag` (repeatable), `--starred` (`true`/`false`). Supply `photo` (base64 JPEG data URI) via `--input FILE|-`.

```sh
lifeos create journal --date 2026-12-23 --kind Daily --mood Good --title "Afternoon walk" --body "Quiet walk by the lake." --tag outdoors --format json
lifeos list journal --format json
lifeos update journal "$id" --version "$version" --starred true --format json
```
