import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { ApiError, ApiSuccess } from "@/lib/api-response";
import { readBoundedBody } from "@/lib/cli/body";
import { CliApiError } from "@/lib/cli/errors";
import { recordMutation } from "@/lib/metrics/server";
import { isDocumentWrite } from "@/lib/insurance/documents";
import {
  downloadDocument,
  writeDocument,
} from "@/lib/insurance/document-store";

type Params = { params: Promise<{ id: string }> };
async function admin() {
  const token = (await cookies()).get("lifeos_token")?.value;
  return token && (await verifyToken(token))?.sub === "admin";
}
function failure(error: unknown) {
  if (error instanceof CliApiError)
    return ApiError(error.message, error.failure.status);
  return ApiError("Could not access policy documents.", 500);
}
export async function GET(request: Request, { params }: Params) {
  try {
    if (!(await admin())) return ApiError("Unauthorized", 401);
    const { id } = await params;
    const query = new URL(request.url).searchParams;
    const { data: file } = await downloadDocument({
      id,
      db: await getDb(),
      query,
      body: { input: { documentId: query.get("documentId") } },
    });
    return new Response(Buffer.from(file.data, "base64"), {
      headers: {
        "Content-Type": file.contentType,
        "Content-Disposition":
          "attachment; filename*=UTF-8''" +
          encodeURIComponent(file.filename).replace(
            /['()*]/g,
            (c) => "%" + c.charCodeAt(0).toString(16),
          ),
        "Content-Length": String(file.size),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request, { params }: Params) {
  try {
    if (!(await admin())) return ApiError("Unauthorized", 401);
    const { id } = await params;
    const raw = await readBoundedBody(request, {
      limitBytes: 15 * 1024 * 1024,
    });
    let body;
    try {
      body = JSON.parse(raw ?? "");
    } catch {
      return ApiError("Invalid request.", 400);
    }
    const action = body?.action;
    if (!isDocumentWrite(action))
      return ApiError("Unknown document action.", 400);
    const version = request.headers.get("if-match") ?? undefined;
    const result = await writeDocument(
      {
        id,
        db: await getDb(),
        query: new URLSearchParams(),
        body: { version, input: body.input },
      },
      action,
    );
    if (result.status === 202) return ApiSuccess(result.data, 202);
    recordMutation("insurance", action);
    return ApiSuccess(result.data);
  } catch (error) {
    return failure(error);
  }
}
