import "dotenv/config";
import { db } from "../app/lib/db";
import { scrapeTargets } from "../app/lib/db/schema";
import { eq } from "drizzle-orm";
import { getScrapeQueue, getReportQueue } from "../app/lib/queue";
import { subDays } from "date-fns";

/**
 * Scheduler — di-trigger oleh OS cron / Railway cron / GitHub Actions.
 * Membaca semua target aktif, lalu enqueue ke BullMQ.
 *
 * Usage: npm run schedule:scrape   (untuk weekly scrape)
 *        npm run schedule:report   (untuk weekly report)
 */

const command = process.argv[2];

async function scheduleScrape() {
  const targets = await db.query.scrapeTargets.findMany({
    where: eq(scrapeTargets.isActive, true),
  });
  const queue = getScrapeQueue();
  for (const t of targets) {
    await queue.add(
      "scrape",
      { targetId: t.id, triggeredBy: "schedule" },
      { removeOnComplete: 100, removeOnFail: 100, attempts: 2 }
    );
  }
  console.log(`Enqueued ${targets.length} scrape jobs`);
}

async function scheduleReport() {
  const periodEnd = new Date();
  const periodStart = subDays(periodEnd, 7);
  await getReportQueue().add(
    "weekly",
    {
      periodStart: periodStart.toISOString(),
      periodEnd: periodEnd.toISOString(),
    },
    { removeOnComplete: 50, removeOnFail: 50 }
  );
  console.log("Enqueued weekly report");
}

(async () => {
  switch (command) {
    case "scrape":
      await scheduleScrape();
      break;
    case "report":
      await scheduleReport();
      break;
    default:
      console.error("Usage: tsx scripts/schedule.ts <scrape|report>");
      process.exit(1);
  }
  process.exit(0);
})();
