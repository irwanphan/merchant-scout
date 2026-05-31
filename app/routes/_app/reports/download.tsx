import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { Route } from "./+types/download";
import { db } from "~/lib/db";

export async function loader({ params }: Route.LoaderArgs) {
  const id = Number(params.id);
  if (!Number.isFinite(id)) {
    throw new Response("Invalid report id", { status: 400 });
  }

  const report = await db.query.reports.findFirst({
    where: (r, { eq }) => eq(r.id, id),
  });
  if (!report) throw new Response("Report not found", { status: 404 });
  if (!report.excelPath) {
    throw new Response("Report belum siap (file Excel belum di-generate)", { status: 404 });
  }

  // Jaga supaya hanya bisa baca file di dalam ./storage/reports
  const baseDir = path.resolve(process.cwd(), "storage", "reports");
  const fullPath = path.resolve(report.excelPath);
  if (!fullPath.startsWith(baseDir)) {
    throw new Response("Forbidden", { status: 403 });
  }

  try {
    await stat(fullPath);
  } catch {
    throw new Response("File hilang di disk", { status: 404 });
  }

  const buffer = await readFile(fullPath);
  const filename = path.basename(fullPath);

  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Length": String(buffer.byteLength),
    },
  });
}
