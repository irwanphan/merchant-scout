import { Link } from "react-router";
import type { Route } from "./+types/index";
import { db } from "~/lib/db";
import { PageHeader } from "~/components/layout/page-header";
import { Button } from "~/components/ui/button";
import { Badge } from "~/components/ui/badge";
import { DataTable, type ColumnDef } from "~/components/data-table/data-table";
import { format } from "date-fns";

export async function loader(_args: Route.LoaderArgs) {
  const rows = await db.query.scrapeTargets.findMany({
    with: {
      product: { with: { brand: true } },
      marketplace: true,
      store: true,
    },
    orderBy: (t, { desc }) => [desc(t.createdAt)],
  });
  return { rows };
}

type Row = Awaited<ReturnType<typeof loader>>["rows"][number];

const columns: ColumnDef<Row>[] = [
  {
    key: "product",
    header: "Produk",
    accessor: (r) => (
      <div>
        <div className="font-medium">{r.product.name}</div>
        <div className="text-xs text-[var(--color-text-muted)]">{r.product.brand.name}</div>
      </div>
    ),
  },
  {
    key: "marketplace",
    header: "Marketplace",
    accessor: (r) => <span className="capitalize">{r.marketplace.name}</span>,
  },
  { key: "store", header: "Store", accessor: (r) => r.store?.name ?? "(semua)" },
  {
    key: "keyword",
    header: "Keyword",
    accessor: (r) => <code className="text-xs">{r.keyword}</code>,
  },
  {
    key: "lastRun",
    header: "Last run",
    accessor: (r) =>
      r.lastRunAt ? format(r.lastRunAt, "d MMM yyyy HH:mm") : <span className="text-[var(--color-text-faint)]">—</span>,
  },
  {
    key: "active",
    header: "Aktif",
    accessor: (r) => (
      <Badge tone={r.isActive ? "success" : "neutral"}>{r.isActive ? "Ya" : "Tidak"}</Badge>
    ),
  },
  {
    key: "actions",
    header: "",
    align: "right",
    accessor: (r) => (
      <Link to={`/jobs/run/${r.id}`}>
        <Button size="sm" variant="secondary">
          Run now
        </Button>
      </Link>
    ),
  },
];

export default function TargetsIndex({ loaderData }: Route.ComponentProps) {
  return (
    <div>
      <PageHeader
        title="Scrape Targets"
        description="Kombinasi (produk × marketplace × store × keyword) yang aktif dipantau."
        actions={
          <Link to="/targets/new">
            <Button>Tambah target</Button>
          </Link>
        }
      />
      <DataTable
        columns={columns}
        rows={loaderData.rows}
        rowKey={(r) => r.id}
        emptyState="Belum ada target. Buat produk & store dulu, lalu daftarkan target."
      />
    </div>
  );
}
