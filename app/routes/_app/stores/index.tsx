import { Link } from "react-router";
import type { Route } from "./+types/index";
import { db } from "~/lib/db";
import { stores } from "~/lib/db/schema";
import { PageHeader } from "~/components/layout/page-header";
import { Button } from "~/components/ui/button";
import { Badge } from "~/components/ui/badge";
import { DataTable, type ColumnDef } from "~/components/data-table/data-table";
import { STORE_TIER_LABELS } from "~/lib/constants";

export async function loader(_args: Route.LoaderArgs) {
  const rows = await db.query.stores.findMany({
    with: { marketplace: true },
    orderBy: (t, { desc }) => [desc(t.createdAt)],
  });
  return { rows };
}

type Row = Awaited<ReturnType<typeof loader>>["rows"][number];

const columns: ColumnDef<Row>[] = [
  {
    key: "name",
    header: "Store",
    accessor: (r) => (
      <Link
        to={`/stores/${r.id}/edit`}
        className="font-medium text-[var(--color-text)] hover:text-[var(--color-brand)] hover:underline"
      >
        {r.name}
      </Link>
    ),
  },
  {
    key: "marketplace",
    header: "Marketplace",
    accessor: (r) => <span className="capitalize">{r.marketplace.name}</span>,
  },
  {
    key: "external",
    header: "External ID",
    accessor: (r) => <code className="text-xs">{r.externalId}</code>,
  },
  {
    key: "tier",
    header: "Tier",
    accessor: (r) => (
      <Badge
        tone={
          r.tier === "official" ? "brand" : r.tier === "gold" ? "warning" : "neutral"
        }
      >
        {STORE_TIER_LABELS[r.tier]}
      </Badge>
    ),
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
      <Link
        to={`/stores/${r.id}/edit`}
        className="text-xs font-medium text-[var(--color-brand)] hover:underline"
      >
        Edit
      </Link>
    ),
  },
];

export default function StoresIndex({ loaderData }: Route.ComponentProps) {
  return (
    <div>
      <PageHeader
        title="Stores"
        description="Whitelist toko yang dipantau per marketplace."
        actions={
          <Link to="/stores/new">
            <Button>Tambah store</Button>
          </Link>
        }
      />
      <DataTable
        columns={columns}
        rows={loaderData.rows}
        rowKey={(r) => r.id}
        emptyState="Belum ada store. Daftarkan dealer/seller yang ingin dipantau."
      />
    </div>
  );
}
