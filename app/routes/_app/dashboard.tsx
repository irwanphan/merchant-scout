import { subDays } from "date-fns";
import type { Route } from "./+types/dashboard";
import { PageHeader } from "~/components/layout/page-header";
import { Card, CardBody, CardHeader } from "~/components/ui/card";
import { Badge } from "~/components/ui/badge";
import { insightsService } from "~/lib/services/insights.service";
import { formatIDR, formatNumber } from "~/lib/utils";
import { db } from "~/lib/db";
import { scrapeJobs } from "~/lib/db/schema";
import { desc } from "drizzle-orm";

export async function loader(_args: Route.LoaderArgs) {
  const periodEnd = new Date();
  const periodStart = subDays(periodEnd, 7);
  const kpi = await insightsService.dashboardKpi(periodStart, periodEnd);
  const summary = await insightsService.productPriceSummary(periodStart, periodEnd);
  const recentJobs = await db.query.scrapeJobs.findMany({
    orderBy: [desc(scrapeJobs.createdAt)],
    limit: 6,
    with: { marketplace: true },
  });
  return { kpi, summary, recentJobs };
}

export default function Dashboard({ loaderData }: Route.ComponentProps) {
  const { kpi, summary, recentJobs } = loaderData;

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Ringkasan harga & aktivitas scraping 7 hari terakhir."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Total listing" value={formatNumber(kpi?.totalListings ?? 0)} />
        <Kpi
          label="Anomali terdeteksi"
          value={formatNumber(kpi?.anomalyCount ?? 0)}
          tone={(kpi?.anomalyCount ?? 0) > 0 ? "warning" : "neutral"}
        />
        <Kpi label="Produk terpantau" value={formatNumber(kpi?.uniqueProducts ?? 0)} />
        <Kpi label="Rata-rata harga" value={formatIDR(kpi?.avgPrice ?? null)} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Top produk (7 hari)" description="Median harga & volume listing per marketplace." />
          <CardBody className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="bg-[var(--color-surface-muted)] text-xs uppercase tracking-wide text-[var(--color-text-muted)]">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Produk</th>
                  <th className="px-4 py-3 text-left font-medium">Brand</th>
                  <th className="px-4 py-3 text-left font-medium">Marketplace</th>
                  <th className="px-4 py-3 text-right font-medium">Listing</th>
                  <th className="px-4 py-3 text-right font-medium">Median</th>
                </tr>
              </thead>
              <tbody>
                {summary.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-[var(--color-text-muted)]">
                      Belum ada data. Jalankan scrape pertama Anda dari halaman Targets.
                    </td>
                  </tr>
                ) : (
                  summary.slice(0, 8).map((row) => (
                    <tr
                      key={`${row.productId}-${row.marketplaceCode}`}
                      className="border-t border-[var(--color-border)]"
                    >
                      <td className="px-4 py-3">{row.productName}</td>
                      <td className="px-4 py-3">
                        <Badge tone={row.isOwn ? "brand" : "neutral"}>{row.brandName}</Badge>
                      </td>
                      <td className="px-4 py-3 capitalize">{row.marketplaceName}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatNumber(row.listingCount)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatIDR(row.medianPrice)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Job terkini" description="6 eksekusi scraping terakhir." />
          <CardBody className="space-y-3">
            {recentJobs.length === 0 ? (
              <p className="text-sm text-[var(--color-text-muted)]">Belum ada job.</p>
            ) : (
              recentJobs.map((j) => (
                <div
                  key={j.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-[var(--color-border)] px-3 py-2"
                >
                  <div className="text-sm">
                    <div className="font-medium capitalize">{j.marketplace.name}</div>
                    <div className="text-xs text-[var(--color-text-muted)]">
                      {j.itemsAccepted}/{j.itemsFound} listings
                    </div>
                  </div>
                  <Badge tone={statusTone(j.status)}>{j.status}</Badge>
                </div>
              ))
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Kpi({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "neutral" | "warning" | "success";
}) {
  return (
    <Card>
      <CardBody className="space-y-1">
        <div className="text-xs uppercase tracking-wide text-[var(--color-text-muted)]">{label}</div>
        <div
          className={
            tone === "warning"
              ? "text-2xl font-semibold text-[var(--color-warning)]"
              : tone === "success"
                ? "text-2xl font-semibold text-[var(--color-success)]"
                : "text-2xl font-semibold text-[var(--color-text)]"
          }
        >
          {value}
        </div>
      </CardBody>
    </Card>
  );
}

function statusTone(status: string): "neutral" | "brand" | "success" | "warning" | "danger" {
  switch (status) {
    case "succeeded":
      return "success";
    case "failed":
      return "danger";
    case "partial":
      return "warning";
    case "running":
      return "brand";
    default:
      return "neutral";
  }
}
