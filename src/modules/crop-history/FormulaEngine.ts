// --- Crop History Formula Engine ---
// Supports: SUM(field), AVG(field), WEIGHTED_AVG(value, weight), MIN(field), MAX(field), COUNT()
// Plus arithmetic: +, -, *, /, (, ), and direct variable references.

export interface FormulaContext {
  // Per-area values: { areaId: { fieldId: number } }
  areaValues: Record<string, Record<string, number>>;
  // Summary/period-level values (one per period)
  summaryValues: Record<string, number>;
  // Previously computed calculated field values (in order)
  calculatedValues: Record<string, number>;
  // Ordered list of area IDs
  areaIds: string[];
  // Constants defined per crop (e.g. UNDRIED_TO_BAG_CONVERT = 120)
  constants?: Record<string, number>;
}

interface FormulaObserver {
  aggregate: (fields: string[]) => void;
  variable: (
    name: string,
    kind: "source" | "summary" | "calculated" | "constant",
    sourceId?: string,
  ) => void;
  sourceIds: string[];
  summaryIds: string[];
}

// Resolve built-in aggregate functions into numeric values
function resolveFunctions(
  formula: string,
  ctx: FormulaContext,
  observer?: FormulaObserver,
): string {
  let expr = formula;

  // WEIGHTED_AVG(value_field, weight_field) — must come before simpler patterns
  expr = expr.replace(
    /WEIGHTED_AVG\(\s*(\w+)\s*,\s*(\w+)\s*\)/gi,
    (_match, valField, weightField) => {
      observer?.aggregate([valField, weightField]);
      let numerator = 0;
      let denominator = 0;
      for (const areaId of ctx.areaIds) {
        const v = ctx.areaValues[areaId]?.[valField] ?? 0;
        const w = ctx.areaValues[areaId]?.[weightField] ?? 0;
        numerator += v * w;
        denominator += w;
      }
      return denominator === 0 ? "0" : (numerator / denominator).toString();
    },
  );

  // SUM(field)
  expr = expr.replace(/SUM\(\s*(\w+)\s*\)/gi, (_match, fieldId) => {
    observer?.aggregate([fieldId]);
    let total = 0;
    for (const areaId of ctx.areaIds) {
      total += ctx.areaValues[areaId]?.[fieldId] ?? 0;
    }
    return total.toString();
  });

  // AVG(field)
  expr = expr.replace(/AVG\(\s*(\w+)\s*\)/gi, (_match, fieldId) => {
    observer?.aggregate([fieldId]);
    if (!ctx.areaIds.length) return "0";
    let total = 0;
    for (const areaId of ctx.areaIds) {
      total += ctx.areaValues[areaId]?.[fieldId] ?? 0;
    }
    return (total / ctx.areaIds.length).toString();
  });

  // MIN(field)
  expr = expr.replace(/MIN\(\s*(\w+)\s*\)/gi, (_match, fieldId) => {
    observer?.aggregate([fieldId]);
    if (!ctx.areaIds.length) return "0";
    let min = Infinity;
    for (const areaId of ctx.areaIds) {
      const v = ctx.areaValues[areaId]?.[fieldId] ?? 0;
      if (v < min) min = v;
    }
    return min === Infinity ? "0" : min.toString();
  });

  // MAX(field)
  expr = expr.replace(/MAX\(\s*(\w+)\s*\)/gi, (_match, fieldId) => {
    observer?.aggregate([fieldId]);
    if (!ctx.areaIds.length) return "0";
    let max = -Infinity;
    for (const areaId of ctx.areaIds) {
      const v = ctx.areaValues[areaId]?.[fieldId] ?? 0;
      if (v > max) max = v;
    }
    return max === -Infinity ? "0" : max.toString();
  });

  // COUNT()
  expr = expr.replace(/COUNT\(\s*\)/gi, () => {
    return ctx.areaIds.length.toString();
  });

  // ROUND(expr, decimals) — resolve after all other functions
  // Process from innermost out by looping
  let safety = 0;
  while (/ROUND\(/i.test(expr) && safety < 10) {
    expr = expr.replace(
      /ROUND\(\s*([^,]+)\s*,\s*(\d+)\s*\)/gi,
      (match, innerExpr, decimals) => {
        const val = safeEvaluateArithmetic(innerExpr.trim());
        if (val !== null && isFinite(val)) {
          return val.toFixed(Number(decimals));
        }
        return match;
      },
    );
    safety++;
  }

  return expr;
}

// Resolve variable references to numeric values
function resolveVariables(
  expression: string,
  ctx: FormulaContext,
  observer?: FormulaObserver,
): string {
  let expr = expression;

  // Build flat lookup: total_field (sum across areas), summary fields, calculated fields
  const vars: Record<string, number> = {};
  const origins: Record<
    string,
    {
      kind: "source" | "summary" | "calculated" | "constant";
      sourceId?: string;
    }
  > = {};

  // total_<field> = SUM across areas (backward compat with old formulas)
  const allFieldIds = new Set<string>();
  for (const areaId of ctx.areaIds) {
    for (const fieldId of Object.keys(ctx.areaValues[areaId] || {})) {
      allFieldIds.add(fieldId);
    }
  }
  for (const id of observer?.sourceIds ?? []) allFieldIds.add(id);
  for (const fieldId of allFieldIds) {
    let total = 0;
    for (const areaId of ctx.areaIds) {
      total += ctx.areaValues[areaId]?.[fieldId] ?? 0;
    }
    vars[`total_${fieldId}`] = total;
    origins[`total_${fieldId}`] = { kind: "source", sourceId: fieldId };
    // Also expose raw field id as total (for convenience / backward compat in simple formulas)
    if (!(fieldId in vars)) {
      vars[fieldId] = total;
      origins[fieldId] = { kind: "source", sourceId: fieldId };
    }
  }

  // Include configured but absent inputs only in diagnostic evaluation.
  for (const id of observer?.summaryIds ?? []) {
    vars[id] = ctx.summaryValues[id] ?? 0;
    origins[id] = { kind: "summary" };
  }
  // Summary fields override (they take precedence as direct names)
  for (const [k, v] of Object.entries(ctx.summaryValues)) {
    vars[k] = v;
    origins[k] = { kind: "summary" };
  }

  // Previously calculated fields
  for (const [k, v] of Object.entries(ctx.calculatedValues)) {
    vars[k] = v;
    origins[k] = { kind: "calculated" };
  }

  // Constants (e.g. UNDRIED_TO_BAG_CONVERT = 120)
  if (ctx.constants) {
    for (const [k, v] of Object.entries(ctx.constants)) {
      vars[k] = v;
      origins[k] = { kind: "constant" };
    }
  }

  // Replace variables — sort by length descending to avoid partial matches
  const sortedVars = Object.keys(vars).sort((a, b) => b.length - a.length);
  for (const varName of sortedVars) {
    const val = vars[varName];
    const numVal = val === undefined || isNaN(val) ? 0 : val;
    const regex = new RegExp(`\\b${varName}\\b`, "g");
    expr = expr.replace(regex, () => {
      const origin = origins[varName];
      if (origin) observer?.variable(varName, origin.kind, origin.sourceId);
      return numVal.toString();
    });
  }

  return expr;
}

// Safe recursive descent parser for arithmetic expressions
// Supports: +, -, *, /, (, ), unary signs, decimal and scientific notation
function safeEvaluateArithmetic(expression: string): number | null {
  const trimmed = expression.trim();
  if (!trimmed) return null;
  // Only arithmetic tokens are allowed; the parser validates exponent syntax.
  if (/[^0-9eE+\-*/().\s]/.test(trimmed)) return null;

  let pos = 0;
  const input = trimmed;

  function skipWhitespace() {
    while (pos < input.length && input[pos] === " ") pos++;
  }

  function parseNumber(): number | null {
    skipWhitespace();
    const match = input
      .slice(pos)
      .match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
    if (!match) return null;
    pos += match[0].length;
    const number = Number(match[0]);
    return Number.isFinite(number) ? number : null;
  }

  function parsePrimary(): number | null {
    skipWhitespace();
    // Unary minus/plus
    if (pos < input.length && input[pos] === "-") {
      pos++;
      const val = parsePrimary();
      return val === null ? null : -val;
    }
    if (pos < input.length && input[pos] === "+") {
      pos++;
      return parsePrimary();
    }
    // Parenthesized expression
    if (pos < input.length && input[pos] === "(") {
      pos++; // skip '('
      const val = parseAddSub();
      skipWhitespace();
      if (pos >= input.length || input[pos] !== ")") return null;
      pos++; // skip ')'
      return val;
    }
    return parseNumber();
  }

  function parseMulDiv(): number | null {
    let left = parsePrimary();
    if (left === null) return null;
    while (true) {
      skipWhitespace();
      if (pos >= input.length) break;
      const op = input[pos];
      if (op !== "*" && op !== "/") break;
      pos++;
      const right = parsePrimary();
      if (right === null) return null;
      if (op === "*") left = left * right;
      else {
        if (right === 0) return null;
        left = left / right;
      }
    }
    return left;
  }

  function parseAddSub(): number | null {
    let left = parseMulDiv();
    if (left === null) return null;
    while (true) {
      skipWhitespace();
      if (pos >= input.length) break;
      const op = input[pos];
      if (op !== "+" && op !== "-") break;
      pos++;
      const right = parseMulDiv();
      if (right === null) return null;
      if (op === "+") left = left + right;
      else left = left - right;
    }
    return left;
  }

  try {
    const result = parseAddSub();
    skipWhitespace();
    // Ensure we consumed the entire input
    if (pos !== input.length) return null;
    if (result === null || !isFinite(result)) return null;
    return result;
  } catch {
    return null;
  }
}

// Public alias used by the rest of the module
function evaluateArithmetic(expression: string): number | null {
  return safeEvaluateArithmetic(expression);
}

/**
 * Evaluate a formula with full function and variable support.
 * Supports: SUM(field), AVG(field), WEIGHTED_AVG(val, weight), MIN(field), MAX(field), COUNT()
 * Plus: total_<field>, summary field names, calculated field names, and arithmetic.
 */
function evaluateFormula(
  formula: string,
  ctx: FormulaContext,
  silent = false,
  observer?: FormulaObserver,
): number | null {
  if (!formula) return null;

  try {
    // Step 1: Resolve aggregate functions
    let expr = resolveFunctions(formula, ctx, observer);

    // Step 2: Resolve variable references
    expr = resolveVariables(expr, ctx, observer);

    // Step 3: Resolve helpers that can reference calculated variables
    expr = resolveFunctions(expr, ctx, observer);

    // Step 4: Evaluate arithmetic
    return evaluateArithmetic(expr);
  } catch (e) {
    if (!silent) console.error("Formula evaluation failed:", formula, e);
    return null;
  }
}

/**
 * Evaluate all calculated fields for a period in order, returning the full context.
 * Each calculated field can reference previous ones.
 */
export function evaluateAllCalculatedFields(
  calculatedFields: { id: string; formula: string }[],
  baseCtx: FormulaContext,
): Record<string, number> {
  const results: Record<string, number> = {};
  const ctx = { ...baseCtx, calculatedValues: { ...baseCtx.calculatedValues } };

  for (const cf of calculatedFields) {
    const val = evaluateFormula(cf.formula, ctx) ?? 0;
    results[cf.id] = val;
    ctx.calculatedValues[cf.id] = val;
  }

  return results;
}

export interface AnalyticsFormulaCell {
  value: number | null;
  status: "recorded" | "partial" | "missing" | "invalid";
  issue?: string;
}

/** Evaluate with the legacy arithmetic engine while tracking the actual inputs used. */
export function evaluateCalculatedFieldsForAnalytics(
  fields: { id: string; formula: string }[],
  ctx: FormulaContext,
  sourceIds: string[],
  summaryIds: string[],
): Record<string, AnalyticsFormulaCell> {
  const results: Record<string, AnalyticsFormulaCell> = {};
  const numeric: FormulaContext = {
    ...ctx,
    calculatedValues: { ...ctx.calculatedValues },
  };
  const sourceStatus = (id: string): AnalyticsFormulaCell => {
    if (!sourceIds.includes(id))
      return { value: null, status: "invalid", issue: id };
    if (
      ctx.areaIds.some(
        (area) =>
          Object.hasOwn(ctx.areaValues[area] ?? {}, id) &&
          !Number.isFinite(ctx.areaValues[area][id]),
      )
    )
      return { value: null, status: "invalid", issue: id };
    const count = ctx.areaIds.filter((area) =>
      Number.isFinite(ctx.areaValues[area]?.[id]),
    ).length;
    if (!count) return { value: null, status: "missing", issue: id };
    return {
      value: 0,
      status: count < ctx.areaIds.length ? "partial" : "recorded",
      issue: count < ctx.areaIds.length ? id : undefined,
    };
  };
  for (const field of fields) {
    let issue: AnalyticsFormulaCell | undefined;
    const consider = (cell: AnalyticsFormulaCell) => {
      if (
        cell.status !== "recorded" &&
        (!issue || (issue.status === "partial" && cell.status !== "partial"))
      )
        issue = cell;
    };
    const observer: FormulaObserver = {
      sourceIds,
      summaryIds,
      aggregate: (ids) => {
        for (const id of ids) consider(sourceStatus(id));
        if (ids.length === 2) {
          const [value, weight] = ids;
          const pairs = ctx.areaIds.filter(
            (a) =>
              Number.isFinite(ctx.areaValues[a]?.[value]) &&
              Number.isFinite(ctx.areaValues[a]?.[weight]),
          );
          const denominator = pairs.reduce(
            (sum, a) => sum + ctx.areaValues[a][weight],
            0,
          );
          if (!pairs.length || denominator === 0)
            consider({ value: null, status: "missing", issue: weight });
          else if (pairs.length < ctx.areaIds.length)
            consider({ value: 0, status: "partial", issue: value });
        }
      },
      variable: (name, kind, sourceId) => {
        if (kind === "source" && sourceId) consider(sourceStatus(sourceId));
        else if (kind === "calculated" && Object.hasOwn(results, name))
          consider(results[name]);
        else if (
          kind === "summary" &&
          !Number.isFinite(ctx.summaryValues[name])
        )
          consider({
            value: null,
            status: Object.hasOwn(ctx.summaryValues, name)
              ? "invalid"
              : "missing",
            issue: name,
          });
      },
    };
    const val = evaluateFormula(field.formula, numeric, true, observer);
    const diagnostic = issue as AnalyticsFormulaCell | undefined;
    const cell: AnalyticsFormulaCell =
      diagnostic && diagnostic.status !== "partial"
        ? { ...diagnostic, value: null }
        : val === null
          ? { value: null, status: "invalid" }
          : {
              value: val,
              status: diagnostic?.status ?? "recorded",
              issue: diagnostic?.issue,
            };
    results[field.id] = cell;
    numeric.calculatedValues[field.id] = val ?? 0;
  }
  return results;
}
