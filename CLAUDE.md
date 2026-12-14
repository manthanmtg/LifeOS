# CLAUDE.md

Refer to [AGENTS.md](AGENTS.md) for full architecture guidance, module systems, and coding standards for this repository.

For agent prompt work:

- Start from [prompts/README.md](prompts/README.md) for the run contract.
- Read [prompts/random_selector.md](prompts/random_selector.md) for autonomous prompt execution flow.
- For random autonomous runs, update [prompts/prompts_metadata.json](prompts/prompts_metadata.json) immediately after prompt selection and again on terminal outcome; include `lastSelectedAt`, `lastCompletedAt`, `lastOutcome`, and counters in the same commit.
- Follow the selector’s no-op protocol when a safe, reviewable change is not available; avoid inventing new policy.
