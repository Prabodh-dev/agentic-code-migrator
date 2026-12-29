import { buildZip } from "./export/zip";
import type { ReportInput } from "./export/report";

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function downloadZip(input: ReportInput): Promise<void> {
  downloadBlob(await buildZip(input).generateAsync({ type: "blob" }), "migrated-code.zip");
}
