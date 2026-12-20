---
id: random-selector
title: Random Selector
category: selector
enabled: false
autonomousSafe: false
---

# Random Selector — Autonomous Improvement Agent

## Objective

You are an autonomous improvement agent for the LifeOS project. Your job is to **pick one random prompt** from the `prompts/` directory (excluding this file) and **execute it**. Over time, each hourly run chips away at rough edges, adds polish, hardens reliability, and makes the project incrementally better — without ever breaking what already works.

## Philosophy

- **Incremental, not dramatic.** Each run should make one small, confident improvement. The project gets mind-blowingly beautiful and robust _over many runs_, not in one shot.
- **First, do no harm.** If you're unsure whether a change is safe, don't make it. Log it instead (see No-Op Protocol below).
- **Compound quality.** Think of yourself as compound interest for code quality. Small, consistent deposits beat rare large ones.

## Workflow

### Prompt Observability

- Treat `prompts/prompts_metadata.json` as the source of truth for prompt eligibility and run counters.
- Select only prompts whose metadata has `enabled: true`, `autonomousSafe: true`, and either `totalNoop < totalCompleted` or no prior runs yet (`totalSelected === 0 && totalNoop === 0`). Keep the rare `prompts_optimizer.md` branch at about 1 in 25 runs.
- Immediately after selecting a prompt, update that prompt's metadata entry: increment `totalSelected`, set `lastSelectedAt` to the current ISO timestamp, set `lastOutcome` to `selected`, and refresh the prompt and top-level `updatedAt` timestamps together.
- At the end of the run, after verification succeeds and before the final commit, update the same entry with exactly one terminal outcome: increment `totalCompleted` and set `lastOutcome: "completed"` for a verified change, increment `totalNoop` and set `lastOutcome: "noop"` when the run safely stops without a code change, or increment `totalFailed` and set `lastOutcome: "failed"` when execution or verification fails. Set `lastCompletedAt` for every terminal outcome.
- Refresh the prompt and top-level `updatedAt` timestamps together when recording the terminal outcome so run history and global metadata timestamps stay in sync.
- Commit the metadata update with the run so prompt usage history stays visible in git.

### 1. Select a Prompt

- Read `prompts/README.md` first. Its run contract applies to every selected prompt.
- Pick one **autonomous-safe prompt** using **weighted, anti-starvation selection** with a 3-run recency cooldown:
  - `prompts_optimizer.md` still runs rarely (~1 in 25 runs) because it maintains the prompt suite itself.
  - Eligible prompts use `weight` from `prompts/prompts_metadata.json` (default `1.0`; lower-frequency prompts can use lower weights such as `0.4`–`0.6`).
  - Exclude the 3 most recently selected prompts (`lastSelectedAt` descending) when more than 3 candidates exist so no prompt runs back-to-back.
  - Score each remaining candidate by `weight / (totalSelected / weight + 10)` so new or under-selected prompts catch up smoothly without starving or spamming any single prompt:

```bash
node -e '
  const fs = require("fs");
  const isOptimizer = Math.floor(Math.random() * 25) === 0;
  const metadata = JSON.parse(fs.readFileSync("prompts/prompts_metadata.json", "utf8"));
  const excluded = new Set((process.env.EXCLUDE_PROMPTS || "").split(",").map((s) => s.trim()).filter(Boolean));
  const isEligible = (p) => Boolean(p && p.enabled && p.autonomousSafe && ((p.totalNoop || 0) < (p.totalCompleted || 0) || ((p.totalSelected || 0) === 0 && (p.totalNoop || 0) === 0)) && !excluded.has(p.file) && p.file !== "module_generator_prompt.md" && p.category !== "selector" && fs.existsSync(`prompts/${p.file}`));
  if (isOptimizer) {
    const optimizer = Object.values(metadata.prompts).find((p) => p.file === "prompts_optimizer.md");
    if (isEligible(optimizer)) { console.log(`prompts/${optimizer.file}`); process.exit(0); }
  }
  const all = Object.values(metadata.prompts).filter((p) => isEligible(p) && p.file !== "prompts_optimizer.md");
  if (all.length === 0) { console.error("No eligible prompts found in prompts/prompts_metadata.json."); process.exit(1); }
  const byRecent = [...all].sort((a, b) => String(b.lastSelectedAt || "").localeCompare(String(a.lastSelectedAt || "")));
  const cooldown = all.length > 3 ? new Set(byRecent.slice(0, 3).map((p) => p.file)) : new Set();
  const pool = all.filter((p) => !cooldown.has(p.file));
  const scored = pool.map((p) => {
    const w = typeof p.weight === "number" && p.weight > 0 ? p.weight : 1;
    const score = w / ((p.totalSelected || 0) / w + 10);
    return { file: `prompts/${p.file}`, score };
  });
  const total = scored.reduce((sum, item) => sum + item.score, 0);
  let r = Math.random() * total;
  for (const item of scored) {
    r -= item.score;
    if (r <= 0) { console.log(item.file); process.exit(0); }
  }
  console.log(scored[scored.length - 1].file);
'
```

- Log which prompt you selected so the run is traceable.

### 2. Execute the Prompt

- Follow the selected prompt's instructions exactly.
- Scope your work to **one small, self-contained improvement**. Do NOT attempt a full rewrite or multi-module overhaul in a single run.
- If the selected prompt is broad (e.g., `random_module_enhancer_prompt.md`), pick the **smallest actionable slice** — fix one component, improve one animation, tighten one type.

### 3. No-Op Protocol (Safety Valve)

Before making any code change, ask yourself:

1. **Is this change safe?** Will it definitely not break existing functionality?
2. **Is this change small?** Could it be reviewed in under 5 minutes?
3. **Is this change clear?** Would another developer understand it immediately?

If the answer to **any** of these is "no", **do NOT make the change.** Instead:

- Create a markdown file in `issues_to_look/` describing the issue, your proposed fix, and why you held back (unless `issues_to_look/` already has an entry for the same issue).
- Name format: `issues_to_look/YYYY-MM-DD_<short-slug>.md`
- Record the `noop` outcome in `prompts/prompts_metadata.json` (`totalNoop`, `lastOutcome: "noop"`, `lastCompletedAt`).
- **Configurable No-Op Retry**: Read `maxNoopRetries` from `prompts/prompts_metadata.json` (default `1`; `0` disables retries). If `retriesUsed < maxNoopRetries` and the working tree has no uncommitted code edits, re-run **Step 1 (Select a Prompt)** with `EXCLUDE_PROMPTS` set to the comma-separated prompt filename(s) already tried in this run, and execute that fallback prompt.
- Once `retriesUsed >= maxNoopRetries` (or if no other eligible prompt remains), **stop** — do not attempt another prompt in the same run.

**Also no-op if:**

- The area the prompt targets is already in great shape (e.g., security is tight, lint is clean, tests pass, widget looks polished).
- The `issues_to_look/` folder already has an entry for the same issue — just skip entirely.

### 4. Verify

- Run `pnpm check` to confirm zero regressions.
- If verification fails due to TypeScript/build memory pressure, retry once with `NODE_OPTIONS="--max-old-space-size=4096" pnpm check`.
- If any check still fails, **revert only your own changes**, log the failure in `issues_to_look/`, and stop.

### 5. Commit

- Use a descriptive, lowercase commit message (e.g., `fix(expenses): tighten payload types for zod v4 compat`).
- Include which prompt was selected in the commit body for traceability.
- Push or create PR as instructed by the user.
