import { Link } from "react-router";
import { format } from "date-fns";
import type { Route } from "./+types/index";
import { db } from "~/lib/db";
import { scrapeJobs } from "~/lib/db/schema";
import { desc } from "drizzle-orm";
import { PageHeader } from "~/components/layout/page-header";
import { Badge } from "~/components/ui/badge";
import { DataTable, type ColumnDef } from "~/components/data-table/data-table";
import { Button } from "~/components/ui/button";

export async function loader(_args: Route.LoaderArgs) {
  const rows = await db.query.scrapeJobs.findMany({
    orderBy: [desc(scrapeJobs.createdAt)],
    limit: 100,
    with: { marketplace: true, target: { with: { product: true } } },
  });
  return { rows };
}

type Row = Awaited<ReturnType<typeof loader>>["rows"][number];

const columns: ColumnDef<Row>[] = [
  {
    key: "created",
    header: "Waktu",
    accessor: (r) => format(r.createdAt, "d MMM yyyy HH:mm:ss"),
  },
  {
    key: "marketplace",
    header: "Marketplace",
    accessor: (r) => r.marketplace.name,
  },
  {
    key: "target",
    header: "Target",
    accessor: (r) =>
      r.target?.product ? r.target.product.name : <span className="text-[var(--color-text-faint)]">—</span>,
  },
  { key: "found", header: "Found", accessor: (r) => r.itemsFound, align: "right" },
  { key: "accepted", header: "Accepted", accessor: (r) => r.itemsAccepted, align: "right" },
  {
    key: "status",
    header: "Status",
    accessor: (r) => {
      const tone =
        r.status === "succeeded"
          ? "success"
          : r.status === "failed"
            ? "danger"
            : r.status === "partial"
              ? "warning"
              : r.status === "running"
                ? "brand"
                : "neutral";
      return <Badge tone={tone}>{r.status}</Badge>;
    },
  },
  {
    key: "rerun",
    header: "",
    align: "right",
    accessor: (r) =>
      r.target ? (
        <Link to={`/jobs/run/${r.target.id ?? ""}`}>
          <Button size="sm" variant="ghost">
            Re-run
          </Button>
        </Link>
      ) : null,
  },
];

export default function JobsIndex({ loaderData }: Route.ComponentProps) {
  return (
    <div>
      <PageHeader title="Jobs" description="Riwayat eksekusi scraping (100 terakhir)." />
      <DataTable columns={columns} rows={loaderData.rows} rowKey={(r) => r.id} />
    </div>
  );
}
