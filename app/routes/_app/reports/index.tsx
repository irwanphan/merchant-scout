import type { Route } from "./+types/index";
import { db } from "~/lib/db";
import { reports } from "~/lib/db/schema";
import { desc } from "drizzle-orm";
import { format } from "date-fns";
import { Form, useNavigation } from "react-router";
import { PageHeader } from "~/components/layout/page-header";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardBody, CardHeader } from "~/components/ui/card";
import { Field, Select } from "~/components/ui/input";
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
  {
    key: "title",
    header: "Judul",
    accessor: (r) => <span className="font-medium">{r.title}</span>,
  },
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
        tone={r.status === "ready" ? "success" : r.status === "failed" ? "danger" : "neutral"}
      >
        {r.status}
      </Badge>
    ),
  },
  {
    key: "files",
    header: "File",
    align: "right",
    accessor: (r) =>
      r.status === "ready" && r.excelPath ? (
        <a
          className="text-[var(--color-brand)] underline"
          href={`/reports/download/${r.id}`}
        >
          Download Excel
        </a>
      ) : (
        <span className="text-xs text-[var(--color-text-faint)]">
          {r.status === "generating" ? "Sedang dibuat…" : "—"}
        </span>
      ),
  },
];

export default function ReportsIndex({ loaderData }: Route.ComponentProps) {
  const nav = useNavigation();
  const isGenerating =
    nav.state !== "idle" && nav.formAction === "/reports/generate";

  return (
    <div className="space-y-4">
      <PageHeader
        title="Reports"
        description="Laporan perbandingan harga. Bisa di-trigger manual atau otomatis tiap Senin pagi via cron."
      />

      <Card>
        <CardHeader
          title="Generate sekarang"
          description="Worker (npm run worker) harus dalam keadaan running."
        />
        <CardBody>
          <Form
            method="post"
            action="/reports/generate"
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <Field
              label="Rentang waktu"
              htmlFor="days"
              hint="Listing dalam N hari terakhir akan masuk ke laporan."
            >
              <Select id="days" name="days" defaultValue="7" className="sm:w-48">
                <option value="1">1 hari terakhir</option>
                <option value="7">7 hari terakhir</option>
                <option value="14">14 hari terakhir</option>
                <option value="30">30 hari terakhir</option>
                <option value="90">90 hari terakhir</option>
              </Select>
            </Field>
            <Button type="submit" disabled={isGenerating}>
              {isGenerating ? "Mengantrekan…" : "Generate"}
            </Button>
          </Form>
        </CardBody>
      </Card>

      <DataTable
        columns={columns}
        rows={loaderData.rows}
        rowKey={(r) => r.id}
        emptyState="Belum ada laporan. Klik Generate di atas, atau tunggu cron Senin pagi."
      />
    </div>
  );
}
