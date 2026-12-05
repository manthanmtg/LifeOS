# lifeoscli

Command line client for the [LifeOS](https://github.com/superset-sh/superset) personal-access-token API (`/api/cli/v1`).

## Install

**From a running server** (Settings → CLI also shows these commands):

```sh
pipx install https://lifeos.example/api/cli/wheel   # redirects to the release wheel
```

The server only redirects to the tagged release artifact — it never serves the
wheel bytes, so installation can't drift from what CI built and verified.

**Development** (from the repository):

```sh
python3.11 -m venv .venv
pip install --editable '.[dev]'
```

**Release** (from a tagged wheel artifact):

```sh
pipx install https://github.com/<owner>/<repo>/releases/download/lifeoscli-v1.0.0a1/lifeoscli-1.0.0a1-py3-none-any.whl
```

Wheels are built in CI from a release tag, verified in an empty environment and published with recorded checksums. No installer service is required.

## Requirements

- Python 3.11+
- A LifeOS server with the CLI feature enabled (`LIFEOS_CLI_ENABLED=true`)
- An OS credential store (keyring). There is no plaintext fallback; headless machines use environment variables instead.

## Create a token

1. Open the LifeOS admin **Settings → CLI** tab.
2. Choose **Read-only** or **Read/write** (write also includes read) and a lifetime (30 or 90 days).
3. Copy the token when it is shown once — it cannot be displayed again.

One active token exists per installation. Rotating or revoking it immediately invalidates every copy, including terminals and CI jobs.

## Sign in

```sh
lifeoscli auth login --server https://lifeos.example
lifeoscli auth status
```

Login prompts with echo disabled and validates the token against `GET /api/cli/v1/session` before saving. For headless use, set both variables from your job's secret store:

```sh
export LIFEOS_SERVER=https://lifeos.example
export LIFEOS_TOKEN=lifeos_pat_...
```

Never pass a token as a command-line argument. `auth login --token-stdin` accepts one line from an explicitly chosen pipe.

## Walkthrough

```sh
lifeoscli modules --format json
lifeoscli describe expenses
lifeoscli create expenses --amount 180 --currency INR --description "Lunch" --category Food --date 2026-12-05
lifeoscli list expenses --from 2026-12-01 --to 2027-01-01 --format json
lifeoscli get expenses "$expense_id"
lifeoscli update expenses "$expense_id" --category Dining --version "$version"
lifeoscli delete expenses "$expense_id" --version "$version" --yes
```

## Grammar

- `lifeoscli auth login|status|logout`
- `lifeoscli modules`
- `lifeoscli describe RESOURCE [ACTION]`
- `lifeoscli list RESOURCE [--filter KEY VALUE ...] [--limit N] [--cursor C]`
- `lifeoscli get RESOURCE ID`
- `lifeoscli create|update|delete RESOURCE [ID]` — typed flags for `expenses`, or `--input FILE|-` with a JSON object for any resource
- `lifeoscli run RESOURCE ACTION [ID]` — named actions, including eligibility reasons

Updates and deletes use the observed `version` token. Interactive sessions fetch and confirm it; headless scripts must pass `--version` explicitly. Destructive commands require `--yes` when input or output is redirected.

## Output

Human-readable tables go to a terminal; JSON goes to stdout when piped or when `--format json` is passed. Errors print a JSON envelope to stderr with empty stdout and a stable exit code:

| Exit | Meaning |
| ---- | ------- |
| 0 | Success (empty results are still success) |
| 2 | Invalid input / unknown resource or action |
| 3 | Invalid or missing token |
| 4 | Insufficient scope or disabled module |
| 5 | Record not found |
| 6 | Conflict — refresh and review the record |
| 7 | Action not eligible or planned |
| 8 | Compatibility — feature disabled or wrong server |
| 9 | Rate limited, service unavailable or transport failure |
| 130 | Interrupted |

## Troubleshooting

- **Exit 8, "did not return the CLI API envelope"** — the deployment does not expose `/api/cli/v1` or `LIFEOS_CLI_ENABLED` is off on the server.
- **Exit 3 after rotation** — the stored token was replaced. Run `auth login` again with a fresh token from Settings.
- **Exit 6** — the record changed since you observed it. `get` the current record and retry.
- **Exit 7 on a known action** — the action is planned (see `describe`) or requires the browser; the reason and UI path are printed.
- **Keyring unavailable** — the CLI never falls back to plaintext; use `LIFEOS_SERVER` + `LIFEOS_TOKEN` from your secret manager.
