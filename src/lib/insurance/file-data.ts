import "server-only";
import { maxBytes } from "./documents";

// Base64 padding allows files one or two bytes over the limit to have the
// same encoded length as an allowed file. Always check the decoded size.
export function decodeInsuranceFile(data: unknown): Buffer | null {
  if (
    typeof data !== "string" ||
    !data ||
    data.length > Math.ceil(maxBytes / 3) * 4
  )
    return null;
  const bytes = Buffer.from(data, "base64");
  return bytes.length &&
    bytes.length <= maxBytes &&
    bytes.toString("base64") === data
    ? bytes
    : null;
}
