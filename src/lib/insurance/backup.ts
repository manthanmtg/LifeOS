import type { Policy } from "./model";
import { decodeInsuranceFile } from "./file-data";

// Restore regenerates Mongo ids. Each private upload belongs to exactly one
// policy via its stable document UUID, even after that remapping.
export function validateInsuranceBackup(rows: Record<string, unknown>[]) {
  const files = new Map<string, number>();
  for (const row of rows) {
    if (row.module_type !== "insurance_file") continue;
    const { key, data } = row.payload as { key: string; data: string };
    const bytes = decodeInsuranceFile(data);
    if (files.has(key) || !bytes) return false;
    files.set(key, bytes.length);
  }
  for (const row of rows) {
    if (row.module_type !== "insurance_policy") continue;
    for (const doc of (row.payload as Policy).documents ?? []) {
      if (doc.kind !== "file") continue;
      if (files.get(doc.id) !== doc.size) return false;
      files.delete(doc.id);
    }
  }
  return files.size === 0;
}
