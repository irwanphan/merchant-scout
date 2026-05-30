import ExcelJS from "exceljs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "../db";
import { reports } from "../db/schema";
import { eq } from "drizzle-orm";
import { insightsService } from "./insights.service";
import { format } from "date-fns";

/**
 * ReportService — generate laporan mingguan dalam format Excel.
 *
 * SOLID:
 * - SRP: hanya orkestrasi pembuatan file laporan.
 * - OCP: bisa di-extend dengan PDF generator tanpa ubah caller.
 */
export class ReportService {
  async generateWeeklyReport(periodStart: Date, periodEnd: Date) {
    const title = `Weekly Report ${format(periodStart, "d MMM")} – ${format(
      periodEnd,
      "d MMM yyyy"
    )}`;

    const [report] = await db
      .insert(reports)
      .values({ title, periodStart, periodEnd, status: "generating" })
      .returning();

    try {
      const summary = await insightsService.productPriceSummary(periodStart, periodEnd);
      const kpi = await insightsService.dashboardKpi(periodStart, periodEnd);

      const wb = new ExcelJS.Workbook();
      wb.creator = "Merchant Scout";
      wb.created = new Date();

      const sumSheet = wb.addWorksheet("Summary");
      sumSheet.columns = [
        { header: "Metric", key: "metric", width: 30 },
        { header: "Value", key: "value", width: 20 },
      ];
      sumSheet.addRows([
        { metric: "Period", value: title },
        { metric: "Total listings", value: kpi?.totalListings ?? 0 },
        { metric: "Anomaly count", value: kpi?.anomalyCount ?? 0 },
        { metric: "Unique products", value: kpi?.uniqueProducts ?? 0 },
        { metric: "Unique stores", value: kpi?.uniqueStores ?? 0 },
        { metric: "Average price (IDR)", value: Math.round(kpi?.avgPrice ?? 0) },
      ]);
      sumSheet.getRow(1).font = { bold: true };

      const detail = wb.addWorksheet("Price Comparison");
      detail.columns = [
        { header: "Product", key: "product", width: 36 },
        { header: "Brand", key: "brand", width: 16 },
        { header: "Own?", key: "own", width: 8 },
        { header: "Marketplace", key: "marketplace", width: 14 },
        { header: "Listings", key: "count", width: 10 },
        { header: "Median (IDR)", key: "median", width: 16 },
        { header: "Min (IDR)", key: "min", width: 14 },
        { header: "Max (IDR)", key: "max", width: 14 },
        { header: "Total Sold", key: "sold", width: 12 },
      ];
      for (const row of summary) {
        detail.addRow({
          product: row.productName,
          brand: row.brandName,
          own: row.isOwn ? "Yes" : "",
          marketplace: row.marketplaceName,
          count: row.listingCount,
          median: Math.round(row.medianPrice ?? 0),
          min: Math.round(row.minPrice ?? 0),
          max: Math.round(row.maxPrice ?? 0),
          sold: row.totalSold,
        });
      }
      detail.getRow(1).font = { bold: true };

      const outDir = path.resolve(process.cwd(), "storage", "reports");
      await mkdir(outDir, { recursive: true });
      const filename = `report-${format(periodEnd, "yyyy-MM-dd")}.xlsx`;
      const fullPath = path.join(outDir, filename);
      const buffer = await wb.xlsx.writeBuffer();
      await writeFile(fullPath, Buffer.from(buffer));

      await db
        .update(reports)
        .set({ status: "ready", excelPath: fullPath, summary: { kpi } })
        .where(eq(reports.id, report.id));

      return { id: report.id, path: fullPath };
    } catch (err) {
      await db
        .update(reports)
        .set({ status: "failed", summary: { error: String(err) } })
        .where(eq(reports.id, report.id));
      throw err;
    }
  }
}
