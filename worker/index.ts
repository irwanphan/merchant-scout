import "dotenv/config";
import { createScrapeWorker, createReportWorker } from "../app/lib/queue";
import { ScrapeService } from "../app/lib/services/scrape.service";
import { ReportService } from "../app/lib/services/report.service";

const scrape = ScrapeService.fromEnv();
const reports = new ReportService();

const scrapeWorker = createScrapeWorker(async (job) => {
  console.log(`[scrape] target=${job.data.targetId} via=${job.data.triggeredBy}`);
  const result = await scrape.run({
    targetId: job.data.targetId,
    triggeredBy: job.data.triggeredBy,
  });
  console.log(`[scrape] done jobId=${result.jobId} accepted=${result.itemsAccepted}`);
  return result;
});

const reportWorker = createReportWorker(async (job) => {
  console.log(`[report] period=${job.data.periodStart} -> ${job.data.periodEnd}`);
  const result = await reports.generateWeeklyReport(
    new Date(job.data.periodStart),
    new Date(job.data.periodEnd)
  );
  console.log(`[report] done id=${result.id}`);
  return result;
});

scrapeWorker.on("failed", (job, err) => {
  console.error(`[scrape] failed targetId=${job?.data.targetId}`, err);
});
reportWorker.on("failed", (job, err) => {
  console.error(`[report] failed`, err);
});

console.log("Workers ready: scrape, report");
