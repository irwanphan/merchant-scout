import { eq } from "drizzle-orm";
import { Link } from "react-router";
import type { Route } from "./+types/detail";
import { db } from "~/lib/db";
import { listings, products } from "~/lib/db/schema";
import { PageHeader } from "~/components/layout/page-header";
import { Card, CardBody, CardHeader } from "~/components/ui/card";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { DataTable, type ColumnDef } from "~/components/data-table/data-table";
import { formatIDR, formatNumber } from "~/lib/utils";
import { ANOMALY_REASON_LABELS } from "~/lib/constants";

export async function loader({ params }: Route.LoaderArgs) {
  const id = Number(params.id);
  const product = await db.query.products.findFirst({
    where: eq(products.id, id),
    with: { brand: true, category: true },
  });
  if (!product) throw new Response("Not found", { status: 404 });
  const recentListings = await db.query.listings.findMany({
    where: eq(listings.productId, id),
    with: { marketplace: true, store: true },
    orderBy: (t, { desc }) => [desc(t.seenAt)],
    limit: 50,
  });
  return { product, recentListings };
}

type Listing = Awaited<ReturnType<typeof loader>>["recentListings"][number];

const columns: ColumnDef<Listing>[] = [
  {
    key: "marketplace",
    header: "Marketplace",
    accessor: (l) => <span className="capitalize">{l.marketplace.name}</span>,
  },
  { key: "store", header: "Store", accessor: (l) => l.store?.name ?? "—" },
  {
    key: "title",
    header: "Title",
    accessor: (l) => (
      <a
        href={l.url}
        target="_blank"
        rel="noreferrer"
        className="text-[var(--color-brand)] hover:underline"
      >
        {l.title}
      </a>
    ),
  },
  { key: "price", header: "Harga", accessor: (l) => formatIDR(l.price), align: "right" },
  { key: "sold", header: "Sold", accessor: (l) => formatNumber(l.soldCount), align: "right" },
  {
    key: "anomaly",
    header: "Status",
    accessor: (l) =>
      l.isAnomaly ? (
        <Badge tone="warning">
          {l.anomalyReason ? ANOMALY_REASON_LABELS[l.anomalyReason] : "Anomali"}
        </Badge>
      ) : (
        <Badge tone="success">OK</Badge>
      ),
  },
];

export default function ProductDetail({ loaderData }: Route.ComponentProps) {
  const { product, recentListings } = loaderData;
  return (
    <div>
      <PageHeader
        title={product.name}
        description={`${product.brand.name} • ${product.category.name} • SKU ${product.sku}`}
        actions={
          <div className="flex gap-2">
            <Link to="/products">
              <Button variant="secondary">Kembali</Button>
            </Link>
            <Link to={`/products/${product.id}/edit`}>
              <Button>Edit</Button>
            </Link>
          </div>
        }
      />
      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardHeader title="Harga referensi" />
          <CardBody>
            <div className="text-2xl font-semibold">{formatIDR(product.referencePrice)}</div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Range wajar" />
          <CardBody>
            <div className="text-sm text-[var(--color-text-muted)]">
              {formatIDR(product.minPrice)} – {formatIDR(product.maxPrice)}
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Keywords" />
          <CardBody>
            <div className="flex flex-wrap gap-1.5">
              {(product.keywords ?? []).length === 0 ? (
                <span className="text-sm text-[var(--color-text-muted)]">—</span>
              ) : (
                (product.keywords ?? []).map((k) => (
                  <Badge key={k} tone="neutral">
                    {k}
                  </Badge>
                ))
              )}
            </div>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Listing terbaru" description="50 listing terakhir dari semua marketplace." />
        <DataTable columns={columns} rows={recentListings} rowKey={(r) => r.id} />
      </Card>
    </div>
  );
}
