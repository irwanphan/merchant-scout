import type { Route } from "./+types/index";
import { db } from "~/lib/db";
import { reports } from "~/lib/db/schema";
import { desc } from "drizzle-orm";
import { format } from "date-fns";
import { PageHeader } from "~/components/layout/page-header";
import { Badge } from "~/components/ui/badge";
import { DataTable, type ColumnDef } from "~/components/data-table/data-table";

export async function loader(_args: Route.LoaderArgs) {
  const rows = await db.query.reports.findMany({
    orderBy: [desc(reports.createdAt)],
    limit: 50,
  });
  return { rows };
}

type Row = Awaited<ReturnType<typeof loader>>["rows"][number];

const columns: ColumnDef<Row>[] = [
  { key: "title", header: "Judul", accessor: (r) => <span className="font-medium">{r.title}</span> },
  {
    key: "period",
    header: "Periode",
    accessor: (r) => `${format(r.periodStart, "d MMM")} – ${format(r.periodEnd, "d MMM yyyy")}`,
  },
  {
    key: "status",
    header: "Status",
    accessor: (r) => (
      <Badge
        tone={
          r.status === "ready" ? "success" : r.status === "failed" ? "danger" : "neutral"
        }
      >
        {r.status}
      </Badge>
    ),
  },
  {
    key: "files",
    header: "File",
    accessor: (r) => (
      <div className="flex gap-2 text-xs">
        {r.excelPath && (
          <a className="text-[var(--color-brand)] underline" href={r.excelPath}>
            Excel
          </a>
        )}
        {r.pdfPath && (
          <a className="text-[var(--color-brand)] underline" href={r.pdfPath}>
            PDF
          </a>
        )}
      </div>
    ),
  },
];

export default function ReportsIndex({ loaderData }: Route.ComponentProps) {
  return (
    <div>
      <PageHeader
        title="Reports"
        description="Laporan mingguan untuk dikirim ke pusat. Generator dijadwalkan otomatis Senin pagi."
      />
      <DataTable
        columns={columns}
        rows={loaderData.rows}
        rowKey={(r) => r.id}
        emptyState="Belum ada laporan. Akan ter-generate otomatis tiap Senin pagi via cron."
      />
    </div>
  );
}
