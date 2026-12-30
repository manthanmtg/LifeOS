// @vitest-environment node
import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveShare } from "@/lib/expense-spaces/public-share";
import { GET } from "../route";

vi.mock("@/lib/expense-spaces/public-share", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/expense-spaces/public-share")
  >("@/lib/expense-spaces/public-share");
  return {
    ...actual,
    resolveShare: vi.fn(),
  };
});

const validToken = "a".repeat(43);

function mockResolved(findOne: ReturnType<typeof vi.fn>, spaceKey = "space-a") {
  vi.mocked(resolveShare).mockResolvedValue({
    db: { collection: () => ({ findOne }) },
    space: { space_key: spaceKey },
  } as never);
}

function makeRequest(id: string, kind: string, query = "") {
  return {
    request: new Request(
      `http://localhost/api/shared/expense-space/${validToken}/attachment/${kind}/${id}${query}`,
    ),
    context: {
      params: Promise.resolve({ token: validToken, kind, id }),
    },
  };
}

describe("GET /api/shared/expense-space/[token]/attachment/[kind]/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects an invalid ObjectId without resolving the share", async () => {
    const { request, context } = makeRequest("not-an-id", "document");
    const response = await GET(request, context);

    expect(response.status).toBe(404);
    expect(resolveShare).not.toHaveBeenCalled();
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("rejects unsupported attachment kinds without resolving the share", async () => {
    const id = new ObjectId().toHexString();
    const { request, context } = makeRequest(id, "invoice");
    const response = await GET(request, context);

    expect(response.status).toBe(404);
    expect(resolveShare).not.toHaveBeenCalled();
  });

  it("returns 404 with share headers when the share cannot be resolved", async () => {
    vi.mocked(resolveShare).mockResolvedValue(null);
    const id = new ObjectId().toHexString();
    const { request, context } = makeRequest(id, "document");
    const response = await GET(request, context);

    expect(response.status).toBe(404);
    expect(resolveShare).toHaveBeenCalledWith(validToken);
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("scopes document lookup by module_type and space_key and returns 404 when missing", async () => {
    const id = new ObjectId();
    const findOne = vi.fn().mockResolvedValue(null);
    mockResolved(findOne, "trip-2026");

    const { request, context } = makeRequest(id.toHexString(), "document");
    const response = await GET(request, context);

    expect(response.status).toBe(404);
    expect(findOne).toHaveBeenCalledWith({
      _id: id,
      module_type: "expense_space_document",
      "payload.space_key": "trip-2026",
    });
  });

  it("serves an allowed inline document with sandbox CSP and share headers", async () => {
    const id = new ObjectId();
    const content = Buffer.from("%PDF-1.4 test");
    const findOne = vi.fn().mockResolvedValue({
      _id: id,
      payload: {
        filename: "itinerary.pdf",
        content_type: "application/pdf",
        data: content.toString("base64"),
      },
    });
    mockResolved(findOne);

    const { request, context } = makeRequest(id.toHexString(), "document");
    const response = await GET(request, context);

    expect(response.status).toBe(200);
    expect(Buffer.from(await response.arrayBuffer())).toEqual(content);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-length")).toBe(String(content.length));
    expect(response.headers.get("content-disposition")).toBe(
      "inline; filename*=UTF-8''itinerary.pdf",
    );
    expect(response.headers.get("content-security-policy")).toBe(
      "default-src 'none'; sandbox",
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it.each(["image/svg+xml", "text/html", undefined])(
    "forces download as octet-stream for non-inline content type %s",
    async (contentType) => {
      const id = new ObjectId();
      const content = Buffer.from("<svg></svg>");
      const findOne = vi.fn().mockResolvedValue({
        _id: id,
        payload: {
          filename: "unsafe file.svg",
          content_type: contentType,
          data: content.toString("base64"),
        },
      });
      mockResolved(findOne);

      const { request, context } = makeRequest(id.toHexString(), "document");
      const response = await GET(request, context);

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe(
        "application/octet-stream",
      );
      expect(response.headers.get("content-disposition")).toBe(
        "attachment; filename*=UTF-8''unsafe%20file.svg",
      );
      expect(response.headers.get("content-security-policy")).toBe(
        "default-src 'none'; sandbox",
      );
    },
  );

  it("defaults receipt index to 0 and queries expense_space_entry records", async () => {
    const id = new ObjectId();
    const content = Buffer.from("png-bytes");
    const findOne = vi.fn().mockResolvedValue({
      _id: id,
      payload: {
        receipts: [
          {
            filename: "café bill.png",
            content_type: "image/png",
            data: content.toString("base64"),
          },
        ],
      },
    });
    mockResolved(findOne);

    const { request, context } = makeRequest(id.toHexString(), "receipt");
    const response = await GET(request, context);

    expect(response.status).toBe(200);
    expect(findOne).toHaveBeenCalledWith({
      _id: id,
      module_type: "expense_space_entry",
      "payload.space_key": "space-a",
    });
    expect(Buffer.from(await response.arrayBuffer())).toEqual(content);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("content-disposition")).toBe(
      `inline; filename*=UTF-8''${encodeURIComponent("café bill.png")}`,
    );
  });

  it("selects legacy receipt after payload.receipts entries by index", async () => {
    const id = new ObjectId();
    const legacy = Buffer.from("legacy-jpeg");
    const findOne = vi.fn().mockResolvedValue({
      _id: id,
      payload: {
        receipts: [
          {
            filename: "first.png",
            content_type: "image/png",
            data: Buffer.from("first").toString("base64"),
          },
        ],
        receipt: {
          filename: "legacy.jpg",
          content_type: "image/jpeg",
          data: legacy.toString("base64"),
        },
      },
    });
    mockResolved(findOne);

    const { request, context } = makeRequest(
      id.toHexString(),
      "receipt",
      "?index=1",
    );
    const response = await GET(request, context);

    expect(response.status).toBe(200);
    expect(Buffer.from(await response.arrayBuffer())).toEqual(legacy);
    expect(response.headers.get("content-type")).toBe("image/jpeg");
    expect(response.headers.get("content-disposition")).toBe(
      "inline; filename*=UTF-8''legacy.jpg",
    );
  });

  it.each(["-1", "1.5", "abc", "9007199254740993"])(
    "returns 404 for invalid receipt index %s",
    async (badIndex) => {
      const id = new ObjectId();
      const findOne = vi.fn().mockResolvedValue({
        _id: id,
        payload: {
          receipts: [
            {
              filename: "ok.png",
              content_type: "image/png",
              data: Buffer.from("ok").toString("base64"),
            },
          ],
        },
      });
      mockResolved(findOne);

      const { request, context } = makeRequest(
        id.toHexString(),
        "receipt",
        `?index=${encodeURIComponent(badIndex)}`,
      );
      const response = await GET(request, context);

      expect(response.status).toBe(404);
    },
  );

  it("returns 404 when receipt index is out of range or file data is missing", async () => {
    const id = new ObjectId();
    const findOne = vi
      .fn()
      .mockResolvedValueOnce({
        _id: id,
        payload: { receipts: [] },
      })
      .mockResolvedValueOnce({
        _id: id,
        payload: {
          filename: "empty.pdf",
          content_type: "application/pdf",
        },
      });
    mockResolved(findOne);

    const missingReceipt = makeRequest(id.toHexString(), "receipt", "?index=0");
    expect(
      (await GET(missingReceipt.request, missingReceipt.context)).status,
    ).toBe(404);

    const missingData = makeRequest(id.toHexString(), "document");
    expect((await GET(missingData.request, missingData.context)).status).toBe(
      404,
    );
  });

  it("returns a safe 500 response with share headers on unexpected errors", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(resolveShare).mockRejectedValue(new Error("db connection lost"));
    const id = new ObjectId().toHexString();
    const { request, context } = makeRequest(id, "document");

    const response = await GET(request, context);

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: "Unable to load attachment",
    });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(errSpy).toHaveBeenCalledWith(
      "[Expense Spaces] public attachment read failed",
      { error_type: "Error" },
    );
    errSpy.mockRestore();
  });
});
