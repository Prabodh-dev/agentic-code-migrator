import JSZip from "jszip";
import { buildReport, migratedRecords, type ReportInput } from "./report";

/**
 * Packs the successful rewrites under their new paths, plus the report.
 */
export function buildZip(input: ReportInput): JSZip {
  const zip = new JSZip();
  const records = migratedRecords(input);

  for (const record of records) {
    zip.file(record.path, record.rewrittenCode);
  }

  const taken = records.some((record) => record.path === "MIGRATION_REPORT.md");
  zip.file(taken ? "MIGRATION_REPORT_SUMMARY.md" : "MIGRATION_REPORT.md", buildReport(input));
  return zip;
}
