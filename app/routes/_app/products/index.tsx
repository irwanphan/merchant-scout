import { Link } from "react-router";
import { desc } from "drizzle-orm";
import type { Route } from "./+types/index";
import { db } from "~/lib/db";
import { products } from "~/lib/db/schema";
import { PageHeader } from "~/components/layout/page-header";
import { Button } from "~/components/ui/button";
import { Badge } from "~/components/ui/badge";
import { DataTable, type ColumnDef } from "~/components/data-table/data-table";
import { formatIDR } from "~/lib/utils";

export async function loader(_args: Route.LoaderArgs) {
  const rows = await db.query.products.findMany({
    with: { brand: true, category: true },
    orderBy: [desc(products.createdAt)],
  });
  return { rows };
}

type Row = Awaited<ReturnType<typeof loader>>["rows"][number];

const columns: ColumnDef<Row>[] = [
  {
    key: "name",
    header: "Produk",
    accessor: (r) => (
      <Link
        to={`/products/${r.id}`}
        className="font-medium text-[var(--color-text)] hover:text-[var(--color-brand)] hover:underline"
      >
        {r.name}
      </Link>
    ),
  },
  { key: "sku", header: "SKU", accessor: (r) => <code className="text-xs">{r.sku}</code> },
  {
    key: "brand",
    header: "Brand",
    accessor: (r) => <Badge tone={r.brand.isOwn ? "brand" : "neutral"}>{r.brand.name}</Badge>,
  },
  { key: "category", header: "Kategori", accessor: (r) => r.category.name },
  {
    key: "guard",
    header: "Price guard",
    accessor: (r) => (
      <span className="text-xs text-[var(--color-text-muted)]">
        {formatIDR(r.minPrice)} – {formatIDR(r.maxPrice)}
      </span>
    ),
    align: "right",
  },
  {
    key: "active",
    header: "Status",
    accessor: (r) => (
      <Badge tone={r.isActive ? "success" : "neutral"}>{r.isActive ? "Aktif" : "Nonaktif"}</Badge>
    ),
  },
  {
    key: "actions",
    header: "",
    align: "right",
    accessor: (r) => (
      <Link
        to={`/products/${r.id}/edit`}
        className="text-xs font-medium text-[var(--color-brand)] hover:underline"
      >
        Edit
      </Link>
    ),
  },
];

export default function ProductsIndex({ loaderData }: Route.ComponentProps) {
  return (
    <div>
      <PageHeader
        title="Products"
        description="Master katalog produk yang dimonitor."
        actions={
          <Link to="/products/new">
            <Button>Tambah produk</Button>
          </Link>
        }
      />
      <DataTable
        columns={columns}
        rows={loaderData.rows}
        rowKey={(r) => r.id}
        emptyState="Belum ada produk. Mulai dengan menambahkan SKU pertama."
      />
    </div>
  );
}
