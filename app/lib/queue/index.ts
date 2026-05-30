import IORedis from "ioredis";
import { Queue, Worker, type Processor, type ConnectionOptions } from "bullmq";
import { getEnv } from "../env.server";

let connection: IORedis | null = null;

export function getRedis(): IORedis {
  if (connection) return connection;
  const env = getEnv();
  connection = new IORedis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
  });
  return connection;
}

function getConnection(): ConnectionOptions {
  return getRedis() as unknown as ConnectionOptions;
}

export const QUEUE_NAMES = {
  scrape: "merchant-scout-scrape",
  report: "merchant-scout-report",
} as const;

export interface ScrapeJobPayload {
  targetId: number;
  triggeredBy: "manual" | "schedule";
}

export interface ReportJobPayload {
  periodStart: string;
  periodEnd: string;
}

export function getScrapeQueue(): Queue<ScrapeJobPayload> {
  return new Queue<ScrapeJobPayload>(QUEUE_NAMES.scrape, { connection: getConnection() });
}

export function getReportQueue(): Queue<ReportJobPayload> {
  return new Queue<ReportJobPayload>(QUEUE_NAMES.report, { connection: getConnection() });
}

export function createScrapeWorker(
  processor: Processor<ScrapeJobPayload>
): Worker<ScrapeJobPayload> {
  const env = getEnv();
  return new Worker<ScrapeJobPayload>(QUEUE_NAMES.scrape, processor, {
    connection: getConnection(),
    concurrency: env.SCRAPER_CONCURRENCY,
  });
}

export function createReportWorker(
  processor: Processor<ReportJobPayload>
): Worker<ReportJobPayload> {
  return new Worker<ReportJobPayload>(QUEUE_NAMES.report, processor, {
    connection: getConnection(),
    concurrency: 1,
  });
}
