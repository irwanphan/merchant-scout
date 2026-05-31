import { Link } from "react-router";
import { format } from "date-fns";
import type { Route } from "./+types/index";
import { db } from "~/lib/db";
import { scrapeJobs } from "~/lib/db/schema";
import { desc, eq } from "drizzle-orm";
import { PageHeader } from "~/components/layout/page-header";
import { Badge } from "~/components/ui/badge";
import { DataTable, type ColumnDef } from "~/components/data-table/data-table";
import { Button } from "~/components/ui/button";

type FlashKind = "ran" | "queued" | "error";
interface Flash {
  kind: FlashKind;
  message: string;
}

function parseFlash(url: URL): Flash | null {
  const ran = url.searchParams.get("ran");
  if (ran) return { kind: "ran", message: `Scrape job #${ran} selesai. Lihat baris pertama.` };
  if (url.searchParams.get("queued")) {
    return {
      kind: "queued",
      message:
        "Job di-enqueue ke BullMQ. Pastikan `npm run worker` running supaya diproses.",
    };
  }
  const err = url.searchParams.get("error");
  if (err) return { kind: "error", message: err };
  return null;
}

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const flash = parseFlash(url);
  let ranJob: { itemsFound: number; itemsAccepted: number; status: string } | null = null;
  if (flash?.kind === "ran") {
    const ranId = Number(url.searchParams.get("ran"));
    if (Number.isFinite(ranId)) {
      const row = await db.query.scrapeJobs.findFirst({
        where: eq(scrapeJobs.id, ranId),
        columns: { itemsFound: true, itemsAccepted: true, status: true },
      });
      if (row) ranJob = row;
    }
  }
  const rows = await db.query.scrapeJobs.findMany({
    orderBy: [desc(scrapeJobs.createdAt)],
    limit: 100,
    with: { marketplace: true, target: { with: { product: true } } },
  });
  return { rows, flash, ranJob };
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
    <div className="space-y-4">
      <PageHeader title="Jobs" description="Riwayat eksekusi scraping (100 terakhir)." />
      {loaderData.flash && <FlashBanner flash={loaderData.flash} ranJob={loaderData.ranJob} />}
      <DataTable
        columns={columns}
        rows={loaderData.rows}
        rowKey={(r) => r.id}
        emptyState="Belum ada job. Trigger via /targets → Run now, atau `npm run schedule:scrape`."
      />
    </div>
  );
}

function FlashBanner({
  flash,
  ranJob,
}: {
  flash: Flash;
  ranJob: { itemsFound: number; itemsAccepted: number; status: string } | null;
}) {
  const styles =
    flash.kind === "error"
      ? "border-[var(--color-danger)] bg-red-50 text-[var(--color-danger)]"
      : flash.kind === "queued"
        ? "border-[var(--color-warning)] bg-amber-50 text-amber-900"
        : "border-[var(--color-success)] bg-emerald-50 text-emerald-900";

  return (
    <div className={`rounded-md border px-3 py-2 text-sm ${styles}`}>
      <div className="font-medium">{flash.message}</div>
      {ranJob && (
        <div className="mt-0.5 text-xs opacity-80">
          Status: <span className="font-mono">{ranJob.status}</span> · found{" "}
          {ranJob.itemsFound} · accepted {ranJob.itemsAccepted}
        </div>
      )}
    </div>
  );
}
