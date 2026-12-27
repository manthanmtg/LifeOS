import { describe, expect, it } from "vitest";
import {
  CliApiError,
  CliErrors,
  cliErrorBody,
  cliSuccessBody,
  closestNames,
  zodDetails,
} from "../errors";

describe("CliErrors and CliApiError", () => {
  it("constructs Error subclasses with failure metadata", () => {
    const err = CliErrors.invalidInput("Bad JSON", {
      resource: "expenses",
      action: "create",
      hint: "Send valid JSON.",
    });
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(CliApiError);
    expect(err.name).toBe("CliApiError");
    expect(err.message).toBe("Bad JSON");
    expect(err.failure).toEqual({
      code: "INVALID_INPUT",
      status: 400,
      exit: 2,
      message: "Bad JSON",
      resource: "expenses",
      action: "create",
      hint: "Send valid JSON.",
      details: undefined,
    });
  });

  it("maps every CliErrors constructor to its expected HTTP status and CLI exit code", () => {
    const cases: Array<[CliApiError, string, number, number]> = [
      [CliErrors.invalidInput("bad"), "INVALID_INPUT", 400, 2],
      [CliErrors.inputTooLarge("big"), "INPUT_TOO_LARGE", 413, 2],
      [
        CliErrors.validationFailed("invalid", [{ path: "a", message: "req" }]),
        "VALIDATION_FAILED",
        422,
        2,
      ],
      [CliErrors.invalidToken("no auth"), "INVALID_TOKEN", 401, 3],
      [CliErrors.insufficientScope("readonly"), "INSUFFICIENT_SCOPE", 403, 4],
      [CliErrors.moduleDisabled("notes"), "MODULE_DISABLED", 403, 4],
      [CliErrors.resourceUnknown("nope", []), "RESOURCE_UNKNOWN", 404, 2],
      [CliErrors.actionUnknown("notes", "nope", []), "ACTION_UNKNOWN", 404, 2],
      [CliErrors.recordNotFound("notes"), "RECORD_NOT_FOUND", 404, 5],
      [CliErrors.conflict("stale"), "CONFLICT", 409, 6],
      [CliErrors.actionNotEligible("inelig"), "ACTION_NOT_ELIGIBLE", 422, 7],
      [CliErrors.actionPlanned("soon"), "ACTION_PLANNED", 501, 7],
      [CliErrors.cliDisabled(), "CLI_DISABLED", 404, 8],
      [CliErrors.incompatibleVersion("old"), "INCOMPATIBLE_VERSION", 426, 8],
      [CliErrors.serviceUnavailable("down"), "SERVICE_UNAVAILABLE", 503, 9],
      [CliErrors.internalError(), "INTERNAL_ERROR", 500, 9],
    ];

    for (const [error, code, status, exit] of cases) {
      expect(error.failure.code).toBe(code);
      expect(error.failure.status).toBe(status);
      expect(error.failure.exit).toBe(exit);
    }
  });

  it("sets default and custom hints for moduleDisabled", () => {
    const defaultErr = CliErrors.moduleDisabled("habits", {
      resource: "habits",
    });
    expect(defaultErr.failure.message).toBe(
      'Module "habits" is disabled in Settings.',
    );
    expect(defaultErr.failure.hint).toBe(
      "Enable the module in Settings -> Modules.",
    );
    expect(defaultErr.failure.resource).toBe("habits");

    const customErr = CliErrors.moduleDisabled("habits", {
      hint: "Contact admin.",
    });
    expect(customErr.failure.hint).toBe("Contact admin.");
  });

  it("formats resourceUnknown hints with and without suggestions", () => {
    const withSuggestions = CliErrors.resourceUnknown("expens", [
      "expenses",
      "expense-spaces",
    ]);
    expect(withSuggestions.failure.resource).toBe("expens");
    expect(withSuggestions.failure.hint).toContain(
      "Closest names: expenses, expense-spaces.",
    );

    const withoutSuggestions = CliErrors.resourceUnknown("zzz", []);
    expect(withoutSuggestions.failure.hint).toBe(
      "Run `lifeos modules` for discovery.",
    );
  });

  it("formats actionUnknown hints with and without suggestions", () => {
    const withSuggestions = CliErrors.actionUnknown("notes", "lst", ["list"]);
    expect(withSuggestions.failure.resource).toBe("notes");
    expect(withSuggestions.failure.action).toBe("lst");
    expect(withSuggestions.failure.hint).toContain("Closest actions: list.");

    const withoutSuggestions = CliErrors.actionUnknown("notes", "zzz", []);
    expect(withoutSuggestions.failure.hint).toBe(
      "Run `lifeos describe notes`.",
    );
  });

  it("applies default messages for recordNotFound and internalError", () => {
    const notFound = CliErrors.recordNotFound("todo");
    expect(notFound.failure.message).toBe("Record not found.");
    expect(notFound.failure.resource).toBe("todo");

    const customNotFound = CliErrors.recordNotFound("todo", "Missing task", {
      action: "get",
    });
    expect(customNotFound.failure.message).toBe("Missing task");
    expect(customNotFound.failure.action).toBe("get");

    expect(CliErrors.internalError().failure.message).toBe(
      "Internal server error.",
    );
    expect(CliErrors.internalError("DB timeout").failure.message).toBe(
      "DB timeout",
    );
  });

  it("includes nextCursor in cliSuccessBody only when defined", () => {
    const withoutCursor = cliSuccessBody({ id: "1" }, "req-1");
    expect(withoutCursor).toEqual({
      success: true,
      data: { id: "1" },
      meta: { apiVersion: 1, requestId: "req-1" },
    });
    expect("nextCursor" in withoutCursor.meta).toBe(false);

    expect(cliSuccessBody([], "req-2", "abc")).toEqual({
      success: true,
      data: [],
      meta: { apiVersion: 1, requestId: "req-2", nextCursor: "abc" },
    });

    expect(cliSuccessBody([], "req-3", null).meta.nextCursor).toBeNull();
  });

  it("builds cliErrorBody from CliApiError and omits undefined optional fields", () => {
    const err = CliErrors.conflict("Version mismatch");
    expect(cliErrorBody(err, "req-4")).toEqual({
      success: false,
      error: {
        code: "CONFLICT",
        message: "Version mismatch",
      },
      meta: { apiVersion: 1, requestId: "req-4" },
    });
    const body = cliErrorBody(err, "req-4");
    expect("resource" in body.error).toBe(false);
    expect("action" in body.error).toBe(false);
    expect("hint" in body.error).toBe(false);
    expect("details" in body.error).toBe(false);
  });

  it("builds cliErrorBody from raw failure objects preserving optional fields", () => {
    const body = cliErrorBody(
      {
        code: "VALIDATION_FAILED",
        status: 422,
        exit: 2,
        message: "Invalid payload",
        resource: "expenses",
        action: "create",
        hint: "Fix the fields below.",
        details: [{ path: "amount", message: "Must be positive" }],
      },
      "req-5",
    );
    expect(body).toEqual({
      success: false,
      error: {
        code: "VALIDATION_FAILED",
        message: "Invalid payload",
        resource: "expenses",
        action: "create",
        hint: "Fix the fields below.",
        details: [{ path: "amount", message: "Must be positive" }],
      },
      meta: { apiVersion: 1, requestId: "req-5" },
    });
  });

  it("maps Zod issues to sanitized path/message entries without values", () => {
    const result = zodDetails({
      issues: [
        { path: ["payload", "items", 0, "name"], message: "Required" },
        { path: [], message: "Expected object" },
        { path: [Symbol("secret")], message: "Invalid key" },
      ],
    });
    expect(result).toEqual([
      { path: "payload.items.0.name", message: "Required" },
      { path: "input", message: "Expected object" },
      { path: "Symbol(secret)", message: "Invalid key" },
    ]);
  });

  it("ranks exact, prefix, and edit-distance matches in closestNames", () => {
    const candidates = ["expenses", "expense-spaces", "notes", "habits"];
    expect(closestNames("EXPENSES", candidates)).toEqual([
      "expenses",
      "expense-spaces",
    ]);
    expect(closestNames("expens", candidates)).toEqual([
      "expenses",
      "expense-spaces",
    ]);
    expect(closestNames("habts", candidates)).toEqual(["habits"]);
  });

  it("filters weak matches, caps closestNames at three, and handles empty lists", () => {
    expect(closestNames("zzzzzz", ["notes", "todo", "habits"])).toEqual([]);
    expect(
      closestNames("item", ["item", "item1", "item2", "item3", "item4"]),
    ).toHaveLength(3);
    expect(closestNames("notes", [])).toEqual([]);
  });
});
