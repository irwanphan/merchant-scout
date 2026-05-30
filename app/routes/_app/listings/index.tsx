import { desc, eq } from "drizzle-orm";
import type { Route } from "./+types/index";
import { db } from "~/lib/db";
import { listings } from "~/lib/db/schema";
import { PageHeader } from "~/components/layout/page-header";
import { Badge } from "~/components/ui/badge";
import { DataTable, type ColumnDef } from "~/components/data-table/data-table";
import { Card, CardBody, CardHeader } from "~/components/ui/card";
import { Field, Select } from "~/components/ui/input";
import { Form, useSearchParams } from "react-router";
import { ANOMALY_REASON_LABELS } from "~/lib/constants";
import { formatIDR, formatNumber } from "~/lib/utils";

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const filter = url.searchParams.get("status") ?? "all";
  const where =
    filter === "anomaly"
      ? eq(listings.isAnomaly, true)
      : filter === "ok"
        ? eq(listings.isAnomaly, false)
        : undefined;
  const rows = await db.query.listings.findMany({
    where,
    with: { marketplace: true, store: true, product: { with: { brand: true } } },
    orderBy: [desc(listings.seenAt)],
    limit: 200,
  });
  return { rows, filter };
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
    accessor: (r) => r.marketplace.name,
  },
  { key: "store", header: "Store", accessor: (r) => r.store?.name ?? "—" },
  {
    key: "title",
    header: "Title",
    accessor: (r) => (
      <a
        href={r.url}
        target="_blank"
        rel="noreferrer"
        className="line-clamp-1 max-w-[260px] text-[var(--color-brand)] hover:underline"
      >
        {r.title}
      </a>
    ),
  },
  { key: "price", header: "Harga", accessor: (r) => formatIDR(r.price), align: "right" },
  { key: "sold", header: "Sold", accessor: (r) => formatNumber(r.soldCount), align: "right" },
  {
    key: "status",
    header: "Status",
    accessor: (r) =>
      r.isAnomaly ? (
        <Badge tone="warning">
          {r.anomalyReason ? ANOMALY_REASON_LABELS[r.anomalyReason] : "Anomali"}
        </Badge>
      ) : (
        <Badge tone="success">OK</Badge>
      ),
  },
];

export default function ListingsIndex({ loaderData }: Route.ComponentProps) {
  const [params] = useSearchParams();
  return (
    <div>
      <PageHeader title="Listings" description="Hasil scraping mentah (200 terbaru)." />
      <Card className="mb-4">
        <CardHeader title="Filter" />
        <CardBody>
          <Form method="get" className="flex items-end gap-3">
            <Field label="Status">
              <Select name="status" defaultValue={params.get("status") ?? "all"}>
                <option value="all">Semua</option>
                <option value="ok">OK saja</option>
                <option value="anomaly">Anomali saja</option>
              </Select>
            </Field>
            <button
              type="submit"
              className="rounded-md bg-[var(--color-brand)] px-4 py-2 text-sm text-white"
            >
              Apply
            </button>
          </Form>
        </CardBody>
      </Card>
      <DataTable columns={columns} rows={loaderData.rows} rowKey={(r) => r.id} />
    </div>
  );
}
